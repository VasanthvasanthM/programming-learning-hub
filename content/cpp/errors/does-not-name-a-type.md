---
title: "C++: does not name a type"
description: The error that means the compiler has not met your class yet, why a circular include causes it, and when a forward declaration is the fix.
kind: error
track: cpp
slug: does-not-name-a-type
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A name is used as a type before the compiler has seen its definition. Either the header declaring it is not included, two headers include each other, or the definition is below the use in the same file.
related:
  - not-declared-in-this-scope
  - incomplete-type
  - expected-semicolon
faq:
  - question: How is this different from "was not declared in this scope"?
    answer: The same cause in a different position. This wording appears where a type is expected, such as a member or parameter declaration; the other appears where a value is expected.
  - question: What is a circular include?
    answer: Two headers that each include the other. The guard stops the loop, so one of them ends up compiled before the other is defined — and the type is unknown at that point.
  - question: How does a forward declaration help?
    answer: It declares that the name is a class, which is enough for a pointer or a reference. It is not enough for a member by value, a base class, or any member access.
  - question: Why does the error point at a line that looks fine?
    answer: Because the problem is what came before it. The named line is simply the first one that needed the type.
  - question: Can a missing semicolon cause this?
    answer: Yes. An unterminated class declaration swallows what follows, so the next declaration is parsed as part of it and its type is not recognised.
---

```cpp main.cpp
#include <iostream>

class Window {
public:
    Renderer* renderer = nullptr;
};

class Renderer {
public:
    int id = 1;
};

int main() {
    Window window;
    std::cout << (window.renderer == nullptr) << '\n';
}
```

```output
main.cpp:5:5: error: 'Renderer' does not name a type
    5 |     Renderer* renderer = nullptr;
      |     ^~~~~~~~
main.cpp: In function 'int main()':
main.cpp:15:26: error: 'class Window' has no member named 'renderer'
   15 |     std::cout << (window.renderer == nullptr) << '\n';
      |                          ^~~~~~~~
```

`Renderer` is defined four lines below and the compiler has not reached it yet.

The difference from `was not declared in this scope` is only where it appears: a
type position gives this wording, a value position gives the other.

## Fix 1 · a forward declaration

```cpp main.cpp
#include <iostream>

class Renderer;

class Window {
public:
    Renderer* renderer = nullptr;
};

class Renderer {
public:
    int id = 1;
};

int main() {
    Window window;
    std::cout << (window.renderer == nullptr) << '\n';

    Renderer renderer;
    window.renderer = &renderer;
    std::cout << window.renderer->id << '\n';
}
```

```output
1
1
```

`class Renderer;` says the name is a class and nothing else. That is enough to
declare a **pointer or reference** to it.

Using the object — reading `->id` — needs the full definition, which by then the
compiler has seen.

| A forward declaration is enough for | It is not enough for |
| --- | --- |
| `Renderer*` | `Renderer` by value |
| `Renderer&` | a base class |
| a function parameter or return type | `sizeof(Renderer)` |
| `std::unique_ptr<Renderer>` as a member | calling any member function |

The last row has a catch: the destructor of the class holding the `unique_ptr`
must be defined where `Renderer` is complete, which usually means declaring it in
the header and defining it in the `.cpp` file.

## Fix 2 · include the header

```cpp main.cpp
#include <iostream>
#include "renderer.h"

class Window {
public:
    Renderer renderer;
};

int main() {
    Window window;
    std::cout << window.renderer.id << '\n';
}

// === file: renderer.h ===
#pragma once

class Renderer {
public:
    int id = 1;
};
```

```output
1
```

For a member **by value** the compiler needs the size, so a forward declaration
will not do. Include the header.

That is the trade-off: including is always correct and costs build time; forward
declaring is faster and only works for indirection.

## Cause 3 · a circular include

```cpp main.cpp
#include <iostream>
#include "a.h"
#include "b.h"

int main() {
    A a;
    B b;
    a.other = &b;
    b.other = &a;
    std::cout << (a.other == &b) << ' ' << (b.other == &a) << '\n';
}

// === file: a.h ===
#pragma once

class B;

class A {
public:
    B* other = nullptr;
};

// === file: b.h ===
#pragma once

class A;

class B {
public:
    A* other = nullptr;
};
```

```output
1 1
```

Two classes that refer to each other, and neither header includes the other.

Had `a.h` included `b.h` and `b.h` included `a.h`, the guard would stop the loop
part way and whichever was compiled first would meet an undefined name. The error
would be `does not name a type` in a header that looks correct.

Forward declarations break the cycle, and are the standard answer whenever two
types point at each other.

## Cause 4 · a missing semicolon above

```cpp main.cpp
#include <iostream>

struct Point {
    int x = 0;
}

struct Line {
    Point start;
};

int main() {
    Line line;
    std::cout << line.start.x << '\n';
}
```

```output
main.cpp:5:2: error: expected ';' after struct definition
    5 | }
      |  ^
      |  ;
```

GCC 16 names this one directly. Older compilers reported `does not name a type`
on the `Point start;` line instead, because the unterminated `Point` declaration
swallowed everything after it.

If this error points at a line you are certain about, check the closing brace of
whatever is above it.

## How to fix it, in 20 seconds

1. Is the type defined **below** the use? Add a forward declaration above, or
   move it up.
2. Is it in another header? Include it.
3. Is it used only through a pointer or reference? A forward declaration is
   enough and is faster.
4. Do two headers include each other? Replace one include with a forward
   declaration.
5. Does the line look perfect? Check the closing brace of the declaration above
   it for a missing semicolon.
