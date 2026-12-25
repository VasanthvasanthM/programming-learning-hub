---
title: "__init__ — the constructor"
description: What __init__ does and does not do, why it must not return a value, and how to offer several ways of building the same object.
kind: lesson
track: python
block: F · Objects
order: 37
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: __init__ sets up an object that has already been created. It is not strictly a constructor — Python builds the instance first and then hands it to __init__ to fill in, which is why __init__ must return None.
faq:
  - question: Why can __init__ not return a value?
    answer: Because the object has already been built by the time it runs, and the call expression always evaluates to that object. Returning anything else raises TypeError, so Python makes the mistake loud.
  - question: Can I have two __init__ methods?
    answer: No — the second definition replaces the first. Use default arguments for small variations, or a classmethod such as from_string when the alternative build really is different.
  - question: What should go in __init__?
    answer: Assignments and cheap validation. Avoid network calls, file reads and heavy work: constructing an object should not be able to fail slowly or surprisingly.
  - question: What is the difference between __init__ and __new__?
    answer: __new__ creates the object and __init__ configures it. You almost never write __new__ — it matters only for immutable types and for metaclass work.
---

`__init__` runs immediately after an object is created. Its job is to give that
object its starting state.

:::syntax
```python
class Thing:
    def __init__(self, required, optional=None):
        self.required = required
```

The arguments you pass to `Thing(...)` go to `__init__`, minus `self`.
:::

## The basics

```python account.py
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

a = Account("ana")
b = Account("ravi", 100)

print(a.owner, a.balance)
print(b.owner, b.balance)
```

```output
ana 0
ravi 100
```

## Validate here, once

```python
class Account:
    def __init__(self, owner, balance=0):
        if not owner:
            raise ValueError("owner must not be empty")
        if balance < 0:
            raise ValueError(f"balance must not be negative, got {balance}")
        self.owner = owner
        self.balance = balance

print(Account("ana", 10).balance)

try:
    Account("ana", -5)
except ValueError as error:
    print("ValueError:", error)
```

```output
10
ValueError: balance must not be negative, got -5
```

:::tip
Checking in `__init__` means no later method has to wonder whether the object is
in a sane state. One check, in one place.
:::

## Why it works

`Account("ana")` is really **two** steps:

| Step | Method | Job |
| --- | --- | --- |
| 1 | `__new__` | Creates the empty instance |
| 2 | `__init__` | Fills it in |

The call expression evaluates to the instance either way.

```python
class Noisy:
    def __new__(cls, *args):
        print("1. __new__ builds the object")
        return super().__new__(cls)

    def __init__(self, value):
        print("2. __init__ fills it in")
        self.value = value

n = Noisy(7)
print("3. result:", n.value)
```

```output
1. __new__ builds the object
2. __init__ fills it in
3. result: 7
```

That ordering is why `__init__` cannot return anything. The object already exists
and is already what the call will produce, so a return value would have nowhere to
go — and Python refuses rather than ignoring it:

```python
class Wrong:
    def __init__(self):
        return 42

try:
    Wrong()
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: __init__() should return None, not 'int'
```

:::note
This matters in practice: trying `return self` or `return cls(...)` from
`__init__` gets a clear error instead of silent nonsense.

You almost never write `__new__`. It matters only for immutable types and
metaclass work.
:::

## Several ways to build the same thing

Python has no overloading — a second `__init__` simply **replaces** the first.
Use a `classmethod` instead:

```python
class Date:
    def __init__(self, year, month, day):
        self.year, self.month, self.day = year, month, day

    @classmethod
    def from_string(cls, text):
        year, month, day = (int(part) for part in text.split("-"))
        return cls(year, month, day)

    def __repr__(self):
        return f"Date({self.year}, {self.month}, {self.day})"

print(Date(2026, 12, 19))
print(Date.from_string("2026-12-19"))
```

```output
Date(2026, 12, 19)
Date(2026, 12, 19)
```

| Variation | Use |
| --- | --- |
| A small difference | A default argument |
| A genuinely different input | A `@classmethod` such as `from_string` |
| Two unrelated shapes | Two classes |

`cls` is the class itself, so `from_string` keeps working in a subclass.

## Calling the parent's __init__

```python
class Animal:
    def __init__(self, name):
        self.name = name

class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)      # do not skip this
        self.breed = breed

d = Dog("Rex", "collie")
print(d.name, d.breed)
```

```output
Rex collie
```

:::warning
Forget `super().__init__(name)` and `self.name` never exists — producing an
`AttributeError` later, from a method that assumed it was there.
:::

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Returning a value | `TypeError: __init__() should return None` | Assign to `self` instead |
| No `super().__init__()` in a subclass | `AttributeError` later, far from here | Call it first |
| Heavy work in `__init__` | Constructing the object can hang or fail | Do it in an explicit method |
| A mutable default | One list shared by every instance | `=None`, build it inside |

## Practice

```python
class Box:
    def __init__(self, items=None):
        self.items = items if items is not None else []

a = Box()
b = Box()
a.items.append("x")
print(a.items, b.items)
```

<details><summary>Answer</summary>

`['x'] []`. Using `None` as the default and building the list inside gives each
instance its own. With `items=[]` as the default, both boxes would share one
list and print `['x'] ['x']`.

</details>

:::keypoints
- `__init__` configures an object that `__new__` has already created.
- It must return `None` — the call already evaluates to the instance.
- Validate in `__init__` so later methods can trust the object.
- No overloading: use default arguments or a `@classmethod` constructor.
- A subclass must call `super().__init__()` or the parent's attributes never exist.
:::
