---
title: How to debug C++
description: Read the first compiler error and not the last, what each Windows crash code means, and the three flags that turn silent memory bugs into messages.
kind: lesson
track: cpp
block: E · Errors, files, debugging
order: 34
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Read the first error, not the last — later ones are usually consequences. For a crash with no message, the exit code names the fault, and compiling with -g plus the sanitizers turns most silent memory bugs into a readable report.
faq:
  - question: Which compiler error should I read first?
    answer: The first one. A single mistake such as a missing semicolon or include produces a cascade, and fixing the first often clears the rest.
  - question: My program printed nothing and exited. What happened?
    answer: Look at the exit status. On Windows 0xC0000005 is an invalid memory access, 0xC000001D an illegal instruction, and 0xC00000FD a stack overflow. Output still in the buffer is lost.
  - question: What do the sanitizers do?
    answer: They instrument the program so that out-of-bounds access, use-after-free and undefined behaviour report a location instead of corrupting memory silently. Use them in debug builds.
  - question: Is printing good enough?
    answer: Often, yes, as long as you flush. For a crash before any output appears, printing to std::cerr is more reliable because it is unbuffered.
  - question: How do I read a template error?
    answer: Find the "required from here" line, which is your code. The pages above it are the library describing what it wanted, and the useful sentence is usually the first error line.
---

Read the **first** error, not the last.

```cpp main.cpp
#include <iostream>

int main() {
    int count = 1
    std::cout << count << '\n';
    std::cout << "more lines below\n";
    return 0;
}
```

```output
main.cpp: In function 'int main()':
main.cpp:5:5: error: expected ',' or ';' before 'std'
    5 |     std::cout << count << '\n';
      |     ^~~
```

One missing semicolon, and the compiler points at the **next** line, because that
is where it noticed. The caret sits under `std` — the token it could not
accept — and the real mistake is the line above.

That is the standard shape of a C++ syntax error: look one line **above** the
reported line.

## A cascade from one mistake

```cpp main.cpp
#include <iostream>

int main() {
    std::vector<int> values{1, 2, 3};
    std::cout << values.size() << '\n';
    std::cout << values[0] << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:4:10: error: 'vector' is not a member of 'std'
    4 |     std::vector<int> values{1, 2, 3};
      |          ^~~~~~
main.cpp:2:1: note: 'std::vector' is defined in header '<vector>'; this is probably fixable by adding '#include <vector>'
    1 | #include <iostream>
  +++ |+#include <vector>
    2 | 
main.cpp:4:17: error: expected primary-expression before 'int'
    4 |     std::vector<int> values{1, 2, 3};
      |                 ^~~
main.cpp:5:18: error: 'values' was not declared in this scope
    5 |     std::cout << values.size() << '\n';
      |                  ^~~~~~
```

GCC names the missing header and shows the line to add. Modern diagnostics are
genuinely helpful and most people never read past the first line.

The habit worth building: fix the first error, recompile, and look again. A
missing include or a mistyped type produces several errors that all disappear at
once.

## Crashes with no message

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "this program exits normally\n";
    return 0;
}
```

```output
this program exits normally
```

A program that dies from undefined behaviour prints nothing at all — not even
the lines it had already written, because they were still in the output buffer.

The exit status is then the only clue, and on Windows it is a fault code:

| Status | Name | Usual cause |
| --- | --- | --- |
| `0xC0000005` | access violation | a null or dangling pointer |
| `0xC000001D` | illegal instruction | falling off the end of a non-`void` function |
| `0xC00000FD` | stack overflow | runaway recursion |
| `0xC0000094` | integer divide by zero | `n / 0` with integers |
| `0xC0000374` | heap corruption | writing past the end of an allocation |
| `3` | `abort` was called | a failed `assert` or an uncaught exception |

On Linux the equivalents are signals: `SIGSEGV` for the first,
`SIGILL`, `SIGFPE` and `SIGABRT` for the others.

:::tip
Write diagnostic output to `std::cerr` rather than `std::cout`. It is unbuffered,
so it appears even if the next line crashes the program.
:::

## Print what you actually have

```cpp main.cpp
#include <iostream>
#include <vector>

int sumOf(const std::vector<int>& values, int from, int to) {
    std::cout << "sumOf from=" << from << " to=" << to
              << " size=" << values.size() << '\n';

    int total = 0;
    for (int i = from; i < to; ++i) {
        total += values.at(i);
    }
    return total;
}

int main() {
    std::vector<int> values{1, 2, 3};

    try {
        std::cout << sumOf(values, 0, 3) << '\n';
        std::cout << sumOf(values, 1, 5) << '\n';
    } catch (const std::exception& e) {
        std::cout << "stopped: " << e.what() << '\n';
    }
}
```

```output
sumOf from=0 to=3 size=3
6
sumOf from=1 to=5 size=3
stopped: vector::_M_range_check: __n (which is 3) >= this->size() (which is 3)
```

Two things did the work here.

The trace line printed the **inputs**, which is almost always where the bug is.
`to=5` against `size=3` is visible immediately, and no debugger was needed.

In your own code send that line to `std::cerr` instead, so it survives a crash.
This page uses `std::cout` for it only because the two streams are captured
separately here, and their relative order would not be the program's.

And `at()` rather than `[]` turned the overrun into an exception naming the index
and the size. While you are hunting a bug, use the checked accessors
everywhere — the cost is irrelevant next to the time saved.
## Make the compiler find it instead

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    int count = 5;
    unsigned int size = 3;

    if (count > size) {
        std::cout << "count is bigger\n";
    }

    int unused = 7;
    std::cout << count << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:8:15: warning: comparison of integer expressions of different signedness: 'int' and 'unsigned int' [-Wsign-compare]
    8 |     if (count > size) {
      |         ~~~~~~^~~~~~
main.cpp:12:9: warning: unused variable 'unused' [-Wunused-variable]
   12 |     int unused = 7;
      |         ^~~~~~
count is bigger
5
```

`-Wall -Wextra` costs nothing and finds a surprising amount. The signed and
unsigned comparison above is the one that bites hardest — compare a negative
`int` with a `size()` and the `int` is converted to a huge unsigned value.

The flags worth having on every build:

| Flag | Finds |
| --- | --- |
| `-Wall -Wextra` | the common mistakes |
| `-Wshadow` | an inner name hiding an outer one |
| `-Wconversion` | narrowing that loses data |
| `-g` | debug information, so a debugger names your lines |
| `-fsanitize=address,undefined` | memory and undefined-behaviour bugs at run time |

:::warning
The sanitizers need a runtime library that MinGW-w64 does not ship. On this
toolchain both flags fail at link time:

```
ld.exe: cannot find -lasan: No such file or directory
collect2.exe: error: ld returned 1 exit status
```

They work with GCC or Clang on Linux and macOS, with Clang on Windows, and MSVC
has its own `/fsanitize=address`. If you develop on Windows with MinGW and want
them, build the same code once under WSL — it is worth the trouble for a
memory bug you cannot locate.
:::

## static_assert, for compile-time checks

```cpp main.cpp
#include <iostream>
#include <type_traits>

template <typename T>
T twice(T value) {
    static_assert(std::is_arithmetic_v<T>, "twice() needs a number");
    return value * 2;
}

int main() {
    std::cout << twice(21) << '\n';
    std::cout << twice(1.5) << '\n';
    std::cout << sizeof(int) << ' ' << sizeof(long) << ' ' << sizeof(long long) << '\n';
}
```

```output
42
3
4 4 8
```

A `static_assert` is checked when the code compiles and costs nothing at run
time. Its message is what the user of a template sees instead of forty lines of
library errors.

Note the last line, and that it is machine-specific. On this compiler — GCC on
64-bit Windows — `long` is **4 bytes**, the same as `int`, while on 64-bit Linux
it is 8. Code that assumes `long` is 64-bit is wrong on Windows; use
`std::int64_t` when the width matters.
## Reading a template error

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

struct Point {
    int x;
    int y;
};

int main() {
    std::vector<Point> points{{3, 1}, {1, 2}};
    std::sort(points.begin(), points.end());
    std::cout << points[0].x << '\n';
}
```

<details><summary>Sorting a vector of a struct with no comparison operator.</summary>

```text
In file included from .../bits/stl_algo.h:61,
                 from .../algorithm:61,
                 from main.cpp:1:
.../bits/predefined_ops.h:45:23: error: no match for 'operator<' (operand types are 'Point' and 'Point')
   45 |         { return *__it1 < *__it2; }
      |                  ~~~~~~~^~~~~~~~
...
main.cpp:13:14:   required from here
   13 |     std::sort(points.begin(), points.end());
      |               ^
```

That is roughly eighty lines in full, and two of them matter.

The **first** `error:` line says what is actually wrong: there is no
`operator<` for `Point`. Everything above it is the chain of headers that led
there.

The `required from here` line is **your** code — the call that instantiated the
template. Search a template error for that phrase and you have found the line to
fix.

The fix is to give `Point` an ordering, or to pass a comparator:
`std::sort(points.begin(), points.end(), [](const Point& a, const Point& b) {
return a.x < b.x; })`.

This block is shown as plain text rather than captured output, because the real
message contains the absolute paths of the standard library headers on the
machine that compiled it.

</details>

## Why it works

A compiler parses in one pass. When it meets something it cannot make sense of,
it has already consumed the tokens before it, which is why the reported position
is where the parser **gave up** rather than where you made the mistake. After an
error it resynchronises by guessing, and the guesses produce the cascade.

A crash is different. There is no C++ machinery involved at all: the processor
raised a fault, the operating system killed the process, and the exit status is
the fault code. Nothing in the program ran afterwards, which is why buffered
output is lost and why no destructor ran.

| Problem found by | When | Costs |
| --- | --- | --- |
| the compiler | compile time | nothing |
| `static_assert` | compile time | nothing |
| `assert` | run time, debug builds | a comparison |
| `at()` and `.value()` | run time, always | a comparison |
| sanitizers | run time, debug builds | 2 to 20 times slower |
| a debugger | when you ask | your attention |

Work down that table in order. Most bugs are caught by the first two rows for
free, and reaching for a debugger first is the slowest way to find a bug the
compiler would have named.

## Common mistakes

**Reading the last error first.** Fix the first and recompile.

**Looking at the reported line only.** A missing semicolon is reported on the
line after it.

**Debugging a crash with `std::cout`.** It is buffered; use `std::cerr`.

**Using `[]` while hunting a bug.** `at()` tells you the index and the size.

**Reading a template error from the top.** Find `required from here`.

**Building without `-Wall`.** It would have told you.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    for (int i = 0; i < values.size(); ++i) {
        std::cout << values[i] << ' ';
    }
    std::cout << '\n';

    int index = -1;
    std::cout << "index < values.size() is " << (index < values.size()) << '\n';
}
```

<details><summary>A loop that works, and a comparison that does not.</summary>

```output
1 2 3 
index < values.size() is 0
```

The loop is fine and the last line is the bug, printing 0 where any reader
expects 1.

`values.size()` is `std::size_t`, which is unsigned. Comparing it with a signed
`int` converts the `int` to unsigned, and −1 becomes 18446744073709551615 — the
largest 64-bit value, which is not less than 3.

That is why a guard like `if (index < container.size())` silently passes a
negative index straight through to `operator[]`.

`-Wall -Wextra` warns about exactly this comparison. Either use
`std::size_t` for the index, cast the size with
`static_cast<int>(values.size())`, or use a range-based for and avoid the index
altogether.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    try {
        std::cout << values.at(1) << '\n';
        std::cout << values.at(3) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "out_of_range: " << e.what() << '\n';
    }

    std::cout << "values[3] would read past the end and print something\n";
}
```

<details><summary>The same overrun, through at() and through [].</summary>

```output
2
out_of_range: vector::_M_range_check: __n (which is 3) >= this->size() (which is 3)
values[3] would read past the end and print something
```

`at()` named the index and the size, which is everything you need.

`values[3]` would have read the memory just past the buffer. In a small program
that usually prints 0 or a stray number and carries on, which is the worst
possible outcome: the bug is now somewhere else, later, in data you cannot trace
back.

That is why the page does not print it. While you are debugging, make the
program fail loudly and as early as possible — `at()`, `-Wall`, assertions, and
the sanitizers where you can run them.

</details>

:::keypoints
- Fix the first error and recompile; a missing semicolon is reported on the next
  line.
- A silent exit is a fault code — `0xC0000005` for bad memory, `0xC00000FD` for
  stack overflow.
- `std::cerr` is unbuffered, so it survives a crash that loses `std::cout`.
- In a template error, `required from here` points at your line.
- Comparing a signed index with `size()` converts it to a huge unsigned value.
:::
