---
title: Python sets
description: Why a set makes membership tests instant, the set operations that replace loops, and the empty-set syntax trap that catches everybody once.
kind: lesson
track: python
block: C · Data structures
order: 19
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A set holds unique items with no order. Its one great strength is that asking whether something is in it takes the same time whether it holds ten items or ten million, which a list cannot do.
faq:
  - question: How do I make an empty set?
    answer: With set(). Empty braces make an empty dictionary, because dictionaries claimed that syntax first — this is the one piece of set syntax everyone gets wrong once.
  - question: Do sets keep their order?
    answer: No, and you should not rely on what you see. If you need order, sort when you display — sorted(my_set) — or use a dict, whose keys are unique and ordered.
  - question: Can a set contain a list?
    answer: No. Items must be hashable, so a list cannot go in but a tuple can. The reason is the same as for dictionary keys — a changeable item would break the lookup that found it.
  - question: When is a set the wrong choice?
    answer: When duplicates carry meaning, when order matters, or when you need to index by position. A set has no positions, so my_set[0] is an error.
---

A set holds **unique** items with **no order**. Both halves matter.

:::syntax
```python
seen = {"a", "b"}       # a set literal
empty = set()           # an empty set — NOT {}
seen.add("c")
"a" in seen             # the thing sets are for
```
:::

## Making and using

```python sets.py
seen = {"a", "b", "a"}          # duplicate dropped
print(sorted(seen), len(seen))  # sorted: a set's own order is unspecified

seen.add("c")
seen.discard("zzz")             # no error if missing
print(sorted(seen))             # sort when you need stable output

empty = set()                   # NOT {} — that is a dict
print(type(empty), type({}))
```

```output
['a', 'b'] 2
['a', 'b', 'c']
<class 'set'> <class 'dict'>
```

:::warning
`{}` is an **empty dictionary**, not an empty set — dictionaries claimed that
syntax first. Use `set()`.
:::

| Method | Does |
| --- | --- |
| `.add(x)` | Add one item |
| `.discard(x)` | Remove it; no error if absent |
| `.remove(x)` | Remove it; `KeyError` if absent |
| `.pop()` | Remove and return an arbitrary item |
| `x in s` | Is it there? |
| `len(s)` | How many |

:::note
Notice `sorted()` on every print. A set's own order is unspecified, so sorting is
what makes output reproducible.
:::

## Set operations replace loops

| Operator | Means | Method |
| --- | --- | --- |
| `a & b` | In **both** | `.intersection()` |
| `a \| b` | In **either** | `.union()` |
| `a - b` | In `a` only | `.difference()` |
| `a ^ b` | In one but not both | `.symmetric_difference()` |
| `a <= b` | Is `a` inside `b`? | `.issubset()` |

```python
monday = {"ana", "ravi", "mei"}
tuesday = {"ravi", "mei", "sam"}

print(sorted(monday & tuesday))     # in both
print(sorted(monday | tuesday))     # in either
print(sorted(monday - tuesday))     # only Monday
print(sorted(monday ^ tuesday))     # in one but not both
print({"ana"} <= monday)            # is a subset
```

```output
['mei', 'ravi']
['ana', 'mei', 'ravi', 'sam']
['ana']
['ana', 'sam']
True
```

Each of those would otherwise be a loop with an `if` inside. The operator version
is shorter, and faster.

## Why it works

A set is a hash table — the same machinery as a dictionary, without the values.
Each item becomes a number, and that number decides where it sits.

So membership is one calculation plus one look, no matter the size:

```python
names = ["ana", "ravi", "mei"]
name_set = set(names)

print("mei" in names)        # scans the list
print("mei" in name_set)     # one lookup
```

```output
True
True
```

Identical answers, very different work:

| Items | `in list` | `in set` |
| --- | --- | --- |
| 3 | 3 comparisons | 1 |
| 100,000 | 100,000 comparisons | 1 |
| 100,000, inside a loop over 100,000 | 10 billion | 100,000 |

:::tip
Converting a list to a set before a membership-heavy loop is the highest-value
one-line optimisation in everyday Python.
:::

The same machinery explains the restrictions:

```python
ok = {(0, 0), "text", 7}
print(len(ok))

try:
    bad = {[1, 2]}
except TypeError as error:
    print("TypeError:", error)
```

```output
3
TypeError: unhashable type: 'list'
```

A list could change after being stored, its hash would change, and the set would
no longer find it. So only hashable items are allowed — the same rule as
dictionary keys.

## Deduplicating

```python
raw = ["b", "a", "b", "c", "a"]

print(sorted(set(raw)))              # unique, sorted
print(list(dict.fromkeys(raw)))      # unique, original order kept
```

```output
['a', 'b', 'c']
['b', 'a', 'c']
```

:::tip
`dict.fromkeys()` is the idiom to remember when **order matters**: dictionary keys
are unique *and* keep insertion order.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `{}` for an empty set | You get a dict | `set()` |
| Relying on the order you see | It is neither sorted nor insertion order | `sorted(my_set)` when printing |
| `my_set[0]` | `TypeError` — there are no positions | Convert to a list first |
| A set where duplicates are the data | Counts are lost | `dict` or `collections.Counter` |

## Practice

```python
a = {1, 2, 3}
b = {3, 4}
print(sorted(a | b), sorted(a & b), sorted(a - b))
print(len({1, 1.0, True}))
```

<details><summary>Answer</summary>

`[1, 2, 3, 4] [3] [1, 2]`, then `1`. The last line is the surprise: `1`, `1.0`
and `True` are all equal and hash the same, so the set keeps only the first one
it saw.

</details>

:::keypoints
- A set holds unique, unordered, hashable items.
- `set()` makes an empty one; `{}` makes a dict.
- `in` is one step whatever the size — that is the reason to use a set.
- `&`, `|`, `-`, `^` replace loops that compare two collections.
- `dict.fromkeys(items)` deduplicates while keeping order.
:::
