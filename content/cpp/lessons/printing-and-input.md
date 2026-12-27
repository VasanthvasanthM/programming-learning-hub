---
title: C++ printing and reading input
description: How cout and cin work, why mixing >> and getline loses a line, and the check every program reading input needs but almost none have.
kind: lesson
track: cpp
block: A · Getting started
order: 5
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: cout sends values out with << and cin reads them in with >>. The arrows point the way data travels. Always check that a read succeeded, because a failed cin leaves the variable untouched and every later read silently does nothing.
faq:
  - question: Why does my program skip the name prompt?
    answer: Because a previous >> left the newline in the buffer and getline read that empty remainder. Call std::getline after cin >> only once you have discarded the rest of the line.
  - question: How do I check that a read worked?
    answer: Test the stream — if (std::cin >> value). A failed read sets the fail flag, leaves the variable alone, and makes every later read do nothing until you clear it.
  - question: What is the difference between cin >> and getline?
    answer: The >> operator stops at whitespace, so it reads one word. getline reads to the end of the line, spaces included.
  - question: Should I use endl?
    answer: Rarely. It writes a newline and flushes, and the flush is what costs. Use a newline character and let the stream flush when it needs to.
  - question: Why does printf still appear in C++ code?
    answer: It is inherited from C and is shorter for formatted numbers. C++20 adds std::format, which is type-safe and the better choice where it is available.
---

`std::cout` sends values out. `std::cin` reads them in. The arrows point the way
the data travels.

```cpp main.cpp
#include <iostream>

int main() {
    int count = 3;
    double price = 19.99;

    std::cout << "count: " << count << ", price: " << price << '\n';
    std::cout << "no separator is added" << "between" << "these" << '\n';
    std::cout << 1 << 2 << 3 << '\n';
}
```

```output
count: 3, price: 19.99
no separator is addedbetweenthese
123
```

`<<` adds nothing between items and nothing at the end. Every space and newline
is one you wrote.

:::syntax
```cpp
std::cout << value << '\n';        // out
std::cin >> value;                 // in, one word
std::getline(std::cin, line);      // in, one whole line
```
:::

## Formatting numbers

```cpp main.cpp
#include <iomanip>
#include <iostream>

int main() {
    double price = 1234.5678;

    std::cout << price << '\n';
    std::cout << std::fixed << std::setprecision(2) << price << '\n';
    std::cout << std::setw(12) << price << '|' << '\n';
    std::cout << std::left << std::setw(12) << price << '|' << '\n';

    std::cout << std::defaultfloat << std::setprecision(6);
    std::cout << std::boolalpha << true << ' ' << false << '\n';
    std::cout << std::hex << 255 << ' ' << std::dec << 255 << '\n';
}
```

```output
1234.57
1234.57
     1234.57|
1234.57     |
true false
ff 255
```

Two things worth noticing.

The first line printed `1234.57` rather than `1234.5678`, because the default
precision is **six significant digits** — not six decimal places. The value was
rounded for display before any formatting was asked for.

And these manipulators are **sticky**: `std::fixed`, `std::setprecision` and
`std::hex` stay in effect until changed, which is why the example resets them.
`std::setw` is the exception — it applies to the next item only.

`std::boolalpha` is how you get `true` instead of `1`.

## std::format, where available

```cpp main.cpp
#include <format>
#include <iostream>

int main() {
    std::cout << std::format("{} is {} years old\n", "ana", 30);
    std::cout << std::format("{:.2f}\n", 1234.5678);
    std::cout << std::format("{:>10}|\n", "right");
    std::cout << std::format("{:<10}|\n", "left");
    std::cout << std::format("{:08.3f}\n", 3.14159);
}
```

```output
ana is 30 years old
1234.57
     right|
left      |
0003.142
```

`std::format` arrived in C++20 and is the modern answer: the format string says
what the output looks like, and the types are checked at compile time.

It is not sticky, which removes a whole class of bug. Where your compiler
supports it, prefer it to a chain of manipulators.

## Reading input

The examples on this site run with no keyboard attached, so input has to be
supplied in the program itself. `std::istringstream` behaves exactly like
`std::cin` and makes the examples reproducible.

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"ana 30 london"};

    std::string name;
    int age = 0;
    std::string city;

    input >> name >> age >> city;

    std::cout << name << ' ' << age << ' ' << city << '\n';
}
```

```output
ana 30 london
```

`>>` stops at whitespace, so it reads one word at a time. Three reads, three
values, and the spaces between them are consumed and discarded.

Replace `input` with `std::cin` and the same code reads from the keyboard.

## Checking that the read worked

This is the part almost every beginner program is missing.

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"ana thirty"};

    std::string name;
    int age = 0;

    input >> name;
    std::cout << "name read: " << name << '\n';

    if (input >> age) {
        std::cout << "age read: " << age << '\n';
    } else {
        std::cout << "age could not be read, and age is still " << age << '\n';
        std::cout << "fail flag set: " << input.fail() << '\n';
    }

    std::string trailing;
    input >> trailing;
    std::cout << "a later read gives: [" << trailing << "]\n";
}
```

```output
name read: ana
age could not be read, and age is still 0
fail flag set: 1
a later read gives: []
```

Three things happened there, and the third is the dangerous one.

The read failed, so `age` was **left alone** — it kept the 0 it was initialised
with. Had it been uninitialised, it would still hold rubbish.

The stream set its fail flag. And once that flag is set, **every later read does
nothing at all** until it is cleared. That is why a program with one bad input
often produces a page of empty or default values rather than one error.

```cpp main.cpp
#include <iostream>
#include <limits>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"thirty 30"};
    int age = 0;

    if (!(input >> age)) {
        input.clear();
        input.ignore(std::numeric_limits<std::streamsize>::max(), ' ');
        std::cout << "cleared the error and skipped the bad word\n";
    }

    if (input >> age) {
        std::cout << "second attempt read " << age << '\n';
    }
}
```

```output
cleared the error and skipped the bad word
second attempt read 30
```

`clear()` resets the flags and `ignore(...)` discards the offending input. Both
are needed: clearing alone leaves the bad characters in place and the next read
fails on them again.

## getline, and the newline it leaves behind

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"30\nana smith\n"};

    int age = 0;
    std::string fullName;

    input >> age;
    std::getline(input, fullName);

    std::cout << "age: " << age << '\n';
    std::cout << "name: [" << fullName << "]\n";
}
```

```output
age: 30
name: []
```

The name is empty, and the program never read the line it was meant to.

`input >> age` read `30` and **stopped at the newline**, leaving it in the
buffer. `std::getline` then read from there to the end of the line — which was
nothing at all.

This is the single most asked C++ input question. The fix is to discard the rest
of the line first:

```cpp main.cpp
#include <iostream>
#include <limits>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"30\nana smith\n"};

    int age = 0;
    std::string fullName;

    input >> age;
    input.ignore(std::numeric_limits<std::streamsize>::max(), '\n');
    std::getline(input, fullName);

    std::cout << "age: " << age << '\n';
    std::cout << "name: [" << fullName << "]\n";
}
```

```output
age: 30
name: [ana smith]
```

`ignore(max, '\n')` throws away everything up to and including the next newline.

Note also that `getline` read `ana smith` **with the space** — that is the
difference from `>>`, which would have stopped at the space and read only `ana`.

## Reading until the end

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"12\n7\n19\nnot-a-number\n5\n"};

    int value = 0;
    int total = 0;
    int count = 0;

    while (input >> value) {
        total += value;
        ++count;
    }

    std::cout << "read " << count << " numbers, total " << total << '\n';
    std::cout << "stopped because of a bad value: " << input.fail() << '\n';
    std::cout << "reached the end of input: " << input.eof() << '\n';
}
```

```output
read 3 numbers, total 38
stopped because of a bad value: 1
reached the end of input: 0
```

`while (input >> value)` is the idiomatic loop: the stream converts to `false`
when a read fails.

The last two lines separate the two reasons it can stop. Here `fail()` is true
and `eof()` is false — the loop stopped at `not-a-number`, not at the end, and the
`5` after it was never read.

A program that only prints the total would silently report 38 for a file whose
real total is 43.

## Why it works

`std::cout` and `std::cin` are objects, not keywords, and `<<` and `>>` are
ordinary operators overloaded for them. That is why `<<` works for every type the
library knows and for your own types once you overload it.

Both are **buffered**. Output accumulates and is written in blocks, which is why
a program that crashes can lose its last lines, and why `std::endl` — which
flushes — is sometimes recommended and usually unnecessary.

`std::cin` holds a sequence of characters, and each read consumes from the front
and leaves the rest. Nothing is skipped on your behalf except the whitespace that
`>>` steps over before a value. That single fact explains the newline problem
above: `>>` steps over leading whitespace and stops at trailing whitespace,
leaving it for whatever reads next.

The four stream flags are worth knowing by name:

| Flag | Means |
| --- | --- |
| `good()` | ready to read |
| `fail()` | the last read did not produce a value |
| `eof()` | the end of input was reached |
| `bad()` | something is seriously wrong with the stream |

## Common mistakes

**Not checking the read.** A failed `>>` leaves the variable alone and poisons
every later read.

**`getline` straight after `>>`.** It reads the empty remainder of the line.
Call `ignore` first.

**Assuming `>>` reads a whole line.** It reads one word.

**Using `std::endl` in a loop.** It flushes every time.

**Expecting `setprecision` to mean decimal places.** Without `std::fixed` it
means significant digits.

**Forgetting that manipulators are sticky.** `std::hex` stays until you set
`std::dec`.

## Practice

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"ana bo cy"};
    std::string word;

    input >> word;
    std::cout << "[" << word << "]\n";

    std::getline(input, word);
    std::cout << "[" << word << "]\n";
}
```

<details><summary>A word, then getline on the same line. What does getline return?</summary>

```output
[ana]
[ bo cy]
```

The second result keeps a **leading space**.

`>>` read `ana` and stopped at the space, leaving it in the buffer. `getline`
then read from that space to the end of the line, space included.

This is the same trap as the newline version and a little subtler, because the
line is not empty — just wrong by one character. A `strip` after `getline`, or an
`ignore` before it, deals with both.

</details>

```cpp main.cpp
#include <iostream>
#include <sstream>

int main() {
    std::istringstream input{"5 x 7"};
    int a = 0;
    int b = 0;
    int c = 0;

    input >> a >> b >> c;

    std::cout << a << ' ' << b << ' ' << c << '\n';
    std::cout << "fail: " << input.fail() << '\n';
}
```

<details><summary>Three reads chained, with a bad value in the middle.</summary>

```output
5 0 0
fail: 1
```

`a` is 5. Both `b` and `c` are **0** — the values they were initialised with.

The read of `b` failed on `x`, which set the fail flag, and the read of `c` then
did nothing because the stream was already in a failed state. Chaining the three
reads means one bad value silently zeroes the rest.

Had the variables been uninitialised, `b` and `c` would hold rubbish and the
program would have no way to tell. That is the real reason to initialise, and the
real reason to check each read.

</details>

:::keypoints
- `<<` adds no spaces and no newline; `>>` reads one word and stops at
  whitespace.
- Always test the read: `if (input >> value)`.
- A failed read leaves the variable untouched and makes every later read do
  nothing until `clear()`.
- `getline` after `>>` reads the empty remainder — `ignore` the rest of the line
  first.
- Manipulators are sticky; `std::format` is not, and is the better choice in
  C++20.
:::
