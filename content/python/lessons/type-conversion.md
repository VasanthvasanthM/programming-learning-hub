---
title: Converting between Python types
description: How to turn text into numbers and back, which conversions throw away information, and why Python makes you ask rather than converting for you.
kind: lesson
track: python
block: A · Getting started
order: 8
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Convert with the type's own name — int("30"), float("1.5"), str(30), list("abc"). Python converts only when you ask, and raises ValueError when the text does not represent the number you claimed.
faq:
  - question: Why does int("3.7") fail when float("3.7") works?
    answer: int() parsing text accepts only a whole number, and "3.7" is not one. Convert in two steps — int(float("3.7")) — and know that it truncates towards zero, giving 3.
  - question: Does int() round or truncate?
    answer: It truncates towards zero, so int(3.9) is 3 and int(-3.9) is -3. Use round() when you want nearest, and note that round uses banker's rounding, so round(0.5) is 0.
  - question: How do I check whether text is a number before converting?
    answer: For whole numbers, "123".isdigit() works but rejects minus signs. The usual approach is to try the conversion and catch ValueError, which also handles spaces and other input you did not think of.
  - question: What does bool() consider false?
    answer: Zero of any numeric type, the empty string, empty list, tuple, dict and set, and None. Everything else is true, including the string "False" and the list [0].
---

Python converts between types only when you ask. You ask by calling the target
type as if it were a function.

:::syntax
```python
int(value)      float(value)    str(value)
bool(value)     list(value)     tuple(value)    set(value)
```
:::

## The conversions you need

| Call | Gives | Note |
| --- | --- | --- |
| `int("30")` | `30` | Whole-number text only |
| `float("1.5")` | `1.5` | Accepts `"1.5"`, `"1e3"`, `" 2 "` |
| `str(30)` | `"30"` | Works on anything |
| `bool(x)` | `True` / `False` | Empty is false |
| `list("abc")` | `['a','b','c']` | Splits into characters |
| `tuple([1, 2])` | `(1, 2)` | |
| `set([1, 1, 2])` | `{1, 2}` | Drops duplicates |

```python convert.py
print(int("30") + 1)
print(float("1.5") * 2)
print(str(30) + " items")
print(bool(""), bool("no"), bool(0), bool([1]))
```

```output
31
3.0
30 items
False True False True
```

And between collections:

```python
print(list("abc"))
print(tuple([1, 2]))
print(set([1, 1, 2]))
print(list({"a": 1, "b": 2}))        # keys, not values
```

```output
['a', 'b', 'c']
(1, 2)
{1, 2}
['a', 'b']
```

:::note
`list(some_dict)` gives you the **keys**. For values use `list(d.values())`, and
for pairs `list(d.items())`.
:::

## Conversions that lose information

```python
print(int(3.9), int(-3.9))      # truncates towards zero
print(round(3.9), round(-3.9))  # nearest
print(round(0.5), round(1.5))   # banker's rounding
print(int(True))
```

```output
3 -3
4 -4
0 2
1
```

| Want | Use | `3.9` → | `-3.9` → |
| --- | --- | --- | --- |
| Chop the decimal part | `int()` | `3` | `-3` |
| Nearest whole number | `round()` | `4` | `-4` |
| Always down | `math.floor()` | `3` | `-4` |
| Always up | `math.ceil()` | `4` | `-3` |

:::warning
`round(0.5)` is `0`, not `1`. Python rounds a tie to the nearest **even** number,
which stops a long column of halves from drifting upward. If you need school
rounding, say so explicitly with the `decimal` module.
:::

## Why it works

Each of `int`, `float`, `str`, `list` is a **type**, and calling a type builds a
new value of that type from what you handed it.

Nothing is converted in place: `int("30")` leaves the string alone and produces a
separate integer.

Parsing text is the interesting case, because it can fail — and Python will not
guess:

```python
print(int("3.7"))
```

```output
Traceback (most recent call last):
  File "convert.py", line 1, in <module>
    print(int("3.7"))
          ~~~^^^^^^^
ValueError: invalid literal for int() with base 10: '3.7'
```

`int()` given **text** accepts digits with an optional sign and surrounding
spaces. Nothing else:

| Input | Result |
| --- | --- |
| `int(" 42 ")` | `42` |
| `int("-5")` | `-5` |
| `int("3.7")` | `ValueError` |
| `int("three")` | `ValueError` |
| `int("3 apples")` | `ValueError` |

The strictness is the feature. A language that quietly read `"3 apples"` as `3`
would hide a mistake in your data instead of showing it to you.

:::note
`int()` given a **float** behaves differently — it truncates instead of refusing,
because there is no ambiguity about what the number is.
:::

## Checking before you convert

```python
raw = "  42 "
print(raw.strip().isdigit())
print(int(raw))                  # int() strips spaces itself
print("-5".isdigit())            # but isdigit says no to a minus sign
```

```output
True
42
False
```

`isdigit()` is weaker than it looks — it rejects minus signs and decimal points.
The usual approach is to attempt the conversion and handle failure, which the
[try/except lesson](/python/try-except/) covers.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Converting text that is not a whole number | `ValueError: invalid literal for int()` | Print `repr(raw)` — the culprit is often an invisible newline |
| `int("3.7")` in one step | `ValueError` | `int(float("3.7"))`, and decide whether you wanted truncation or rounding |
| Expecting `bool("False")` to be false | It is `True` — the string is not empty | Compare explicitly, or parse the value properly |
| `list(my_dict)` for the values | You get the keys | `list(d.values())` |

## Practice

```python
print(int(float("  3.99  ")))
print(bool([0]), bool([]))
```

<details><summary>Answer</summary>

`3`, then `True False`. `float` accepts the surrounding spaces, `int` truncates
3.99 to 3. A list containing a falsy value is still a non-empty list, so it is
truthy — emptiness is what matters, not the contents.

</details>

:::keypoints
- Convert by calling the type: `int()`, `float()`, `str()`, `list()`.
- Conversion builds a new value; the original is untouched.
- `int()` on text is strict and raises `ValueError`; `int()` on a float truncates towards zero.
- `round()` breaks ties towards even, so `round(0.5)` is `0`.
- Truthiness is about emptiness, not contents: `[0]` and `"False"` are both true.
:::
