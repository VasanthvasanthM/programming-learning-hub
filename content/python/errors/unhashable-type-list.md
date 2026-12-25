---
title: "TypeError: unhashable type: 'list'"
description: Why a list cannot be a dictionary key or a set member, what hashable really means, and the three places this error appears.
kind: error
track: python
slug: unhashable-type-list
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You used a list where Python needed something hashable — as a dictionary key, as a set member, or inside another set. Lists can change, and a key that can change would be lost by the lookup that stored it, so Python refuses.
related:
  - keyerror
  - nonetype-not-subscriptable
faq:
  - question: What does hashable mean?
    answer: An object is hashable if it has a hash value that never changes and it can be compared for equality. Numbers, strings, tuples of hashables and frozensets are hashable; lists, dicts and sets are not.
  - question: How do I use a list as a key?
    answer: Convert it to a tuple — tuple(my_list). The contents are the same and the result cannot change, which is exactly what the dictionary needs.
  - question: Why is a tuple hashable but a list is not?
    answer: Because a tuple cannot be changed after it is built, so its hash is stable. A tuple containing a list is the exception — it is unhashable too, because the list inside it can still change.
  - question: Can my own class be a dictionary key?
    answer: Yes by default, using identity. If you define __eq__ you must also define __hash__, or Python sets __hash__ to None and your objects become unhashable.
---

```python keys.py
seen = {}
seen[["north", 2]] = "ok"
```

```output
Traceback (most recent call last):
  File "keys.py", line 2, in <module>
    seen[["north", 2]] = "ok"
    ~~~~^^^^^^^^^^^^^^
TypeError: unhashable type: 'list'
```

**Which cause is yours?**

| What you are doing | Likely cause | Jump to |
| --- | --- | --- |
| `d[my_list] = x` | A list as a dictionary key | [Cause 1](#cause-1-a-list-as-a-dictionary-key) |
| `{my_list, other}` or `set_of.add(my_list)` | A list inside a set | [Cause 2](#cause-2-a-list-inside-a-set) |
| A tuple key that still fails | The tuple contains a list | [Cause 3](#cause-3-a-tuple-that-contains-a-list) |
| Your own class, which worked before | You defined `__eq__` | [Cause 4](#cause-4-your-own-class-after-defining-eq) |

## Cause 1 · a list as a dictionary key

```python
seen = {}

seen[("north", 2)] = "ok"         # a tuple works
print(seen)

coords = ["north", 2]
seen[tuple(coords)] = "converted"
print(seen[("north", 2)])
```

```output
{('north', 2): 'ok'}
converted
```

`tuple(my_list)` is the fix almost every time: same contents, unchangeable.

## Cause 2 · a list inside a set

```python
try:
    unique = {[1, 2], [3]}
except TypeError as error:
    print("TypeError:", error)

unique = {(1, 2), (3,)}
print(sorted(unique))

rows = [[1, 2], [1, 2], [3]]
print(sorted({tuple(row) for row in rows}))
```

```output
TypeError: unhashable type: 'list'
[(1, 2), (3,)]
[(1, 2), (3,)]
```

Deduplicating a list of lists is the usual reason to meet this. Convert each
row to a tuple first.

## Cause 3 · a tuple that contains a list

```python
ok = ("north", 2)
print(hash(ok) is not None)

bad = ("north", [2])
try:
    hash(bad)
except TypeError as error:
    print("TypeError:", error)
```

```output
True
TypeError: unhashable type: 'list'
```

A tuple is hashable only if everything inside it is. The tuple's own slots
cannot change, but the list inside one still can — so the hash would not be
stable.

## Cause 4 · your own class, after defining __eq__

```python
class Tag:
    def __init__(self, name):
        self.name = name
    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name

try:
    {Tag("a")}
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: unhashable type: 'Tag'
```

Defining `__eq__` sets `__hash__` to `None`, because two objects that compare
equal must hash the same and the default hash is based on identity. Define both:

```python
class Tag:
    def __init__(self, name):
        self.name = name
    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name
    def __hash__(self):
        return hash(self.name)        # the same field __eq__ uses

print(len({Tag("a"), Tag("a")}))
```

```output
1
```

## Why Python refuses

A dictionary decides where to put a value by hashing the key. If the key could
change afterwards, its hash would change, and the entry would still be sitting
at the old position — unreachable, but present.

This demonstrates it with a mutable object that *is* hashable, which Python
allows for your own classes:

```python
class Box:
    def __init__(self, value):
        self.value = value
    def __hash__(self):
        return hash(self.value)
    def __eq__(self, other):
        return isinstance(other, Box) and self.value == other.value

box = Box(1)
store = {box: "found me"}
print(store[box])

box.value = 2                      # the hash just changed
print(box in store)                # the entry is now unreachable
print(len(store))
```

```output
found me
False
1
```

The entry is still in the dictionary, and nothing can find it. That is the
corruption the ban on list keys prevents.

## How to fix it, in one line

| You have | Use |
|---|---|
| a list as a key | `tuple(my_list)` |
| a list of lists to deduplicate | `{tuple(row) for row in rows}` |
| a set as a member of a set | `frozenset(my_set)` |
| a dict as a key | `tuple(sorted(d.items()))` |
| your own class | define `__hash__` alongside `__eq__`, or use `@dataclass(frozen=True)` |

:::keypoints
- Dict keys and set members must be hashable, which means their value cannot change.
- `tuple(my_list)` is the one-line fix — the same contents, frozen.
- A tuple is hashable only if everything inside it is: a tuple holding a list is not.
- Defining `__eq__` removes the inherited `__hash__`; define `__hash__` over the same fields.
- `frozenset` is the hashable form of a set, for when the key is itself a set of things.
:::
