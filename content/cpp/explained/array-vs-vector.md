---
title: "C++: array vs vector"
description: Three container-shaped things with one job, which of them knows its own size, and the measured cost of letting a vector grow without reserving.
kind: concept
track: cpp
slug: array-vs-vector
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Use std::vector unless the size is fixed at compile time, in which case use std::array. A raw array is for talking to C — it loses its size the moment it is passed to a function.
related:
  - stack-vs-heap
  - string-vs-string-view
  - pointer-vs-reference
faq:
  - question: When is a raw array still correct?
    answer: For string literals, for C interfaces, and in embedded code with no heap. In ordinary C++ it has no advantage over std::array.
  - question: What does array decay mean?
    answer: A raw array converts to a pointer to its first element when passed to a function, and the length is not carried along. That is why C functions take a length parameter.
  - question: Does std::array cost anything over a raw array?
    answer: No. It is a struct wrapping one, with the same size and the same generated code, plus size(), begin(), end() and value semantics.
  - question: Is a vector slow?
    answer: Indexing is as fast as an array. Growing is not free — reserving the capacity up front removes the reallocations entirely.
  - question: What about std::span?
    answer: It is a view, not a container. It takes any contiguous sequence as a pointer and a length, which is what a function parameter usually wants.
---

```cpp main.cpp
#include <array>
#include <iostream>
#include <vector>

int main() {
    int raw[3] = {1, 2, 3};
    std::array<int, 3> fixed{1, 2, 3};
    std::vector<int> grown{1, 2, 3};

    std::cout << raw[0] << ' ' << fixed[0] << ' ' << grown[0] << '\n';
    std::cout << sizeof(raw) << ' ' << sizeof(fixed) << ' ' << sizeof(grown) << '\n';
    std::cout << fixed.size() << ' ' << grown.size() << '\n';

    grown.push_back(4);
    std::cout << grown.size() << '\n';
}
```

```output
1 1 1
12 12 24
3 3
4
```

`sizeof(fixed)` is 12, exactly the same as the raw array — `std::array` adds
nothing.

`sizeof(grown)` is 24 because a vector is three pointers; its elements are on the
heap and `sizeof` cannot see them.

## The comparison

| | Raw array | `std::array` | `std::vector` |
| --- | --- | --- | --- |
| Size fixed at | compile time | compile time | run time |
| Knows its size | only in scope | always | always |
| Decays to a pointer | **yes** | no | no |
| Can be copied or returned | no | yes | yes |
| Allocates | no | no | yes |
| `size()`, `begin()`, `end()` | no | yes | yes |
| Works with `==` | compares addresses | compares contents | compares contents |
| Bounds-checked | never | `.at()` only | `.at()` only |

## Decay, the reason std::array exists

```cpp main.cpp
#include <array>
#include <iostream>

void takesRaw(int values[]) {
    std::cout << "raw parameter: " << sizeof(values) << " bytes\n";
}

void takesArray(const std::array<int, 5>& values) {
    std::cout << "std::array parameter: " << values.size() << " elements\n";
}

int main() {
    int raw[5] = {1, 2, 3, 4, 5};
    std::array<int, 5> fixed{1, 2, 3, 4, 5};

    std::cout << "raw outside: " << sizeof(raw) << " bytes\n";
    takesRaw(raw);
    takesArray(fixed);
}
```

```output
main.cpp: In function 'void takesRaw(int*)':
main.cpp:5:46: warning: 'sizeof' on array function parameter 'values' will return size of 'int*' [-Wsizeof-array-argument]
    5 |     std::cout << "raw parameter: " << sizeof(values) << " bytes\n";
      |                                             ~^~~~~~~
main.cpp:4:19: note: declared here
    4 | void takesRaw(int values[]) {
      |               ~~~~^~~~~~~~
raw outside: 20 bytes
raw parameter: 8 bytes
std::array parameter: 5 elements
```

Twenty bytes outside the function and eight inside it. The parameter written
`int values[]` is really `int*`, and the length is gone.

`std::array` keeps the size because it is part of the type. That single
difference is why there is no reason to write a raw array in new C++.

## Copying and comparing

```cpp main.cpp
#include <array>
#include <iostream>
#include <vector>

int main() {
    std::array<int, 3> a{1, 2, 3};
    std::array<int, 3> b = a;
    b[0] = 99;

    std::cout << a[0] << ' ' << b[0] << '\n';
    std::cout << (a == b) << '\n';

    std::vector<int> c{1, 2, 3};
    std::vector<int> d = c;
    d[0] = 99;

    std::cout << c[0] << ' ' << d[0] << '\n';
    std::cout << (c == d) << '\n';

    int rawA[3] = {1, 2, 3};
    int rawB[3] = {1, 2, 3};
    std::cout << (rawA[0] == rawB[0]) << '\n';
}
```

```output
1 99
0
1 99
0
1
```

Both `std::array` and `std::vector` copy by value and compare by content.

A raw array does neither. It cannot be assigned at all, and `rawA == rawB`
compares **addresses**, which is false for any two distinct arrays and is almost
never what was meant — the last line compares an element instead.

## What growing costs

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> grown;
    int reallocations = 0;
    std::size_t capacity = grown.capacity();

    for (int i = 0; i < 1000; ++i) {
        grown.push_back(i);
        if (grown.capacity() != capacity) {
            ++reallocations;
            capacity = grown.capacity();
        }
    }

    std::vector<int> reserved;
    reserved.reserve(1000);
    int reservedReallocations = 0;
    capacity = reserved.capacity();

    for (int i = 0; i < 1000; ++i) {
        reserved.push_back(i);
        if (reserved.capacity() != capacity) {
            ++reservedReallocations;
            capacity = reserved.capacity();
        }
    }

    std::cout << "without reserve: " << reallocations << '\n';
    std::cout << "with reserve:    " << reservedReallocations << '\n';
}
```

```output
without reserve: 11
with reserve:    0
```

Eleven reallocations become none, measured rather than asserted. Each one
allocated a new buffer and moved every element across.

If you know roughly how many elements are coming, `reserve` is the whole
optimisation. If you do not, eleven reallocations for a thousand elements is
still cheap — this is not a reason to avoid `std::vector`.

:::warning
Any reallocation invalidates every pointer, reference and iterator into the
vector. That, not speed, is the thing to know about growth.
:::

## One function for all three

```cpp main.cpp
#include <array>
#include <iostream>
#include <numeric>
#include <span>
#include <vector>

int total(std::span<const int> values) {
    return std::accumulate(values.begin(), values.end(), 0);
}

int main() {
    int raw[] = {1, 2, 3};
    std::array<int, 3> fixed{10, 20, 30};
    std::vector<int> grown{100, 200, 300};

    std::cout << total(raw) << '\n';
    std::cout << total(fixed) << '\n';
    std::cout << total(grown) << '\n';
    std::cout << total({grown.data(), 2}) << '\n';
}
```

```output
6
60
600
300
```

`std::span<const int>` accepts all three, and part of one, without copying
anything and without losing the length.

For a function parameter that only reads a contiguous sequence, that is the
right type. Like `std::string_view`, a span **owns nothing** — never return one
pointing at a local.

## Choosing

| Situation | Use |
| --- | --- |
| the size varies at run time | `std::vector` |
| the size is a compile-time constant | `std::array` |
| a read-only function parameter | `std::span<const T>` |
| talking to a C API | a raw array, or `.data()` |
| a fixed small set of named values | a `struct` |
