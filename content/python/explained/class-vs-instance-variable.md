---
title: Class vs instance variable in Python
description: Where each one lives, why a shared list quietly collects everyone's data, and the lookup rule that explains every surprise in between.
kind: concept
track: python
slug: class-vs-instance-variable
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A class variable is stored once on the class and shared by every instance. An instance variable lives on one object. Assigning through an instance never writes to the class — it creates an instance variable that hides it.
related:
  - staticmethod-vs-classmethod
  - shallow-vs-deep-copy
faq:
  - question: Why did changing one object change them all?
    answer: Because you mutated a shared mutable class variable rather than reassigning it. append and update change the one shared object; assignment creates a per-instance one.
  - question: Where should defaults go?
    answer: Immutable defaults such as numbers and strings are fine as class variables. Mutable defaults belong in __init__, created fresh per instance.
  - question: How do I tell which one I have?
    answer: Look in instance.__dict__. If the name is there it is an instance variable; if not, it is being found on the class.
  - question: Do dataclasses change this?
    answer: Yes, helpfully. A dataclass refuses a mutable default and makes you write field(default_factory=list), which turns the bug into an error.
---

```python counters.py
class Counter:
    total = 0                 # on the class, shared

    def __init__(self):
        self.count = 0        # on the instance, private to it

a = Counter()
b = Counter()

a.count += 1
Counter.total += 1

print("a.count:", a.count, " b.count:", b.count)
print("a.total:", a.total, " b.total:", b.total)
```

```output
a.count: 1  b.count: 0
a.total: 1  b.total: 1
```

Two objects, two separate `count` values, one shared `total`.

**The short version**

| | Class variable | Instance variable |
| --- | --- | --- |
| Written | `x = 0` in the class body | `self.x = 0` in `__init__` |
| Stored on | The class, **once** | Each object |
| Shared | By every instance | By nobody |
| Safe to make mutable | **No** | Yes |
| Use for | Constants, defaults, counters on the class | Anything per-object |

## The lookup rule

Reading `obj.name` checks the instance first, then the class. Writing
`obj.name = value` **always** writes to the instance.

```python
class Config:
    retries = 3

a = Config()
b = Config()

print("both read the class:", a.retries, b.retries)
print("a has nothing of its own:", a.__dict__)

a.retries = 10
print("after a.retries = 10:", a.retries, b.retries)
print("a now has its own:  ", a.__dict__)
print("the class is unchanged:", Config.retries)

Config.retries = 5
print("changing the class:", a.retries, b.retries)
```

```output
both read the class: 3 3
a has nothing of its own: {}
after a.retries = 10: 10 3
a now has its own:   {'retries': 10}
the class is unchanged: 3
changing the class: 10 5
```

The last line is the whole rule in one result. `b` still reads from the class
and sees the new `5`. `a` has its own `retries` shadowing it and keeps `10`.

## The bug: a shared mutable default

```python
class Basket:
    items = []            # ONE list, shared by every basket

    def add(self, item):
        self.items.append(item)

first = Basket()
second = Basket()

first.add("apple")
second.add("bread")

print("first: ", first.items)
print("second:", second.items)
print("same list:", first.items is second.items)
print("even on the class:", Basket.items)
```

```output
first:  ['apple', 'bread']
second: ['apple', 'bread']
same list: True
even on the class: ['apple', 'bread']
```

Every basket shares one list. `self.items.append(...)` is a **read** of
`items` followed by a mutation of what it found — so the lookup rule sends it
to the class, and nothing ever creates a per-instance list.

The fix is one line:

```python
class Basket:
    def __init__(self):
        self.items = []          # a new list per basket

    def add(self, item):
        self.items.append(item)

first = Basket()
second = Basket()
first.add("apple")
second.add("bread")

print("first: ", first.items)
print("second:", second.items)
print("different lists:", first.items is not second.items)
```

```output
first:  ['apple']
second: ['bread']
different lists: True
```

## Why assignment looks like it works

```python
class Tally:
    count = 0

    def bump_wrong(self):
        self.count += 1          # reads the class, writes the instance

    @classmethod
    def bump_right(cls):
        cls.count += 1           # reads and writes the class

a, b = Tally(), Tally()

a.bump_wrong()
print("after a.bump_wrong():", a.count, b.count, Tally.count)

a.bump_right()
print("after a.bump_right():", a.count, b.count, Tally.count)
```

```output
after a.bump_wrong(): 1 0 0
after a.bump_right(): 1 1 1
```

`self.count += 1` is `self.count = self.count + 1`. The read finds `0` on the
class; the write puts `1` on the instance. The class counter never moves,
which is why a "shared counter" written this way silently counts nothing.

The last line repays a careful read. `cls.count += 1` moved the class counter
to `1`, so `b.count` — which has nothing of its own and falls through to the
class — now reads `1` too. And `a.count` is still the instance variable created
by the first call, which also happens to be `1`.

Three ones, meaning two different things. `b` is reading shared state; `a` is
reading a private copy that stopped tracking it. That is the shadowing problem
in miniature, and why a counter must be written through `cls.` or the class
name.

## Telling them apart

```python
class Example:
    shared = "on the class"

    def __init__(self):
        self.own = "on the instance"

e = Example()

print("instance dict:", e.__dict__)
print("class has shared:", "shared" in Example.__dict__)
print("instance has shared:", "shared" in e.__dict__)
print("vars() is the same thing:", vars(e))
```

```output
instance dict: {'own': 'on the instance'}
class has shared: True
instance has shared: False
vars() is the same thing: {'own': 'on the instance'}
```

`instance.__dict__` is the definitive answer. If the name is not in there, you
are reading the class.

## Where class variables are right

```python
class Circle:
    PI = 3.14159                      # a constant
    instances_created = 0             # genuinely shared state
    DEFAULT_COLOUR = "black"          # an immutable default

    def __init__(self, radius, colour=None):
        self.radius = radius
        self.colour = colour or Circle.DEFAULT_COLOUR
        Circle.instances_created += 1

    def area(self):
        return Circle.PI * self.radius ** 2

a = Circle(1)
b = Circle(2, "red")

print(f"{a.area():.3f}", a.colour)
print(f"{b.area():.3f}", b.colour)
print("created:", Circle.instances_created)
```

```output
3.142 black
12.566 red
created: 2
```

Constants, immutable defaults and deliberately shared counters. Note that the
counter is incremented through `Circle.`, not `self.` — the only way it
actually counts.

## Dataclasses turn the bug into an error

```python
from dataclasses import dataclass, field

try:
    @dataclass
    class Broken:
        items: list = []
except ValueError as error:
    print(f"{type(error).__name__}: {error}")

@dataclass
class Fixed:
    items: list = field(default_factory=list)
    name: str = "unnamed"

a, b = Fixed(), Fixed()
a.items.append("x")
print(a, b)
print("separate lists:", a.items is not b.items)
```

```output
ValueError: mutable default <class 'list'> for field items is not allowed: use default_factory
Fixed(items=['x'], name='unnamed') Fixed(items=[], name='unnamed')
separate lists: True
```

This is the best reason to reach for `dataclass`: the mistake this page is
about becomes impossible to write.

## The rule

| What it is | Where it goes |
| --- | --- |
| A constant shared by all instances | class variable |
| An immutable default (`0`, `""`, `None`) | class variable is fine |
| A mutable default (list, dict, set) | `__init__`, or `field(default_factory=...)` |
| Per-object state | `__init__` |
| A genuinely shared counter or registry | class variable, written through `cls.` or the class name |

:::keypoints
- Lookup checks the instance first, then the class — so a class variable acts as a default.
- Assigning through an instance creates an instance variable that hides the class one.
- A **mutable** class variable is shared, which is why one object's `append` shows up in another.
- `vars(obj)` shows only the instance's own attributes, which is how you tell them apart.
- A dataclass rejects a mutable default outright, turning the bug into an error.
:::
