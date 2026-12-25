---
title: append vs extend in Python
description: Why append puts a whole list inside your list, what extend does with a string, and the four ways to add items with the right one for each.
kind: concept
track: python
slug: append-vs-extend
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: append adds exactly one item, whatever it is. extend walks an iterable and adds each of its elements. So appending a list nests it; extending with a string adds one character per letter.
related:
  - sort-vs-sorted
  - list-vs-tuple
faq:
  - question: What do they return?
    answer: Neither returns anything. Both change the list in place and return None, so assigning the result throws your list away.
  - question: Is extend the same as the plus operator?
    answer: Almost. extend changes the list in place; a + b builds a new list. += on a list behaves like extend.
  - question: Which is faster for adding many items?
    answer: extend, because it can size the list once instead of growing it on every append. For a single item append is faster, having nothing to iterate.
  - question: Why did extend turn my string into letters?
    answer: Because a string is an iterable of characters, and extend adds each element of whatever you give it. Use append for a whole string.
---

```python add.py
first = ["a", "b"]
second = ["a", "b"]

first.append(["c", "d"])
second.extend(["c", "d"])

print("append:", first)
print("extend:", second)
```

```output
append: ['a', 'b', ['c', 'd']]
extend: ['a', 'b', 'c', 'd']
```

`append` added **one** item, which happened to be a list. `extend` added each
element of that list separately.

**The short version**

| | `append(x)` | `extend(xs)` |
| --- | --- | --- |
| Adds | Exactly **one** item, whatever it is | **Each element** of an iterable |
| `a = [1]; a.?([2, 3])` | `[1, [2, 3]]` | `[1, 2, 3]` |
| Given a string | Adds the whole string | Adds each **character** |
| Returns | `None` | `None` |
| Length grows by | 1 | `len(xs)` |

## One item, or each item

```python
items = [1, 2]

items.append(3)
print("append a number:  ", items)

items.extend([4, 5])
print("extend with a list:", items)

items.append([6, 7])
print("append a list:    ", items, "length", len(items))
```

```output
append a number:   [1, 2, 3]
extend with a list: [1, 2, 3, 4, 5]
append a list:     [1, 2, 3, 4, 5, [6, 7]] length 6
```

Length is the quick diagnostic. `append` always adds exactly one to `len`,
whatever you pass it. `extend` adds as many as the iterable yields.

## The string trap

```python
words = ["hello"]

words.extend("world")
print(words)

words = ["hello"]
words.append("world")
print(words)
```

```output
['hello', 'w', 'o', 'r', 'l', 'd']
['hello', 'world']
```

A string is an iterable of characters, and `extend` has no way to know you
meant it as one value. This is the most common way the two get confused, and
it fails silently — you get a longer list, not an error.

The same applies to any iterable:

```python
collected = []
collected.extend({"a": 1, "b": 2})
print("a dict extends to its keys:", collected)

collected = []
collected.extend(range(3))
print("a range extends to numbers:", collected)

collected = []
collected.extend({3, 1, 2})
print("a set extends unordered:   ", sorted(collected))

numbers = [1]
try:
    numbers.extend(5)
except TypeError as error:
    print(f"a non-iterable fails: {error}")
```

```output
a dict extends to its keys: ['a', 'b']
a range extends to numbers: [0, 1, 2]
a set extends unordered:    [1, 2, 3]
a non-iterable fails: 'int' object is not iterable
```

`extend(5)` raising is the one case where the mistake is loud.

## Both return None

```python
items = [1, 2]

result = items.append(3)
print("append returned:", result)
print("but the list changed:", items)

items = ["a"]
items = items.extend(["b"])
print("reassigning destroys it:", items)
```

```output
append returned: None
but the list changed: [1, 2, 3]
reassigning destroys it: None
```

The first two lines are the normal case: the method changed the list and
handed back nothing.

The third is the bug that looks like working code. `items = items.extend([...])`
reads like every other expression you write, and it replaces your list with
`None`. The next line that touches `items` fails with
`'NoneType' object has no attribute ...`, several steps away from the cause.

Every list method that changes the list in place behaves this way —
`append`, `extend`, `insert`, `sort`, `reverse`, `remove`, `clear`. None of
them return the list.

## extend, plus, and plus-equals

```python
a = [1, 2]
b = a

a.extend([3])
print("extend mutates: ", a, b, a is b)

a = [1, 2]
b = a
a = a + [3]
print("plus rebinds:   ", a, b, a is b)

a = [1, 2]
b = a
a += [3]
print("plus-equals mutates:", a, b, a is b)
```

```output
extend mutates:  [1, 2, 3] [1, 2, 3] True
plus rebinds:    [1, 2, 3] [1, 2] False
plus-equals mutates: [1, 2, 3] [1, 2, 3] True
```

`+` is the only one of the three that leaves the original alone. `+=` on a
list is `extend`, not `a = a + b` — which surprises people who expect the two
to be the same.

## The four ways to add

```python
items = ["a", "b", "c"]

items.append("d")
print("append, at the end:   ", items)

items.insert(1, "x")
print("insert, at a position:", items)

items.extend(["y", "z"])
print("extend, many at once: ", items)

items[1:1] = ["p", "q"]
print("slice assignment:     ", items)
```

```output
append, at the end:    ['a', 'b', 'c', 'd']
insert, at a position: ['a', 'x', 'b', 'c', 'd']
extend, many at once:  ['a', 'x', 'b', 'c', 'd', 'y', 'z']
slice assignment:      ['a', 'p', 'q', 'x', 'b', 'c', 'd', 'y', 'z']
```

`insert(0, x)` is worth a warning: it shifts every other element, so building
a list by inserting at the front is O(n²). Use `collections.deque` if you need
to add at both ends.

## Flattening: the real use for extend

```python
rows = [[1, 2], [3, 4], [5, 6]]

flat = []
for row in rows:
    flat.extend(row)
print("extend in a loop:", flat)

print("comprehension:   ", [n for row in rows for n in row])

import itertools
print("itertools.chain: ", list(itertools.chain.from_iterable(rows)))

nested = []
for row in rows:
    nested.append(row)
print("append keeps nesting:", nested)
```

```output
extend in a loop: [1, 2, 3, 4, 5, 6]
comprehension:    [1, 2, 3, 4, 5, 6]
itertools.chain:  [1, 2, 3, 4, 5, 6]
append keeps nesting: [[1, 2], [3, 4], [5, 6]]
```

All three flattening forms are correct. `chain.from_iterable` is the one that
does not build intermediate lists, which matters when the rows are large or
come from a generator.

## The rule

| You have | Use |
| --- | --- |
| One item to add | `append` |
| An iterable whose elements you want | `extend` |
| A whole list you want as a single element | `append` |
| A string you want kept whole | `append` |
| To add at a position | `insert`, or slice assignment |
| A new list rather than a changed one | `a + b` |

:::keypoints
- `append` adds one item; `extend` adds each item of what you give it.
- Appending a list nests it — that is the commonest mix-up.
- `extend("abc")` adds three characters, because a string is iterable.
- Both change the list in place and return `None`.
- `a += b` is `extend`; `a = a + b` builds a new list instead.
:::
