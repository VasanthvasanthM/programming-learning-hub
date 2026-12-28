---
title: "Why C++ compiles slowly"
description: What a translation unit really contains, why one header can cost a hundred thousand lines, and the four changes that cut a build time in half.
kind: concept
track: cpp
slug: why-cpp-compiles-slowly
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Every .cpp file is compiled from scratch, with every header pasted into it, and templates are compiled again for every type they are used with. One include of iostream is tens of thousands of lines before your first line of code.
related:
  - headers-and-modules
  - const-vs-constexpr
  - build-systems
faq:
  - question: Why does including one header cost so much?
    answer: Because include is a text paste, recursively. A single iostream brings in a few hundred kilobytes of declarations, and every file that includes it pays for them.
  - question: Why do templates make it worse?
    answer: Because a template is compiled once per set of type arguments, in every translation unit that uses it. The same vector<int> code is generated many times and discarded by the linker.
  - question: Do modules fix it?
    answer: Largely, yes. A module is compiled once and imported as a binary description, so it is not re-parsed per file. The build tooling is the part still catching up.
  - question: What helps most without changing the language?
    answer: Forward declarations instead of includes, the pimpl idiom for heavy classes, precompiled headers, and a build system that compiles only what changed.
  - question: Is the linker slow too?
    answer: It can be, especially with many template instantiations to deduplicate and debug information to merge. A faster linker such as lld or mold is often the single biggest win.
---

A C++ compiler does not compile your file. It compiles your file **plus every
header pasted into it**, from scratch, once per `.cpp` file.

## What one include actually costs

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "the program is three lines\n";
    std::cout << "the translation unit is not\n";
}
```

```output
the program is three lines
the translation unit is not
```

That file is six lines. After preprocessing, on this toolchain, it is tens of
thousands.

```text
g++ -std=c++20 -E main.cpp | wc -l
```

`-E` stops after preprocessing and prints the result. On this toolchain that
six-line file becomes **44,149 lines**. Adding `<algorithm>`, `<map>`,
`<memory>`, `<string>` and `<vector>` takes it to 74,518.

Run it on your own files — the figure is the clearest explanation of a slow build
there is.

Every one of those lines is parsed, every declaration is built into a syntax
tree, and all of it is thrown away when the file is done — then the next `.cpp`
file does it again.

## Templates compile per type

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

template <typename T>
T doubled(T value) {
    return value + value;
}

int main() {
    std::cout << doubled(21) << '\n';
    std::cout << doubled(1.5) << '\n';
    std::cout << doubled(std::string{"ab"}) << '\n';

    std::vector<int> integers{1};
    std::vector<std::string> strings{"a"};
    std::cout << integers.size() << ' ' << strings.size() << '\n';
}
```

```output
42
3
abab
1 1
```

Three calls to `doubled` generated **three functions**. Two instantiations of
`std::vector` generated two complete classes, with every member function used.

That is the cost model: a template is not code until a type is supplied, and the
work happens at every use, in every translation unit that uses it.

The linker then discards the duplicates. The compiler did the work anyway.

| | Cost |
| --- | --- |
| a header included in 50 files | parsed 50 times |
| `std::vector<int>` used in 50 files | instantiated 50 times |
| a 2000-line class definition in a header | re-parsed per including file |
| a `constexpr` function evaluated at compile time | once per call site |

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
    return "window with " + renderer_->name();
}

// === file: renderer.h ===
#pragma once
#include <string>

class Renderer {
public:
    std::string name() const { return "a renderer"; }
};
```

```output
window with a renderer
```

`window.h` names `Renderer` without including `renderer.h`. Every file that
includes `window.h` is spared `renderer.h` and everything **it** includes.

In a project where fifty files include `window.h`, that is fifty copies of a
dependency tree not parsed. This is the single most effective thing you can do
to a slow build, and it costs one line.

## The four changes that help

| Change | Effect |
| --- | --- |
| forward declare instead of include | removes a subtree per including file |
| move definitions out of headers | the body is compiled once, not per file |
| precompiled headers | parse the stable headers once per build |
| a faster linker (`lld`, `mold`) | often the largest single win |

Two more, in order of effort:

**Unity builds** concatenate several `.cpp` files into one translation unit, so
shared headers are parsed once rather than per file. It is a real speed-up and it
hides missing includes, so it needs a normal build in CI to stay honest.

**Modules** are the real answer. A module is compiled once into a binary
description and imported rather than re-parsed, macros cannot leak across it, and
include order stops mattering.

## What modules change

```cpp main.cpp
// flags: -fmodules
// === file: geometry.cpp ===
export module geometry;

export int square(int n) {
    return n * n;
}

// === file: app.cpp ===
import geometry;
#include <iostream>

int main() {
    std::cout << square(5) << '\n';
    std::cout << "the module was compiled once, not pasted\n";
}
```

```output
25
the module was compiled once, not pasted
```

That example is compiled with `-fmodules` and verified like every other on this
site, so the feature does work today on GCC.

The catch is ordering: a module must be compiled **before** anything that imports
it, which every existing build system has had to learn. That dependency graph is
why adoption has been slow rather than any problem with the feature.

## Why it is this way at all

The model is inherited from C, where a header was a cheap way to share
declarations between separately compiled files in 1972.

Everything that makes C++ fast at run time makes it slow to compile: templates
generate specialised code per type, `constexpr` runs real computation during the
build, and inlining needs definitions visible at every call site.

That is the honest trade. The compiler does work that other languages leave to a
run-time dispatch, and you pay for it once per build instead of once per call.
