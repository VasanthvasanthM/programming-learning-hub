---
title: "Why `is` is not `==` in Python"
description: What identity means next to equality, why small integers and short strings seem to break the rule, and the three places you should actually use `is`.
kind: concept
track: python
slug: is-vs-equals
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: "`==` asks whether two values are equal; `is` asks whether they are the same object in memory. They agree often enough by accident that using `is` for comparison works until the day it does not."
related:
  - why-lists-are-mutable-and-tuples-are-not
  - shallow-vs-deep-copy
faq:
  - question: When should I use `is`?
    answer: For None, True and False, and for genuine identity checks such as a sentinel object. Everywhere else use ==.
  - question: Why does `x is 256` work and `x is 257` not?
    answer: Because CPython pre-creates the integers from -5 to 256 and reuses them. It is an implementation detail and not something to rely on.
  - question: Why does Python warn about `is` with a literal?
    answer: Because comparing identity against a literal is almost always a mistake. Python emits a SyntaxWarning telling you to use == instead.
  - question: Can I override `is`?
    answer: No. == goes through __eq__, which any class can define. `is` compares object identity and cannot be changed.
---

```python identity.py
a = [1, 2, 3]
b = [1, 2, 3]

print(a == b)
print(a is b)
```

```output
True
False
```

Two lists with the same contents are **equal** and are not the **same list**.
That distinction is the whole topic.

**The short version**

| | `==` | `is` |
| --- | --- | --- |
| Asks | Are these values equal? | Are these the **same object**? |
| Goes through | `__eq__`, which a class can define | Nothing — identity, uncheatable |
| Use for | Almost every comparison | `None`, `True`, `False`, sentinels |
| `[1,2] ? [1,2]` | `True` | `False` |

## Equality, identity, and the id

```python
a = [1, 2, 3]
b = [1, 2, 3]
c = a

print("a == b:", a == b, " a is b:", a is b)
print("a == c:", a == c, " a is c:", a is c)
print("same id:", id(a) == id(c), id(a) == id(b))

c.append(4)
print("a changed with c:", a)
print("b did not:", b)
```

```output
a == b: True  a is b: False
a == c: True  a is c: True
same id: True False
a changed with c: [1, 2, 3, 4]
b did not: [1, 2, 3]
```

`c = a` did not copy anything. It gave the same list a second name, which is
why appending through one name is visible through the other.

## The trap: it sometimes works

```python
x = 256
y = 256
print("256:", x is y)

x = 257
y = 257
print("257:", x is y)

s1 = "hello"
s2 = "hello"
print("short string:", s1 is s2)

s3 = "hello world!"
s4 = "hello world!"
print("longer string:", s3 is s4)
```

```output
256: True
257: True
short string: True
longer string: True
```

Read that output carefully, because it is the opposite of the famous example.

All four are `True` here — including `257` — because these literals sit in the
same compiled code block, and CPython reuses equal constants within one block.
Separate the assignments and the answer changes:

```python
def make(value):
    return int(str(value))

print("256 built at runtime:", make(256) is make(256))
print("257 built at runtime:", make(257) is make(257))
print("small int cache:", make(5) is make(5))
```

```output
256 built at runtime: True
257 built at runtime: False
small int cache: True
```

CPython pre-creates the integers from −5 to 256 and hands out the same object
every time, so `256` is identical and `257` is not. **None of this is part of
the language.** It is a memory optimisation that differs between versions and
between implementations, and code that depends on it is broken in a way that
passes its own tests.

Python will even warn you:

```python
import warnings

with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    compile("x is 257", "<demo>", "exec")
    for warning in caught:
        print(f"{warning.category.__name__}: {warning.message}")
```

```output
SyntaxWarning: "is" with 'int' literal. Did you mean "=="?
```

## Where `is` is correct

```python
value = None

print(value is None)
print(value is not None)

flag = True
print(flag is True)

MISSING = object()

def get(data, key, default=MISSING):
    if default is MISSING:
        return data[key]
    return data.get(key, default)

print(get({"a": 1}, "a"))
print(get({"a": 1}, "b", default=None))
```

```output
True
False
True
1
None
```

The sentinel in that last example is the real argument for `is`. `None` is a
legitimate value a caller might pass, so it cannot double as "no default
given". A unique object can, and `is` is the only correct way to test for it.

## Why `== None` is wrong even though it usually works

```python
class Odd:
    def __eq__(self, other):
        return True

odd = Odd()

print("odd == None:", odd == None)
print("odd is None:", odd is None)
```

```output
odd == None: True
odd is None: False
```

`==` calls `__eq__`, which any class may define however it likes. `is` cannot
be intercepted. Comparing to `None` with `==` asks the object's opinion;
comparing with `is` asks the truth.

This is not a hypothetical: NumPy arrays and pandas objects both return arrays
rather than booleans from `==`, so `if value == None` raises on them while
`if value is None` works.

## Equal but not identical, and the reverse

```python
one_int = int("1")
one_float = float("1")
truth = bool("x")

print("1 and 1.0: ", one_int == one_float, one_int is one_float)
print("True and 1:", truth == one_int, truth is one_int)

nan = float("nan")
print("nan == nan:   ", nan == nan)
print("nan is nan:   ", nan is nan)
print("nan in a list:", nan in [nan])
```

```output
1 and 1.0:  True False
True and 1: True False
nan == nan:    False
nan is nan:    True
nan in a list: True
```

`1 == 1.0` is `True` and they are different objects of different types.
`True == 1` is `True` for the same reason — `bool` is a subclass of `int`.

`nan` is the one value that is identical to itself and not equal to itself —
and `in` finds it anyway, because `in` tests identity first and equality
second.

## The rule

| Test | Use |
| --- | --- |
| Is this `None`? | `is None` |
| Is this `True` / `False`? | `is True`, or just `if flag:` |
| Is this my sentinel object? | `is` |
| Are these two values equal? | `==` |
| Are these the same object? | `is` — and be sure that is the question |

If you cannot say why identity matters for a particular comparison, you want
`==`.

:::keypoints
- `==` compares values; `is` compares object identity.
- Use `is` only for `None`, `True`, `False` and your own sentinel objects.
- `is` with small integers or short strings seems to work — that is a CPython optimisation, not a rule.
- `== None` asks the object's opinion and can be overridden; `is None` asks the truth.
- If you cannot say why identity matters for a comparison, you want `==`.
:::
