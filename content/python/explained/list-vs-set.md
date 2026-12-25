---
title: list vs set in Python
description: Why `in` is thousands of times faster on a set, what you give up to get that, and the three questions that decide which one you need.
kind: concept
track: python
slug: list-vs-set
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A set hashes its contents, so membership is instant and duplicates are impossible. The cost is that it has no order, no indexing, and cannot hold anything unhashable such as a list.
related:
  - list-vs-tuple
  - why-lists-are-mutable-and-tuples-are-not
faq:
  - question: When should I switch a list to a set?
    answer: As soon as you write `in` against it inside a loop. That is the pattern that turns a fast program into a slow one as the data grows.
  - question: Does a set keep insertion order?
    answer: No. Dictionaries have kept insertion order since Python 3.7; sets never have. If you need order and uniqueness, use dict.fromkeys.
  - question: Can a set hold lists?
    answer: No, because a list is unhashable. Convert the inner lists to tuples first.
  - question: Is a set always better for lookups?
    answer: For more than a handful of items, yes. Below about five elements a list scan can win, and building the set costs one pass — so it only pays if you look things up more than once.
---

```python membership.py
names_list = ["ana", "ravi", "lin"]
names_set = {"ana", "ravi", "lin"}

print("ravi" in names_list, "ravi" in names_set)
print(names_list[0])

try:
    print(names_set[0])
except TypeError as error:
    print(f"{type(error).__name__}: {error}")
```

```output
True True
ana
TypeError: 'set' object is not subscriptable
```

Both answer the membership question. Only one answers it quickly, and only one
can be indexed.

**The short version**

| | `list` | `set` |
| --- | --- | --- |
| `x in collection` | Scans every item | **One step**, any size |
| Order | Kept | None |
| Duplicates | Allowed | Dropped |
| Indexing — `c[0]` | Yes | No |
| Can hold a list | Yes | No — items must be hashable |
| Empty literal | `[]` | `set()`, **not** `{}` |

## Why `in` is different

A list compares against each element in turn. A set hashes the value and looks
in one place.

```python
import time

values = list(range(100_000))
as_set = set(values)

start = time.perf_counter()
for _ in range(200):
    _ = 99_999 in values
list_time = time.perf_counter() - start

start = time.perf_counter()
for _ in range(200):
    _ = 99_999 in as_set
set_time = time.perf_counter() - start

print("the set was at least 100x faster:", set_time * 100 < list_time)
```

```output
the set was at least 100x faster: True
```

The page asserts a ratio rather than printing seconds, because the seconds
depend on the machine. The shape does not: a list scan is **O(n)** and grows
with the data, a set lookup is **O(1)** and does not.

That is the whole argument. Everything below is about what it costs you.

## Side by side

| | `list` | `set` |
| --- | --- | --- |
| `x in collection` | O(n) — scans | O(1) — hashes |
| Keeps order | yes | no |
| Allows duplicates | yes | no |
| Indexable, sliceable | yes | no |
| Can hold lists or dicts | yes | no — contents must be hashable |
| Syntax | `[1, 2]` | `{1, 2}` — and `set()` for empty |

## The empty-set trap

```python
empty_dict = {}
empty_set = set()

print(type(empty_dict), type(empty_set))
print(type({1, 2}), type({"a": 1}))
```

```output
<class 'dict'> <class 'set'>
<class 'set'> <class 'dict'>
```

`{}` is an empty **dict**. There is no literal for an empty set, so it has to
be `set()`.

## Duplicates and order

```python
raw = ["b", "a", "c", "a", "b"]

print("set drops duplicates and order:", sorted(set(raw)))
print("dict.fromkeys keeps order:     ", list(dict.fromkeys(raw)))
print("original is untouched:         ", raw)

print("count needs a list:", raw.count("a"))
print("set has no count:  ", hasattr(set(raw), "count"))
```

```output
set drops duplicates and order: ['a', 'b', 'c']
dict.fromkeys keeps order:      ['b', 'a', 'c']
original is untouched:          ['b', 'a', 'c', 'a', 'b']
count needs a list: 2
set has no count:   False
```

Note the first line is printed through `sorted`, deliberately. A set has no
order to print, and relying on how one happens to display is a bug waiting for
a different Python version.

`dict.fromkeys` is the idiom for "unique, in the order I first saw them".

## What sets do that lists cannot

```python
monday = {"ana", "ravi", "lin"}
tuesday = {"ravi", "lin", "sam"}

print("both days: ", sorted(monday & tuesday))
print("either day:", sorted(monday | tuesday))
print("monday only:", sorted(monday - tuesday))
print("exactly one day:", sorted(monday ^ tuesday))

print("is a subset:", {"ana"} <= monday)
print("no overlap: ", monday.isdisjoint({"zoe"}))
```

```output
both days:  ['lin', 'ravi']
either day: ['ana', 'lin', 'ravi', 'sam']
monday only: ['ana']
exactly one day: ['ana', 'sam']
is a subset: True
no overlap:  True
```

Doing any of those with lists means nested loops. With sets it is one
operator, and it runs at set speed.

## What cannot go in a set

```python
try:
    {[1, 2], [3, 4]}
except TypeError as error:
    print(f"{type(error).__name__}: {error}")

print(sorted({(1, 2), (3, 4)}))

try:
    {{"a": 1}}
except TypeError as error:
    print(f"dicts too: {error}")

print("frozenset can nest:", frozenset({1, 2}) in {frozenset({1, 2})})
```

```output
TypeError: unhashable type: 'list'
[(1, 2), (3, 4)]
dicts too: unhashable type: 'dict'
frozenset can nest: True
```

Convert inner lists to tuples, and inner sets to `frozenset`, and the problem
goes away.

## The pattern worth recognising

```python
allowed = ["admin", "editor", "viewer"] * 300
requests = ["editor", "guest", "admin"] * 50

slow = [r for r in requests if r in allowed]

allowed_set = set(allowed)
fast = [r for r in requests if r in allowed_set]

print("same answer:", slow == fast, len(fast))
```

```output
same answer: True 100
```

One extra line — `set(allowed)` — and the lookup inside the comprehension
stops scanning 900 items every time. This is the single highest-value
refactor in this entire comparison, and it is usually a one-line change.

Build the set **outside** the loop. Building it inside is worse than the list
you started with.

## Choosing

Three questions, in order:

1. **Do I need to look things up by value?** If yes, and more than a few
   times, use a set.
2. **Do duplicates matter?** If they must be kept, or counted, use a list.
3. **Does order matter?** If yes, use a list — or `dict.fromkeys` when you
   need unique *and* ordered.

If the answer is "I need fast lookup *and* order", you want a dict: keys give
you set-speed membership and insertion order at the same time.

:::keypoints
- The reason to pick a set is `in` — one step regardless of size, against a full scan.
- Sets have no order and no positions, so `my_set[0]` is an error.
- Items must be hashable: a tuple can go in, a list cannot.
- `{}` is an empty dict; `set()` is the empty set.
- A loop that scans a list to test membership is the pattern a set replaces.
:::
