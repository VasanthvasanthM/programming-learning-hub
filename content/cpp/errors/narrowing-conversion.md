---
title: "C++: narrowing conversion ... inside { }"
description: Why braces reject a conversion that parentheses accept, which narrowings are errors and which are only warnings, and what the rule is protecting.
kind: error
track: cpp
slug: narrowing-conversion
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Braced initialisation refuses conversions that can lose information. Use the right type, or make the loss explicit with static_cast — and note that a double to int narrowing is an error while an int to char one may be only a warning.
related:
  - invalid-conversion
  - type-conversion
  - no-matching-function
faq:
  - question: Why do braces reject what parentheses accept?
    answer: Because braced initialisation was designed to forbid narrowing. Parentheses keep the old C conversion rules, which silently truncate.
  - question: Is narrowing always an error?
    answer: From a constant whose value does not fit, yes. From a variable, GCC reports a warning for some cases and an error for others, so compile with -Werror if you want it enforced.
  - question: Which conversions count as narrowing?
    answer: Floating point to integer, a wider integer to a narrower one, a signed type to an unsigned one, and floating point to a smaller floating point type.
  - question: Is a constant that does fit allowed?
    answer: Yes. char c{65} is fine because 65 fits in a char. char c{300} is not. The rule looks at the value when it can.
  - question: Should I prefer braces then?
    answer: Yes for exactly this reason, with one exception — a braced list is preferred by vector's initializer_list constructor, so vector<int> v{3, 0} is two elements and v(3, 0) is three zeroes.
---

```cpp main.cpp
#include <iostream>

int main() {
    int fromBraces{3.9};
    std::cout << fromBraces << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:4:20: error: narrowing conversion of '3.8999999999999999e+0' from 'double' to 'int' [-Wnarrowing]
    4 |     int fromBraces{3.9};
      |                    ^~~
```

`3.9` cannot become an `int` without losing the fraction, so braced
initialisation refuses.

Note the value in the message: `3.8999999999999999e+0`. The compiler prints what
`3.9` actually is in binary, which is a useful reminder on its own.

## Parentheses do not refuse

```cpp main.cpp
#include <iostream>

int main() {
    int fromParens(3.9);
    int fromAssignment = 3.9;
    int fromCast{static_cast<int>(3.9)};

    std::cout << fromParens << '\n';
    std::cout << fromAssignment << '\n';
    std::cout << fromCast << '\n';
}
```

```output
3
3
3
```

All three give 3, and only the third says so in the code.

That is the whole argument for braces: `int x{3.9}` is an error, `int x = 3.9` is
a silent truncation. Writing the cast makes the loss deliberate and visible to
the next reader.

| Written | Result |
| --- | --- |
| `int x{3.9}` | **error** |
| `int x(3.9)` | 3, silently |
| `int x = 3.9` | 3, silently |
| `int x{static_cast<int>(3.9)}` | 3, deliberately |

## What counts as narrowing

```cpp main.cpp
#include <iostream>

int main() {
    char fits{65};
    std::cout << fits << ' ' << static_cast<int>(fits) << '\n';

    unsigned int positive{7};
    std::cout << positive << '\n';

    double fromInt{42};
    std::cout << fromInt << '\n';

    long long wide{2147483648LL};
    std::cout << wide << '\n';

    std::cout << "char c{300}, unsigned u{-1} and int i{3.9} are all errors\n";
}
```

```output
A 65
7
42
2147483648
char c{300}, unsigned u{-1} and int i{3.9} are all errors
```

The allowed cases all preserve the value: 65 fits in a `char`, 7 fits in an
`unsigned int`, and `int` to `double` loses nothing at this magnitude.

The refused cases are the ones that lose information:

| Conversion | In braces |
| --- | --- |
| `double` to `int` | error |
| `int` to `char` when the value does not fit | error |
| a negative value to an unsigned type | error |
| `double` to `float` | error |
| `int` to `double` | allowed |
| `char` to `int` | allowed |
| a constant that fits in the target | allowed |

## From a variable, not a constant

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    int large = 300;
    char narrowed{static_cast<char>(large)};

    std::cout << static_cast<int>(narrowed) << '\n';
    std::cout << "char c{large} without the cast is rejected\n";
}
```

```output
44
char c{large} without the cast is rejected
```

300 does not fit in a `char`, and the cast gives 44 — the low byte of 300.

When the source is a **constant** the compiler can see the value and decide. When
it is a variable it cannot, so the rule applies to the types: `int` to `char` is
narrowing regardless of what the variable happens to hold.

## The one place braces behave differently

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> braced{3, 0};
    std::vector<int> parens(3, 0);

    std::cout << braced.size() << ": ";
    for (int value : braced) std::cout << value << ' ';
    std::cout << '\n';

    std::cout << parens.size() << ": ";
    for (int value : parens) std::cout << value << ' ';
    std::cout << '\n';
}
```

```output
2: 3 0 
3: 0 0 0 
```

Two elements against three. This is the exception to "prefer braces".

A braced list prefers an `initializer_list` constructor when one exists, so
`{3, 0}` is the two values 3 and 0. The parenthesised form reaches the
"three copies of 0" constructor.

For containers, be deliberate about which you mean. Everywhere else, braces and
their narrowing check are the better default.

## How to fix it, in 20 seconds

1. Read the two types. The target cannot hold every value of the source.
2. Is the target type simply wrong? Use `double` instead of `int`, or
   `std::size_t` instead of `int`.
3. Do you want the truncation? Write `static_cast<int>(...)` so it is visible.
4. Is the value a constant that does fit? Check it — `char c{300}` fails,
   `char c{65}` does not.
5. Initialising a container? `{}` and `()` mean different things there.
