---
title: Python lists
description: Making and changing lists, the methods that return None, list comprehensions, and why appending is cheap while inserting at the front is not.
kind: lesson
track: python
block: C · Data structures
order: 16
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A list is an ordered, changeable sequence. You add with append, remove with remove or pop, and build new lists from old ones with a comprehension. Methods that change the list in place return None, not the list.
faq:
  - question: Why does my sorted list become None?
    answer: Because sort() changes the list in place and returns None, so names = names.sort() throws the list away. Either call names.sort() on its own line, or use sorted(names), which returns a new list.
  - question: What is a list comprehension?
    answer: A one-line way to build a list from another iterable — [x * 2 for x in numbers]. It is faster than an append loop and, kept to one line, easier to read.
  - question: append or extend?
    answer: append adds one item, so appending a list nests it. extend adds each item of the other list. a.append([1,2]) gives [[1,2]]; a.extend([1,2]) gives [1,2].
  - question: Is insert(0, x) slow?
    answer: Yes, relative to append — every other item shifts up one place. For a queue, use collections.deque, which adds and removes at both ends cheaply.
---

A list holds items in order, and you can change it after it is made.

## Making and changing

```python shopping.py
items = ["bread", "milk"]

items.append("eggs")             # one item on the end
items.insert(0, "tea")           # at a position
items.extend(["jam", "rice"])    # several
print(items)

items.remove("milk")             # by value, first match only
last = items.pop()               # by position, default the end
print(items, "| popped:", last)
print(len(items), "bread" in items)
```

```output
['tea', 'bread', 'milk', 'eggs', 'jam', 'rice']
['tea', 'bread', 'eggs', 'jam'] | popped: rice
4 True
```

## Sorting — the trap

```python
names = ["ravi", "ana", "mei"]

print(sorted(names))             # returns a new list
print(names)                     # original untouched

names.sort()                     # changes in place
print(names)

broken = names.sort()            # returns None!
print(broken)
```

```output
['ana', 'mei', 'ravi']
['ravi', 'ana', 'mei']
['ana', 'mei', 'ravi']
None
```

`sort`, `append`, `reverse`, `extend` and `insert` all change the list and return
`None`. `sorted` and `reversed` leave it alone and give you something new.

## Comprehensions

```python
numbers = [1, 2, 3, 4, 5]

doubled = [n * 2 for n in numbers]
evens = [n for n in numbers if n % 2 == 0]
labels = [f"#{n}" for n in numbers if n > 3]

print(doubled)
print(evens)
print(labels)
```

```output
[2, 4, 6, 8, 10]
[2, 4]
['#4', '#5']
```

Read it left to right: *what to collect*, *where from*, *which ones*. This is the
normal way to build a list in Python — an append loop is longer and slower.

## Why it works

A list is a block of slots holding references, with spare room at the end. That
one implementation detail explains its whole performance character.

**Appending is cheap** — write into the next spare slot. Occasionally the block is
full and a bigger one is allocated, but averaged out it is constant work.

**Inserting or removing at the front is not** — every later item shifts one place.
On a list of a million, `insert(0, x)` moves a million references.

```python
from collections import deque

queue = deque(["a", "b"])
queue.appendleft("start")        # cheap at both ends
queue.append("end")
print(list(queue))
```

```output
['start', 'a', 'b', 'end']
```

**Searching is a scan.** `x in list` looks at each item until it finds one, so it
gets slower as the list grows. When you are repeatedly asking "is this in there",
a `set` answers in one step regardless of size.

## Common mistakes

**`names = names.sort()`** — now `None`. Call `sort()` as its own statement, or
use `sorted()`.

**`append` when you meant `extend`.** Appending a list gives you a list inside a
list.

**Removing while looping.** Items get skipped; build a new list instead.

**`list * n` with a nested list.** `[[0]] * 3` gives three references to the
*same* inner list, so changing one changes all three. Use a comprehension:
`[[0] for _ in range(3)]`.

## Practice

```python
grid = [[0]] * 3
grid[0][0] = 9
print(grid)

grid2 = [[0] for _ in range(3)]
grid2[0][0] = 9
print(grid2)
```

<details><summary>Answer</summary>

`[[9], [9], [9]]` then `[[9], [0], [0]]`. Multiplying a list copies the
*reference* three times, so all three rows are one object. The comprehension
builds a separate inner list each pass.

</details>
