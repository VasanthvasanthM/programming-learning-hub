---
title: Looping over collections
description: The idiomatic way to walk lists, dicts and files, what an iterator actually is, and why a generator lets you process more data than fits in memory.
kind: lesson
track: python
block: C · Data structures
order: 21
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Every collection in Python can hand out an iterator, and a for loop just keeps asking it for the next item. That one interface is why the same loop works on a list, a dict, a file and a generator.
faq:
  - question: What is the difference between iterable and iterator?
    answer: An iterable can produce an iterator — a list is iterable. An iterator is the thing that actually yields items one at a time and remembers where it is. Iterators are consumed; iterables usually are not.
  - question: Why is my generator empty the second time?
    answer: Because an iterator is used up. Once it has yielded everything it yields nothing more. Call the generator function again for a fresh one, or keep the items in a list if you need them twice.
  - question: When should I use a generator instead of a list?
    answer: When the sequence is large, infinite, or you only need one pass. A generator holds one item at a time, so it can process a file of any size in constant memory.
  - question: How do I loop over two collections at once?
    answer: zip(a, b) pairs them up and stops at the shorter. Add strict=True when different lengths would be a bug, and use enumerate when you want positions rather than a second collection.
---

Every collection type in Python is walked the same way, because they all answer
the same question: **what is the next item?**

## The same loop, different collections

| Looping over | Gives you |
| --- | --- |
| A list or tuple | Each item |
| A string | Each character |
| A dict | Each **key** |
| `d.values()` | Each value |
| `d.items()` | Each `(key, value)` pair |
| A set | Each item, order unspecified |
| An open file | Each line, newline included |

```python walk.py
for item in ["a", "b"]:
    print("list", item)

for ch in "hi":
    print("str", ch)

for key in {"x": 1, "y": 2}:
    print("dict key", key)

for key, value in {"x": 1}.items():
    print("pair", key, value)

for item in (1, 2):
    print("tuple", item)
```

```output
list a
list b
str h
str i
dict key x
dict key y
pair x 1
tuple 1
tuple 2
```

## The tools worth knowing

```python
items = ["a", "b", "c"]
scores = [10, 20]

print(list(enumerate(items)))
print(list(zip(items, scores)))
print(list(reversed(items)))
print(sorted([3, 1, 2]))
print(list(enumerate(items, start=1)))
```

```output
[(0, 'a'), (1, 'b'), (2, 'c')]
[('a', 10), ('b', 20)]
['c', 'b', 'a']
[1, 2, 3]
[(1, 'a'), (2, 'b'), (3, 'c')]
```

:::warning
`zip` stopped at two pairs. The shorter input wins, **silently**. Pass
`strict=True` when differing lengths would be a bug.
:::

## Why it works

A `for` loop does exactly two things:

1. Calls `iter(collection)` to get an **iterator**.
2. Calls `next()` on it until it says there is nothing left.

You can do it by hand, which makes the machinery visible:

```python
it = iter(["a", "b"])
print(next(it))
print(next(it))
try:
    next(it)
except StopIteration:
    print("StopIteration — the loop would end here")
```

```output
a
b
StopIteration — the loop would end here
```

That is the entire protocol. Anything implementing it can be looped over — which
is why a file works the same way as a list:

```python
from io import StringIO

fake_file = StringIO("line one\nline two\n")
for line in fake_file:
    print(line.rstrip())
```

```output
line one
line two
```

### Iterators are consumed

An iterator remembers where it is, and when it is done it stays done:

```python
numbers = (n for n in range(3))      # a generator
print(list(numbers))
print(list(numbers))                 # already used up
```

```output
[0, 1, 2]
[]
```

The second `list()` is empty, with no error.

| | Iterable | Iterator |
| --- | --- | --- |
| Example | `list`, `str`, `dict` | `zip(...)`, a generator, `iter(x)` |
| Can be looped twice | Yes | No — it is used up |
| Knows its length | Usually | No |

:::tip
If you need the items twice, keep them in a list: `items = list(gen)`.
:::

## Generators: more data than fits in memory

```python
def squares(n):
    for i in range(n):
        yield i * i

gen = squares(5)
print(type(gen).__name__)
print(sum(squares(5)))
print([s for s in squares(4)])
```

```output
generator
30
[0, 1, 4, 9]
```

`yield` hands back one value and **pauses** the function until the next item is
asked for. Nothing is stored, so `squares(10_000_000)` costs the same memory as
`squares(5)`.

| Use a list when | Use a generator when |
| --- | --- |
| You need it more than once | One pass is enough |
| You need `len()` or indexing | The sequence is huge or endless |
| It is small | It would not fit in memory |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Looping a dict expecting values | You get keys | `.values()` or `.items()` |
| Reusing a consumed generator | Empty the second time, no error | `items = list(gen)` |
| `zip` on different lengths | Silently stops at the shorter | `zip(a, b, strict=True)` |
| `len(generator)` | `TypeError` | There is no length without consuming it |

## Practice

```python
pairs = zip([1, 2, 3], "ab")
print(list(pairs))
print(list(pairs))
```

<details><summary>Answer</summary>

`[(1, 'a'), (2, 'b')]` then `[]`. Two things at once: `zip` stopped at the
shorter input, and `zip` returns an iterator, so the second `list()` finds it
already consumed.

</details>

:::keypoints
- A `for` loop calls `iter()` once and `next()` until `StopIteration`.
- One protocol is why lists, strings, dicts, files and generators all loop alike.
- An iterator is consumed; an iterable usually is not.
- `yield` makes a generator that holds one item at a time, so size stops mattering.
:::
