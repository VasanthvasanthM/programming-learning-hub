---
title: "Why 0.1 + 0.2 is not 0.3 in Python"
description: Why Python prints 0.30000000000000004, what a binary fraction can and cannot hold, and how to compare and store decimals so it stops mattering.
kind: concept
track: python
slug: why-0-1-plus-0-2-is-not-0-3
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A float is a binary fraction, and one tenth cannot be written exactly in binary any more than one third can be written exactly in decimal. Python stores the nearest value it can, and the small errors add up.
related:
  - why-python-is-slower-than-c
  - is-vs-equals
faq:
  - question: Is this a bug in Python?
    answer: No. It is the IEEE 754 double format, and C, Java, JavaScript and almost every other language give the same answer. Languages that appear not to are rounding before they print.
  - question: How should I compare two floats?
    answer: Use math.isclose, which compares with a relative tolerance. Never use == on values that came out of arithmetic.
  - question: What should I use for money?
    answer: Decimal, constructed from strings, or whole cents in an int. Both are exact for the decimal fractions money uses.
  - question: Why does round(2.675, 2) give 2.67?
    answer: Because 2.675 is stored as slightly less than 2.675, and round works on the stored value. Decimal with ROUND_HALF_UP gives 2.68.
---

```python money.py
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
```

```output
0.30000000000000004
False
```

Nothing is broken. The sum of two approximations is not the approximation of
the sum.

**The short version**

| | |
| --- | --- |
| What happened | `0.1` cannot be written exactly in binary, just as ⅓ cannot in decimal |
| What is stored | The nearest representable binary fraction, slightly off |
| Why it shows | Adding two approximations makes the error visible |
| Is it a Python bug | No — every language using IEEE-754 does this |
| For money | [Whole cents, or `Decimal`](#money-decimal-or-whole-cents) |
| For comparisons | [`math.isclose`](#comparing-floats) |

## What Python actually stored

```python
print(f"{0.1:.20f}")
print(f"{0.2:.20f}")
print(f"{0.3:.20f}")
print(f"{0.1 + 0.2:.20f}")
```

```output
0.10000000000000000555
0.20000000000000001110
0.29999999999999998890
0.30000000000000004441
```

`0.1` is held as a number slightly **above** one tenth and `0.3` as one
slightly **below** three tenths. Add the first two and you land just past the
third.

To see the stored value exactly, ask `Decimal` to convert the float without
rounding:

```python
from decimal import Decimal

print(Decimal(0.1))
print(Decimal("0.1"))
```

```output
0.1000000000000000055511151231257827021181583404541015625
0.1
```

The first is the real number Python is working with. The second is what you
meant — and the difference between those two lines is this entire page.

## Why binary cannot hold a tenth

Writing one third in decimal gives `0.333…`, forever. The same thing happens
to one tenth in base two. A binary fraction can hold a value exactly only when
its denominator is a power of two:

```python
from fractions import Fraction

for value in [0.5, 0.25, 0.125, 0.75, 0.1, 0.2, 0.3]:
    exact = Fraction(value) == Fraction(str(value))
    print(f"{value:<6} stored exactly: {exact}")
```

```output
0.5    stored exactly: True
0.25   stored exactly: True
0.125  stored exactly: True
0.75   stored exactly: True
0.1    stored exactly: False
0.2    stored exactly: False
0.3    stored exactly: False
```

Halves, quarters and eighths are exact. Tenths are not — which is exactly the
set of fractions money is written in, and why this comes up in billing code
more than anywhere else.

## Comparing floats

```python
import math

print(0.1 + 0.2 == 0.3)
print(math.isclose(0.1 + 0.2, 0.3))
print(round(0.1 + 0.2, 2) == 0.3)

print(math.isclose(1e9 + 0.1 + 0.2, 1e9 + 0.3))
print(math.isclose(1.0, 1.1))
print(math.isclose(1.0, 1.1, rel_tol=0.2))
```

```output
False
True
True
True
False
True
```

`math.isclose` uses a **relative** tolerance, so it keeps working at a billion
where a fixed epsilon would not. That is the whole reason to prefer it over
writing `abs(a - b) < 1e-9` by hand.

## The errors accumulate

```python
import math

values = [0.1] * 10

running = 0.0
for value in values:
    running += value

print("a plain loop: ", running, running == 1.0)
print("sum():        ", sum(values), sum(values) == 1.0)
print("math.fsum():  ", math.fsum(values), math.fsum(values) == 1.0)
```

```output
a plain loop:  0.9999999999999999 False
sum():         1.0 True
math.fsum():   1.0 True
```

Ten additions by hand drift far enough to be visible.

The middle line is worth knowing about, because it means the classic
demonstration of this problem no longer reproduces the way most articles say
it does. **Since Python 3.12, `sum()` uses compensated summation on floats**,
tracking the bits that fall off the end — so it now returns exactly `1.0`
where Python 3.11 returned `0.9999999999999999`.

`math.fsum` has always done this and is still the right choice when you need
the guarantee rather than an implementation detail of the current version.

## Money: Decimal, or whole cents

```python
from decimal import Decimal, ROUND_HALF_UP

total = Decimal("0.1") + Decimal("0.2")
print(total, total == Decimal("0.3"))

print(Decimal("2.675").quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
print(round(2.675, 2))

prices = [Decimal("4.35"), Decimal("1.10"), Decimal("2.20")]
print(sum(prices))
```

```output
0.3 True
2.68
2.67
7.65
```

Two things to keep. `Decimal` must be built from a **string** —
`Decimal(0.1)` inherits the float's error before `Decimal` ever sees it. And
`round(2.675, 2)` giving `2.67` is not a rounding bug: the stored value really
is a little under 2.675, so rounding down is correct for the number Python has.

The integer alternative, which is faster and needs no imports:

```python
prices_in_cents = [435, 110, 220]
total = sum(prices_in_cents)

print(total, f"{total // 100}.{total % 100:02d}")

per_person, left_over = divmod(total, 4)
print(f"split four ways: {per_person / 100:.2f} each, {left_over} cent(s) over")
```

```output
765 7.65
split four ways: 1.91 each, 1 cent(s) over
```

Integers add exactly, and `divmod` forces you to decide what happens to the
leftover cent instead of letting a float hide it.

## Which to use

| Situation | Use |
| --- | --- |
| Measurements, science, graphics | `float` — the error is far below your measurement error |
| Money, invoices, tax | `Decimal` from strings, or integer cents |
| Exact fractions, ratios | `fractions.Fraction` |
| Comparing two computed floats | `math.isclose` |
| Summing many floats | `math.fsum` |

`Decimal` is roughly an order of magnitude slower than `float`. That is
irrelevant for a few thousand invoice lines and relevant for a million-point
simulation, which is the only reason `float` is still the default.

:::keypoints
- A float is a binary fraction; one tenth has no exact binary form.
- Python prints the shortest string that round-trips, which hides the error until it accumulates.
- Never compare floats with `==` — use `math.isclose`.
- For money, store whole cents as integers, or use `decimal.Decimal`.
- `Decimal("0.1") + Decimal("0.2")` is exactly `0.3`, at a cost in speed.
:::
