---
title: Shallow vs deep copy in Python
description: Why copying a list of lists still shares the inner lists, the four ways to make a shallow copy, and when deepcopy is worth its cost.
kind: concept
track: python
slug: shallow-vs-deep-copy
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A shallow copy makes a new container holding the same objects. A deep copy rebuilds everything inside it too. If your data is only one level deep, shallow is all you need.
related:
  - is-vs-equals
  - why-lists-are-mutable-and-tuples-are-not
faq:
  - question: Does slicing copy a list?
    answer: Yes, shallowly. items[:] and list(items) and items.copy() all make a new list holding the same elements.
  - question: When do I need deepcopy?
    answer: When the structure nests and you will change the inner parts — a list of lists, a dict of dicts, a config you want to modify without touching the default.
  - question: Why is deepcopy slow?
    answer: Because it walks the whole object graph, rebuilds every mutable object and tracks what it has already seen so cycles do not loop forever.
  - question: Is there a cheaper alternative?
    answer: Often. Rebuild with a comprehension, or use immutable values so nothing can be shared by accident.
---

```python copying.py
import copy

original = [[1, 2], [3, 4]]
shallow = copy.copy(original)
deep = copy.deepcopy(original)

original[0].append(99)

print("original:", original)
print("shallow: ", shallow)
print("deep:    ", deep)
```

```output
original: [[1, 2, 99], [3, 4]]
shallow:  [[1, 2, 99], [3, 4]]
deep:     [[1, 2], [3, 4]]
```

The shallow copy is a new outer list holding **the same two inner lists**.
Changing one of those inner lists is visible through both names.

**The short version**

| | Assignment | Shallow copy | Deep copy |
| --- | --- | --- | --- |
| Written | `b = a` | `a.copy()`, `list(a)`, `a[:]` | `copy.deepcopy(a)` |
| New container | No | Yes | Yes |
| New inner objects | No | **No** | Yes |
| Changing `b[0].x` affects `a` | Yes | **Yes** | No |
| Cost | Nothing | One level | Everything, recursively |

## Three levels of copying

```python
import copy

original = [[1, 2], [3, 4]]

alias = original
shallow = original[:]
deep = copy.deepcopy(original)

print("alias is the same object:  ", alias is original)
print("shallow is a new list:     ", shallow is not original)
print("but shares the inner lists:", shallow[0] is original[0])
print("deep shares nothing:       ", deep[0] is original[0])
```

```output
alias is the same object:   True
shallow is a new list:      True
but shares the inner lists: True
deep shares nothing:        False
```

Those four lines are the whole topic. An alias is not a copy at all; a shallow
copy duplicates one level; a deep copy duplicates all of them.

## The four ways to copy shallowly

```python
import copy

original = [1, 2, 3]

ways = {
    "slice":      original[:],
    "list()":     list(original),
    ".copy()":    original.copy(),
    "copy.copy":  copy.copy(original),
}

for name, result in ways.items():
    print(f"{name:<11} equal: {result == original}  same object: {result is original}")

settings = {"theme": "dark"}
print("dict.copy: ", settings.copy() == settings, settings.copy() is settings)
print("dict unpack:", {**settings} == settings)
```

```output
slice       equal: True  same object: False
list()      equal: True  same object: False
.copy()     equal: True  same object: False
copy.copy   equal: True  same object: False
dict.copy:  True False
dict unpack: True
```

All four are the same thing. Use `.copy()` for clarity; `[:]` is idiomatic but
reads as a slice to someone skimming.

## When shallow is enough

```python
numbers = [1, 2, 3]
copied = numbers.copy()

copied.append(4)
copied[0] = 99

print("original untouched:", numbers)
print("copy changed:      ", copied)
```

```output
original untouched: [1, 2, 3]
copy changed:       [99, 2, 3, 4]
```

With a flat list of immutable values, a shallow copy is a complete copy. The
elements are integers, which cannot be changed in place, so sharing them is
harmless.

**That covers most real cases.** Reach for `deepcopy` only when the nesting is
real.

## Where it goes wrong

```python
grid = [[0] * 3] * 3
print(grid)
grid[0][0] = 1
print("all rows changed:", grid)

proper = [[0] * 3 for _ in range(3)]
proper[0][0] = 1
print("one row changed: ", proper)
```

```output
[[0, 0, 0], [0, 0, 0], [0, 0, 0]]
all rows changed: [[1, 0, 0], [1, 0, 0], [1, 0, 0]]
one row changed:  [[1, 0, 0], [0, 0, 0], [0, 0, 0]]
```

`[[0] * 3] * 3` repeats the **same row object** three times. This is the
single most common appearance of the shallow-copy problem, and it does not
involve the `copy` module at all.

The same applies to dictionaries:

```python
import copy

default = {"limits": {"cpu": 1}, "name": "base"}
derived = default.copy()

derived["name"] = "worker"
derived["limits"]["cpu"] = 4

print("default:", default)
print("derived:", derived)

clean = copy.deepcopy(default)
clean["limits"]["cpu"] = 8
print("after deepcopy, default:", default)
```

```output
default: {'limits': {'cpu': 4}, 'name': 'base'}
derived: {'limits': {'cpu': 4}, 'name': 'worker'}
after deepcopy, default: {'limits': {'cpu': 4}, 'name': 'base'}
```

Two edits were made to `derived`, and exactly one of them leaked.

`derived["name"] = "worker"` replaced a value in the copy's own dictionary, so
`default` kept its own `name`. `derived["limits"]["cpu"] = 4` reached *through*
the copy into the shared inner dictionary, so `default` sees `cpu: 4` as well —
the line it never asked for.

The third line shows the fix doing its job: after `deepcopy`, writing `cpu: 8`
on the clean copy left `default` at `4`, untouched by that edit.

A configuration dictionary loaded once and copied per request is the usual
place this bites in production.

## What deepcopy handles that nothing else does

```python
import copy

node = {"name": "root"}
node["self"] = node

duplicate = copy.deepcopy(node)
print("cycle survived:", duplicate["self"] is duplicate)
print("not the original:", duplicate is not node)

shared = [1, 2]
pair = [shared, shared]
copied = copy.deepcopy(pair)
print("sharing preserved:", copied[0] is copied[1])
```

```output
cycle survived: True
not the original: True
sharing preserved: True
```

`deepcopy` keeps a memo of what it has already copied, so a structure that
refers to itself does not loop forever, and two references to the same object
remain two references to one copy rather than becoming two separate ones.
Hand-rolled recursive copying almost never gets that second part right.

## Controlling it on your own classes

```python
import copy

class Document:
    def __init__(self, title, tags):
        self.title = title
        self.tags = tags
        self.cache = {"expensive": "value"}

    def __copy__(self):
        return Document(self.title, self.tags)

    def __deepcopy__(self, memo):
        return Document(self.title, copy.deepcopy(self.tags, memo))

doc = Document("Report", ["draft"])
shallow = copy.copy(doc)
deep = copy.deepcopy(doc)

shallow.tags.append("shared")
print("shallow shares tags:", doc.tags)

deep.tags.append("independent")
print("deep does not:     ", doc.tags)
print("cache was rebuilt:  ", deep.cache)
```

```output
shallow shares tags: ['draft', 'shared']
deep does not:      ['draft', 'shared']
cache was rebuilt:   {'expensive': 'value'}
```

`__copy__` and `__deepcopy__` let a class say what copying means for it — here,
dropping a cache that should not be duplicated.

## Choosing

| Your data | Use |
| --- | --- |
| Flat list or dict of numbers, strings, tuples | `.copy()` |
| Nested, and you will change the inner parts | `copy.deepcopy()` |
| Nested, but you only replace whole branches | `.copy()` is fine |
| You want a fresh structure anyway | a comprehension — clearer and faster |
| It has cycles or shared references | `deepcopy`, which is the only one that is correct |

The comprehension option is underrated:

```python
rows = [[1, 2], [3, 4]]

rebuilt = [row.copy() for row in rows]
rebuilt[0].append(99)

print("original:", rows)
print("rebuilt: ", rebuilt)
```

```output
original: [[1, 2], [3, 4]]
rebuilt:  [[1, 2, 99], [3, 4]]
```

One level of nesting, one line, no import, and far faster than `deepcopy`.

:::keypoints
- Assignment makes a second name, not a second object.
- Every built-in copy is **shallow** — the items inside stay shared.
- One level deep, shallow is all you need; nested data needs `deepcopy`.
- `deepcopy` also handles cycles and shared references correctly, which hand-rolled copying does not.
- `__copy__` and `__deepcopy__` let your own classes control both.
:::
