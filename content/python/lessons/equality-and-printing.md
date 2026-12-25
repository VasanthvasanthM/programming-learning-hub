---
title: Equality, hashing and printing objects
description: Why your object prints as a memory address, the difference between __str__ and __repr__, and why defining __eq__ breaks hashing unless you handle it.
kind: lesson
track: python
block: F · Objects
order: 40
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Define __repr__ so your object prints usefully, __eq__ so two objects with the same data compare equal, and __hash__ alongside __eq__ — because defining equality alone makes the object unhashable.
faq:
  - question: What is the difference between __str__ and __repr__?
    answer: __repr__ is for developers and should be unambiguous, ideally looking like the code that would recreate the object. __str__ is for users. If you write only one, write __repr__ — Python falls back to it.
  - question: Why did my object become unhashable after I added __eq__?
    answer: Because Python sets __hash__ to None when you define __eq__, to stop two equal objects hashing differently. Define __hash__ too, over the same fields, or use a frozen dataclass.
  - question: Should I write all of these by hand?
    answer: Usually not. @dataclass generates __init__, __repr__ and __eq__, and @dataclass(frozen=True) adds __hash__. Write them by hand when the rules are unusual.
  - question: Why does == work on lists but not on my class?
    answer: Because list defines __eq__ and your class, by default, compares identity — so two separate objects with identical data are not equal. Define __eq__ to change that.
---

By default an object prints as its type and address, and compares equal only to
itself. Three dunder methods fix that.

| Method | Gives you | Write it when |
| --- | --- | --- |
| `__repr__` | Useful printing, for developers | Always |
| `__str__` | Friendly printing, for users | The two should differ |
| `__eq__` | `==` by value instead of identity | Two objects with the same data are the same thing |
| `__hash__` | Use in a `set` or as a dict key | You defined `__eq__` |

## The default is unhelpful

```python point.py
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

p = Point(1, 2)
q = Point(1, 2)

print(p)
print(p == q)
print([p])
```

```output
<__main__.Point object at 0x...>
False
[<__main__.Point object at 0x...>]
```

Unreadable, and two points with identical values are not equal.

## __repr__ and __str__

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"

    def __str__(self):
        return f"({self.x}, {self.y})"

p = Point(1, 2)
print(p)              # uses __str__
print(repr(p))        # uses __repr__
print([p])            # containers always use __repr__
print(f"{p} vs {p!r}")
```

```output
(1, 2)
Point(1, 2)
[Point(1, 2)]
(1, 2) vs Point(1, 2)
```

:::tip
Note the third line: a list prints its items with `__repr__`, **never**
`__str__`. That is why `__repr__` is the one to write if you write only one —
debugging output is mostly inside containers.
:::

The convention for `__repr__` is to look like the call that would recreate the
object.

## __eq__

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"

    def __eq__(self, other):
        if not isinstance(other, Point):
            return NotImplemented
        return (self.x, self.y) == (other.x, other.y)

p, q = Point(1, 2), Point(1, 2)
print(p == q, p is q)
print(p == "not a point")
print(Point(1, 2) in [Point(0, 0), Point(1, 2)])
```

```output
True False
False
True
```

:::note
Returning `NotImplemented` for an unknown type lets Python try the **other**
object's `__eq__` before deciding — which is why `p == "x"` gives `False` rather
than raising.
:::

## Why it works — and the hashing trap

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __eq__(self, other):
        return (self.x, self.y) == (other.x, other.y)

p = Point(1, 2)
print(p.__hash__)

try:
    {p}
except TypeError as error:
    print("TypeError:", error)
```

```output
None
TypeError: unhashable type: 'Point'
```

:::warning
Defining `__eq__` sets `__hash__` to `None`. Your object silently stops working in
sets and as a dictionary key.
:::

That is deliberate. Hash tables depend on one rule: **objects that compare equal
must have the same hash.** The default hash is based on identity, so two
equal-by-value points would hash differently, land in different buckets, and a
set would happily hold both.

Rather than let that corruption happen quietly, Python removes hashing until you
say what it should be:

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return f"Point({self.x}, {self.y})"
    def __eq__(self, other):
        return isinstance(other, Point) and (self.x, self.y) == (other.x, other.y)
    def __hash__(self):
        return hash((self.x, self.y))          # the same fields as __eq__

a, b = Point(1, 2), Point(1, 2)
print(a == b, hash(a) == hash(b))
print(len({a, b}))
print({a: "first"}[b])
```

```output
True True
1
first
```

The set collapsed the duplicates, and the dictionary found the value under an
equal-but-separate key.

:::warning
Hash over **the same fields** `__eq__` uses. Anything else reintroduces the
inconsistency the error was protecting you from.
:::

## Let a dataclass write them

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Point:
    x: int
    y: int

a, b = Point(1, 2), Point(1, 2)
print(a)
print(a == b, len({a, b}))
```

```output
Point(x=1, y=2)
True 1
```

| Written | Generates |
| --- | --- |
| `@dataclass` | `__init__`, `__repr__`, `__eq__` |
| `@dataclass(frozen=True)` | Those, plus `__hash__`, and immutability |
| `@dataclass(order=True)` | Those, plus `<`, `<=`, `>`, `>=` |

For a value object that is the whole lesson in two lines.

## Ordering

```python
from dataclasses import dataclass

@dataclass(order=True)
class Version:
    major: int
    minor: int

print(sorted([Version(1, 9), Version(1, 2), Version(0, 5)]))
print(Version(1, 2) < Version(1, 9))
```

```output
[Version(major=0, minor=5), Version(major=1, minor=2), Version(major=1, minor=9)]
True
```

`order=True` compares fields in **declaration order**, so put the most
significant one first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `__repr__` | Every debug print and log line shows an address | Write one that looks like the constructor call |
| `__eq__` without `__hash__` | `unhashable type` in sets and dict keys | Define `__hash__` over the same fields |
| Hashing different fields than `__eq__` uses | Equal objects hash apart; dictionaries lose entries | Use the same tuple for both |
| A mutable object as a dict key | Change a field and the entry becomes unreachable | `@dataclass(frozen=True)` |

## Practice

```python
class Tag:
    def __init__(self, name):
        self.name = name
    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name

try:
    print(len({Tag("a"), Tag("a")}))
except TypeError as error:
    print("TypeError:", error)
```

<details><summary>Answer</summary>

`TypeError: unhashable type: 'Tag'`. Defining `__eq__` removed the inherited
`__hash__`. Add `def __hash__(self): return hash(self.name)` and the set holds
one item.

</details>

:::keypoints
- Write `__repr__` on every class — containers and logs use it, not `__str__`.
- `__eq__` makes `==` compare values; return `NotImplemented` for other types.
- Defining `__eq__` removes `__hash__`; define it over the same fields.
- `@dataclass(frozen=True)` writes all four correctly in one line.
:::
