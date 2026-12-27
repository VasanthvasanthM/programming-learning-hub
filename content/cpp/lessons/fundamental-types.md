---
title: C++ fundamental types and their sizes
description: What int, double and char actually guarantee, why sizeof differs between compilers, and the fixed-width types to use when the number of bits matters.
kind: lesson
track: cpp
block: A · Getting started
order: 4
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: C++ guarantees minimum sizes, not exact ones. An int is at least 16 bits and is usually 32; a long is 32 on Windows and 64 elsewhere. Use the fixed-width types from cstdint when the width is part of the problem.
faq:
  - question: How big is an int?
    answer: At least 16 bits by the standard, and 32 bits on every mainstream desktop compiler. Do not rely on 32 in code that must be portable — use int32_t.
  - question: Why is long different on Windows?
    answer: Because Microsoft kept long at 32 bits when moving to 64-bit, while Unix systems widened it to 64. Both are legal, which is exactly why portable code avoids long.
  - question: Is char signed or unsigned?
    answer: Implementation-defined — a third distinct type from signed char and unsigned char. If you are doing arithmetic on bytes, say which you mean.
  - question: When should I use unsigned?
    answer: For bit manipulation and for sizes from the library. Not as "a number that cannot be negative" — subtracting past zero wraps to an enormous value instead of going negative.
  - question: Why does 0.1 + 0.2 not equal 0.3?
    answer: Because a double stores binary fractions and 0.1 has no exact binary form. The same is true in every language using IEEE 754, which is nearly all of them.
---

C++ guarantees **minimum** sizes, not exact ones.

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "char        " << sizeof(char) << '\n';
    std::cout << "short       " << sizeof(short) << '\n';
    std::cout << "int         " << sizeof(int) << '\n';
    std::cout << "long        " << sizeof(long) << '\n';
    std::cout << "long long   " << sizeof(long long) << '\n';
    std::cout << "float       " << sizeof(float) << '\n';
    std::cout << "double      " << sizeof(double) << '\n';
    std::cout << "bool        " << sizeof(bool) << '\n';
    std::cout << "pointer     " << sizeof(void*) << '\n';
}
```

```output
char        1
short       2
int         4
long        4
long long   8
float       4
double      8
bool        1
pointer     8
```

Only the first number is guaranteed. `sizeof(char)` is **1 by definition** — it
is the unit everything else is measured in.

The rest are this build, and `long` is the one to look at: **4 bytes**.

This toolchain is MinGW on Windows, which follows the Windows data model — and
on 64-bit Linux and macOS the same line prints **8**. Both are legal, because the
standard only promises at least 32 bits.

That is the single most common portability surprise in C++, and it is visible
right here in the output of a nine-line program.

| Type | Standard guarantees | Typical 64-bit Linux | Typical 64-bit Windows |
| --- | --- | --- | --- |
| `char` | exactly 1 byte | 1 | 1 |
| `short` | at least 16 bits | 2 | 2 |
| `int` | at least 16 bits | 4 | 4 |
| `long` | at least 32 bits | **8** | **4** |
| `long long` | at least 64 bits | 8 | 8 |
| `double` | more precision than `float` | 8 | 8 |

## When the width matters, say so

```cpp main.cpp
#include <cstdint>
#include <iostream>

int main() {
    std::int32_t exactly32 = 2'000'000'000;
    std::int64_t exactly64 = 9'000'000'000;
    std::uint8_t oneByte = 65;

    std::cout << sizeof(exactly32) << ' ' << sizeof(exactly64) << ' '
              << sizeof(oneByte) << '\n';
    std::cout << exactly32 << ' ' << exactly64 << '\n';
    std::cout << static_cast<int>(oneByte) << '\n';
    std::cout << oneByte << '\n';
}
```

```output
4 8 1
2000000000 9000000000
65
A
```

The last two lines are the catch. The variable holds 65, and printing it directly
gives `A`.

`std::uint8_t` is an alias for `unsigned char`, so `std::cout` treats it as a
**character** rather than a number. `static_cast<int>` is how you print the
value. With a byte such as 255 the direct print produces an unprintable
character, which is how an afternoon disappears.

The apostrophes in `2'000'000'000` are digit separators, added in C++14. The
compiler ignores them.

## The limits

```cpp main.cpp
#include <iostream>
#include <limits>

int main() {
    std::cout << std::numeric_limits<int>::min() << ' '
              << std::numeric_limits<int>::max() << '\n';
    std::cout << std::numeric_limits<unsigned int>::max() << '\n';
    std::cout << std::numeric_limits<long long>::max() << '\n';
    std::cout << std::numeric_limits<double>::digits10 << " decimal digits\n";
    std::cout << std::numeric_limits<char>::is_signed << '\n';
}
```

```output
-2147483648 2147483647
4294967295
9223372036854775807
15 decimal digits
1
```

`<limits>` answers these questions for the build you are on, which is better than
remembering them.

The last line says `char` is signed here. That is **implementation-defined** —
plain `char` is a third type, distinct from both `signed char` and
`unsigned char`, and which one it behaves like varies. On ARM it is commonly
unsigned.

## Overflow

```cpp main.cpp
#include <cstdint>
#include <iostream>
#include <limits>

int main() {
    unsigned int small = 0;
    small -= 1;
    std::cout << "unsigned 0 - 1 is " << small << '\n';

    std::uint8_t byte = 255;
    byte += 1;
    std::cout << "uint8_t 255 + 1 is " << static_cast<int>(byte) << '\n';

    std::cout << "signed overflow is undefined behaviour, so it is not shown\n";
}
```

```output
unsigned 0 - 1 is 4294967295
uint8_t 255 + 1 is 0
signed overflow is undefined behaviour, so it is not shown
```

Unsigned arithmetic **wraps**, and that is defined behaviour — it is modular
arithmetic, specified by the standard.

Signed overflow is **undefined behaviour**. The compiler may assume it never
happens and optimise on that basis, so there is no output block for it here.

:::warning
That difference is why `unsigned` is a poor choice for "a number that cannot be
negative". A count that goes below zero becomes four billion rather than −1, and
every comparison after it is wrong.
:::

## Floating point

```cpp main.cpp
#include <iomanip>
#include <iostream>

int main() {
    std::cout << 0.1 + 0.2 << '\n';
    std::cout << std::setprecision(17) << 0.1 + 0.2 << '\n';
    std::cout << (0.1 + 0.2 == 0.3) << '\n';

    std::cout << std::setprecision(6);
    std::cout << 1.0 / 3.0 << '\n';
    std::cout << 10.0 / 0.0 << '\n';
    std::cout << -10.0 / 0.0 << '\n';
    std::cout << 0.0 / 0.0 << '\n';
}
```

```output
0.3
0.30000000000000004
0
0.333333
inf
-inf
nan
```

The first two lines are the same number printed twice. `std::cout` shows six
significant digits by default, which rounds `0.30000000000000004` to `0.3` — so
the value looks right until you ask for more precision.

That is why the comparison on the third line is `0` (false).

Dividing by zero gives `inf` and `nan` rather than throwing.

The spelling of that last one is not fixed by the standard: this build prints
`nan`, and others print `-nan` for the same value, depending on the sign bit. Do
not test for it by comparing the printed text — use `std::isnan`.

Never use a `double` for money. Use whole pence in an integer type.

## Why it works

C++ was designed to compile efficiently on machines whose word sizes differed —
16-bit, 36-bit, and everything since. Fixing `int` at 32 bits would have forced
some machines to emulate it.

So the standard specifies a **minimum** for each type and an ordering between
them, and leaves the exact size to the implementation. `sizeof` then tells you
what you actually got.

The practical rules are short:

- Use `int` for ordinary counting. It is the type the processor is fastest at.
- Use `std::int32_t` or `std::int64_t` when the number of bits is part of the
  problem — a file format, a protocol, a hash.
- Avoid `long`; it is the one that changes between platforms.
- Use `double`, not `float`, unless you have measured a reason.
- Use `std::size_t` for sizes and indexes that come from the library.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    std::cout << "size() returns an unsigned type of "
              << sizeof(values.size()) << " bytes\n";

    for (std::size_t i = 0; i < values.size(); ++i) {
        std::cout << values[i] << ' ';
    }
    std::cout << '\n';

    std::cout << "empty vector size() - 1 is " << (std::vector<int>{}.size() - 1) << '\n';
}
```

```output
size() returns an unsigned type of 8 bytes
10 20 30 
empty vector size() - 1 is 18446744073709551615
```

The last line is the unsigned trap in its natural habitat. `size() - 1` on an
empty vector is not −1; it is the largest `size_t` there is.

A loop written `for (std::size_t i = 0; i <= v.size() - 1; ++i)` therefore runs
eighteen quintillion times on an empty vector. Use `i < v.size()`.

## Common mistakes

**Assuming `int` is 32 bits.** Usually true, not guaranteed.

**Using `long` for a 64-bit value.** It is 32 bits on Windows.

**Printing a `uint8_t`.** It prints as a character; cast to `int`.

**Using `unsigned` for a non-negative count.** Subtracting past zero wraps.

**`v.size() - 1` on a possibly empty container.** An enormous number, not −1.

**Comparing `double` values with `==`.** Compare with a tolerance.

**Using `double` for money.** Use integer pence.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    int a = 7;
    int b = 2;
    double c = 7;

    std::cout << a / b << '\n';
    std::cout << c / b << '\n';
    std::cout << a / 2.0 << '\n';
    std::cout << static_cast<double>(a) / b << '\n';
    std::cout << (a + 0.0) / b << '\n';
}
```

<details><summary>Five divisions of seven by two. Which give 3.5?</summary>

```output
3
3.5
3.5
3.5
3.5
```

Only the first is integer division, because both operands are `int`.

The other four each make one operand a `double` — by its declared type, by a
literal, by a cast, or by adding `0.0`. Any of them is enough: if either side is
floating point, the whole division is.

The cast is the clearest of the four. `(a + 0.0)` works and reads like a trick.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    char small = 'A';
    std::cout << small << '\n';
    std::cout << small + 1 << '\n';
    std::cout << static_cast<char>(small + 1) << '\n';
    std::cout << sizeof(small) << ' ' << sizeof(small + 1) << '\n';
}
```

<details><summary>Adding 1 to a char. What type is the result?</summary>

```output
A
66
B
1 4
```

`small + 1` is an **int**, not a char. The last line proves it: the variable is
1 byte and the expression is 4.

This is integral promotion. Arithmetic on types narrower than `int` converts them
to `int` first, which is why `std::cout` printed `66` rather than `B`.

To get the character back you cast. It also means `char` arithmetic cannot
overflow at `char` width — the sum is computed as an `int` and only narrows if you
store it back.

</details>

:::keypoints
- Only `sizeof(char) == 1` is guaranteed; everything else is a minimum.
- `long` is 4 bytes on Windows and 8 elsewhere — avoid it.
- Unsigned arithmetic wraps and is defined; signed overflow is undefined.
- `v.size() - 1` on an empty container is a huge number, not −1.
- Use `int32_t`/`int64_t` when the width matters, and never a `double` for
  money.
:::
