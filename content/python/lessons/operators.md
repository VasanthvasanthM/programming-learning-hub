---
title: Python operators
description: Arithmetic, comparison and logical operators, what and or and not really return, and the precedence rules that cause silent wrong answers.
kind: lesson
track: python
block: A · Getting started
order: 6
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Operators are the symbols that combine values — arithmetic like + and //, comparison like == and <, and logic like and, or and not. In Python, and and or return one of their operands rather than True or False.
faq:
  - question: What is the difference between / and //?
    answer: / is true division and always produces a float, so 4 / 2 is 2.0. // is floor division, which rounds down towards negative infinity and keeps integers whole, so 7 // 2 is 3 and -7 // 2 is -4.
  - question: Why does and return a value instead of True or False?
    answer: Because it returns the operand that decided the result, which makes idioms like name = given or "guest" possible. In a condition it behaves exactly as you expect, since Python tests the truthiness of whatever it returns.
  - question: What does the walrus operator do?
    answer: := assigns inside an expression, so you can capture a value and test it in one line, as in if (n := len(items)) > 10. Use it sparingly — it is easy to make a line that needs reading twice.
  - question: Is == the same as is?
    answer: No. == asks whether two values are equal; is asks whether they are the same object in memory. Use is only with None, True and False.
---

Operators are the symbols that combine values. They divide into three groups you
use constantly.

## Arithmetic

```python math.py
print(7 + 2, 7 - 2, 7 * 2)
print(7 / 2)        # true division — always a float
print(7 // 2)       # floor division — rounds down
print(7 % 2)        # remainder
print(7 ** 2)       # power
```

```output
9 5 14
3.5
3
1
49
```

Floor division rounds **down**, not towards zero, which surprises people with
negative numbers:

```python
print(-7 // 2)
print(-7 % 2)
```

```output
-4
1
```

`-7 // 2` is `-4` because −4 is the next whole number below −3.5. The remainder
then has to be `1` for `(-7 // 2) * 2 + (-7 % 2)` to come back to −7.

## Comparison

```python
print(3 < 5, 3 == 5, 3 != 5)
print("apple" < "banana")       # alphabetical
print(1 < 2 < 3)                # chained, like mathematics
```

```output
True False True
True
True
```

Chaining is genuinely useful: `0 <= age < 120` reads as it means and only
evaluates `age` once.

## Logic

```python
print(True and False, True or False, not True)
```

```output
False True False
```

But `and` and `or` do not return `True` or `False` — they return **one of the
operands**:

```python
print(0 or "fallback")
print("given" or "fallback")
print("a" and "b")
```

```output
fallback
given
b
```

## Why it works

`or` returns the first operand that is truthy, and `and` returns the first that is
falsy — otherwise each returns the last one it looked at. Both **stop as soon as
the answer is known**, which is called short-circuiting.

That is not a curiosity; two everyday idioms depend on it:

```python
given = ""
name = given or "guest"         # a default for an empty value
print(name)

items = []
if items and items[0] == "x":   # the second half never runs when empty
    print("never")
print("no IndexError")
```

```output
guest
no IndexError
```

The second one matters. If `and` evaluated both sides, `items[0]` would raise
`IndexError` on an empty list. Because the left side is already falsy, the right
side is never looked at.

Falsy values are worth memorising, because `or` defaults behave on truthiness and
not on "is it missing": `0`, `0.0`, `""`, `[]`, `{}`, `()`, `None` and `False` are
all falsy. Everything else is truthy.

## Precedence

```python
print(2 + 3 * 4)
print((2 + 3) * 4)
print(not True and False)       # not binds tighter than and
```

```output
14
20
False
```

The order is: `**`, then unary `-`, then `* / // %`, then `+ -`, then comparisons,
then `not`, then `and`, then `or`. When a line needs more than a glance, add
brackets — they cost nothing and they document the intent.

## Common mistakes

**Using `or` to default a value that may legitimately be 0.**
`timeout = given or 30` turns a deliberate `0` into `30`, because `0` is falsy.
Use `given if given is not None else 30`.

**Expecting `/` to give a whole number.** `4 / 2` is `2.0`, a float. Use `//` when
you want an integer, for instance when indexing.

**Writing `if x = 5`.** That is assignment and a syntax error in a condition. The
comparison is `==`; the deliberate assignment-in-an-expression is `:=`.

**Using `is` to compare values.** `x is 1000` can be `False` even when `x == 1000`,
because they are different objects. `is` is only for `None`, `True` and `False`.

## Practice

```python
print(10 // 3, 10 % 3, -10 // 3, -10 % 3)
```

<details><summary>Answer</summary>

`3 1 -4 2`. Floor division rounds down, so `-10 // 3` is `-4` rather than `-3`,
and the remainder is adjusted to match: `-4 * 3 + 2 == -10`.

</details>
