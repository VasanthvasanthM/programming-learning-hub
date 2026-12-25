---
title: Generator vs list comprehension in Python
description: One character of difference, measured — memory, laziness, reusability — and the three cases where the brackets are the right choice.
kind: concept
track: python
slug: generator-vs-list-comprehension
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Square brackets build the whole list now. Parentheses build an object that produces one value at a time, uses almost no memory, and can only be walked once.
related:
  - range-vs-list
  - why-python-is-slower-than-c
faq:
  - question: When should I use a generator?
    answer: When the sequence is large or infinite, when you may stop early, or when it feeds straight into sum, any, max or a for loop.
  - question: Why did my generator come out empty the second time?
    answer: Because it was already consumed. A generator yields each value once; re-create it, or build a list if you need it twice.
  - question: Can I index a generator?
    answer: No, and len() does not work either. Use itertools.islice to take a slice, or build a list.
  - question: Is a generator always faster?
    answer: No. It wins on memory and on early exit. For a small sequence you iterate completely, a list comprehension is usually slightly faster.
---

```python comprehensions.py
import sys

squares_list = [n * n for n in range(100_000)]
squares_gen = (n * n for n in range(100_000))

print("list: ", sys.getsizeof(squares_list), "bytes")
print("gen:  ", sys.getsizeof(squares_gen), "bytes")
print("same first values:", squares_list[:3], [next(squares_gen) for _ in range(3)])
```

```output
list:  800984 bytes
gen:   200 bytes
same first values: [0, 1, 4] [0, 1, 4]
```

One character of difference in the source. Four thousand times the memory.

**The short version**

| | `[x for x in xs]` | `(x for x in xs)` |
| --- | --- | --- |
| Builds | The whole list, now | One value at a time, on demand |
| Memory | Grows with the data | Constant |
| Reusable | Yes, any number of times | **No** — used up after one pass |
| `len()` and indexing | Yes | No |
| Stopping early | Work already done | Costs nothing |
| Endless sequences | Impossible | Fine |

## Built now, or built as you ask

```python
def noisy(n):
    print(f"  computing {n}")
    return n * n

print("building the list:")
as_list = [noisy(n) for n in range(3)]

print("building the generator:")
as_gen = (noisy(n) for n in range(3))

print("asking the generator for values:")
print("  got", list(as_gen))
```

```output
building the list:
  computing 0
  computing 1
  computing 2
building the generator:
asking the generator for values:
  computing 0
  computing 1
  computing 2
  got [0, 1, 4]
```

The generator printed nothing when it was created. The work happened at the
moment the values were pulled out — which is what "lazy" means.

## A generator is used up

```python
numbers = (n for n in range(3))

print("first pass: ", list(numbers))
print("second pass:", list(numbers))

as_list = [n for n in range(3)]
print("list first: ", as_list)
print("list second:", as_list)

try:
    len(n for n in range(3))
except TypeError as error:
    print(f"no length: {error}")

indexable = (n for n in range(3))
try:
    indexable[0]
except TypeError as error:
    print(f"no indexing: {error}")
```

```output
first pass:  [0, 1, 2]
second pass: []
list first:  [0, 1, 2]
list second: [0, 1, 2]
no length: object of type 'generator' has no len()
no indexing: 'generator' object is not subscriptable
```

The silent empty list on the second pass is the one real hazard. No error, no
warning — a loop that simply does not run.

## Stopping early is free

```python
def expensive(n):
    print(f"  computed {n}")
    return n

print("generator with any():")
print("  result:", any(expensive(n) > 1 for n in range(10)))

print("list comprehension with any():")
print("  result:", any([expensive(n) > 1 for n in range(10)]))
```

```output
generator with any():
  computed 0
  computed 1
  computed 2
  result: True
list comprehension with any():
  computed 0
  computed 1
  computed 2
  computed 3
  computed 4
  computed 5
  computed 6
  computed 7
  computed 8
  computed 9
  result: True
```

Same answer, same `any`. The brackets forced all ten to be computed before
`any` ever saw the first one. This is the clearest argument for generators and
it has nothing to do with memory.

Note that when a generator expression is the **only** argument, the extra
parentheses are unnecessary:

```python
print(sum(n * n for n in range(5)))
print(max((n % 3 for n in range(10)), default=0))
print(", ".join(str(n) for n in range(4)))
```

```output
30
2
0, 1, 2, 3
```

## Infinite sequences

```python
import itertools

naturals = (n for n in itertools.count())

first_five = list(itertools.islice(naturals, 5))
print(first_five)

evens = (n for n in itertools.count() if n % 2 == 0)
print(list(itertools.islice(evens, 5)))
```

```output
[0, 1, 2, 3, 4]
[0, 2, 4, 6, 8]
```

A list comprehension over an infinite source never returns. A generator over
one is ordinary.

## Reading a large file

```python
import tempfile
import os

path = os.path.join(tempfile.mkdtemp(), "log.txt")
with open(path, "w", encoding="utf-8") as handle:
    for i in range(1000):
        handle.write(f"line {i} {'ERROR' if i % 100 == 0 else 'ok'}\n")

with open(path, encoding="utf-8") as handle:
    errors = sum(1 for line in handle if "ERROR" in line)
print("errors found:", errors)

with open(path, encoding="utf-8") as handle:
    first_error = next((line.strip() for line in handle if "ERROR" in line), None)
print("first error:", first_error)
```

```output
errors found: 10
first error: line 0 ERROR
```

Neither of those held more than one line in memory, and the second stopped
reading at the first match. The same code with `[...]` would read the whole
file twice.

## Generator functions, for anything with logic

```python
def chunks(items, size):
    batch = []
    for item in items:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch

for batch in chunks(range(7), 3):
    print(batch)
```

```output
[0, 1, 2]
[3, 4, 5]
[6]
```

A generator *expression* is for a filter-and-map in one line. A generator
*function* with `yield` is for anything that needs state, branching or
clean-up — and it is lazy in exactly the same way.

## When the list is right

```python
data = [n for n in range(5)]

print("indexing:", data[2], data[-1])
print("length:  ", len(data))
print("twice:   ", sum(data), sum(data))
print("sorting: ", sorted(data, reverse=True))
print("slicing: ", data[1:3])
```

```output
indexing: 2 4
length:   5
twice:    10 10
sorting:  [4, 3, 2, 1, 0]
slicing:  [1, 2]
```

Use the brackets when you need to index, measure, sort, slice, or iterate more
than once. Converting a generator for each of those defeats the point.

## Choosing

| Situation | Use |
| --- | --- |
| Feeding `sum`, `any`, `all`, `max`, `min`, `join` | generator |
| Reading a large file or a stream | generator |
| You may stop before the end | generator |
| An infinite sequence | generator |
| You need `len`, indexing, slicing or sorting | list |
| You will iterate it more than once | list |
| A few dozen items you use immediately | either — pick the clearer one |

The default worth forming: a generator inside a function call, a list when you
are storing the result in a variable you will use again.

:::keypoints
- Brackets build everything now; parentheses build it as you ask.
- A generator is consumed: the second pass over it finds nothing, with no error.
- Use a generator for one pass over something large, or endless.
- Use a list when you need it twice, need its length, or need to index it.
- `sum(x for x in xs)` needs no extra brackets — the call's own are enough.
:::
