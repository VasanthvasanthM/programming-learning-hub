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

Python converts between types only when you ask it to. You ask by calling the
target type as if it were a function.

## The conversions you need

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

`round(0.5)` being `0` is not a bug. Python rounds a tie to the nearest **even**
number, which stops a long column of halves from drifting upward. If you need
school rounding, say so explicitly with the `decimal` module.

## Why it works

Each of `int`, `float`, `str`, `list` is a **type**, and calling a type builds a
new value of that type from what you handed it. Nothing is converted in place:
`int("30")` leaves the string alone and produces a separate integer.

Parsing text is the interesting case, because it can fail. Python's rule is that
it will not guess:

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

`int()` given text accepts digits with an optional sign and surrounding spaces —
nothing else. Not `"3.7"`, not `"three"`, not `"3 apples"`. The strictness is the
feature: a language that quietly read `"3 apples"` as `3` would hide a mistake in
your data instead of showing it to you.

Note that `int()` given a *float* behaves differently — it truncates rather than
refusing, because there is no ambiguity about what the number is.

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

`isdigit()` is weaker than it looks. The usual approach is to attempt the
conversion and handle failure, which the try/except lesson covers.

## Common mistakes

**`ValueError: invalid literal for int() with base 10`** — the text is not a whole
number. Print `repr(raw)` to see it exactly: the problem is often a newline or a
stray character you cannot see.

**`int("3.7")` in one step.** Use `int(float("3.7"))`, and decide deliberately
whether truncation or rounding is what you want.

**Expecting `bool("False")` to be `False`.** It is `True`: the string is not
empty. Compare explicitly, or parse the value properly.

**Converting a dict to a list and expecting the values.** You get the keys. Use
`list(d.values())` for values and `list(d.items())` for pairs.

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
