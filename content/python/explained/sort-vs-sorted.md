---
title: sort vs sorted in Python
description: Which one changes your list, which one returns a new one, why one of them returns None, and how key, reverse and stability work in both.
kind: concept
track: python
slug: sort-vs-sorted
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: "`list.sort()` reorders the list in place and returns None. `sorted(x)` leaves the original alone and returns a new list — and it accepts any iterable, not only a list."
related:
  - append-vs-extend
  - list-vs-tuple
faq:
  - question: Why does my list become None after sorting?
    answer: Because you wrote items = items.sort(). sort returns None by design, to signal that it changed the list rather than producing a new one. Use sorted if you want a value back.
  - question: Which is faster?
    answer: sort, slightly, because sorted has to copy the input first. The difference only matters for very large lists.
  - question: Can I sort a dictionary?
    answer: Not in place. sorted(d) gives the keys in order; sorted(d.items()) gives pairs. Build a new dict from the result if you want an ordered one.
  - question: Is the sort stable?
    answer: Yes, both of them. Items that compare equal keep their original relative order, which is what makes sorting twice a valid way to sort by two keys.
---

```python ordering.py
numbers = [3, 1, 2]

new_list = sorted(numbers)
print("sorted() returns:", new_list, " original:", numbers)

returned = numbers.sort()
print("sort() returns:  ", returned, " original:", numbers)
```

```output
sorted() returns: [1, 2, 3]  original: [3, 1, 2]
sort() returns:   None  original: [1, 2, 3]
```

Two lines, the whole difference. One produces a value and leaves the list
alone; the other changes the list and produces nothing.

**The short version**

| | `items.sort()` | `sorted(items)` |
| --- | --- | --- |
| Changes the original | Yes, in place | No |
| Returns | `None` | A new **list** |
| Works on | Lists only | Anything iterable |
| `x = items.sort()` | `x` is `None` — a bug | Correct |
| Memory | No extra list | A second list |

## Side by side

| | `list.sort()` | `sorted(iterable)` |
| --- | --- | --- |
| Changes the original | yes | no |
| Returns | `None` | a new `list` |
| Works on | lists only | any iterable |
| Memory | no copy | copies the input |
| `key`, `reverse` | yes | yes |

## sorted takes anything iterable

```python
print(sorted("banana"))
print(sorted((3, 1, 2)))
print(sorted({"b": 2, "a": 1}))
print(sorted({"b": 2, "a": 1}.items()))
print(sorted({3, 1, 2}))
print(sorted(x * x for x in [3, 1, 2]))

try:
    (3, 1, 2).sort()
except AttributeError as error:
    print(f"tuples have no sort: {error}")
```

```output
['a', 'a', 'a', 'b', 'n', 'n']
[1, 2, 3]
['a', 'b']
[('a', 1), ('b', 2)]
[1, 2, 3]
[1, 4, 9]
tuples have no sort: 'tuple' object has no attribute 'sort'
```

Note that `sorted` always returns a **list**, whatever went in. Sorting a
string gives a list of characters, not a string — `"".join(sorted(s))` if you
wanted one back.

## The None bug

```python
names = ["ravi", "ana", "lin"]

names = names.sort()
print("after reassigning:", names)

try:
    names.append("sam")
except AttributeError as error:
    print(f"{type(error).__name__}: {error}")
```

```output
after reassigning: None
AttributeError: 'NoneType' object has no attribute 'append'
```

The error arrives at the `append`, not at the `sort`. That distance is what
makes this one hard to spot in a long function — see
[AttributeError: 'NoneType'](/python/errors/attributeerror-nonetype/).

Python returns `None` from in-place methods on purpose: it makes
`a = b.sort()` fail loudly rather than quietly give you a second reference to
the same mutated list.

## key: sort by something other than the value

```python
words = ["banana", "Fig", "apple", "cherry"]

print(sorted(words))
print(sorted(words, key=str.lower))
print(sorted(words, key=len))
print(sorted(words, key=lambda w: (len(w), w.lower())))
```

```output
['Fig', 'apple', 'banana', 'cherry']
['apple', 'banana', 'cherry', 'Fig']
['Fig', 'apple', 'banana', 'cherry']
['Fig', 'apple', 'banana', 'cherry']
```

The first line puts `Fig` first because capital letters sort before lowercase
ones by code point. `key=str.lower` is the fix.

The last line is the two-key pattern: return a tuple, and Python compares the
first element, then the second only where the first ties.

`key` is called **once per element**, not once per comparison, so an expensive
key function is still cheap:

```python
calls = []

def noisy_key(value):
    calls.append(value)
    return value

sorted([3, 1, 2, 5, 4], key=noisy_key)
print("elements:", 5, "key calls:", len(calls))
```

```output
elements: 5 key calls: 5
```

## Sorting objects

```python
from operator import attrgetter, itemgetter

people = [
    {"name": "Ravi", "age": 30},
    {"name": "Ana", "age": 25},
    {"name": "Lin", "age": 30},
]

print([p["name"] for p in sorted(people, key=itemgetter("age"))])
print([p["name"] for p in sorted(people, key=lambda p: (-p["age"], p["name"]))])

class User:
    def __init__(self, name, age):
        self.name, self.age = name, age

users = [User("Ravi", 30), User("Ana", 25)]
print([u.name for u in sorted(users, key=attrgetter("age"))])
```

```output
['Ana', 'Ravi', 'Lin']
['Lin', 'Ravi', 'Ana']
['Ana', 'Ravi']
```

`itemgetter` and `attrgetter` are faster than the equivalent lambda and read
better. Negating a number is the trick for "descending on this key, ascending
on that one" in a single pass.

## Stability, and why it matters

```python
from operator import itemgetter

records = [("b", 3), ("a", 2), ("b", 1), ("a", 4)]

print("original:      ", records)
print("by letter only:", sorted(records, key=itemgetter(0)))
print("number, then letter:", sorted(sorted(records, key=itemgetter(1)), key=itemgetter(0)))
```

```output
original:       [('b', 3), ('a', 2), ('b', 1), ('a', 4)]
by letter only: [('a', 2), ('a', 4), ('b', 3), ('b', 1)]
number, then letter: [('a', 2), ('a', 4), ('b', 1), ('b', 3)]
```

Look at the `b` pairs. Sorting by letter alone left them as `3, 1` — their
original relative order — because the sort is **stable** and never reorders
items whose keys compare equal.

That guarantee is what makes the third line work. Sort by the minor key
first, then by the major key, and the minor ordering survives inside each
group. It is the standard way to sort by several keys when a single tuple key
would be awkward.

## reverse, and sorting descending

```python
numbers = [3, 1, 2]

print(sorted(numbers, reverse=True))
print(sorted(numbers, key=lambda n: -n))
print(list(reversed(sorted(numbers))))

words = ["bb", "a", "ccc"]
print(sorted(words, key=len, reverse=True))
```

```output
[3, 2, 1]
[3, 2, 1]
[3, 2, 1]
['ccc', 'bb', 'a']
```

Prefer `reverse=True` — it preserves stability, whereas reversing afterwards
also reverses the order of equal elements.

## Choosing

| You want | Use |
| --- | --- |
| The list reordered, nothing else needs the old order | `items.sort()` |
| A sorted copy, original untouched | `sorted(items)` |
| To sort a tuple, string, dict or generator | `sorted(...)` |
| To sort inside an expression or a comprehension | `sorted(...)` |
| Only the few smallest or largest | `heapq.nsmallest` / `nlargest` |

When in doubt use `sorted`. A function that quietly reorders a list its caller
passed in is a surprising function.

:::keypoints
- `.sort()` reorders in place and returns `None`; `sorted()` returns a new list.
- `names = names.sort()` throws the list away — the single commonest mistake here.
- `sorted()` accepts any iterable, including a dict, a set and a generator.
- `key=` chooses what to sort on; `reverse=True` flips the order.
- Both are stable, so sorting twice is how you sort by two fields.
:::
