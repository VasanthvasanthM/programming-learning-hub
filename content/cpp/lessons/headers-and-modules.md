---
title: C++ headers, namespaces and modules
description: What include actually does, which declarations belong in a header, and how a C++20 module differs from the fifty years of text pasting it replaces.
kind: lesson
track: cpp
block: G · Real code
order: 41
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: An include is a literal text paste, so a header must be safe to paste into many files — declarations, inline functions and templates only. A C++20 module is compiled once and imported, which is why it is faster and why the import has to be built first.
faq:
  - question: What does #include do?
    answer: It pastes the named file's text at that point, before compilation. That is why a header needs a guard and why a definition in one breaks the build at link time.
  - question: What belongs in a header?
    answer: Declarations, inline functions, templates, class definitions and constants. Anything that may legally appear in several translation units.
  - question: What is the one definition rule?
    answer: Each function and variable may be defined once across the whole program. Declarations may repeat; definitions may not, unless they are inline or templates.
  - question: Are modules ready to use?
    answer: The compilers support them and the build tools are catching up. A module must be compiled before anything that imports it, which is the part existing build systems find hardest.
  - question: Should I use using namespace std?
    answer: Not at file scope, and never in a header. Inside a short function it is harmless; everywhere else it imports hundreds of names into your code.
---

An `#include` is a **text paste**, performed before compilation.

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << square(5) << '\n';
    std::cout << cube(2) << '\n';
    std::cout << pi << '\n';
}

// === file: maths.h ===
#pragma once

inline constexpr double pi = 3.14159;

int square(int n);

inline int cube(int n) {
    return n * n * n;
}

// === file: maths.cpp ===
#include "maths.h"

int square(int n) {
    return n * n;
}
```

```output
25
8
3.14159
```

Three kinds of thing in one header, and each is there for a reason.

`int square(int n);` is a **declaration**. The definition lives in `maths.cpp`
and the linker joins them.

`cube` is defined in the header and marked `inline`, which tells the linker that
identical copies in several files are expected.

`pi` is `inline constexpr`, which is the C++17 way to put a constant in a header
without every including file getting its own copy.

| In a header | Why |
| --- | --- |
| declarations | the compiler needs them before a call |
| `class` definitions | the compiler needs the size and members |
| templates | the definition must be visible where it is used |
| `inline` functions | the linker is told duplicates are fine |
| `inline constexpr` variables | one shared constant |
| **plain function definitions** | **no — one per including file** |

## Why the guard matters

```cpp main.cpp
#include <iostream>
#include "point.h"
#include "point.h"

int main() {
    Point p{1, 2};
    std::cout << p.x << ',' << p.y << '\n';
}

// === file: point.h ===
#pragma once

struct Point {
    int x = 0;
    int y = 0;
};
```

```output
1,2
```

The header is included twice and the program compiles, because `#pragma once`
makes the second paste a no-op.

Without it, `struct Point` would be defined twice in one file, which is an
error. Real code includes a header twice constantly — not on adjacent lines, but
through two other headers that each include it.

Every header needs a guard. `#pragma once` is not in the standard and is
supported by every compiler in use; the portable form is
`#ifndef POINT_H` / `#define POINT_H` / `#endif`.

## Namespaces

```cpp main.cpp
#include <iostream>
#include <string>

namespace storage {

std::string describe() { return "storage"; }

namespace detail {
int helper() { return 1; }
}

}

namespace network {
std::string describe() { return "network"; }
}

namespace net = network;

int main() {
    std::cout << storage::describe() << '\n';
    std::cout << network::describe() << '\n';
    std::cout << net::describe() << '\n';
    std::cout << storage::detail::helper() << '\n';

    using network::describe;
    std::cout << describe() << '\n';
}
```

```output
storage
network
network
1
network
```

Two functions called `describe` coexist because they are in different
namespaces.

`namespace net = network;` is an alias, useful for a long nested name such as
`std::filesystem`.

`using network::describe;` brings in **one** name, which is the form to prefer.
`using namespace network;` brings in all of them.

:::warning
Never write `using namespace std;` at file scope in a header. Every file that
includes it inherits hundreds of names, and a later `std::count` or `std::size`
starts colliding with something of your own. Inside a function it is fine.
:::

## Forward declarations

```cpp main.cpp
#include <iostream>
#include "window.h"

int main() {
    Window window;
    std::cout << window.describe() << '\n';
}

// === file: window.h ===
#pragma once
#include <string>

class Renderer;

class Window {
public:
    Window();
    ~Window();

    std::string describe() const;

private:
    Renderer* renderer_;
};

// === file: window.cpp ===
#include "window.h"
#include "renderer.h"

Window::Window() : renderer_{new Renderer{}} {}

Window::~Window() { delete renderer_; }

std::string Window::describe() const {
    return "window using " + renderer_->name();
}

// === file: renderer.h ===
#pragma once
#include <string>

class Renderer {
public:
    std::string name() const { return "the software renderer"; }
};
```

```output
window using the software renderer
```

`class Renderer;` declares that the name is a class without saying anything
about it. That is enough for a **pointer or reference** member, and it keeps
`renderer.h` out of `window.h`.

The payoff is build time: every file including `window.h` would otherwise also
compile `renderer.h` and everything that includes. In a large project this is
the difference between a ten-second and a ten-minute build.

You need the full definition only when the compiler must know the size or the
members — a by-value member, a base class, or a call through it.
## C++20 modules

```cpp main.cpp
// flags: -fmodules
// === file: geometry.cpp ===
export module geometry;

export int square(int n) {
    return n * n;
}

int helper() {
    return 99;
}

// === file: app.cpp ===
import geometry;
#include <iostream>

int main() {
    std::cout << square(5) << '\n';
    std::cout << "helper() is not exported and is not visible here\n";
}
```

```output
25
helper() is not exported and is not visible here
```

A module is **compiled**, not pasted. `export module geometry;` declares it,
`export` marks what is visible, and `import geometry;` makes those names
available.

Everything not marked `export` — `helper` here — stays inside the module. There
is no equivalent in the header world, where anything in the file is visible to
everyone who includes it.

| | Header | Module |
| --- | --- | --- |
| Mechanism | text paste, every time | compiled once, then read |
| Needs a guard | yes | no |
| Macros leak in | yes | no |
| Order of inclusion matters | sometimes | no |
| Private names | by convention | enforced by `export` |
| Build tool support | universal | still maturing |

The practical catch is in the last row, and it is visible in this example: the
module interface must be compiled **before** anything that imports it. Pass the
files in the wrong order and GCC says `imports must be built before being
imported`.

That single requirement is why adoption is slow. Headers can be compiled in any
order; modules impose a dependency graph that every build system has had to
learn.

:::note
Use modules for a new project whose build you control. For existing code, the
header rules above are what every library you depend on still uses, and will for
years.
:::

## Why it works

A **translation unit** is one `.cpp` file after every `#include` has been pasted
into it. The compiler sees only that — it has no idea other files exist — and
produces an object file full of defined symbols and unresolved references.

The linker then matches them. That is the whole model, and the one definition
rule falls straight out of it: two object files defining `square(int)` give the
linker two candidates and it refuses.

| Symptom | Stage | Cause |
| --- | --- | --- |
| `redefinition of 'struct Point'` | compile | a header pasted twice |
| `undefined reference to 'square(int)'` | link | declared, never defined |
| `multiple definition of 'square(int)'` | link | defined in a header, included twice |

`inline` is the escape hatch: it tells the linker to expect several identical
definitions and keep one. Templates work the same way automatically, which is why
a template must be defined in the header where it is used.

A module skips the paste entirely. The compiler reads a binary description of
the module's interface, which is why macros cannot leak across it and why it is
faster.

## Common mistakes

**A function definition in a header.** `multiple definition` at link time; mark
it `inline`.

**A missing include guard.** `redefinition` at compile time.

**`using namespace std;` in a header.** Every including file is affected.

**A template defined in a `.cpp` file.** Undefined reference at every call.

**Including a header when a forward declaration would do.** Slow builds.

**Importing a module that has not been compiled yet.** It is a hard error.

## Practice

```cpp main.cpp
#include <iostream>
#include "counter.h"

int main() {
    bump();
    bump();
    std::cout << total() << '\n';
}

// === file: counter.h ===
#pragma once

inline int counter = 0;

void bump();
int total();

// === file: counter.cpp ===
#include "counter.h"

void bump() { ++counter; }
int total() { return counter; }
```

<details><summary>A variable defined in a header, shared by two files.</summary>

```output
2
```

Both files see the same `counter`, because `inline` on a variable means "there is
one of these, however many times this header is pasted".

Without `inline` this is a link error: `main.cpp` and `counter.cpp` would each
define their own `counter`, and the linker would report a multiple definition.

Before C++17 the fix was `extern int counter;` in the header and
`int counter = 0;` in exactly one `.cpp` file — which you will still see
everywhere. `inline` is the modern form and keeps the declaration and the value
on one line.

A shared mutable global is a poor design whichever way it is spelled; the
mechanics are what matters here.

</details>

```cpp main.cpp
#include <iostream>
#include "wrapper.h"

int main() {
    std::cout << doubled(21) << '\n';
    std::cout << doubled(1.5) << '\n';
}

// === file: wrapper.h ===
#pragma once

template <typename T>
T doubled(T value) {
    return value * 2;
}
```

<details><summary>A template defined in the header rather than a .cpp file.</summary>

```output
42
3
```

Correct, and it has to be this way.

A template is not code until someone uses it with a type. The compiler generates
`doubled<int>` at the call site, which means the **definition** must be visible
there — not just a declaration.

Move the body to `wrapper.cpp` and every call fails at link time with an
undefined reference, because no `doubled<int>` was ever generated. That error is
one of the most confusing in C++ precisely because the code looks correctly
declared.

So templates live in headers, and are exempt from the one definition rule for the
same reason `inline` functions are.

</details>

:::keypoints
- `#include` pastes text, so a header needs a guard and must not define plain
  functions.
- Declarations, classes, templates, `inline` functions and `inline constexpr`
  variables belong in headers.
- A forward declaration is enough for a pointer or reference member, and cuts
  build time.
- `using namespace std;` never belongs in a header.
- A module is compiled before it is imported, hides everything not marked
  `export`, and does not leak macros.
:::
