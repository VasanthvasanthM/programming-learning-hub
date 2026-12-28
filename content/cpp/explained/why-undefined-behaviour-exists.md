---
title: "Why undefined behaviour exists in C++"
description: What the standard actually says, why it is a licence for the optimiser rather than a bug, and how it differs from unspecified behaviour.
kind: concept
track: cpp
slug: why-undefined-behaviour-exists
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Undefined behaviour is the standard declining to say what happens, which lets the compiler assume it never occurs and optimise accordingly. That assumption is where the speed comes from, and why a program with it can behave differently in a release build.
related:
  - segmentation-fault
  - why-no-garbage-collector
  - stack-vs-heap
faq:
  - question: Why not just define everything?
    answer: Because every definition costs a check. Defining signed overflow or an out-of-range index would mean checking every arithmetic operation and every index, on every platform.
  - question: Is undefined behaviour the same as a crash?
    answer: No. A crash is the best outcome. The standard places no requirement on the program at all, so it may also appear to work, or silently produce a wrong answer.
  - question: What is the difference from unspecified behaviour?
    answer: Unspecified means the implementation picks from a set of valid outcomes, such as the order of function arguments. Undefined means there is no valid outcome.
  - question: Why does it only break with optimisation on?
    answer: Because the optimiser is what acts on the assumption. At -O0 the code often does the naive thing; at -O2 the compiler removes branches it has proved cannot be taken.
  - question: How do I find it?
    answer: Compile with -Wall -Wextra, use .at() while debugging, and run the sanitizers where your platform has them. Most of it is caught by the first of those.
---

Undefined behaviour is not a bug in C++. It is the standard saying: **if this
happens, we place no requirements on the program at all.**

That sounds hostile until you see what it buys.

## The three kinds

```cpp main.cpp
#include <iostream>
#include <limits>

int main() {
    std::cout << "implementation-defined: sizeof(long) is "
              << sizeof(long) << " here\n";

    std::cout << "implementation-defined: char is signed? "
              << std::numeric_limits<char>::is_signed << '\n';

    int a = 1;
    int b = 2;
    std::cout << "unspecified: the order these two are evaluated in\n";
    std::cout << a << b << '\n';

    std::cout << "undefined: signed overflow, a null dereference, a bad index\n";
}
```

```output
implementation-defined: sizeof(long) is 4 here
implementation-defined: char is signed? 1
unspecified: the order these two are evaluated in
12
undefined: signed overflow, a null dereference, a bad index
```

| Kind | Means | Example |
| --- | --- | --- |
| implementation-defined | the implementation picks **and documents** | `sizeof(long)`, whether `char` is signed |
| unspecified | the implementation picks, no documentation | argument evaluation order |
| undefined | no requirements whatsoever | signed overflow, out-of-range index |

The first two are portability problems: the program does something sensible, and
possibly something different elsewhere. The third is a program with no meaning.

## What the assumption buys

```cpp main.cpp
#include <iostream>
#include <limits>

int main() {
    std::cout << std::numeric_limits<int>::max() << '\n';

    unsigned int unsignedValue = std::numeric_limits<unsigned int>::max();
    std::cout << unsignedValue << '\n';
    std::cout << unsignedValue + 1 << '\n';

    std::cout << "signed overflow is undefined; unsigned wraps and is defined\n";
}
```

```output
2147483647
4294967295
0
signed overflow is undefined; unsigned wraps and is defined
```

Unsigned arithmetic wraps, and the standard says so. Signed overflow is
undefined, and that difference is deliberate.

Because signed overflow cannot happen, the compiler may assume `i + 1 > i` is
always true. That one assumption lets it:

- keep a loop counter in a register at a narrower width,
- prove a loop terminates and unroll it,
- turn `i * 2 / 2` into `i`,
- vectorise a loop whose bound is `n + 1`.

Define the overflow and every one of those has to be re-checked at run time.
That is the trade: the language gives the optimiser a set of facts it may rely on
without proving them.

## Why a release build behaves differently

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    for (std::size_t i = 0; i < values.size(); ++i) {
        std::cout << values.at(i) << ' ';
    }
    std::cout << '\n';

    std::cout << "values[3] reads past the end: no check, no error\n";
    std::cout << "at -O0 it usually prints a stray number; at -O2 the compiler\n";
    std::cout << "may assume the index is valid and remove a check you wrote\n";
}
```

```output
1 2 3 
values[3] reads past the end: no check, no error
at -O0 it usually prints a stray number; at -O2 the compiler
may assume the index is valid and remove a check you wrote
```

This is the part that surprises people. The optimiser is not being clever about
your bug — it is reasoning from a premise you broke.

If a pointer is dereferenced on line 10, the compiler may conclude it was not
null, and delete the `if (p == nullptr)` check you wrote on line 12. The check
is redundant **given** that line 10 is valid, and the standard says line 10 is
always valid.

That is why "it works in debug and crashes in release" nearly always means
undefined behaviour rather than a compiler bug.

## The common ones

| Undefined | Instead |
| --- | --- |
| reading past the end of a container | `.at()` while debugging |
| dereferencing a null or dangling pointer | check, or use a reference |
| signed integer overflow | a wider type, or check before the operation |
| reading an uninitialised variable | initialise at the declaration |
| falling off the end of a non-`void` function | `-Wall`, which warns |
| a data race on a shared variable | `std::atomic` or a mutex |
| using an iterator after a `push_back` | index instead |
| `delete` twice, or `delete` after `delete[]` | `unique_ptr`, `vector` |

Every row on the left is something the compiler may assume never happens.

## Finding it

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int classify(int value) {
    if (value > 0) {
        return 1;
    }
    return 0;
}

int main() {
    int initialised = 0;
    std::cout << classify(5) << ' ' << initialised << '\n';
}
```

```output
1 0
```

No warnings, because there is nothing left to warn about: every path returns and
every variable is initialised.

Remove the `return 0;` and `-Wall` reports `control reaches end of non-void
function`. Remove the `= 0` and it reports a possibly uninitialised use.

The tools, in the order they cost you least:

1. `-Wall -Wextra` — free, and catches a surprising share.
2. `.at()` instead of `[]` while debugging — one comparison.
3. `-fsanitize=address,undefined` — a 2 to 20 times slowdown, and names the exact
   line. Not available on MinGW, which ships no sanitizer runtime.
4. A debugger, when the first three have not found it.

## The honest summary

Undefined behaviour is C++ choosing speed, and the ability to write systems code,
over the guarantee that every program has a defined meaning.

It is a real cost, paid by every C++ programmer, and the modern language is
largely an effort to make the safe form the convenient one — containers over raw
arrays, smart pointers over `new`, `at()` over `[]`, references over pointers,
`std::span` over a pointer and a length.

Use those, keep `-Wall -Wextra` on, and most of the territory is simply
unreachable from the code you write.
