---
title: "IndexError: list index out of range"
description: Why Python raises IndexError, the three causes including the off-by-one and the empty list, and why a slice never raises the same error.
kind: error
track: python
slug: indexerror-list-index-out-of-range
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You asked for a position that does not exist. Valid positions run from 0 to len(items) - 1, so the last item is items[-1] and items[len(items)] is always one too far — which is the single most common version of this error.
related:
  - keyerror
  - nonetype-not-subscriptable
  - zerodivisionerror
faq:
  - question: Why is the last index len minus one?
    answer: Because counting starts at zero. A list of three items has positions 0, 1 and 2, so items[3] is past the end. Use items[-1] for the last one and avoid the arithmetic entirely.
  - question: Why does a slice not raise this?
    answer: Because a slice describes a region and an empty overlap is a legitimate answer, while an index asks for one specific item. items[5:10] on a short list gives [], and items[5] raises.
  - question: How do I safely get the first item?
    answer: Check the list first — if items: — or use next(iter(items), default) which returns your default on an empty sequence instead of raising.
  - question: Does this happen with strings and tuples?
    answer: Yes, with the same cause. The message differs slightly — "string index out of range" — but the fix is identical.
---

```python items.py
items = ["a", "b", "c"]
print(items[3])
```

```output
Traceback (most recent call last):
  File "items.py", line 2, in <module>
    print(items[3])
          ~~~~~^^^
IndexError: list index out of range
```

Three items means positions 0, 1 and 2. There is no position 3.

**Which cause is yours?**

| What you know about the list | Likely cause | Jump to |
| --- | --- | --- |
| It has items, and the index is its length | Off by one | [Cause 1](#cause-1-off-by-one) |
| It may have nothing in it | The list is empty | [Cause 2](#cause-2-the-list-is-empty) |
| You are removing items as you loop | It changed while you walked it | [Cause 3](#cause-3-the-list-changed-while-you-were-walking-it) |

## Cause 1 · off by one

```python
items = ["a", "b", "c"]

print(len(items))
print(items[len(items) - 1])     # the last one
print(items[-1])                 # the same, without arithmetic

try:
    print(items[len(items)])
except IndexError as error:
    print("IndexError:", error)
```

```output
3
c
c
IndexError: list index out of range
```

`items[len(items)]` is always one too far. Use `items[-1]`.

The same mistake inside a loop:

```python
items = ["a", "b", "c"]

for i in range(len(items)):
    print(i, items[i])           # correct: range stops before len

try:
    for i in range(len(items) + 1):
        print(items[i])
except IndexError as error:
    print("IndexError:", error)
```

```output
0 a
1 b
2 c
a
b
c
IndexError: list index out of range
```

Better still, do not index at all:

```python
items = ["a", "b", "c"]
for item in items:
    print(item)
for i, item in enumerate(items):
    print(i, item)
```

```output
a
b
c
0 a
1 b
2 c
```

## Cause 2 · the list is empty

```python
def first(items):
    return items[0]

print(first(["a"]))

try:
    first([])
except IndexError as error:
    print("IndexError:", error)
```

```output
a
IndexError: list index out of range
```

An empty list has no position 0. This usually means an earlier step produced
nothing — a filter that matched nothing, a file with no rows, an API that
returned an empty array.

```python
items = []

print(items[0] if items else "no items")
print(next(iter(items), "no items"))
print(items[:1])                     # a slice gives [] rather than raising
```

```output
no items
no items
[]
```

## Cause 3 · the list changed while you were walking it

```python
items = ["a", "b", "c", "d"]

for i in range(len(items)):
    try:
        if items[i] == "b":
            items.remove("b")
        print(i, items[i])
    except IndexError as error:
        print("IndexError at", i, "-", error)
```

```output
0 a
1 c
2 d
IndexError at 3 - list index out of range
```

`range(len(items))` was fixed at four before the loop started, but the list
shrank to three. Build a new list instead of removing while iterating:

```python
items = ["a", "b", "c", "d"]
items = [item for item in items if item != "b"]
print(items)
```

```output
['a', 'c', 'd']
```

## How to find which one it is, in 20 seconds

1. Print `len(the_list)` and the index you used, on the line above the failure.
2. If the length is 0, the bug is upstream — something produced nothing.
3. If the index equals the length, it is the off-by-one; use `-1` or `enumerate`.
4. If the length changes inside the loop, stop mutating while iterating.

## Why a slice behaves differently

```python
items = ["a", "b", "c"]

print(items[1:99])
print(items[99:])
print(items[0:1])
```

```output
['b', 'c']
[]
['a']
```

No errors. A slice asks for a region, and an empty overlap is a valid answer —
which makes `items[:1]` a neat way to take "the first item if there is one".

:::keypoints
- Valid indexes run from `0` to `len(x) - 1`, so the length itself is always out of range.
- Prefer `for item in items:` over indexing — most of these errors cannot happen then.
- An empty list makes **every** index invalid, including `[0]`.
- Never remove from the list you are looping over; build a new one.
- A slice never raises: `items[5:10]` on a short list gives `[]`.
:::
