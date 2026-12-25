---
title: Attributes and methods
description: The difference between data on an object and behaviour on its class, how property turns a method into an attribute, and why Python has no getters.
kind: lesson
track: python
block: F · Objects
order: 36
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: An attribute is data stored on an object; a method is a function stored on its class that receives the object as self. Python lets you turn a method into a read-only attribute later with property, which is why it has no getters.
faq:
  - question: Should I write get_name and set_name methods?
    answer: No. Use a plain attribute, and if you later need computation or validation, convert it to a property without changing any calling code. That is the whole reason Python has no getter convention.
  - question: What is the difference between a method and a function?
    answer: A method is a function stored on a class and accessed through an instance, which supplies itself as the first argument. Access the same function on the class and it behaves as an ordinary function.
  - question: What does @staticmethod do?
    answer: It defines a function that lives on the class but takes neither self nor cls. Use it for a helper that belongs with the class conceptually but needs nothing from any instance.
  - question: How do I stop an attribute being changed?
    answer: Give it a property with no setter, which raises AttributeError on assignment. Python has no truly private data; the single underscore prefix is a convention, not enforcement.
---

An **attribute** is data on an object. A **method** is behaviour on its class.

| | Attribute | Method | Property |
| --- | --- | --- | --- |
| Written as | `r.width` | `r.area()` | `r.area` |
| Stored | On the instance | On the class | On the class |
| Brackets to use it | No | **Yes** | No |
| Recomputed each access | No | Yes | Yes |

## Both at once

```python rect.py
class Rectangle:
    def __init__(self, width, height):
        self.width = width            # attributes
        self.height = height

    def area(self):                   # a method
        return self.width * self.height

r = Rectangle(3, 4)
print(r.width, r.height)
print(r.area())
print(type(r.width).__name__, type(r.area).__name__)
```

```output
3 4
12
int method
```

Note the brackets: `r.width` is a value, `r.area()` is a call. Leaving them off
gives you the method **object**:

```python
class Rectangle:
    def __init__(self, w, h):
        self.width, self.height = w, h
    def area(self):
        return self.width * self.height

r = Rectangle(3, 4)
print(r.area)
print(bool(r.area))          # a method object is always truthy
```

```output
<bound method Rectangle.area of <__main__.Rectangle object at 0x...>>
True
```

:::warning
`if r.area:` is therefore **always** true, and never what you meant. The same trap
as forgetting the brackets on a plain function.
:::

## property — a method that looks like an attribute

```python
class Rectangle:
    def __init__(self, width, height):
        self.width = width
        self.height = height

    @property
    def area(self):
        return self.width * self.height

r = Rectangle(3, 4)
print(r.area)                 # no brackets

r.width = 10
print(r.area)                 # recomputed

try:
    r.area = 99
except AttributeError as error:
    print("AttributeError:", error)
```

```output
12
40
AttributeError: property 'area' of 'Rectangle' object has no setter
```

`area` is computed on each access, and read-only because no setter was defined.

## Why it works — and why there are no getters

Attribute access goes **through the class**. When you write `r.area`, Python looks
for `area` on the instance, then on the class — and if what it finds there is a
**descriptor** such as a property, it calls it instead of handing it back.

That indirection is why Python code does not write getters. You start with a plain
attribute:

```python
class Account:
    def __init__(self, balance):
        self.balance = balance

a = Account(100)
print(a.balance)
```

```output
100
```

Later you need validation — and you change the class without touching a single
caller:

```python
class Account:
    def __init__(self, balance):
        self.balance = balance        # goes through the setter below

    @property
    def balance(self):
        return self._balance

    @balance.setter
    def balance(self, value):
        if value < 0:
            raise ValueError(f"balance must not be negative, got {value}")
        self._balance = value

a = Account(100)
print(a.balance)
a.balance = 50
print(a.balance)

try:
    a.balance = -1
except ValueError as error:
    print("ValueError:", error)
```

```output
100
50
ValueError: balance must not be negative, got -1
```

`a.balance` still reads like an attribute everywhere it is used.

:::note
In a language without properties you would have had to write `get_balance()` from
the start, just in case. That is exactly the noise Python avoids.
:::

## staticmethod and classmethod

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @staticmethod
    def c_to_f(c):                     # no self, no cls
        return c * 9 / 5 + 32

    @classmethod
    def from_fahrenheit(cls, f):       # gets the class
        return cls((f - 32) * 5 / 9)

print(Temperature.c_to_f(100))
print(Temperature.from_fahrenheit(212).celsius)
```

```output
212.0
100.0
```

| Decorator | First argument | Use for |
| --- | --- | --- |
| (none) | `self` — the instance | Normal behaviour |
| `@classmethod` | `cls` — the class | An alternative constructor |
| `@staticmethod` | Nothing | A helper that needs neither |

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Forgetting the brackets on a method | `<bound method ...>`, and always truthy | `r.area()` |
| `get_x()` / `set_x()` | Noise Python does not need | A plain attribute, plus `@property` later |
| Calling a property | `TypeError: 'int' object is not callable` | Drop the brackets |
| Thinking `_name` is private | Nothing stops access | It is a convention meaning "internal" |

## Practice

```python
class Circle:
    def __init__(self, radius):
        self.radius = radius

    @property
    def diameter(self):
        return self.radius * 2

c = Circle(5)
print(c.diameter)
c.radius = 10
print(c.diameter)
```

<details><summary>Answer</summary>

`10` then `20`. The diameter is not stored — it is recomputed each time it is
read, so it cannot drift out of step with the radius. That is the main reason to
prefer a property over an attribute set once in `__init__`.

</details>

:::keypoints
- An attribute holds data; a method is a function on the class, called with brackets.
- A method object with no brackets is always truthy — a silent bug in an `if`.
- `@property` turns a method into a read-only attribute, computed on each access.
- That is why Python needs no getters: a plain attribute can become a property later.
- `@classmethod` receives the class, `@staticmethod` receives nothing.
:::
