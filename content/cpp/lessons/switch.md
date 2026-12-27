---
title: C++ switch statements
description: Why a forgotten break runs the next case too, what you can and cannot switch on, and the one place C++ makes you add braces inside a case.
kind: lesson
track: cpp
block: B · Control flow
order: 14
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A switch jumps to the matching label and keeps running through the labels below it until a break stops it. C++ has no arrow form and no switch expression, so the break is yours to remember — and the compiler can warn when you forget.
faq:
  - question: What can I switch on?
    answer: Integral types, char, and enums. Not std::string, not double — use if/else or a map for those.
  - question: Is fall-through ever deliberate?
    answer: Yes, for grouping labels that share a body. Mark an intentional fall-through with [[fallthrough]]; so the reader and the compiler both know.
  - question: Why do I need braces around a case body?
    answer: Because all the labels share one scope, so declaring a variable with an initialiser in one case crosses into the others. Braces give the declaration its own scope.
  - question: Does C++ have a switch expression?
    answer: No. Java 14 added one; C++ has not. The nearest equivalents are a function with early returns, or a lookup table.
  - question: How do I catch a missing enum case?
    answer: Compile with -Wswitch, which is part of -Wall, and leave out the default. The compiler then warns about any enum value with no label.
---

A `switch` compares a value against labels. Once one matches, execution carries
on **through the labels below it**.

```cpp main.cpp
#include <iostream>

int main() {
    int day = 2;

    switch (day) {
        case 1:
            std::cout << "Monday\n";
        case 2:
            std::cout << "Tuesday\n";
        case 3:
            std::cout << "Wednesday\n";
        default:
            std::cout << "something else\n";
    }
}
```

```output
Tuesday
Wednesday
something else
```

One value matched and three lines printed. `case 2:` is an entry point, not a
container.

`break` is what stops it:

```cpp main.cpp
#include <iostream>

int main() {
    int day = 2;

    switch (day) {
        case 1:
            std::cout << "Monday\n";
            break;
        case 2:
            std::cout << "Tuesday\n";
            break;
        case 3:
            std::cout << "Wednesday\n";
            break;
        default:
            std::cout << "something else\n";
    }
}
```

```output
Tuesday
```

C++ has no arrow form. Unlike Java 14 and later, there is no version of this
where the mistake is impossible — so the compiler's warning is the safety net.

## Letting the compiler find it

```cpp main.cpp
// flags: -Wall -Wextra -Wimplicit-fallthrough
#include <iostream>

int main() {
    int day = 2;

    switch (day) {
        case 1:
            std::cout << "Monday\n";
        case 2:
            std::cout << "Tuesday\n";
            break;
        default:
            std::cout << "other\n";
    }
}
```

```output
main.cpp: In function 'int main()':
main.cpp:9:26: warning: this statement may fall through [-Wimplicit-fallthrough=]
    9 |             std::cout << "Monday\n";
      |                          ^~~~~~~~~~
main.cpp:10:9: note: here
   10 |         case 2:
      |         ^~~~
Tuesday
```

`-Wimplicit-fallthrough` is part of `-Wextra` and names both the statement that
falls through and the label it falls into.

When the fall-through is deliberate, say so:

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    for (int day : {6, 7, 3}) {
        switch (day) {
            case 6:
                std::cout << "Saturday: ";
                [[fallthrough]];
            case 7:
                std::cout << "weekend\n";
                break;
            default:
                std::cout << "working day\n";
        }
    }
}
```

```output
Saturday: weekend
weekend
working day
```

`[[fallthrough]];` is a C++17 attribute. It silences the warning and tells the
next reader that the fall-through is intended.

Grouping labels with no statements between them needs no attribute and no
warning — `case 6: case 7:` on consecutive lines is the ordinary way to share a
body.

## What you can switch on

```cpp main.cpp
#include <iostream>
#include <string>

enum class Status { New, Paid, Shipped };

int main() {
    Status status = Status::Paid;

    switch (status) {
        case Status::New:
            std::cout << "waiting\n";
            break;
        case Status::Paid:
            std::cout << "ready to pack\n";
            break;
        case Status::Shipped:
            std::cout << "gone\n";
            break;
    }

    char grade = 'B';
    switch (grade) {
        case 'A':
        case 'B':
            std::cout << "pass\n";
            break;
        default:
            std::cout << "fail\n";
    }
}
```

```output
ready to pack
pass
```

Integers, `char` and enums. **Not** `std::string`, and not `double`.

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string command = "start";

    switch (command) {
        case "start":
            std::cout << "starting\n";
            break;
    }
}
```

```output
main.cpp: In function 'int main()':
main.cpp:7:13: error: switch quantity not an integer
    7 |     switch (command) {
      |             ^~~~~~~
```

This is a real difference from Java, which has switched on strings since Java 7.
In C++ the alternatives are an `if/else` chain or a `std::map` from string to a
function or an enum.

## The missing-enum warning

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

enum class Status { New, Paid, Shipped };

int millilitres(Status status) {
    switch (status) {
        case Status::New:
            return 0;
        case Status::Paid:
            return 250;
    }
    return -1;
}

int main() {
    std::cout << millilitres(Status::Paid) << '\n';
}
```

```output
main.cpp: In function 'int millilitres(Status)':
main.cpp:7:12: warning: enumeration value 'Shipped' not handled in switch [-Wswitch]
    7 |     switch (status) {
      |            ^
250
```

`-Wswitch` is part of `-Wall`, and it named the constant you forgot.

That warning only appears when there is **no `default`**. Adding one silences it
for ever and buys a wrong answer the next time someone extends the enum — which
is the same trade-off as in Java, with a warning instead of an error.

## Why braces inside a case

```cpp main.cpp
#include <iostream>

int main() {
    int option = 2;

    switch (option) {
        case 1:
            int value = 10;
            std::cout << value << '\n';
            break;
        case 2:
            std::cout << "two\n";
            break;
    }
}
```

```output
main.cpp: In function 'int main()':
main.cpp:11:14: error: jump to case label
   11 |         case 2:
      |              ^
main.cpp:8:17: note:   crosses initialization of 'int value'
    8 |             int value = 10;
      |                 ^~~~~
```

All the labels share **one scope**, so `value` is in scope at `case 2:` — and
jumping there would skip its initialisation.

The compiler refuses, and the message says exactly that: *crosses initialization
of 'int value'*.

Braces give the declaration a scope of its own:

```cpp main.cpp
#include <iostream>

int main() {
    int option = 1;

    switch (option) {
        case 1: {
            int value = 10;
            std::cout << value << '\n';
            break;
        }
        case 2:
            std::cout << "two\n";
            break;
    }
}
```

```output
10
```

## switch with an initialiser

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> levels{{"warn", 2}};

    switch (auto found = levels.find("warn"); found != levels.end() ? found->second : 0) {
        case 2:
            std::cout << "warning level\n";
            break;
        default:
            std::cout << "unknown\n";
    }
}
```

```output
warning level
```

`switch (init; condition)` is the C++17 form, the same as the one on `if`. The
variable stays inside the switch.

## Why it works

A `switch` compiles to a jump: either a table of addresses indexed by the value,
or a chain of comparisons when the labels are sparse. The labels mark positions,
and nothing marks an ending.

That is why the value must be integral — a jump table needs an index — and why
`std::string` cannot work: comparing strings is a function call, not an index.

It also explains the shared scope. The whole switch body is **one block** with
labels inside it, not a series of separate blocks, so a declaration in one case is
visible in the rest.

The alternatives C++ offers in place of Java's switch expression:

| Want | Use |
| --- | --- |
| A value from a choice | a function with early `return`s |
| A string key | `if/else`, or a `std::map` |
| Exhaustiveness checked | `-Wswitch` and no `default` |
| A value per enum | an array indexed by the enum |

## Common mistakes

**A forgotten `break`.** The next case runs too. Compile with `-Wextra`.

**`default` on an enum switch.** It silences `-Wswitch` for ever.

**Switching on a `std::string`.** Not possible; use `if/else` or a map.

**Declaring a variable in a case without braces.** `jump to case label`.

**`break` inside a switch inside a loop.** It ends the switch.

**A switch with two cases.** An `if` is shorter.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    int level = 1;

    switch (level) {
        case 1:
            std::cout << "one\n";
        case 2:
            std::cout << "two\n";
            break;
        case 3:
            std::cout << "three\n";
    }
}
```

<details><summary>Only case 2 has a break. What prints?</summary>

```output
one
two
```

Execution entered at `case 1:`, printed `one`, fell into `case 2:`, printed
`two`, and met the `break` belonging to case 2.

`three` never printed, so the switch did stop — just one line later than
intended. That is why fall-through bugs survive testing: the output is not
obviously broken, only too long.

</details>

```cpp main.cpp
#include <iostream>

enum class Colour { Red, Green, Blue };

const char* name(Colour colour) {
    switch (colour) {
        case Colour::Red: return "red";
        case Colour::Green: return "green";
        case Colour::Blue: return "blue";
    }
    return "unknown";
}

int main() {
    std::cout << name(Colour::Green) << '\n';
    std::cout << name(static_cast<Colour>(99)) << '\n';
}
```

<details><summary>What happens when the value is not one of the three?</summary>

```output
green
unknown
```

The `return "unknown"` after the switch caught it.

That line is doing real work, even though every enum constant has a case. A
scoped enum can legally hold **any value of its underlying type** — the cast
here produced 99 — so a switch over the three named constants is not actually
exhaustive at run time.

Without that final `return`, control would fall off the end of a non-void
function, which is undefined behaviour. GCC also warns: *control reaches end of
non-void function*.

So the pattern is: no `default` inside the switch, so `-Wswitch` still checks the
named constants, and a `return` after it for values that are not among them.

</details>

:::keypoints
- A matching `case` is an entry point; execution falls through until a `break`.
- C++ has no arrow form and no switch expression — `-Wextra` warns about
  fall-through.
- You can switch on integers, `char` and enums, never on `std::string`.
- All labels share one scope, so a declaration in a case needs braces.
- Leave out `default` on an enum switch so `-Wswitch` checks it, and `return`
  after the switch for out-of-range values.
:::
