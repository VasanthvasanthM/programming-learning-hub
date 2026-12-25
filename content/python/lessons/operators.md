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

Operators are the symbols that combine values. They fall into three groups you
will use constantly.

## Arithmetic

| Operator | Means | `7 ? 2` |
| --- | --- | --- |
| `+` | Add | `9` |
| `-` | Subtract | `5` |
| `*` | Multiply | `14` |
| `/` | True division — **always a float** | `3.5` |
| `//` | Floor division — rounds **down** | `3` |
| `%` | Remainder | `1` |
| `**` | Power | `49` |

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

:::warning
Floor division rounds **down**, not towards zero. That surprises people the first
time they divide a negative number.
:::

```python
print(-7 // 2)
print(-7 % 2)
```

```output
-4
1
```

`-7 // 2` is `-4` because −4 is the next whole number below −3.5. The remainder is
then `1`, so that `(-7 // 2) * 2 + (-7 % 2)` comes back to −7.

## Comparison

| Operator | Asks |
| --- | --- |
| `==` | Equal? |
| `!=` | Not equal? |
| `<` `>` | Less / greater than? |
| `<=` `>=` | Less / greater than or equal? |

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

:::tip
Chaining is genuinely useful. `0 <= age < 120` reads as it means and evaluates
`age` only once — much better than `age >= 0 and age < 120`.
:::

## Logic

| Operator | Returns |
| --- | --- |
| `and` | The first falsy operand, otherwise the last |
| `or` | The first truthy operand, otherwise the last |
| `not` | `True` or `False`, always |

```python
print(True and False, True or False, not True)
```

```output
False True False
```

But `and` and `or` do **not** return `True` or `False`. They return one of the
operands:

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

`or` returns the first operand that is truthy. `and` returns the first that is
falsy. Otherwise each returns the last one it looked at.

Both **stop as soon as the answer is known**. That is called short-circuiting, and
two everyday idioms depend on it:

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

### The falsy values

Worth memorising, because `or` defaults test truthiness — not "is it missing".

| Falsy | Truthy |
| --- | --- |
| `0`, `0.0` | Any other number |
| `""` | Any other string, including `"0"` and `" "` |
| `[]`, `{}`, `()`, `set()` | Any non-empty collection |
| `None`, `False` | Everything else |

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

Tightest first:

1. `**`
2. unary `-`
3. `*` `/` `//` `%`
4. `+` `-`
5. comparisons, `in`, `is`
6. `not`
7. `and`
8. `or`

:::tip
When a line needs more than a glance, add brackets. They cost nothing at runtime
and they document what you meant.
:::

## Common mistakes

| Mistake | What goes wrong | The fix |
| --- | --- | --- |
| `timeout = given or 30` | A deliberate `0` becomes `30`, because `0` is falsy | `given if given is not None else 30` |
| Expecting `/` to give a whole number | `4 / 2` is `2.0`, a float — invalid as an index | `//` when you want an integer |
| `if x = 5:` | `SyntaxError` | `==` to compare; `:=` to assign inside an expression on purpose |
| `if x is 1000:` | Can be `False` even when `x == 1000` — different objects | `is` is only for `None`, `True` and `False` |

## Practice

```python
print(10 // 3, 10 % 3, -10 // 3, -10 % 3)
```

<details><summary>Answer</summary>

`3 1 -4 2`. Floor division rounds down, so `-10 // 3` is `-4` rather than `-3`,
and the remainder is adjusted to match: `-4 * 3 + 2 == -10`.

</details>

:::keypoints
- `/` always gives a float; `//` rounds **down**, including for negative numbers.
- Comparisons chain: `0 <= age < 120`.
- `and` and `or` return an operand, not a boolean, and both short-circuit.
- `or` defaults on truthiness, so it silently replaces a legitimate `0` or `""`.
- When precedence needs a thought, use brackets.
:::
