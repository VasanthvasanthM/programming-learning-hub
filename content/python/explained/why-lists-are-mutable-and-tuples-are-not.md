---
title: Why lists are mutable and tuples are not
description: What immutability actually buys you, why a tuple can still change underneath you, and why only one of the two can be a dictionary key.
kind: concept
track: python
slug: why-lists-are-mutable-and-tuples-are-not
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A tuple fixes which objects it holds, so Python can hash it and reuse it safely. A list can be changed in place, which is what makes it useful as a growing collection and useless as a dictionary key.
related:
  - list-vs-tuple
  - is-vs-equals
faq:
  - question: Can a tuple ever change?
    answer: The tuple itself never changes which objects it holds, but a mutable object inside it can change. So a tuple of lists is not frozen all the way down.
  - question: Why can a tuple be a dictionary key?
    answer: Because its hash can never change, so the dictionary can find it again. A list's hash would go stale the moment you appended to it.
  - question: Is a tuple faster than a list?
    answer: Slightly, for construction and iteration, because its size is fixed. The difference rarely matters; choose on meaning, not speed.
  - question: What is the difference from a frozen dataclass or a namedtuple?
    answer: Both are tuples or tuple-like with names attached. They give the same immutability with readable field access, which is usually what you want for a record.
---

```python shapes.py
point = (3, 4)
try:
    point[0] = 10
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

coords = [3, 4]
coords[0] = 10
print(coords)
```

```output
TypeError: 'tuple' object does not support item assignment
[10, 4]
```

The usual explanation stops there: one is mutable, the other is not. That is a
restatement of the error, not a reason. The reason is below.

**The short version**

| | `list` | `tuple` |
| --- | --- | --- |
| Change in place | Yes | No |
| Hashable | No | Yes, if its contents are |
| Can be a dict key | No | Yes |
| Why | A changing value would break the hash that found it | Fixed contents mean a stable hash |
| Frozen how deeply | — | **Shallow** — a list inside can still change |

## The real reason: a hash that cannot go stale

```python
point = (3, 4)
print("tuple hash:", hash(point) == hash((3, 4)))

try:
    hash([3, 4])
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

locations = {(0, 0): "origin", (3, 4): "corner"}
print(locations[(3, 4)])
```

```output
tuple hash: True
TypeError: unhashable type: 'list'
corner
```

A dictionary finds a key by its hash. If the key could change, its hash would
change, and the dictionary would be looking in the wrong place for a key that
is still sitting in the table. Python forbids the situation rather than let you
create it:

```python
key = [1, 2]
store = {}
try:
    store[key] = "value"
except TypeError as error:
    print(f"cannot use a list: {error}")

store[tuple(key)] = "value"
print(store)

print("sets have the same rule:", {(1, 2), (1, 2)})
```

```output
cannot use a list: unhashable type: 'list'
{(1, 2): 'value'}
sets have the same rule: {(1, 2)}
```

That is the practical difference, and it is not an arbitrary rule — it falls
directly out of how dictionaries and sets work.

## A tuple is shallow-frozen

```python
row = (1, ["a", "b"])

row[1].append("c")
print(row)

try:
    row[1] = ["replaced"]
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

try:
    hash(row)
except TypeError as error:
    print(f"hash: {error}")
```

```output
(1, ['a', 'b', 'c'])
TypeError: 'tuple' object does not support item assignment
hash: unhashable type: 'list'
```

The tuple still holds the same list — that part never changed. What changed is
what the list contains. And because one element is unhashable, the whole tuple
becomes unhashable, which is Python refusing to give you a key that could go
stale.

## The `+=` surprise

```python
numbers = [1, 2]
same = numbers
numbers += [3]
print(numbers, same, numbers is same)

pair = (1, 2)
also = pair
pair += (3,)
print(pair, also, pair is also)
```

```output
[1, 2, 3] [1, 2, 3] True
(1, 2, 3) (1, 2) False
```

`+=` on a list mutates it in place, so every other name for that list sees the
change. On a tuple it cannot, so Python builds a **new** tuple and rebinds the
name — and the other name still points at the old one.

This is the single most common way the distinction bites in real code.

And the famous version of it:

```python
row = (1, [2])
try:
    row[1] += [3]
except TypeError as error:
    print(f"{type(error).__name__}: {error}")
print("but it worked anyway:", row)
```

```output
TypeError: 'tuple' object does not support item assignment
but it worked anyway: (1, [2, 3])
```

Both halves of that are true. `+=` extended the list, then tried to assign the
result back into the tuple and failed. The mutation had already happened.

## What immutability buys

```python
import sys

numbers = list(range(5))
frozen = tuple(range(5))
print("list size:", sys.getsizeof(numbers), "tuple size:", sys.getsizeof(frozen))

a = (1, 2, 3)
b = (1, 2, 3)
print("tuples may be shared:", a is b)

def tally(counts={}):
    counts["calls"] = counts.get("calls", 0) + 1
    return counts

print(tally(), tally(), tally())
```

```output
list size: 104 tuple size: 80
tuples may be shared: True
{'calls': 3} {'calls': 3} {'calls': 3}
```

Three things in that output. A tuple is smaller, because it never has to leave
room to grow. Equal tuples of constants can be shared outright.

The last line is the classic mutable-default-argument bug, and it is showing
you *two* problems at once. The dictionary is created once, when the function
is defined, so every call mutates the same one — that is the bug. And all
three printed values read `3` rather than `1 2 3`, because `print` evaluates
all of its arguments before rendering any of them, and all three are the same
object. A tuple default can do neither.

## Choosing between them

| You want | Use |
| --- | --- |
| A collection you will add to or sort | `list` |
| A fixed record — a coordinate, a row, a return of several values | `tuple` |
| A dictionary key or a set member | `tuple` |
| A default argument value | `tuple`, or `None` plus a fresh list inside |
| A record with names | `NamedTuple` or a frozen `dataclass` |

The last row is usually the real answer for anything with more than two
fields:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Point:
    x: int
    y: int

p = Point(3, 4)
print(p, p.x, hash(p) == hash(Point(3, 4)))

try:
    p.x = 10
except Exception as error:
    print(f"{type(error).__name__}: {error}")
```

```output
Point(x=3, y=4) 3 True
FrozenInstanceError: cannot assign to field 'x'
```

Same immutability, same hashability, and `p.x` instead of `p[0]`.

:::keypoints
- The reason tuples are immutable is hashing: a key whose value can change breaks the lookup.
- A tuple freezes **which objects** it holds, not those objects themselves.
- So a tuple containing a list is not hashable, and cannot be a dict key.
- `t += (1,)` builds a new tuple and rebinds the name; nothing was modified.
- Immutability also buys safe sharing — no defensive copying between parts of a program.
:::
