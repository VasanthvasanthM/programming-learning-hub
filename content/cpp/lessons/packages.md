---
title: C++ libraries and package managers
description: Why C++ has no npm, the four ways people actually get a library, and the three flags that turn a downloaded library into a working build.
kind: lesson
track: cpp
block: G · Real code
order: 42
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: C++ has no standard package manager. You get libraries from your system, from vcpkg or Conan, by vendoring the source, or as a single header — and you tell the compiler about them with -I, -L and -l.
faq:
  - question: Why is there no official C++ package manager?
    answer: Because the standard describes a language, not a toolchain, and every platform already had its own way of installing libraries. vcpkg and Conan are the two that work across all of them.
  - question: What do -I, -L and -l do?
    answer: -I adds a directory to search for headers, -L a directory to search for libraries, and -l names a library to link. The name drops the lib prefix and the extension.
  - question: Why do people ship single-header libraries?
    answer: Because copying one file into a project needs no build system changes at all. It is the lowest-friction way to distribute C++ code and the reason so many libraries are one .hpp.
  - question: Why did my program compile and then fail to start?
    answer: Usually a DLL or shared object found at run time that is not the one it was built against. Static linking removes the problem entirely.
  - question: Do I need a library for this at all?
    answer: Check the standard library first. Filesystem, regular expressions, random numbers, time and threads are all in it now, and were the reason for half the third-party dependencies of ten years ago.
---

C++ has no standard package manager. There are four ways people get a library.

| Way | Looks like | Good for |
| --- | --- | --- |
| system packages | `apt install libfmt-dev` | Linux, one version for the machine |
| vcpkg or Conan | `vcpkg install fmt` | a per-project set of versions |
| vendoring | copy the source into your repo | exact control, no network |
| single header | copy one `.hpp` file | the smallest possible friction |

None is wrong. Which you use is decided by your platform and your build system,
not by the language.

## Check the standard library first

```cpp main.cpp
#include <chrono>
#include <iostream>
#include <random>
#include <regex>
#include <string>

int main() {
    std::regex pattern{R"(\d{4}-\d{2}-\d{2})"};
    std::cout << std::regex_match("2026-12-28", pattern) << '\n';
    std::cout << std::regex_match("not a date", pattern) << '\n';

    std::mt19937 engine{42};
    std::cout << engine() << '\n';
    std::cout << engine() << '\n';

    using namespace std::chrono;
    auto duration = hours{2} + minutes{30};
    std::cout << duration_cast<minutes>(duration).count() << " minutes\n";
}
```

```output
1
0
1608637542
3421126067
150 minutes
```

Regular expressions, random numbers and durations, with no library to install.

`std::mt19937{42}` is reproducible: the standard specifies the generator exactly,
so those two numbers are the same on every conforming implementation. The
*distributions* are not specified, so `uniform_int_distribution` may give
different values on a different library.

A great many third-party dependencies from ten years ago are now in the standard
library:

| Was a library | Now |
| --- | --- |
| Boost.Filesystem | `<filesystem>` |
| Boost.Regex | `<regex>` |
| Boost.Thread | `<thread>` |
| Boost.Chrono | `<chrono>` |
| Boost.Optional | `<optional>` |
| Boost.Variant | `<variant>` |
| fmt | `<format>` |

## The single header

```cpp main.cpp
// === file: tiny_json.hpp ===
#pragma once
#include <string>

namespace tiny {

inline std::string quote(const std::string& text) {
    return "\"" + text + "\"";
}

inline std::string field(const std::string& key, const std::string& value) {
    return quote(key) + ":" + quote(value);
}

}

// === file: app.cpp ===
#include <iostream>
#include "tiny_json.hpp"

int main() {
    std::cout << "{" << tiny::field("name", "ana") << "}" << '\n';
    std::cout << tiny::quote("plain") << '\n';
}
```

```output
{"name":"ana"}
"plain"
```

Copy the file in, include it, done. No build system change, no linker flag, no
version to resolve.

That is why so much of the C++ ecosystem ships this way. The cost is compile
time — the whole library is recompiled in every file that includes it — and the
reason every function in one is `inline`.

## Telling the compiler where things are

A library you did not write needs three things at the command line.

```text
g++ -std=c++20 main.cpp -I third_party/fmt/include -L third_party/fmt/lib -lfmt -o app
```

| Flag | Means |
| --- | --- |
| `-I <dir>` | also look here for `#include` files |
| `-L <dir>` | also look here for libraries to link |
| `-l<name>` | link `libname.a` or `libname.so` / `name.lib` |

The naming catches everyone once: `-lfmt` links a file called `libfmt.a`. The
`lib` prefix and the extension are added for you, and are not part of the name
you pass.

Order matters on Linux: `-l` flags go **after** the source files that use them,
because the linker resolves symbols in the order it sees them.

## Static and dynamic

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "this program links the standard library statically\n";
    std::cout << __cplusplus << '\n';
}
```

```output
this program links the standard library statically
202002
```

Every example on this track is compiled with `-static`, and that is not an
accident.

A dynamically linked program looks up its libraries when it **starts**, by name,
along a search path. If something else on that path has the same name and a
different version, your program loads the wrong one.

:::warning
That failure is specific and nasty. While writing this track, every compiled
example built fine and then died immediately with exit status `0xC0000139`,
which means "entry point not found". The cause was a `libwinpthread-1.dll`
belonging to a completely unrelated program, sitting earlier on `PATH` than the
compiler's own, and missing an export that GCC 16's standard library needs.

Nothing in the program was wrong. `-static` fixed it by building those libraries
into the executable, so there is nothing to look up at startup.
:::

| | Static (`-static`) | Dynamic (the default) |
| --- | --- | --- |
| Executable size | larger | smaller |
| Needs libraries at run time | no | yes |
| Picks up a security fix in a library | on rebuild | on restart |
| Can load the wrong version | no | **yes** |
| Typical for | a tool you hand someone | a system package |

`__cplusplus` is worth remembering: `202002` is C++20, `201703` is C++17. Print
it when a feature you expect is missing — the standard you think you are
compiling against is often not the one in the build file.
## What a package manager adds

```text
# vcpkg, in manifest mode: vcpkg.json sits next to your CMakeLists.txt
{
  "name": "my-app",
  "version": "0.1.0",
  "dependencies": [ "fmt", "nlohmann-json" ]
}
```

```text
# Conan, in conanfile.txt
[requires]
fmt/10.2.1
nlohmann_json/3.11.3

[generators]
CMakeDeps
CMakeToolchain
```

Both do the same four jobs: resolve versions, download the source, **build it
with your compiler and your flags**, and generate the files your build system
needs to find it.

The third job is the one that matters and the reason you cannot simply download
a binary. A C++ library built with a different compiler, a different standard
library or a different standard version may fail to link — or link and then
crash, which is worse.

:::note
That is the ABI problem, and it has no equivalent in Python or JavaScript. A
`.whl` runs anywhere the interpreter runs; a `.lib` is tied to the toolchain that
produced it. It is why `vcpkg install` compiles rather than downloads, and why it
takes minutes rather than seconds.
:::

## Why it works

A build is two steps, and a library can join at either.

Compiling needs **headers** — the declarations — so `-I` is about finding text to
paste. Linking needs **object code**, so `-L` and `-l` are about finding compiled
functions.

That split explains the shape of everything above:

| The library is | You need |
| --- | --- |
| header-only | `-I` only; nothing to link |
| a static library (`.a`, `.lib`) | `-I` to compile, `-L -l` to link, nothing at run time |
| a shared library (`.so`, `.dll`) | `-I`, `-L -l`, **and** the file present at run time |

A header-only library is not magic — it is a library that chose to be all
declarations and `inline` definitions, so the linking step has nothing left to
do.

## Common mistakes

**`-lfmt` when the file is `fmt.a`.** The `lib` prefix is expected.

**`-l` before the source files.** On Linux the linker will not find the
symbols.

**Mixing a library built with another compiler.** Link errors, or a crash.

**Installing a library you do not need.** Check `<filesystem>`, `<regex>`,
`<chrono>`, `<random>` and `<format>` first.

**Shipping a dynamically linked binary without its libraries.** It will not
start on another machine.

**Assuming `-std=c++20` is set.** Print `__cplusplus` and check.

## Practice

```cpp main.cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>

int main() {
    namespace fs = std::filesystem;

    fs::create_directories("project/src");
    {
        std::ofstream out{"project/src/main.cpp"};
        out << "int main() {}\n";
    }

    std::cout << fs::exists("project/src/main.cpp") << '\n';
    std::cout << fs::path{"project/src/main.cpp"}.extension().string() << '\n';
    std::cout << fs::path{"project/src/main.cpp"}.filename().string() << '\n';
    std::cout << (fs::path{"project"} / "src" / "main.cpp").generic_string() << '\n';
}
```

<details><summary>Paths and directories, with nothing installed.</summary>

```output
1
.cpp
main.cpp
project/src/main.cpp
```

All of that was Boost.Filesystem until C++17.

The `/` operator on `fs::path` joins path segments with the right separator for
the platform, which is why you should never glue paths together with `+` and a
hard-coded `\` or `/`.

`generic_string()` prints forward slashes on every platform, which is what makes
this example's output the same on Windows and Linux. Plain `string()` would print
backslashes on Windows — the correct separator there, and a difference that
breaks a byte-for-byte comparison like the one checking this page.

</details>

```cpp main.cpp
#include <iostream>
#include <version>

int main() {
    std::cout << __cplusplus << '\n';

#ifdef __cpp_lib_filesystem
    std::cout << "filesystem: " << __cpp_lib_filesystem << '\n';
#endif

#ifdef __cpp_lib_format
    std::cout << "format: " << __cpp_lib_format << '\n';
#else
    std::cout << "format: not available\n";
#endif

#ifdef __cpp_lib_ranges
    std::cout << "ranges: " << __cpp_lib_ranges << '\n';
#endif
}
```

<details><summary>Asking the library what it actually supports.</summary>

```output
202002
filesystem: 201703
format: 202304
ranges: 202110
```

Including `<version>` and testing a `__cpp_lib_` macro is how you ask whether a
feature is present, rather than discovering it from a compile error.

Each value is the year and month the feature was adopted, so a number at least
as large as the one in the documentation means the feature is there.

This is worth knowing because "C++20 support" is never a single switch. Compilers
land features one at a time, and a library can be newer or older than the
compiler it ships with — `format` here is a C++20 feature reporting 202304,
which is a later revision of it than C++20 shipped with.

</details>

:::keypoints
- C++ has no standard package manager; system packages, vcpkg, Conan, vendoring
  and single headers all coexist.
- `-I` finds headers at compile time; `-L` and `-l` find compiled code at link
  time.
- `-l<name>` expects `lib<name>.a`, and on Linux must come after the sources.
- A library must be built with your toolchain — that is the ABI problem, and why
  package managers compile.
- Check `<filesystem>`, `<regex>`, `<chrono>` and `<format>` before adding a
  dependency.
:::
