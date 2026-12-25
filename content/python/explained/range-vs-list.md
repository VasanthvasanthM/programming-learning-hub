---
title: range vs list in Python
description: Why range uses the same memory for ten items and ten million, what it can still do that a generator cannot, and when you actually need the list.
kind: concept
track: python
slug: range-vs-list
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A range stores only start, stop and step, and works out each value when asked. A list stores every value. So a range of ten million costs 48 bytes and the equivalent list costs about 400 megabytes.
related:
  - generator-vs-list-comprehension
  - list-vs-tuple
faq:
  - question: Is range a generator?
    answer: No. A generator is used up once; a range can be iterated repeatedly, indexed, sliced, reversed and asked for its length. It is a lazy sequence, not an iterator.
  - question: When do I need list(range(...))?
    answer: When you need to change it — sort, append, shuffle. If you are only iterating, the list is waste.
  - question: Why is `in` fast on a range?
    answer: For integers it does arithmetic rather than scanning, so it is O(1). Checking a non-integer falls back to a scan.
  - question: What happened to xrange?
    answer: Python 2 had both; range built a list and xrange was lazy. Python 3 dropped xrange and made range lazy, which is why old tutorials disagree with your interpreter.
---

```python ranges.py
import sys

numbers = range(10_000_000)
as_list = list(range(10))

print("range of 10 million:", sys.getsizeof(numbers), "bytes")
print("list of just 10:    ", sys.getsizeof(as_list), "bytes")
print("same first values:  ", numbers[0], numbers[1], numbers[2])
```

```output
range of 10 million: 48 bytes
list of just 10:     136 bytes
same first values:   0 1 2
```

A range of ten million integers is smaller than a list of ten. It stores three
numbers — start, stop, step — and computes the rest on demand.

**The short version**

| | `range(n)` | `list(range(n))` |
| --- | --- | --- |
| Stores | `start`, `stop`, `step` — three numbers | Every value |
| Memory for 10 million | A few dozen bytes | Hundreds of megabytes |
| Reusable | Yes — it is not a generator | Yes |
| `len()`, indexing, slicing | Yes | Yes |
| `x in it` | Arithmetic, instant | A scan |
| `.append()` | No | Yes |

## What a range actually holds

```python
r = range(2, 20, 3)

print(r)
print("start, stop, step:", r.start, r.stop, r.step)
print("as values:", list(r))
print("length without building it:", len(r))
print("index 2:", r[2], " last:", r[-1])
print("sliced:", r[1:4], "->", list(r[1:4]))
```

```output
range(2, 20, 3)
start, stop, step: 2 20 3
as values: [2, 5, 8, 11, 14, 17]
length without building it: 6
index 2: 8  last: 17
sliced: range(5, 14, 3) -> [5, 8, 11]
```

Slicing a range gives another **range**, not a list. Nothing is ever built
until you ask for the values.

## Not a generator

This is the distinction most explanations miss.

```python
r = range(3)
print("first pass: ", list(r))
print("second pass:", list(r))

gen = (i for i in range(3))
print("generator first pass: ", list(gen))
print("generator second pass:", list(gen))

print("range has a length:", len(r))
try:
    len(i for i in range(3))
except TypeError as error:
    print(f"a generator does not: {error}")
```

```output
first pass:  [0, 1, 2]
second pass: [0, 1, 2]
generator first pass:  [0, 1, 2]
generator second pass: []
range has a length: 3
a generator does not: object of type 'generator' has no len()
```

A generator is consumed. A range is a **sequence** — re-iterable, indexable,
measurable — that happens not to store its elements. That makes it far more
useful than a generator for anything you need to touch twice.

```python
r = range(10)
print("supports in:      ", 7 in r)
print("supports reversed:", list(reversed(r))[:3])
print("supports count:   ", r.count(5))
print("supports index:   ", r.index(5))
print("is a Sequence:    ", isinstance(r, __import__("collections.abc", fromlist=["Sequence"]).Sequence))
```

```output
supports in:       True
supports reversed: [9, 8, 7]
supports count:    1
supports index:    5
is a Sequence:     True
```

## Membership is arithmetic, not a scan

```python
import time

big_range = range(50_000_000)
big_list_equivalent = range(1000)

start = time.perf_counter()
result = 49_999_999 in big_range
range_time = time.perf_counter() - start

print("found it:", result)
print("instant even at 50 million:", range_time < 0.01)

print("a float falls back to scanning:", 2.0 in range(5))
```

```output
found it: True
instant even at 50 million: True
a float falls back to scanning: True
```

`n in range(...)` solves an equation rather than walking the sequence, so it
is O(1) for integers. The same check against a 50-million-element list would
take seconds.

## Where you do need the list

```python
numbers = range(5)

try:
    numbers.append(5)
except AttributeError as error:
    print(f"{type(error).__name__}: {error}")

try:
    numbers[0] = 99
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

mutable = list(numbers)
mutable.append(5)
mutable[0] = 99
print("as a list:", mutable)

import random
shuffled = list(range(5))
random.seed(0)
random.shuffle(shuffled)
print("shuffled needs a list:", len(shuffled) == 5)
```

```output
AttributeError: 'range' object has no attribute 'append'
TypeError: 'range' object does not support item assignment
as a list: [99, 1, 2, 3, 4, 5]
shuffled needs a list: True
```

A range is immutable. Anything that changes the contents needs a real list.

## The loop that does not need one

```python
total = 0
for i in range(1_000_000):
    total += i
print("range loop total:", total)

print("enumerate beats range(len(...)):")
items = ["a", "b", "c"]
for index, value in enumerate(items):
    print(" ", index, value)

print("iterating directly is better still:")
for value in items:
    print(" ", value)
```

```output
range loop total: 499999500000
enumerate beats range(len(...)):
  0 a
  1 b
  2 c
iterating directly is better still:
  a
  b
  c
```

`for i in range(len(items))` is the most common unnecessary range in Python.
If you need the index use `enumerate`; if you do not, iterate the thing
itself.

## Choosing

| You want | Use |
| --- | --- |
| To loop a fixed number of times | `range(n)` |
| Index and value together | `enumerate(items)` |
| To change, sort or shuffle the numbers | `list(range(n))` |
| Membership on a huge span of integers | `range` — it is O(1) |
| A one-pass computed sequence | a generator |
| Random access to lazily produced values | `range` is the only lazy option that allows it |

:::keypoints
- A range computes each value on demand, so its size costs nothing.
- It is **not** a generator: it can be looped over repeatedly, indexed and measured.
- `x in range(...)` is arithmetic, so it is instant even on a huge range.
- You only need the list when you must change it, shuffle it or store it.
- `for i in range(n):` never needs `list()` around it.
:::
