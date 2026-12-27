---
title: C++ conversions and casts
description: Which conversions happen on their own, what each of the four named casts is for, and why a C-style cast hides which one you actually asked for.
kind: lesson
track: cpp
block: A · Getting started
order: 8
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Widening conversions happen silently and narrowing ones lose information. Use static_cast for ordinary conversions, and avoid the C-style cast, which silently picks whichever of the four named casts makes the line compile.
faq:
  - question: Why avoid the C-style cast?
    answer: Because (int)x chooses between static_cast, const_cast and reinterpret_cast on your behalf, and the dangerous ones look exactly like the harmless ones. The named casts say which you meant and are searchable.
  - question: What is static_cast for?
    answer: Ordinary conversions the compiler can check — number to number, a pointer up or down a known hierarchy, void* back to its real type.
  - question: When do I need dynamic_cast?
    answer: To convert a base pointer to a derived one when you are not certain of the type. It checks at run time and gives nullptr for a pointer, or throws for a reference.
  - question: What does the compiler warn about?
    answer: With -Wall -Wextra it warns about comparisons between signed and unsigned, and with -Wconversion about narrowing conversions that may lose data. The second is off by default and worth turning on.
  - question: How do I convert a string to a number?
    answer: std::stoi and std::stod, which throw on bad input, or std::from_chars, which reports failure without throwing and is faster.
---

Some conversions happen on their own. Others lose information and still happen
on their own, which is the problem.

```cpp main.cpp
#include <iostream>

int main() {
    int whole = 7;
    double widened = whole;
    long bigger = whole;

    std::cout << widened << ' ' << bigger << '\n';

    double price = 19.99;
    int narrowed = price;
    std::cout << narrowed << '\n';

    std::cout << 300 << ' ' << static_cast<char>(300) << '\n';
    std::cout << static_cast<int>(static_cast<char>(300)) << '\n';
}
```

```output
7 7
19
300 ,
44
```

Widening is silent and safe. Narrowing is silent and is not.

`int narrowed = price` discarded the fraction without a word. And
`static_cast<char>(300)` kept only the low bits, giving 44 — the comma printed on
the line above.

## The four named casts

| Cast | Use |
| --- | --- |
| `static_cast<T>` | ordinary, checkable conversions |
| `dynamic_cast<T>` | down a class hierarchy, checked at run time |
| `const_cast<T>` | add or remove `const` |
| `reinterpret_cast<T>` | reinterpret the bits; almost always wrong |

```cpp main.cpp
#include <iostream>

int main() {
    double price = 19.99;
    std::cout << static_cast<int>(price) << '\n';

    char letter = 'A';
    std::cout << static_cast<int>(letter) << '\n';

    const int fixed = 5;
    const int* pointer = &fixed;
    int* writable = const_cast<int*>(pointer);
    std::cout << *writable << '\n';

    std::cout << "casting away const to WRITE is undefined behaviour\n";
}
```

```output
19
65
5
casting away const to WRITE is undefined behaviour
```

`const_cast` removed the `const` and reading through the result is fine. Writing
through it, when the original really is `const`, is undefined behaviour — so this
page reads only.

The honest use of `const_cast` is narrow: calling an older library whose function
takes a non-const pointer but does not actually modify it.

## Why the C-style cast is worse

```cpp main.cpp
#include <iostream>

int main() {
    double price = 19.99;
    const int fixed = 5;

    int a = (int) price;
    int* b = (int*) &fixed;
    long c = (long) &price;

    std::cout << a << ' ' << *b << '\n';
    std::cout << "the third line reinterpreted a pointer as a number\n";
    std::cout << (c != 0) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:9:14: error: cast from 'double*' to 'long int' loses precision [-fpermissive]
    9 |     long c = (long) &price;
      |              ^~~~~~~~~~~~~
```

The program does not even build, and the error is only about the **third** line.

All three lines look identical in the source and are three different operations:

| Line | What the C cast actually did |
| --- | --- |
| `(int) price` | a `static_cast` |
| `(int*) &fixed` | a `const_cast` |
| `(long) &price` | a `reinterpret_cast` |

The third is the most dangerous of the four, and nothing in the syntax says so.
Here it failed only by luck: `long` is 4 bytes on this build and a pointer is 8,
so the value could not fit and GCC refused. On 64-bit Linux, where `long` is 8
bytes, the identical line compiles silently.

That is the whole argument for the named casts. `reinterpret_cast` is nineteen
characters a reviewer can search for; `(long)` is six characters that look like
rounding.

## Numbers and text

```cpp main.cpp
#include <charconv>
#include <iostream>
#include <string>

int main() {
    std::cout << std::stoi("42") + 1 << '\n';
    std::cout << std::stod("19.99") << '\n';
    std::cout << std::to_string(42) + "1" << '\n';

    try {
        std::stoi("thirty");
    } catch (const std::invalid_argument& e) {
        std::cout << "stoi threw invalid_argument\n";
    }

    std::cout << std::stoi("42abc") << '\n';

    int value = 0;
    std::string text = "not a number";
    auto result = std::from_chars(text.data(), text.data() + text.size(), value);
    std::cout << "from_chars failed without throwing: "
              << (result.ec != std::errc{}) << '\n';
}
```

```output
43
19.99
421
stoi threw invalid_argument
42
from_chars failed without throwing: 1
```

Two things to take from that.

`std::stoi("42abc")` returns **42**. It parses as far as it can and stops, with
no complaint — so it will happily accept input that is only partly a number.

`std::from_chars` reports failure in its return value rather than by throwing,
and it is faster. It is the right choice in a loop over a large file.

`std::to_string(42) + "1"` is `"421"`, because the left operand is a string and
`+` joins rather than adds.

## Narrowing, and how to be told about it

```cpp main.cpp
// flags: -Wall -Wextra -Wconversion
#include <iostream>

int main() {
    double price = 19.99;
    int truncated = price;

    int large = 300;
    char small = large;

    std::cout << truncated << ' ' << static_cast<int>(small) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:6:21: warning: conversion from 'double' to 'int' may change value [-Wfloat-conversion]
    6 |     int truncated = price;
      |                     ^~~~~
main.cpp:9:18: warning: conversion from 'int' to 'char' may change value [-Wconversion]
    9 |     char small = large;
      |                  ^~~~~
19 44
```

`-Wconversion` is off even under `-Wall -Wextra`, and it is the one that catches
silent data loss.

It is noisy on existing code, which is why it is not on by default. On new code it
is worth the noise — every warning it produces is a place where a value may be
quietly changing.

Braced initialisation gets you some of this for free:

```cpp main.cpp
#include <iostream>

int main() {
    double price = 19.99;
    int narrowed{price};

    std::cout << narrowed << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:5:18: warning: narrowing conversion of 'price' from 'double' to 'int' [-Wnarrowing]
    5 |     int narrowed{price};
      |                  ^~~~~
19
```

Braces report it with no flags needed — and note that GCC calls this a
**warning**, not an error.

The standard says a narrowing conversion in a braced initialiser makes the
program ill-formed. GCC downgrades it to a warning for compatibility, and
`-pedantic-errors` restores the standard behaviour. Clang and MSVC report it as
an error by default.

There is one case where GCC does make it an error: a narrowing conversion from a
**literal** whose value genuinely does not fit, such as `int x{19.99}` written
directly. A conversion from a variable is the warning above, because the compiler
cannot see the value.

Either way, `int x{...}` tells you about the narrowing and `int x = ...` does
not, which is the reason to prefer it in new code.

## Why it works

The compiler applies a sequence of **standard conversions** when a value does not
match where it is going: integral promotion, integral conversion, floating-point
conversion, pointer conversion, and a few more.

Most are allowed implicitly, because requiring a cast for `int` to `double` would
make ordinary arithmetic unreadable. The language draws the line at conversions
that cannot lose information — and then, for historical compatibility with C,
allows several that can.

That compromise is the whole topic. Modern C++ claws it back in two places: braced
initialisation refuses narrowing, and `-Wconversion` reports it.

The named casts exist because the C cast is ambiguous **by construction**. Given
`(T) expr`, the compiler tries `const_cast`, then `static_cast`, then
`static_cast` followed by `const_cast`, then `reinterpret_cast`, then
`reinterpret_cast` followed by `const_cast` — and uses the first that works. The
syntax cannot tell you which it picked.

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::cout << std::boolalpha;

    std::cout << (1 == 1.0) << '\n';
    std::cout << ('A' == 65) << '\n';
    std::cout << (0.1 + 0.2 == 0.3) << '\n';

    std::string text = "abc";
    std::cout << (text == "abc") << '\n';
}
```

```output
true
true
false
true
```

The first two are conversions doing their job: the `int` is promoted to `double`
and the `char` to `int`, and both comparisons are then between the same type.

The third is the floating-point rounding from lesson 4, not a conversion problem.

The fourth works because `std::string` defines `operator==` for a C string — which
is a conversion the library provides rather than one the language does.

## Common mistakes

**A C-style cast.** Use the named cast that says what you meant.

**Assuming `static_cast<char>` clamps.** It keeps the low bits.

**Writing through a `const_cast`.** Undefined behaviour when the original is
really `const`.

**Trusting `std::stoi` on partly numeric input.** `"42abc"` gives 42.

**Not turning on `-Wconversion` in new code.** Silent narrowing goes unreported.

**`int x = someDouble`.** Use `int x{someDouble}` and let it fail, or cast
deliberately.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};
    int index = -1;

    std::cout << std::boolalpha;
    std::cout << (index < values.size()) << '\n';
    std::cout << (index < static_cast<int>(values.size())) << '\n';
}
```

<details><summary>Is −1 less than 3?</summary>

```output
false
true
```

The first comparison is **false**, which is the bug.

`values.size()` is an unsigned type, so the signed `-1` was converted to unsigned
before the comparison — becoming 18446744073709551615, which is not less than 3.

The `static_cast<int>` on the second line converts the other way and gives the
answer you expected.

This is the single most common conversion bug in C++, and it is why `-Wall`
warns about comparing signed with unsigned. The warning is not pedantry; it is
pointing at a false answer.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << static_cast<int>(2.9) << '\n';
    std::cout << static_cast<int>(-2.9) << '\n';
    std::cout << static_cast<int>(2.9 + 0.5) << '\n';
    std::cout << static_cast<int>(-2.9 - 0.5) << '\n';
}
```

<details><summary>Casting rounds towards zero. Does adding 0.5 fix it?</summary>

```output
2
-2
3
-3
```

The first two truncate towards zero: 2.9 becomes 2, and −2.9 becomes −2 rather
than −3.

Adding 0.5 before truncating gives the right answer for both signs **here**,
because the second case subtracts 0.5 instead. A single `+ 0.5` would turn −2.9
into −2.4 and then −2, which is wrong.

The real answer is `std::lround` from `<cmath>`, which rounds away from zero for
halves and handles both signs without a trick. Hand-rolled rounding is a classic
source of off-by-one in financial code.

</details>

:::keypoints
- Widening is silent and safe; narrowing is silent and lossy.
- Use `static_cast`; a C-style cast silently picks between four different
  operations.
- `static_cast<char>(300)` keeps the low bits rather than clamping.
- `int x{value}` reports a narrowing conversion with no flags needed — an error
  by the standard, a warning in GCC.
- Comparing a signed value with `size()` converts it to unsigned and can give a
  false answer.
:::
