---
title: Python tuples
description: What a tuple is for, how unpacking works, why a one-item tuple needs a trailing comma, and when to reach for a named tuple instead.
kind: lesson
track: python
block: C · Data structures
order: 17
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A tuple is an ordered sequence that cannot be changed after it is made. Use one for a fixed group of related values — a coordinate, a row, a pair returned from a function — and a list for a collection that grows.
faq:
  - question: When should I use a tuple instead of a list?
    answer: When the number of items is fixed and each position means something specific, like (x, y). A list is for many things of the same kind. A tuple also works as a dictionary key, which a list cannot.
  - question: Why does (5) not make a tuple?
    answer: Because the brackets are just grouping there. A single-item tuple needs a trailing comma — (5,) — which is the one piece of tuple syntax everybody forgets.
  - question: Can a tuple contain a list?
    answer: Yes, and then the tuple is no longer safely hashable. The tuple itself cannot be reassigned, but the list inside it can still be changed, so it cannot be used as a dictionary key.
  - question: What is a named tuple?
    answer: A tuple whose positions also have names, from collections.namedtuple or typing.NamedTuple. You get point.x as well as point[0], which makes code far easier to read than remembering what position 3 meant.
---

A tuple is like a list that cannot be changed. That restriction is the point:
it says "this group of values belongs together and is complete".

## Making and using

```python points.py
point = (3, 4)
single = (5,)                 # the comma is what makes it a tuple
empty = ()
no_brackets = 1, 2, 3         # brackets are optional

print(point, single, empty, no_brackets)
print(type(single), type((5)))
print(point[0], len(point))
```

```output
(3, 4) (5,) () (1, 2, 3)
<class 'tuple'> <class 'int'>
3 2
```

`(5)` is just the number five in brackets. `(5,)` is a tuple. This catches
everyone once.

## Unpacking

```python
point = (3, 4)
x, y = point
print(x, y)

first, *rest = (1, 2, 3, 4)
print(first, rest)

a, b = 1, 2
a, b = b, a                  # swap, no temporary variable
print(a, b)
```

```output
3 4
1 [2, 3, 4]
2 1
```

Unpacking is why functions returning several values feel natural in Python —
they return one tuple and you take it apart at the call site.

```python
def min_max(numbers):
    return min(numbers), max(numbers)

low, high = min_max([3, 9, 1])
print(low, high)
```

```output
1 9
```

## Why it works

A tuple is immutable, so its contents are fixed once built. Three things follow.

**It can be a dictionary key**, because its hash cannot change underneath the
dictionary:

```python
seen = {}
seen[(0, 0)] = "origin"
print(seen[(0, 0)])
```

```output
origin
```

**It signals intent.** A reader seeing `(name, age)` knows the shape is fixed.
Seeing a list, they must assume items may be added anywhere.

**But immutable is not deep.** A tuple holds references, and if one points at a
list, that list can still change:

```python
row = ("ana", [1, 2])
row[1].append(3)
print(row)

try:
    row[0] = "mei"
except TypeError as error:
    print("TypeError:", error)
```

```output
('ana', [1, 2, 3])
TypeError: 'tuple' object does not support item assignment
```

The tuple refused to swap its first slot, and did nothing to protect the list in
its second. "Immutable" means the tuple's own slots, not everything reachable
from it.

## Named tuples

```python
from collections import namedtuple

Point = namedtuple("Point", ["x", "y"])
p = Point(3, 4)

print(p.x, p.y)
print(p[0], tuple(p))
```

```output
3 4
3 (3, 4)
```

Same tuple behaviour, with names. Worth it the moment you catch yourself writing
a comment to explain what position 2 holds.

## Common mistakes

**Forgetting the trailing comma.** `(5)` is an int, `(5,)` is a tuple. A function
returning `(value)` returns the value, not a one-tuple.

**Expecting a tuple to protect a list inside it.** It does not.

**Using a tuple as a growing collection.** Every "addition" builds a whole new
tuple; use a list.

**Unpacking the wrong number of values.** `a, b = (1, 2, 3)` raises
`ValueError: too many values to unpack`. Use `a, b, *rest` when the length varies.

## Practice

```python
data = ("ana", 31, "Lisbon")
name, *other = data
print(name, other, type(other))
```

<details><summary>Answer</summary>

`ana [31, 'Lisbon'] <class 'list'>`. Starred unpacking always collects into a
**list**, even when the source was a tuple — a small asymmetry worth knowing
before it surprises you in a comparison.

</details>
