---
title: "C++: vector::_M_range_check out_of_range"
description: What the two numbers in the message mean, why operator[] does not throw this, and the four loops that read one element too many.
kind: error
track: cpp
slug: vector-out-of-range
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: You called at() with an index the container does not have. The valid range is always 0 to size minus 1, and the message prints both your index and the size. operator[] does not throw — it reads past the end instead.
related:
  - segmentation-fault
  - stoi-invalid-argument
  - no-matching-function
faq:
  - question: What do the two numbers mean?
    answer: The first is the index you asked for and the second is the container's size. If they are equal, a loop ran one pass too many.
  - question: Why does operator[] not throw?
    answer: Because it is defined not to check. Reading out of range through it is undefined behaviour, which is quieter and worse than an exception.
  - question: Is this the same exception as std::map::at?
    answer: The same type, std::out_of_range, with different wording. One catch handles both.
  - question: Should I use at() everywhere then?
    answer: While learning and while debugging, yes. In measured hot code, use operator[] where you have already established the index is valid.
  - question: What about a negative index?
    answer: The parameter is unsigned, so a negative value becomes a huge positive one. The message then shows an enormous index, which is the signature of a subtraction that went below zero.
---

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    std::cout << values.at(2) << '\n';

    try {
        std::cout << values.at(3) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
30
vector::_M_range_check: __n (which is 3) >= this->size() (which is 3)
```

`__n` is your index and `size()` is the length. Three elements have indexes 0, 1
and 2, so index 3 is one past the end.

**The two numbers being equal is the signature of a loop that ran one pass too
many.**

## Cause 1 · `<=` in the loop condition

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    try {
        for (std::size_t i = 0; i <= values.size(); ++i) {
            std::cout << values.at(i) << ' ';
        }
    } catch (const std::out_of_range& e) {
        std::cout << '\n' << e.what() << '\n';
    }

    for (std::size_t i = 0; i < values.size(); ++i) {
        std::cout << values.at(i) << ' ';
    }
    std::cout << '\n';
}
```

```output
10 20 30 
vector::_M_range_check: __n (which is 3) >= this->size() (which is 3)
10 20 30 
```

`<=` instead of `<`. The loop printed all three elements and then asked for a
fourth.

This is the single commonest cause. A range-based for cannot make the mistake at
all:

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    for (int value : values) {
        std::cout << value << ' ';
    }
    std::cout << '\n';
}
```

```output
10 20 30 
```

## Cause 2 · an empty container

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values;

    std::cout << values.size() << ' ' << values.empty() << '\n';

    try {
        std::cout << values.at(0) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
0 1
vector::_M_range_check: __n (which is 0) >= this->size() (which is 0)
```

Index 0 is invalid on an empty container, because there is no element 0.

`front()` and `back()` do not throw here — they are undefined behaviour on an
empty container, with no check at all. Test `empty()` first.

## Cause 3 · a subtraction below zero

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};
    std::size_t wanted = 5;

    std::size_t index = values.size() - wanted;
    std::cout << "index is " << index << '\n';

    try {
        std::cout << values.at(index) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
index is 18446744073709551614
vector::_M_range_check: __n (which is 18446744073709551614) >= this->size() (which is 3)
```

`3 - 5` on an unsigned type does not give −2. It wraps to very nearly
18 quintillion, which is what the message prints.

An enormous index in this error always means a subtraction on `size_t`. Compare
before subtracting, or cast to a signed type first.

## Cause 4 · operator[], which says nothing

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    std::cout << values[2] << '\n';
    std::cout << "values[3] is undefined behaviour and is not printed here\n";
    std::cout << values.size() << '\n';
}
```

```output
30
values[3] is undefined behaviour and is not printed here
3
```

`values[3]` does not throw. It reads whatever is in memory just past the buffer,
usually prints a plausible number, and corrupts nothing visibly.

That is worse than an exception: the mistake surfaces later, somewhere else, in
data you cannot trace back. This page does not print it because there is no
correct output for undefined behaviour.

| Call | Out of range |
| --- | --- |
| `v.at(i)` | throws `std::out_of_range` |
| `v[i]` | undefined behaviour |
| `v.front()`, `v.back()` on empty | undefined behaviour |
| `*v.begin()` on empty | undefined behaviour |

## How to fix it, in 20 seconds

1. Read the two numbers. Equal means one pass too many — change `<=` to `<`.
2. An enormous index means an unsigned subtraction went below zero.
3. A size of 0 means the container is empty; check `empty()` first.
4. Prefer a range-based for, which cannot go out of range.
5. Keep `at()` while debugging — `[]` would have said nothing at all.
