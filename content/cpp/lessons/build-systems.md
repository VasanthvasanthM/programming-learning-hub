---
title: C++ build systems and reproducible builds
description: Why C++ has no virtual environment, what CMake actually generates, and the four things that must match before two machines produce the same binary.
kind: lesson
track: cpp
block: G · Real code
order: 43
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: C++ has no venv because there is no interpreter to isolate. Isolation comes from the build directory and the toolchain file — the compiler, the standard version, the flags and the dependency versions are what must match for two builds to agree.
faq:
  - question: What is the C++ equivalent of a virtual environment?
    answer: A build directory plus a pinned toolchain. There is nothing to activate; the isolation is that every artefact of a configuration lives in its own directory.
  - question: What does CMake do?
    answer: It generates the real build files — Makefiles, Ninja files or a Visual Studio project — from one description. It is a build system generator, not a build system.
  - question: Why build out of source?
    answer: So that two configurations can coexist and so that deleting the build directory removes every generated file. An in-source build mixes artefacts with your code.
  - question: What makes a build reproducible?
    answer: The same compiler version, the same standard, the same flags and the same dependency versions. Miss one and two machines can produce different binaries from identical source.
  - question: Do I need CMake for a small program?
    answer: No. One g++ command is fine up to a few files. Reach for CMake when you have several targets, a dependency, or more than one platform.
---

There is nothing to isolate. A C++ program is compiled to machine code and then
run — no interpreter, no global site-packages, no import path.

What takes the place of a virtual environment is the **build directory**:

```text
project/
  CMakeLists.txt
  src/main.cpp
  build-debug/      # one configuration
  build-release/    # another, side by side
```

Each directory holds the generated build files, the object files and the binary
for one configuration. Delete it and nothing of your source is lost; keep two and
they do not interfere.

## One command, while it lasts

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "compiled with one command\n";
}
```

```output
compiled with one command
```

```text
g++ -std=c++20 -Wall -Wextra -o app main.cpp
```

That is a complete build, and for a single file it is the right one. This whole
track is built that way, by a 180-line script.

It stops scaling at about the point where you have several source files, because
you start recompiling all of them for a one-line change — which is what a build
system is for.

## What CMake generates

```text
cmake_minimum_required(VERSION 3.20)
project(my_app LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(my_app src/main.cpp src/maths.cpp)

target_include_directories(my_app PRIVATE include)
target_compile_options(my_app PRIVATE -Wall -Wextra)
```

```text
cmake -S . -B build-debug -DCMAKE_BUILD_TYPE=Debug
cmake --build build-debug
```

CMake does not compile anything. It **generates** Makefiles, Ninja files or a
Visual Studio solution, and those compile your code.

That indirection is the whole point: one `CMakeLists.txt` describes the project,
and each developer's machine generates whatever its own tools understand.

| CMake concept | Means |
| --- | --- |
| `add_executable` | a thing to build |
| `target_link_libraries` | what it needs, and what that brings with it |
| `PRIVATE` | this target only |
| `PUBLIC` | this target and anything linking it |
| `CMAKE_BUILD_TYPE` | which flag set: `Debug`, `Release`, `RelWithDebInfo` |

The word to learn is **target**. Modern CMake attaches everything — includes,
flags, dependencies — to a target rather than setting global variables, so that
a library tells its users what they need instead of each user guessing.

## Debug and release are different programs

```cpp main.cpp
#include <cassert>
#include <iostream>

int main() {
#ifdef NDEBUG
    std::cout << "NDEBUG is defined: asserts are removed\n";
#else
    std::cout << "NDEBUG is not defined: asserts are active\n";
#endif

    assert(1 + 1 == 2);
    std::cout << "the assert above is checked only in a debug build\n";
}
```

```output
NDEBUG is not defined: asserts are active
the assert above is checked only in a debug build
```

A release build defines `NDEBUG`, which removes every `assert`. A debug build
does not.

| | Debug | Release |
| --- | --- | --- |
| Optimisation | `-O0` | `-O2` or `-O3` |
| Debug symbols | `-g` | often stripped |
| `assert` | active | removed |
| Speed | slow | fast |
| Bug behaviour | sometimes different | sometimes different |

That last row is not a joke. Undefined behaviour can appear in one and not the
other — uninitialised memory often happens to be zero at `-O0`, and tail calls
are only optimised at `-O2`. A bug that only shows up in release is almost always
undefined behaviour, not a compiler bug.

## What must match

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "standard: " << __cplusplus << '\n';
    std::cout << "gcc: " << __GNUC__ << '.' << __GNUC_MINOR__ << '\n';

#ifdef __OPTIMIZE__
    std::cout << "optimised: yes\n";
#else
    std::cout << "optimised: no\n";
#endif

    std::cout << "pointer size: " << sizeof(void*) << '\n';
    std::cout << "long size: " << sizeof(long) << '\n';
}
```

```output
standard: 202002
gcc: 16.2
optimised: no
pointer size: 8
long size: 4
```

Five facts about this build, printed by the program itself.

`long` is 4 bytes here and 8 on 64-bit Linux, with the same compiler and the
same source. That is the clearest possible demonstration of why "it builds on my
machine" is not a statement about the code.

Four things must match for two builds to agree:

| | Pinned by |
| --- | --- |
| compiler and version | a toolchain file, a container, or a documented requirement |
| language standard | `CMAKE_CXX_STANDARD`, in the project file |
| flags | `target_compile_options`, in the project file |
| dependency versions | `vcpkg.json` or `conanfile.txt` |

The first is the one projects forget. The other three live in files you commit;
the compiler usually does not, which is why CI images and `devcontainer.json`
exist.
## Why it works

A build system exists to answer one question: **what needs recompiling?**

The compiler turns each `.cpp` into an object file. Change one source file and
only that object file is stale — unless you changed a header, in which case every
file that included it is stale too.

Working that out by hand is impossible at scale, so the compiler is asked to
help. `g++ -MMD` writes a list of every header a source file actually included,
and the build system reads it back:

```text
app.o: src/app.cpp src/app.h include/maths.h
```

That one line is the dependency graph, generated by the compiler during the
compile it already had to do.

| Tool | Is |
| --- | --- |
| `g++` | the compiler |
| `make`, `ninja` | the build system: runs commands when inputs change |
| `cmake`, `meson` | the generator: writes the build system's files |
| `vcpkg`, `conan` | the package manager: provides the dependencies |

Four layers, each replaceable. That is why C++ tooling feels fragmented compared
with `cargo` or `npm`, which are all four at once.

## Common mistakes

**Building in the source directory.** Generated files mix with your code and
`.gitignore` becomes a guessing game.

**Setting flags globally instead of per target.** Every target gets them,
including dependencies you did not write.

**Not pinning the standard.** `CMAKE_CXX_STANDARD 20` without
`CMAKE_CXX_STANDARD_REQUIRED ON` silently falls back.

**Testing only one build type.** A release-only bug is usually undefined
behaviour.

**Hand-maintaining a list of headers.** Use `-MMD` or let CMake do it.

**Assuming `long` is 64-bit.** It is 32-bit on Windows.

## Practice

```cpp main.cpp
#include <cstdint>
#include <iostream>
#include <limits>

int main() {
    std::cout << sizeof(int) << ' ' << sizeof(long) << ' ' << sizeof(long long) << '\n';
    std::cout << sizeof(std::int32_t) << ' ' << sizeof(std::int64_t) << '\n';
    std::cout << std::numeric_limits<int>::max() << '\n';
    std::cout << std::numeric_limits<std::int64_t>::max() << '\n';
}
```

<details><summary>Which of these sizes can you rely on?</summary>

```output
4 4 8
4 8
2147483647
9223372036854775807
```

Only the second line.

`int`, `long` and `long long` have minimum widths and nothing more. On this
build `long` is 4 bytes; on 64-bit Linux it is 8; the standard permits both.

`std::int32_t` and `std::int64_t` from `<cstdint>` are exactly what their names
say, on every platform that has them. Use those whenever the width matters — file
formats, network protocols, bit manipulation, anything you serialise.

For ordinary arithmetic, plain `int` remains the right default. The lesson is not
"always use fixed-width types", it is "know which ones promise a width".

</details>

```cpp main.cpp
#include <iostream>

int main() {
    const char* buildType =
#ifdef NDEBUG
        "release";
#else
        "debug";
#endif

    std::cout << "build: " << buildType << '\n';

#if defined(_WIN32)
    std::cout << "platform: Windows\n";
#elif defined(__linux__)
    std::cout << "platform: Linux\n";
#elif defined(__APPLE__)
    std::cout << "platform: macOS\n";
#endif

    std::cout << "compiler: ";
#if defined(__clang__)
    std::cout << "clang\n";
#elif defined(__GNUC__)
    std::cout << "gcc\n";
#elif defined(_MSC_VER)
    std::cout << "msvc\n";
#endif
}
```

<details><summary>The same source, reporting the build it is in.</summary>

```output
build: debug
platform: Windows
compiler: gcc
```

Three facts the source cannot know and the preprocessor can.

The order of the compiler test matters. Clang defines `__GNUC__` as well, for
compatibility, so testing for GCC first would report `gcc` on a Clang build. Test
for the most specific compiler first — that is why `__clang__` comes before
`__GNUC__`.

Keep this kind of conditional in as few files as possible. A codebase with
`#ifdef _WIN32` scattered through it is one nobody can read; one with a single
`platform.h` is a codebase with a port.

</details>

:::keypoints
- C++ has no virtual environment; isolation is a build directory plus a pinned
  toolchain.
- CMake generates build files — Makefiles, Ninja, Visual Studio — rather than
  compiling.
- Attach flags and includes to a target, not globally.
- Debug and release are genuinely different programs; `NDEBUG` removes every
  `assert`.
- Reproducibility needs the compiler, standard, flags and dependency versions to
  match.
:::
