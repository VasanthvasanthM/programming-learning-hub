---
title: What C++ is and where it runs
description: Why C++ compiles to machine code rather than to bytecode, what that buys and costs, and the four stages between your source file and a program.
kind: lesson
track: cpp
block: A · Getting started
order: 1
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-26
answer: C++ compiles straight to machine code for one kind of processor and operating system. There is no runtime between your code and the hardware, which is why it is fast, and why a mistake can crash rather than throw.
faq:
  - question: Is C++ just C with classes?
    answer: It began that way in 1985 and has not been that for over a decade. Modern C++ has vectors, strings, smart pointers and range-based loops, and code written in the C style still compiles, which is why so much teaching material is out of date.
  - question: Why is there no "write once, run anywhere"?
    answer: Because the compiler produces instructions for one processor family and one operating system. The same source compiles everywhere; the compiled file does not move.
  - question: What is undefined behaviour?
    answer: Code the standard gives no meaning to, such as reading past the end of an array. The compiler may do anything at all, including producing a program that appears to work.
  - question: Which standard should I use?
    answer: C++17 is the safe default for most projects and C++20 adds a great deal. This track uses C++20, and says so where a feature is newer than C++17.
  - question: Do I need to manage memory by hand?
    answer: Not in modern C++. Containers and smart pointers release what they own, so a well-written program has no delete in it at all.
---

C++ compiles straight to **machine code** for one kind of processor and one
operating system. There is nothing between your program and the hardware at run
time.

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "compiled to machine code, not bytecode\n";
    std::cout << "sizeof(int) is " << sizeof(int) << " bytes\n";
    std::cout << "sizeof(void*) is " << sizeof(void*) << " bytes\n";
    return 0;
}
```

```output
compiled to machine code, not bytecode
sizeof(int) is 4 bytes
sizeof(void*) is 8 bytes
```

That last line is already a difference from Java: the size of a pointer depends
on the machine, and `sizeof` tells you about **this** build rather than about the
language.

## The four stages

A `.cpp` file becomes a program in four steps, and knowing their names makes the
error messages legible.

| Stage | What it does | Where errors say |
| --- | --- | --- |
| Preprocessor | expands `#include` and `#define` | `No such file or directory` |
| Compiler | turns code into object code | `error:` with a line number |
| Assembler | object code into machine code | rarely visible |
| Linker | joins object files and libraries | `undefined reference to` |

The two that matter to a beginner are the compiler and the linker, because they
produce completely different errors. A compile error names a line in your file. A
**linker** error names a symbol and no line at all, because by then the line
numbers are gone.

```bash
g++ -std=c++20 -o app main.cpp     # all four stages
g++ -std=c++20 -c main.cpp         # stop after the compiler, produce main.o
g++ -std=c++20 -E main.cpp         # stop after the preprocessor
./app                              # run it
```

## What the speed costs

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    std::cout << values.at(1) << '\n';
    std::cout << values[1] << '\n';

    try {
        std::cout << values.at(7) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "at() checked: " << e.what() << '\n';
    }

    std::cout << "[] does not check, and reading past the end is undefined\n";
}
```

```output
2
2
at() checked: vector::_M_range_check: __n (which is 7) >= this->size() (which is 3)
[] does not check, and reading past the end is undefined
```

Two ways to read the same element. `at()` checks the index and throws; `[]` does
not check at all.

That choice is the whole language in miniature. Java checks every array access
and C++ lets you decide, because the check costs a comparison and C++ will not
charge you for something you did not ask for.

:::warning
`values[7]` on a three-element vector is **undefined behaviour**. It may print
rubbish, crash, or appear to work — and because it may appear to work, it
survives testing. There is no output block for it on this page, because there is
no correct output to print.
:::

## Where C++ is used

| Domain | Why C++ |
| --- | --- |
| Games and engines | predictable performance, no pauses for garbage collection |
| Browsers and operating systems | direct hardware access, decades of existing code |
| Finance and trading | latency measured in microseconds |
| Embedded devices | runs with no operating system at all |
| Databases and compilers | control over memory layout |
| Scientific computing | numerical libraries and hardware acceleration |

The common thread is control: C++ is chosen when you need to decide where memory
lives and when work happens, and accept the responsibility that comes with it.

## Why it works

There is no virtual machine and no interpreter. `g++` reads your source and emits
instructions for one processor family — the same source compiled on a different
machine gives a different binary.

Three consequences follow, and they explain most of what surprises people coming
from Java or Python.

**There is no runtime checking you did not ask for.** No index checks on `[]`, no
null checks, no garbage collector. A program that misuses memory does not throw;
it carries on with wrong data or stops with a signal from the operating system.

**Objects live where you put them.** A local object is on the stack and is
destroyed when the function returns, with no collector involved. That is what
makes C++ performance predictable, and it is the mechanism behind RAII — the
pattern that makes files and locks release themselves.

**The standard leaves room on purpose.** The size of `int`, the order of
evaluation in some expressions, what happens when you read past an array — all of
these are deliberately unspecified so that an implementation can be fast on its
own hardware.

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string text = "modern C++";
    std::cout << text << " has " << text.size() << " characters\n";

    {
        std::string inner = "destroyed at the closing brace";
        std::cout << inner << '\n';
    }

    std::cout << "the inner string is already gone, with no collector\n";
}
```

```output
modern C++ has 10 characters
destroyed at the closing brace
the inner string is already gone, with no collector
```

`inner` released its memory at the closing brace. Not when a collector noticed,
not at the end of the program — exactly there, every time.

## Common mistakes

**Learning C++ as C with classes.** `new`, `delete` and `char*` are in most older
tutorials and in almost no modern code.

**Expecting an error for a bad index.** `[]` does not check. Use `.at()` while
learning.

**Assuming `int` is 32 bits everywhere.** It usually is; the standard only
promises at least 16.

**Expecting portability of the compiled file.** The source is portable, the
binary is not.

**Treating undefined behaviour as "it works on my machine".** It means the
compiler may assume it never happens, and optimise accordingly.

**Compiling without warnings on.** `-Wall -Wextra` catches a great deal that is
otherwise silent.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << sizeof(char) << ' '
              << sizeof(short) << ' '
              << sizeof(int) << ' '
              << sizeof(long) << ' '
              << sizeof(long long) << ' '
              << sizeof(double) << '\n';
}
```

<details><summary>Which of these sizes does the standard actually guarantee?</summary>

```output
1 2 4 4 8 8
```

Only the first. `sizeof(char)` is 1 **by definition** — it is the unit everything
else is measured in.

The rest are minimums with an ordering: `short` at least 16 bits, `int` at least
16, `long` at least 32, `long long` at least 64, and each no smaller than the one
before.

The `long` here is 8 bytes because this is 64-bit Linux-style sizing from a
MinGW build. On Microsoft's own compiler a `long` is **4** bytes, which is why
portable code uses `int64_t` from `<cstdint>` when the width matters.

</details>

```cpp main.cpp
#include <iostream>

int counter() {
    static int calls = 0;
    ++calls;
    return calls;
}

int main() {
    std::cout << counter() << counter() << counter() << '\n';
}
```

<details><summary>Three calls in one expression. Is the output predictable?</summary>

```output
123
```

The three values are 1, 2 and 3 — but the **order** the calls are made in is not
something to rely on.

Before C++17 the order of evaluation of `<<` operands was unspecified, so the
same line could legally print `321`. C++17 fixed the order for `<<`
specifically, which is why this is now predictable.

The general lesson stands: an expression that calls the same state-changing
function more than once is asking a question about evaluation order, and the
answer varies by operator and by standard version. Use separate statements.

</details>

:::keypoints
- C++ compiles to machine code for one processor and system; the source is
  portable, the binary is not.
- Four stages: preprocessor, compiler, assembler, linker — and compile errors
  look nothing like linker errors.
- Nothing is checked unless you ask: `[]` does not check an index, `.at()` does.
- Objects are destroyed at a known point, which is what makes RAII possible.
- Undefined behaviour means the compiler may assume it never happens.
:::
