---
title: "C++: undefined reference to ..."
description: The linker error that means declared but never defined, the five things that cause it, and why the message quotes a full signature.
kind: error
track: cpp
slug: undefined-reference
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The compiler accepted the call because a declaration promised the function exists. The linker then could not find its body. Either you never wrote it, you did not pass its .cpp file to the compiler, or the signature does not match the declaration.
related:
  - multiple-definition
  - not-declared-in-this-scope
  - dll-entry-point-not-found
faq:
  - question: How is this different from "not declared in this scope"?
    answer: That one is the compiler saying it has never heard the name. This is the linker saying the name was promised and the body is missing.
  - question: Why does the message include the parameter types?
    answer: Because C++ encodes them into the symbol name. addUp(int, int) and addUp(int, int, int) are different symbols, so the quoted signature tells you exactly which one is missing.
  - question: I defined the function. Why is it still undefined?
    answer: Most often the .cpp file holding it was not passed to the compiler, or the definition's signature differs from the declaration by a const or a parameter type.
  - question: What does "undefined reference to vtable" mean?
    answer: A class has a virtual function that was declared and never defined. The vtable cannot be built, so the linker reports the table rather than the function.
  - question: Why does the order of -l flags matter?
    answer: On Linux the linker resolves symbols as it reads, so a library must come after the files that use it. Putting -lfoo first finds nothing to resolve.
---

```cpp main.cpp
#include <iostream>

int addUp(int a, int b);

int main() {
    std::cout << addUp(2, 3) << '\n';
}
```

```text
ld.exe: main.cpp:(.text+0x15): undefined reference to `addUp(int, int)'
collect2.exe: error: ld returned 1 exit status
```

The compile succeeded. The declaration promised a two-argument `addUp`, the call
matched it, and the compiler emitted a call to a name it left for the linker to
resolve.

Nothing anywhere defines that function, so the linker reports the exact signature
it could not find.

:::note
The real message starts with the absolute path of `ld.exe` and names a temporary
object file with a random name. Both are trimmed here, which is also why this
block is plain text rather than one of this site's checked outputs.
:::

## Cause 1 · the definition was never written

The declaration is a promise. Write the body.

```cpp main.cpp
#include <iostream>

int addUp(int a, int b);

int main() {
    std::cout << addUp(2, 3) << '\n';
}

int addUp(int a, int b) {
    return a + b;
}
```

```output
5
```

## Cause 2 · the .cpp file was not compiled

```text
g++ -std=c++20 -o app main.cpp              # undefined reference to maths functions
g++ -std=c++20 -o app main.cpp maths.cpp    # correct
```

Including `maths.h` tells the **compiler** what exists. It does nothing for the
linker, which needs `maths.cpp` compiled and handed to it.

This is the commonest cause in a project built by hand, and the reason build
systems exist.

## Cause 3 · the signature does not match

```cpp main.cpp
#include <iostream>

int addUp(int a, int b);

int main() {
    std::cout << addUp(2, 3) << '\n';
}

int addUp(int a, int b, int c) {
    return a + b + c;
}
```

```text
ld.exe: main.cpp:(.text+0x15): undefined reference to `addUp(int, int)'
```

The file defines a **three**-argument function, which is a different function
with a different symbol name. The two-argument one was promised and never
delivered.

Compare the quoted signature against what you wrote. A missing `const`, a
`double` where the declaration says `float`, or a `std::string` where it says
`const char*` all produce this.

```cpp main.cpp
#include <iostream>
#include <string>

class Report {
public:
    std::string describe() const;
};

std::string Report::describe() const {
    return "report";
}

int main() {
    Report report;
    std::cout << report.describe() << '\n';
}
```

```output
report
```

For a member function the `const` must appear in both places, and so must the
`Report::` prefix. Leave the prefix off and you have written an unrelated free
function, so the member stays undefined.

## Cause 4 · a template defined in a .cpp file

```cpp main.cpp
#include <iostream>
#include "doubler.h"

int main() {
    std::cout << doubled(21) << '\n';
}

// === file: doubler.h ===
#pragma once

template <typename T>
T doubled(T value) {
    return value * 2;
}
```

```output
42
```

That works because the template is **in the header**. Move the body to a
`doubler.cpp` and every call becomes an undefined reference.

A template is not code until it is used with a type. The compiler generates
`doubled<int>` at the call site, so it needs the definition there, not a
declaration.

## Cause 5 · a virtual function with no body

```cpp main.cpp
#include <iostream>

class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const;
};

class Square : public Shape {
public:
    double area() const override { return 4; }
};

int main() {
    Square square;
    std::cout << square.area() << '\n';
}
```

```text
ld.exe: undefined reference to `vtable for Shape'
```

`Shape::area` is declared, not defined, and not pure. The linker cannot build
the class's vtable and reports the table rather than the function.

The fix is `= 0` if the base should not implement it, or a body if it should.
That makes the class abstract, which is usually what was meant.

## How to fix it, in 20 seconds

1. Read the signature in the message, exactly as it is quoted.
2. Search your code for that function name.
3. No definition anywhere? Write one, or mark it `= 0`.
4. Definition exists? Compare its signature character by character, and check
   the `ClassName::` prefix.
5. In another file? Make sure that file is on the compiler command line.
6. A template? The body must be in the header.
