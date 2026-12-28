---
title: "C++: 0xC0000139 entry point not found"
description: The crash that happens before main runs, why a DLL belonging to another program caused it, and the one flag that makes the whole class of problem disappear.
kind: error
track: cpp
slug: dll-entry-point-not-found
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Your program loaded a shared library of the right name and the wrong version, and an export it needs is missing. Nothing in your code is wrong. Link statically, or fix the order of PATH.
related:
  - undefined-reference
  - segmentation-fault
  - packages
faq:
  - question: Why does it crash before any of my code runs?
    answer: Because the loader resolves imports before main. A missing export is found at load time, so the process dies with nothing printed.
  - question: Which DLL is it?
    answer: The message rarely says. On Windows the usual culprits are libstdc++-6.dll, libgcc_s_seh-1.dll and libwinpthread-1.dll from a different compiler installation.
  - question: Why does the same binary work on another machine?
    answer: Because that machine has a different PATH. The program finds whichever copy comes first, and the first one is not necessarily the one it was built against.
  - question: What does -static do?
    answer: It copies the library code into your executable, so there is nothing to look up at startup. The file is larger and the failure cannot happen.
  - question: Is this the same as "undefined reference"?
    answer: No. That is the linker failing at build time. This is the loader failing at run time, with the build having succeeded.
---

```text
[exit status 0xC0000139]
```

`0xC0000139` is `STATUS_ENTRYPOINT_NOT_FOUND`. The program was built, started to
load, and the loader could not find a function one of its DLLs promised.

Your code never ran. There is nothing to debug inside it.

## What actually happened here

This is not a hypothetical. Every compiled example on this track failed this way
before the runner was fixed.

The build was clean. Each program then died immediately, printing nothing, with
status `0xC0000139`.

The cause was a `libwinpthread-1.dll` belonging to a PostgreSQL installation,
sitting **earlier on `PATH`** than the compiler's own copy. GCC 16's
`libstdc++-6.dll` needs an export that the older DLL does not have, so the
loader gave up.

| What was wrong | Nothing in the program |
| --- | --- |
| The compiler | correct |
| The linker | correct |
| The source | correct |
| `PATH` | had an unrelated program's DLL first |

An unrelated application, installed months earlier, broke every C++ build on the
machine.

## The fix used here · link statically

```cpp main.cpp
#include <iostream>
#include <string>
#include <thread>

int main() {
    std::string text = "statically linked";

    std::jthread worker{[&text] {
        text += " and threaded";
    }};
    worker.join();

    std::cout << text << '\n';
    std::cout << "no libstdc++, libgcc or libwinpthread is loaded at run time\n";
}
```

```output
statically linked and threaded
no libstdc++, libgcc or libwinpthread is loaded at run time
```

That program uses the threading library, the string library and the iostreams,
and loads none of them from disk.

```text
g++ -std=c++20 -static -o app main.cpp
```

`-static` copies the library code into the executable. The loader has nothing to
resolve, so a stray DLL cannot be picked up — and the binary runs on a machine
with no compiler installed.

The cost is size. For a tool you hand to someone, that is a good trade; for a
system package that must pick up security fixes, it is not.

## The other fixes

**Put the compiler's `bin` directory first on `PATH`.** It works, and it breaks
again the next time an installer prepends itself.

**Copy the DLLs next to the executable.** Windows looks in the executable's own
directory before `PATH`, so this is reliable for shipping. Keep them in step with
the compiler.

**Use the static runtime flags selectively** — `-static-libstdc++
-static-libgcc` — when you want the standard library baked in but the rest
dynamic.

| Approach | Survives a new installer | Needs the DLLs shipped |
| --- | --- | --- |
| `-static` | yes | no |
| DLLs beside the executable | yes | yes |
| `PATH` ordering | **no** | yes |

## Finding the culprit

The status alone does not name the DLL. Three ways to find it:

1. **`where libwinpthread-1.dll`** in a terminal lists every copy on `PATH`, in
   the order the loader will try them. If the first is not your compiler's, that
   is the problem.
2. **Dependencies** or the older Dependency Walker shows which imports cannot be
   resolved.
3. **`dumpbin /dependents app.exe`**, or `objdump -p app.exe | grep DLL`, lists
   what the executable asks for.

Comparing the first list against the second is usually enough.

## Related statuses

| Status | Means |
| --- | --- |
| `0xC0000139` | an export is missing from a DLL that was found |
| `0xC0000135` | a DLL was not found at all |
| `0xC000007B` | a 32-bit and 64-bit mismatch |
| `0xC0000005` | access violation, once the program is running |

The first three all happen **before** `main`. If your program prints nothing at
all, check which of them it is before looking at your code.

## How to fix it, in 20 seconds

1. Add `-static` and rebuild. If the program now runs, it was a DLL.
2. Run `where <dll-name>` for `libstdc++-6.dll`, `libgcc_s_seh-1.dll` and
   `libwinpthread-1.dll`.
3. If the first hit is not your compiler's directory, that is the one being
   loaded.
4. Either keep `-static`, or copy the correct DLLs next to the executable.
5. Do not start debugging your code. It never ran.
