---
title: list vs tuple in Python
description: The practical differences between a list and a tuple, measured — size, speed, hashability — and a rule for choosing that is not about performance.
kind: concept
track: python
slug: list-vs-tuple
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Use a list for a collection of similar things you may change, and a tuple for a fixed record of different things. The real decision is meaning, not speed — but only a tuple can be a dictionary key.
related:
  - why-lists-are-mutable-and-tuples-are-not
  - list-vs-set
faq:
  - question: Is a tuple faster than a list?
    answer: Marginally, for creation and iteration. The difference is nanoseconds per element and almost never the reason to choose one.
  - question: Can I convert between them?
    answer: Yes, with list() and tuple(). Both copy, so converting in a loop is wasteful.
  - question: Why do single-element tuples need a trailing comma?
    answer: Because the parentheses are grouping, not tuple syntax. The comma makes the tuple, so (1) is the number 1 and (1,) is a tuple.
  - question: Should a function return a tuple or a list?
    answer: A tuple when the positions mean different things, which is the usual case for multiple return values. Better still, a NamedTuple so callers can use names.
---

```python compare.py
shopping = ["milk", "bread", "eggs"]      # things of the same kind, may change
point = (3, 4)                            # fixed record, positions mean things

shopping.append("butter")
print(shopping)
print(point, point[0], point[1])
```

```output
['milk', 'bread', 'eggs', 'butter']
(3, 4) 3 4
```

**The short version**

| | `list` | `tuple` |
| --- | --- | --- |
| Can be changed | Yes | No |
| Written | `[1, 2]` | `(1, 2)` — the **comma** makes it |
| Means | Many things of one kind | One record of several fields |
| Works as a dict key | No | Yes, if its contents are hashable |
| One item | `[5]` | `(5,)` |

## Side by side

| | `list` | `tuple` |
| --- | --- | --- |
| Can be changed | yes | no |
| Can be a dict key or set member | no | yes, if its contents are hashable |
| Syntax | `[1, 2]` | `(1, 2)` — the **comma** makes it |
| Methods | ~11 | 2 (`count`, `index`) |
| Memory for 5 ints | 104 bytes | 80 bytes |
| Typical use | a collection | a record |

## The measurable differences

```python
import sys

numbers = [1, 2, 3, 4, 5]
frozen = (1, 2, 3, 4, 5)

print("list: ", sys.getsizeof(numbers), "bytes,", len(dir(numbers)), "attributes")
print("tuple:", sys.getsizeof(frozen), "bytes,", len(dir(frozen)), "attributes")
print("tuple-only methods:", sorted(set(dir(frozen)) - set(dir(numbers))))
print("list-only methods: ", sorted(m for m in set(dir(numbers)) - set(dir(frozen)) if not m.startswith("_")))
```

```output
list:  104 bytes, 48 attributes
tuple: 80 bytes, 35 attributes
tuple-only methods: ['__getnewargs__']
list-only methods:  ['append', 'clear', 'copy', 'extend', 'insert', 'pop', 'remove', 'reverse', 'sort']
```

That last line is the difference, stated as code: nine methods, all of which
change the object in place.

A list carries extra capacity so it can grow without reallocating every time:

```python
import sys

growing = []
sizes = []
for i in range(9):
    sizes.append(sys.getsizeof(growing))
    growing.append(i)

print("list sizes as it grows:", sizes)
print("tuple sizes:          ", [sys.getsizeof(tuple(range(n))) for n in range(9)])
```

```output
list sizes as it grows: [56, 88, 88, 88, 88, 120, 120, 120, 120]
tuple sizes:           [40, 48, 56, 64, 72, 80, 88, 96, 104]
```

The list jumps in steps and over-allocates; the tuple is exactly the size it
needs. That is the whole memory story.

## The comma makes the tuple

```python
print(type((1)), (1))
print(type((1,)), (1,))
print(type(1, ), 1)

no_parens = 1, 2, 3
print(type(no_parens), no_parens)

a, b = 1, 2
print(a, b)

def two():
    return 1, 2

print(type(two()), two())
```

```output
<class 'int'> 1
<class 'tuple'> (1,)
<class 'int'> 1
<class 'tuple'> (1, 2, 3)
1 2
<class 'tuple'> (1, 2)
```

Every multiple return value in Python is a tuple. So is every unpacking
assignment. You use tuples constantly without typing a parenthesis.

## Only one can be a key

```python
counts = {}
counts[(0, 0)] = "origin"
print(counts)

try:
    counts[[0, 1]] = "nope"
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

seen = {(1, 2), (3, 4), (1, 2)}
print("deduplicated:", sorted(seen))
```

```output
{(0, 0): 'origin'}
TypeError: unhashable type: 'list'
deduplicated: [(1, 2), (3, 4)]
```

This is the one difference that forces your hand. Grid coordinates, (row,
column) pairs, cache keys built from several arguments — all tuples, because
nothing else will go in a dict.

## Converting costs a copy

```python
original = [1, 2, 3]
as_tuple = tuple(original)
back = list(as_tuple)

print(as_tuple, back)
print("same contents:", original == back, " same object:", original is back)

already = (1, 2, 3)
print("tuple() of a tuple is free:", tuple(already) is already)
print("list() of a list copies:   ", list(original) is original)
```

```output
(1, 2, 3) [1, 2, 3]
same contents: True  same object: False
tuple() of a tuple is free: True
list() of a list copies:    False
```

`tuple(t)` returns the same object when it is already a tuple — it is
immutable, so there is nothing to protect. `list(l)` always copies, which is
in fact the shortest way to copy a list.

## A tuple of mixed types is a sign you want names

```python
from typing import NamedTuple

row = ("ana", 30, "editor")
print(row[0], row[1], row[2])

class User(NamedTuple):
    name: str
    age: int
    role: str

user = User("ana", 30, "editor")
print(user.name, user.age, user.role)
print(user, len(user), user[0])
print("still a tuple:", isinstance(user, tuple))
print("still hashable:", hash(user) == hash(User("ana", 30, "editor")))
```

```output
ana 30 editor
ana 30 editor
User(name='ana', age=30, role='editor') 3 ana
still a tuple: True
still hashable: True
```

`NamedTuple` costs one class definition and removes every `row[2]` from your
codebase. For a record with more than two fields it is almost always the right
answer.

## The rule

Ask what the thing *is*, not how fast it is.

- **Many of the same kind, order matters, may change** → list.
  A list of users, a list of lines, a queue of jobs.
- **A fixed number of parts, each meaning something different** → tuple.
  A coordinate, an RGB colour, a database row, a return of two values.

A useful test: if adding an element to it would be nonsense, it is a tuple.
You cannot append a fourth thing to a (row, column) pair.

:::keypoints
- The real decision is meaning: a changing collection, or a fixed record.
- The comma makes a tuple, not the brackets — `(5)` is an integer.
- Only a tuple can be a dictionary key, and only if everything inside it is hashable.
- Immutability is shallow: a list inside a tuple can still be modified.
- A tuple of mixed types usually wants to be a `NamedTuple` or a dataclass.
:::
