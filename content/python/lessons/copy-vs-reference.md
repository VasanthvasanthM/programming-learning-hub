---
title: Copy vs reference
description: Why changing one list changed another, the difference between a shallow and a deep copy, and the mutable default argument that remembers across calls.
kind: lesson
track: python
block: C · Data structures
order: 22
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Assignment never copies — it points a second name at the same object. To get a separate list you must ask, with list(a), a.copy() or a[:], and even then the items inside are still shared.
faq:
  - question: Why did changing b also change a?
    answer: Because b = a made a second name for one list, not a second list. Use b = a.copy() when you want an independent one, and remember that only the outer list is copied.
  - question: What is the difference between shallow and deep copy?
    answer: A shallow copy duplicates the outer container and shares the items inside. A deep copy, from copy.deepcopy, duplicates everything recursively. Shallow is the default everywhere and is usually what you want.
  - question: Why is a mutable default argument dangerous?
    answer: Because the default is created once when the function is defined, not on each call, so a list default is shared by every call. Use None as the default and build the list inside.
  - question: Do I need to worry about this with numbers and strings?
    answer: No. They are immutable, so there is no in-place change for a second name to observe. The issue only arises with lists, dicts, sets and your own objects.
---

Assignment in Python points a name at an object. **It never copies the object.**

Almost every surprise on this page comes from that one sentence.

## Two names, one list

```python share.py
a = [1, 2, 3]
b = a
b.append(4)

print(a)
print(a is b)
```

```output
[1, 2, 3, 4]
True
```

`a is b` asks whether they are the **same object**, and they are. There was only
ever one list.

## Making an actual copy

| Want | Write |
| --- | --- |
| A second name for the same list | `b = a` |
| A new list, same items | `b = a.copy()`, `list(a)` or `a[:]` |
| A new list, new items all the way down | `b = copy.deepcopy(a)` |

```python
a = [1, 2, 3]

b = a.copy()        # or list(a), or a[:]
b.append(4)

print(a, b, a is b)
```

```output
[1, 2, 3] [1, 2, 3, 4] False
```

## Why it works — and why a copy is not enough

A list holds **references**, not the items themselves. Copying the list copies the
references, so both lists point at the same inner objects:

```python
rows = [[1, 2], [3, 4]]
shallow = rows.copy()

shallow[0].append(99)        # changing an inner list
print(rows)

shallow.append([5, 6])       # changing the outer list
print(rows)
```

```output
[[1, 2, 99], [3, 4]]
[[1, 2, 99], [3, 4]]
```

The inner change was visible through both names. The outer change was not.

| Change | Seen by the other name? |
| --- | --- |
| `shallow.append(...)` — the outer list | No |
| `shallow[0].append(...)` — an inner list | **Yes** |

That is exactly what "shallow" means, and it is the default for `copy()`,
`list()`, `a[:]` and `dict(d)`.

When you need everything duplicated:

```python
import copy

rows = [[1, 2], [3, 4]]
deep = copy.deepcopy(rows)
deep[0].append(99)

print(rows, deep)
```

```output
[[1, 2], [3, 4]] [[1, 2, 99], [3, 4]]
```

:::note
`deepcopy` is slower and can be surprising with objects holding connections or
open files. Reach for it deliberately, not by default.
:::

Immutable values sidestep the whole question:

```python
a = 5
b = a
b += 1
print(a, b)
```

```output
5 6
```

`b += 1` could not change the object `5`, so it made a new one and pointed `b` at
it. Numbers, strings and tuples all behave this way — which is why this lesson is
really about lists, dicts, sets and your own classes.

:::quiz
`dict(config)` makes a shallow copy. What does this print?

```python
config = {"ports": [80], "name": "web"}
backup = dict(config)

backup["ports"].append(443)
backup["name"] = "api"

print(config)
```

- [ ] `{'ports': [80, 443], 'name': 'api'}`
- [x] `{'ports': [80, 443], 'name': 'web'}`
- [ ] `{'ports': [80], 'name': 'web'}`
- [ ] `{'ports': [80], 'name': 'api'}`
> Two writes go through `backup` and only one of them reaches `config`. Assigning `backup["name"]` replaces an entry in the copied *outer* dict, which `config` does not share. Appending to `backup["ports"]` changes the list object itself — and both dicts hold a reference to that same list, because only the outer dict was duplicated.
:::

## The mutable default argument

```python
def add(item, basket=[]):          # created ONCE
    basket.append(item)
    return basket

print(add("a"))
print(add("b"))
print(add("c"))
```

```output
['a']
['a', 'b']
['a', 'b', 'c']
```

:::warning
The basket is not empty on the second call. The default is built **once**, when
the function is defined — not on each call — so every call that does not pass one
shares it.
:::

The fix is always the same:

```python
def add(item, basket=None):
    if basket is None:
        basket = []
    basket.append(item)
    return basket

print(add("a"))
print(add("b"))
```

```output
['a']
['b']
```

:::quiz
What does this print?

```python
def tally(word, seen={}):
    seen[word] = seen.get(word, 0) + 1
    return len(seen)

print(tally("a"), tally("b"), tally("a"))
```

- [ ] `1 1 1`
- [ ] `1 2 3`
- [x] `1 2 2`
- [ ] `1 1 2`
> The `{}` default is built once, when the `def` runs, so all three calls share one dict — which rules out `1 1 1`. But the function returns `len(seen)`, the number of distinct keys, and the third call increments the count already stored under `"a"` instead of adding a key. Three calls, two keys.
:::

## Passing to a function

```python
def wipe(items):
    items.clear()              # changes the caller's list

def rebind(items):
    items = []                 # only points the local name elsewhere
    return items

data = [1, 2, 3]
rebind(data)
print(data)
wipe(data)
print(data)
```

```output
[1, 2, 3]
[]
```

Python passes the **reference**. So inside a function:

| Doing this | Affects the caller |
| --- | --- |
| `items.append(x)`, `items.clear()`, `items[0] = x` | Yes |
| `items = []`, `items = other` | No — only the local name moves |

:::quiz
A helper has to empty the list its caller passed in. Only one of these does.

```python
def empty_a(items):
    items = []

def empty_b(items):
    items[:] = []
```

- [ ] `empty_a`, because the parameter already is the caller's list
- [x] `empty_b`, because assigning to a slice writes into the existing list
- [ ] Both, because a list is always passed by reference
- [ ] Neither, because a function cannot change its caller's list
> `items = []` points the local name at a new list and leaves the caller's alone. `items[:] = []` assigns *into* the object that is already there, exactly like `items[0] = x` — a mutation, which the caller sees. Worth noticing that `a[:]` on the right of an `=` copies a list, while `a[:]` on the left writes into one.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `b = a` expecting a copy | One list, two names | `b = a.copy()` |
| `copy()` on nested data | Inner lists still shared | `copy.deepcopy(a)` |
| A list or dict as a default argument | It remembers across calls | Default to `None`, build inside |
| `is` to compare values | `is` asks "same object", not "same value" | `==`, except for `None`, `True`, `False` |

## Practice

```python
a = [[0, 0], [0, 0]]
b = a[:]
b[0][0] = 9
b.append([1, 1])
print(a)
```

<details><summary>Answer</summary>

`[[9, 0], [0, 0]]`. The slice made a new outer list, so appending to `b` left `a`
alone — but both outer lists point at the same two inner lists, so writing into
`b[0]` shows up in `a`.

</details>

:::keypoints
- Assignment copies the reference, never the object.
- `copy()`, `list()` and `a[:]` are all **shallow** — the items inside stay shared.
- `copy.deepcopy()` duplicates everything, at a cost.
- Never use a list or dict as a default argument; use `None`.
- Inside a function, mutating the argument affects the caller; rebinding it does not.
:::
