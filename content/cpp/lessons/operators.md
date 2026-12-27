---
title: C++ operators
description: Integer division, the increment forms, short-circuiting, and the two operators whose evaluation order the standard deliberately leaves to the compiler.
kind: lesson
track: cpp
block: A · Getting started
order: 6
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: The arithmetic operators behave as you expect except for integer division, which discards the remainder. The real traps are evaluation order and the difference between ++i and i++ when the result is used.
faq:
  - question: Why is 7 / 2 equal to 3?
    answer: Because both operands are int, so the division is integer division and the remainder is discarded. Make one side a double to get 3.5.
  - question: What is the difference between ++i and i++?
    answer: Both add one. ++i gives the new value and i++ gives the old one. As a statement on its own they are identical, so prefer ++i by habit.
  - question: Does C++ have an exponent operator?
    answer: No. The caret is exclusive-or, not a power. Use std::pow from cmath, or multiply for small whole powers.
  - question: Why should I not write i = i++ + 1?
    answer: Because it modifies i twice in one expression with no sequencing between them, which is undefined behaviour. The compiler may produce anything.
  - question: What does short-circuiting mean?
    answer: That && and || stop as soon as the answer is known, so the right-hand side may never run. It is what makes a null or bounds check work when written first.
---

Most of the arithmetic is unsurprising. One case is not.

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << 7 + 2 << ' ' << 7 - 2 << ' ' << 7 * 2 << '\n';
    std::cout << 7 / 2 << '\n';
    std::cout << 7 % 2 << '\n';
    std::cout << 7 / 2.0 << '\n';
    std::cout << -7 / 2 << ' ' << -7 % 2 << '\n';
}
```

```output
9 5 14
3
1
3.5
-3 -1
```

`7 / 2` is **3**. Both operands are `int`, so the division is integer division
and the remainder is thrown away.

`%` gives that remainder. With a negative operand both results move towards zero:
`-7 / 2` is −3 rather than −4, and the remainder keeps the sign of the left-hand
side.

Make either operand a `double` and the division becomes floating point.

:::warning
`^` is **exclusive-or**, not a power. `2 ^ 10` is 8, not 1024. Use `std::pow`
from `<cmath>`.
:::

## Increment and decrement

```cpp main.cpp
#include <iostream>

int main() {
    int a = 5;
    std::cout << ++a << ' ' << a << '\n';

    int b = 5;
    std::cout << b++ << ' ' << b << '\n';

    int c = 5;
    ++c;
    c++;
    std::cout << c << '\n';
}
```

```output
6 6
5 6
7
```

`++a` increments and gives the **new** value. `a++` increments and gives the
**old** one.

As a statement on its own — the third case — they do exactly the same thing. The
habit worth having is `++i`, because for a class type the post-increment form has
to keep a copy of the old value and the pre-increment form does not.

## Compound assignment

```cpp main.cpp
#include <iostream>

int main() {
    int total = 10;
    total += 5;
    total -= 3;
    total *= 2;
    total /= 4;
    total %= 4;
    std::cout << total << '\n';

    int truncated = 10;
    truncated += 1.9;
    std::cout << truncated << '\n';
}
```

```output
2
11
```

The last two lines are a hidden conversion. `truncated += 1.9` compiles, computes
11.9, and stores 11 — the compound form contains an implicit cast that
`truncated = truncated + 1.9` would reject.

## Comparison and logic

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::cout << (3 < 5) << (3 == 3) << (3 != 3) << '\n';
    std::cout << std::boolalpha << (3 < 5) << ' ' << (3 > 5) << '\n';

    std::vector<int> values{1, 2, 3};
    int index = 10;

    if (index < static_cast<int>(values.size()) && values[index] > 0) {
        std::cout << "would have read past the end\n";
    } else {
        std::cout << "short-circuit stopped before the bad index\n";
    }
}
```

```output
110
true false
short-circuit stopped before the bad index
```

`&&` and `||` **short-circuit**: the right-hand side is not evaluated once the
answer is settled.

That is what makes the guard work. `index < size` is false, so `values[index]` is
never read — and reading index 10 of a three-element vector would be undefined
behaviour. Swap the two halves and the program is broken.

The `static_cast<int>` is there because `size()` returns an unsigned type.
Comparing it with a signed `int` would produce a warning, and with a negative
index it would produce a wrong answer.

## The spaceship operator

```cpp main.cpp
#include <compare>
#include <iostream>

int main() {
    int a = 3;
    int b = 5;

    std::cout << std::boolalpha;
    std::cout << ((a <=> b) < 0) << '\n';
    std::cout << ((a <=> b) == 0) << '\n';
    std::cout << ((b <=> a) > 0) << '\n';
}
```

```output
true
false
true
```

`<=>` is the three-way comparison, added in C++20. It answers less, equal and
greater in one operation.

You will rarely write it directly. Its real use is in a class, where declaring
`auto operator<=>(const Thing&) const = default;` generates all six comparison
operators at once.

## Why it works

An operator is a function the compiler knows the spelling of. For the built-in
types it becomes a processor instruction; for a class type it becomes a call to
whatever you overloaded.

Two rules decide what an expression means, and they are different things:

**Precedence** decides which operator binds tighter. `2 + 3 * 4` is 14 because
`*` binds tighter than `+`.

**Evaluation order** decides which operand is computed first — and for most
operators it is *unspecified*.

```cpp main.cpp
#include <iostream>

int next(int& counter) {
    ++counter;
    return counter;
}

int main() {
    int counter = 0;
    int sum = next(counter) + next(counter);

    std::cout << "sum is " << sum << " and counter is " << counter << '\n';
    std::cout << "but which call happened first is unspecified\n";
}
```

```output
sum is 3 and counter is 2
but which call happened first is unspecified
```

The sum is 3 either way, because 1 + 2 and 2 + 1 are the same. That is why this
example is safe to print.

Change it so the order matters — `next(counter) - next(counter)` — and the result
depends on a choice the standard leaves to the compiler. There is no output block
for that version, because it has no single correct answer.

Worse than unspecified is undefined:

```text
i = i++ + 1;        // undefined behaviour: i modified twice, unsequenced
arr[i] = i++;       // undefined behaviour, same reason
```

Those are shown as text rather than as runnable examples on purpose. A program
containing them has no defined meaning, so there is nothing honest to print.

The rule that avoids all of it: **do not modify the same variable twice in one
expression, and do not read it and modify it in the same expression.** Use two
statements.

## Precedence, in the order worth remembering

| Tightest first | Operators |
| --- | --- |
| 1 | `++` `--` (prefix), `!`, unary `-` |
| 2 | `*` `/` `%` |
| 3 | `+` `-` |
| 4 | `<<` `>>` |
| 5 | `<` `<=` `>` `>=` |
| 6 | `==` `!=` |
| 7 | `&&` |
| 8 | `\|\|` |
| 9 | `?:`, `=` and the compound assignments |

The useful summary is shorter: arithmetic beats comparison, comparison beats
`&&`, `&&` beats `||`, and everything beats assignment. Bracket anything else.

Note where `<<` sits — tighter than comparison. That is why
`std::cout << a < b` does not compile the way you expect, and why the examples
above write `(3 < 5)` in brackets.

## Common mistakes

**`7 / 2` when you wanted 3.5.** Make one operand a `double`.

**`^` for powers.** It is exclusive-or. Use `std::pow`.

**`i = i++ + 1`.** Undefined behaviour.

**Depending on the order of two function calls in one expression.** Unspecified
for most operators.

**Comparing a signed index with `size()`.** `size()` is unsigned; cast or use a
signed loop variable carefully.

**`std::cout << a < b` without brackets.** `<<` binds tighter than `<`.

**Writing `=` where `==` was meant.** In C++ it compiles in an `if`, because the
assignment's value is the condition.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    int a = 5;

    if (a = 3) {
        std::cout << "the assignment is the condition\n";
    }

    std::cout << "a is now " << a << '\n';
}
```

<details><summary>A single = inside an if. Does this compile?</summary>

```output
the assignment is the condition
a is now 3
```

It compiles and it runs. `a = 3` assigns 3 and the expression's value is 3, which
is not zero, so the condition is true.

Unlike Java — where a condition must be `bool` and this is a type error — C++
converts any non-zero number to `true`. The protection is the compiler warning,
not the language: `-Wall` reports *suggest parentheses around assignment used as
truth value*.

That is one more reason the flag is not optional.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    int i = 0;
    int values[3] = {10, 20, 30};

    values[i] = ++i;

    std::cout << "this line is the question, not the answer\n";
}
```

<details><summary>Is this program's behaviour defined?</summary>

```output
this line is the question, not the answer
```

No. `values[i] = ++i;` reads `i` on the left and modifies it on the right with no
sequencing between the two, which is undefined behaviour.

The example deliberately prints nothing about the array, because there is nothing
true to print: the compiler may write to `values[0]` or `values[1]`, or do
something else entirely, and it is free to assume the line never runs.

Written as two statements it is perfectly clear:

```cpp
++i;
values[i] = i;
```

Any time you find yourself wondering what order the parts of an expression
happen in, that is the signal to split it.

</details>

:::keypoints
- `7 / 2` is 3; make one operand a `double` for 3.5.
- `^` is exclusive-or, not a power.
- `++i` gives the new value, `i++` the old; as a statement they are the same.
- `&&` and `||` short-circuit, which is what makes a guard work.
- Never modify the same variable twice in one expression — that is undefined,
  not merely unspecified.
:::
