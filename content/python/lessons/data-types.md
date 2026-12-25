---
title: Python data types
description: The handful of built-in types you will use every day, how to ask what something is, and why a type belongs to the value rather than to the name.
kind: lesson
track: python
block: A · Getting started
order: 4
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Every value in Python has a type — int, float, str, bool, list, dict and a few more. The type belongs to the value, not to the name holding it, and type(x) will tell you what any value is.
faq:
  - question: What is the difference between int and float?
    answer: An int is a whole number with no size limit in Python. A float is a decimal number stored in binary with limited precision, so 0.1 + 0.2 is not exactly 0.3. Use int for counts and ids, float for measurements.
  - question: Why is type(True) shown as bool and not int?
    answer: bool is its own type, but it is built on int — True equals 1 and False equals 0, so True + True is 2. That is a historical quirk you will occasionally see used deliberately to count matches.
  - question: What is NoneType?
    answer: The type of None, the single value Python uses to mean "nothing here". A function with no return statement returns it, which is behind one of the most common beginner errors.
  - question: Do I need to declare types?
    answer: No. You may add annotations such as count: int = 0 and tools will check them, but Python itself does not enforce them at runtime — the value's own type is what decides what works.
---

Every value has a type, and the type decides what you can do with it.

Adding two numbers and joining two pieces of text both use `+`, but they are
different operations. The types pick which one happens.

## The types you will actually use

| Type | Example | Holds |
| --- | --- | --- |
| `int` | `7` | A whole number, any size |
| `float` | `19.99` | A decimal number, limited precision |
| `str` | `"ana"` | Text |
| `bool` | `True` | `True` or `False` |
| `NoneType` | `None` | "Nothing here" |
| `list` | `[1, 2, 3]` | Ordered, changeable |
| `tuple` | `(4, 5)` | Ordered, unchangeable |
| `dict` | `{"ana": 31}` | Keys pointing at values |
| `set` | `{"a", "b"}` | Unique, unordered |

Ask any value what it is with `type()`:

```python types.py
count = 7                     # int
price = 19.99                 # float
name = "ana"                  # str
ready = True                  # bool
nothing = None                # NoneType

print(type(count), type(price), type(name))
print(type(ready), type(nothing))
```

```output
<class 'int'> <class 'float'> <class 'str'>
<class 'bool'> <class 'NoneType'>
```

The four collection types each get their own lesson later:

```python
numbers = [1, 2, 3]           # list   — ordered, changeable
point = (4, 5)                # tuple  — ordered, unchangeable
ages = {"ana": 31}            # dict   — keys to values
seen = {"a", "b"}             # set    — unique, unordered

print(type(numbers), type(point), type(ages), type(seen))
```

```output
<class 'list'> <class 'tuple'> <class 'dict'> <class 'set'>
```

## Why it works

The type lives on the **value**, not on the name.

`count = 7` does not make `count` an integer variable. It points the name `count`
at an object that happens to be an integer. Point it somewhere else and the type
you find there changes with it.

That is why one operator does several jobs:

```python
print(3 + 4)
print("3" + "4")
print([3] + [4])
```

```output
7
34
[3, 4]
```

| Expression | Operation chosen | Result |
| --- | --- | --- |
| `3 + 4` | Addition | `7` |
| `"3" + "4"` | Joining text | `"34"` |
| `[3] + [4]` | Joining lists | `[3, 4]` |

Nothing you declared chose those. The types of the values did.

It is also why mixing types stops the program rather than guessing:

```python
print("Total: " + 7)
```

```output
Traceback (most recent call last):
  File "total.py", line 1, in <module>
    print("Total: " + 7)
          ~~~~~~~~~~^~~
TypeError: can only concatenate str (not "int") to str
```

:::note
Python refuses to guess whether you meant `"Total: 7"` or a mistake. Some
languages quietly convert here, and the bugs that produces are worse than this
error message.
:::

## int and float are not interchangeable

```python
print(10 / 3)        # true division always gives a float
print(10 // 3)       # floor division keeps it whole
print(10 % 3)        # remainder
print(0.1 + 0.2)     # the famous one
```

```output
3.3333333333333335
3
1
0.30000000000000004
```

:::warning
That last line is not a Python bug. A float is stored in binary, and `0.1` has no
exact binary form — just as one third has no exact decimal form.

For money, use whole numbers of the smallest unit (store cents, not dollars), or
the `decimal` module.
:::

Which one to reach for:

| Use | Type |
| --- | --- |
| Counts, ids, quantities of things | `int` |
| Measurements, averages, ratios | `float` |
| Money, anything that must total exactly | `int` of the smallest unit, or `decimal` |

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Joining text and a number with `+` | `TypeError: can only concatenate str (not "int") to str` | `str(7)`, or an f-string: `f"Total: {7}"` |
| Comparing floats with `==` | `0.1 + 0.2 == 0.3` is `False` | Compare with a tolerance, or avoid floats for exact work |
| `type(x) == int` | Rejects a subclass of `int` | `isinstance(x, int)` |

## Practice

```python
print(type(True + True))
print(True + True)
```

<details><summary>Answer</summary>

`<class 'int'>` then `2`. `bool` is built on `int`, with `True` equal to 1 — so
adding two of them gives an integer. This is occasionally used on purpose:
`sum(x > 10 for x in numbers)` counts how many are over ten.

</details>

:::keypoints
- The type belongs to the value, not to the name holding it.
- `type(x)` tells you what any value is; `isinstance(x, int)` is the better check in code.
- One operator can mean several things — the types of the operands decide which.
- Python will not silently convert between text and numbers. Convert on purpose.
- Floats are binary approximations. Never use them for money.
:::
