---
title: "C++: multiple definition of ..."
description: Why defining a function in a header breaks only when a second file includes it, what inline actually promises, and the three fixes in order of preference.
kind: error
track: cpp
slug: multiple-definition
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Two translation units each defined the same function or variable. Almost always it is a definition in a header, included by more than one .cpp file. Mark it inline, or move the body to a single .cpp file.
related:
  - undefined-reference
  - expected-semicolon
  - not-a-member-of-std
faq:
  - question: Why did it compile fine with one file?
    answer: Because there was only one translation unit and therefore only one definition. The error appears the moment a second file includes the same header.
  - question: Does an include guard not prevent this?
    answer: No. A guard stops a header being pasted twice into the same file. It does nothing about it being pasted into two different files.
  - question: What does inline really mean?
    answer: Not "please inline this". It tells the linker that several identical definitions of this entity are expected and it should keep one.
  - question: Why are templates and class member functions exempt?
    answer: Because the standard makes them implicitly inline. A function defined inside the class body is inline; the same function defined outside it is not.
  - question: How do I share a variable across files?
    answer: inline constexpr or inline in the header since C++17. Before that, extern in the header and one definition in a .cpp file.
---

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << square(5) << '\n';
}

// === file: maths.h ===
#pragma once

int square(int n) {
    return n * n;
}
```

```output
25
```

That compiles, and it is a trap. There is one `.cpp` file, so the definition
exists once.

Add a second file that includes `maths.h` and the linker sees two definitions of
`square(int)`:

```text
ld.exe: other.o:other.cpp:(.text+0x0): multiple definition of `square(int)';
        main.o:main.cpp:(.text+0x0): first defined here
collect2.exe: error: ld returned 1 exit status
```

The message names both files, which is how you find the header they share.

:::note
`#pragma once` does not help. A guard stops a header being pasted twice into one
file; this error is about it being pasted into **two different** files, which is
exactly what a header is for.
:::

## Fix 1 · move the body to a .cpp file

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << square(5) << '\n';
    std::cout << cube(2) << '\n';
}

// === file: maths.h ===
#pragma once

int square(int n);
int cube(int n);

// === file: maths.cpp ===
#include "maths.h"

int square(int n) {
    return n * n;
}

int cube(int n) {
    return n * n * n;
}
```

```output
25
8
```

The header declares, one source file defines. This is the default and the right
answer whenever the function is more than a line or two.

## Fix 2 · mark it inline

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << square(5) << '\n';
    std::cout << pi << '\n';
}

// === file: maths.h ===
#pragma once

inline int square(int n) {
    return n * n;
}

inline constexpr double pi = 3.14159;
```

```output
25
3.14159
```

`inline` tells the linker that identical copies in several files are expected and
it should keep one. It is how every header-only library works.

`inline constexpr` does the same for a variable, and is the C++17 way to put a
constant in a header.

| In a header | Allowed |
| --- | --- |
| `int square(int n);` | yes, a declaration |
| `inline int square(int n) { ... }` | yes |
| `int square(int n) { ... }` | **no**, one per including file |
| `inline constexpr double pi = 3.14;` | yes |
| `int counter = 0;` | **no** |
| `inline int counter = 0;` | yes, C++17 |
| a class member function body | yes, implicitly `inline` |
| a template | yes, implicitly `inline` |

## Fix 3 · define it inside the class

```cpp main.cpp
#include <iostream>
#include "point.h"

int main() {
    Point p{3, 4};
    std::cout << p.sum() << '\n';
    std::cout << p.doubled() << '\n';
}

// === file: point.h ===
#pragma once

struct Point {
    int x = 0;
    int y = 0;

    int sum() const { return x + y; }

    int doubled() const;
};

inline int Point::doubled() const {
    return sum() * 2;
}
```

```output
7
14
```

`sum()` is defined inside the class, which makes it implicitly `inline`.

`doubled()` is defined outside it, in the same header, and is **not** implicitly
inline — so it needs the keyword. That asymmetry catches people who split a
class definition for readability.

## The variable version

```cpp main.cpp
#include <iostream>
#include "config.h"

int main() {
    std::cout << version << '\n';
    std::cout << name << '\n';
}

// === file: config.h ===
#pragma once
#include <string>

inline constexpr int version = 3;
inline const std::string name = "wordcount";
```

```output
3
wordcount
```

Without `inline`, each including file gets its own `version` and the linker
reports a multiple definition — the same error with a variable's name in it.

Before C++17 the shape was `extern const int version;` in the header and
`const int version = 3;` in exactly one `.cpp` file. You will still see that
everywhere.

## How to fix it, in 20 seconds

1. Read the symbol name in the message. It is a function or a variable.
2. Find where it is **defined** — a body in braces, or a variable with a value.
3. In a header? Either move the body to one `.cpp` file, or add `inline`.
4. Prefer moving it for anything long; `inline` recompiles it in every including
   file.
5. If it is a variable, `inline constexpr` is usually what you want.
