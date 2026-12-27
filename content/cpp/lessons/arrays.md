---
title: C++ arrays and std::array
description: Why a raw array decays to a pointer and loses its size, what std::array fixes, and the bounds check that neither of them performs.
kind: lesson
track: cpp
block: C · Data structures
order: 16
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A raw array has a fixed size known at compile time, and loses that size the moment it is passed to a function. std::array keeps it, behaves like a container, and costs nothing extra — so prefer it in new code.
faq:
  - question: What does array decay mean?
    answer: That a raw array converts to a pointer to its first element when passed to a function. The size is not carried along, so sizeof inside the function measures the pointer.
  - question: Why prefer std::array?
    answer: Because it knows its own size, works with range-based for and the algorithms, and can be returned from a function and copied. It compiles to the same machine code.
  - question: Does std::array check indexes?
    answer: Only .at() does. Operator [] does not check, on either kind of array, and reading past the end is undefined behaviour.
  - question: When is a raw array still right?
    answer: For string literals, for interfacing with C, and in embedded code with no heap. Otherwise std::array for a fixed size and std::vector for a variable one.
  - question: How do I pass an array to a function without losing the size?
    answer: Pass std::array by reference, or take a std::span, which is a pointer and a length and accepts every contiguous container.
---

A raw array is a fixed run of values, with the size fixed at compile time.

```cpp main.cpp
#include <iostream>

int main() {
    int listed[] = {12, 7, 19};
    int sized[3] = {};

    sized[0] = 12;

    std::cout << listed[0] << ' ' << listed[2] << '\n';
    std::cout << sized[0] << ' ' << sized[1] << '\n';
    std::cout << sizeof(listed) / sizeof(listed[0]) << " elements\n";
}
```

```output
12 19
12 0
3 elements
```

`int sized[3] = {}` sets every element to zero. **Without** the `= {}` the
elements are uninitialised and reading them is undefined behaviour — unlike Java,
where every array is zeroed.

That `sizeof(array) / sizeof(array[0])` is the traditional way to get the length,
and it works only where the real array is visible. Which brings us to the problem.

## Array decay

```cpp main.cpp
#include <iostream>

void takesArray(int values[]) {
    std::cout << "inside, sizeof is " << sizeof(values) << '\n';
    std::cout << "which is the size of a pointer, not the array\n";
}

int main() {
    int values[] = {1, 2, 3, 4, 5};

    std::cout << "outside, sizeof is " << sizeof(values) << '\n';
    takesArray(values);
}
```

```output
main.cpp: In function 'void takesArray(int*)':
main.cpp:4:49: warning: 'sizeof' on array function parameter 'values' will return size of 'int*' [-Wsizeof-array-argument]
    4 |     std::cout << "inside, sizeof is " << sizeof(values) << '\n';
      |                                                ~^~~~~~~
main.cpp:3:21: note: declared here
    3 | void takesArray(int values[]) {
      |                 ~~~~^~~~~~~~
outside, sizeof is 20
inside, sizeof is 8
which is the size of a pointer, not the array
```

Twenty bytes outside, eight inside.

A raw array **decays to a pointer** when passed to a function. The parameter
written `int values[]` is really `int* values`, and the size is gone — which is
why every C function that takes an array also takes a length.

This is the single biggest reason to prefer `std::array`.

## std::array

```cpp main.cpp
#include <array>
#include <iostream>

void takesArray(const std::array<int, 5>& values) {
    std::cout << "inside, size() is " << values.size() << '\n';
}

int main() {
    std::array<int, 5> values{1, 2, 3, 4, 5};

    std::cout << "outside, size() is " << values.size() << '\n';
    takesArray(values);

    std::cout << values.front() << ' ' << values.back() << '\n';

    for (int value : values) {
        std::cout << value << ' ';
    }
    std::cout << '\n';
}
```

```output
outside, size() is 5
inside, size() is 5
1 5
1 2 3 4 5 
```

The size survives, because it is part of the type.

`std::array` also gives you `size()`, `front()`, `back()`, `begin()`/`end()` for
range-based for and the algorithms, and the ability to copy and return it — none
of which a raw array has.

It costs nothing. `sizeof(std::array<int, 5>)` is 20, the same as the raw array,
and the generated code is identical.

## Neither checks an index

```cpp main.cpp
#include <array>
#include <iostream>

int main() {
    std::array<int, 3> values{10, 20, 30};

    std::cout << values[1] << '\n';
    std::cout << values.at(1) << '\n';

    try {
        std::cout << values.at(7) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "at() threw: " << e.what() << '\n';
    }

    std::cout << "values[7] is undefined behaviour and is not shown\n";
}
```

```output
20
20
at() threw: array::at: __n (which is 7) >= _Nm (which is 3)
values[7] is undefined behaviour and is not shown
```

`at()` checks and throws. `[]` does not check, on either kind of array.

Use `.at()` while learning. Use `[]` in code you have reason to believe is
correct and have measured.

## Passing any contiguous container

```cpp main.cpp
#include <array>
#include <iostream>
#include <span>
#include <vector>

int total(std::span<const int> values) {
    int sum = 0;
    for (int value : values) {
        sum += value;
    }
    return sum;
}

int main() {
    int raw[] = {1, 2, 3};
    std::array<int, 3> fixed{10, 20, 30};
    std::vector<int> grown{100, 200, 300};

    std::cout << total(raw) << '\n';
    std::cout << total(fixed) << '\n';
    std::cout << total(grown) << '\n';
    std::cout << total({fixed.data(), 2}) << '\n';
}
```

```output
6
60
600
30
```

`std::span` is C++20's answer to array decay: a pointer and a length, accepting a
raw array, a `std::array`, a `std::vector` or any part of one.

One function signature, four kinds of caller, and the size is never lost. For a
read-only parameter, `std::span<const int>` is the modern choice.

Like `string_view`, a span **owns nothing** — never return one pointing at a
local.

## Multi-dimensional

```cpp main.cpp
#include <array>
#include <iostream>

int main() {
    int raw[2][3] = {{1, 2, 3}, {4, 5, 6}};
    std::array<std::array<int, 3>, 2> fixed{{{1, 2, 3}, {4, 5, 6}}};

    for (const auto& row : fixed) {
        for (int value : row) {
            std::cout << value << ' ';
        }
        std::cout << '\n';
    }

    std::cout << raw[1][2] << ' ' << fixed[1][2] << '\n';
    std::cout << sizeof(raw) << ' ' << sizeof(fixed) << '\n';
}
```

```output
1 2 3 
4 5 6 
6 6
24 24
```

Both are genuinely rectangular and contiguous — 24 bytes for six `int` values in
each case.

Note the doubled braces in the `std::array` version. It is an aggregate
containing an aggregate, so the outer braces initialise the array and the inner
ones its elements. GCC accepts a single level with a warning; the doubled form is
correct.

Unlike Java, these rows cannot be of different lengths. A ragged structure needs
`std::vector<std::vector<int>>`.

## Why it works

An array is a run of values with nothing else stored alongside — no length, no
capacity, nothing. The size lives entirely in the **type**, which is why
`int[5]` and `int[3]` are different types and why the size vanishes when the type
is converted to a pointer.

That design is inherited from C, where it keeps arrays free. It also means:

| | Raw array | `std::array` | `std::vector` |
| --- | --- | --- | --- |
| Size fixed at | compile time | compile time | run time |
| Knows its size | only in scope | always | always |
| Decays to a pointer | **yes** | no | no |
| Can be returned or copied | no | yes | yes |
| Allocates | no | no | yes |
| Bounds-checked | `[]` no | `[]` no, `.at()` yes | `[]` no, `.at()` yes |

`std::array` is a struct containing a raw array, with methods. That is all it is,
which is why it costs nothing and fixes everything except the bounds check.

## Common mistakes

**Expecting an uninitialised array to be zeroed.** Write `= {}`.

**`sizeof(values)` inside a function.** It measures the pointer.

**Using `[]` while learning.** Use `.at()` and get a message.

**A raw array parameter.** Take a `std::span`, or `std::array` by reference.

**Returning a span or a raw pointer to a local array.** Dangling.

**A single level of braces for a nested `std::array`.** Correct is doubled.

## Practice

```cpp main.cpp
#include <iostream>

void describe(int values[5]) {
    std::cout << "parameter size: " << sizeof(values) << '\n';
}

int main() {
    int values[5] = {1, 2, 3, 4, 5};
    describe(values);
    std::cout << "local size: " << sizeof(values) << '\n';
}
```

<details><summary>The parameter says [5]. Does that preserve the size?</summary>

```output
main.cpp: In function 'void describe(int*)':
main.cpp:4:47: warning: 'sizeof' on array function parameter 'values' will return size of 'int*' [-Wsizeof-array-argument]
    4 |     std::cout << "parameter size: " << sizeof(values) << '\n';
      |                                              ~^~~~~~~
main.cpp:3:19: note: declared here
    3 | void describe(int values[5]) {
      |               ~~~~^~~~~~~~~
parameter size: 8
local size: 20
```

No. The `5` in a parameter declaration is **documentation only** — the compiler
ignores it and the parameter is still `int*`.

That is worth knowing because it looks like it should work, and some compilers
will even warn if you pass an array of the wrong length while still not carrying
the size.

The forms that do preserve it are `const std::array<int, 5>&` and
`std::span<const int>`.

</details>

```cpp main.cpp
#include <array>
#include <iostream>

int main() {
    std::array<int, 3> a{1, 2, 3};
    std::array<int, 3> b = a;

    b[0] = 99;

    std::cout << a[0] << ' ' << b[0] << '\n';
    std::cout << (a == b) << '\n';

    int rawA[3] = {1, 2, 3};
    int rawB[3] = {1, 2, 3};
    std::cout << (rawA[0] == rawB[0]) << '\n';
}
```

<details><summary>Copying and comparing. What does std::array support that a raw array does not?</summary>

```output
1 99
0
1
```

`std::array` copies by value — `b` is a real second array, so changing it left
`a` alone. A raw array cannot be assigned like that at all.

`a == b` compares **contents** and correctly reports they now differ. Comparing
two raw arrays with `==` compares their addresses instead, which is always false
for two different arrays and is almost never what you meant.

The last line sidesteps that by comparing elements rather than arrays, which is
the only thing that works for the raw form.

</details>

:::keypoints
- A raw array decays to a pointer when passed, losing its size.
- `std::array` keeps the size in the type and costs nothing extra.
- Neither checks `[]`; only `.at()` does.
- `std::span` takes any contiguous container without losing the length.
- `std::array` copies and compares by value; raw arrays do neither.
:::
