---
title: Indexing and slicing
description: How positions and slices work, why the end is always excluded, what negative indexes mean, and why a slice never raises IndexError.
kind: lesson
track: python
block: C · Data structures
order: 20
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Indexing takes one item and counts from zero; slicing takes a range and excludes the end. A slice of an out-of-range region gives an empty result rather than an error, which is the opposite of what indexing does.
faq:
  - question: Why does the slice exclude the end?
    answer: So that the length is simply stop minus start, and so that a[:n] and a[n:] split cleanly with no overlap and nothing missed. Once you see those two properties the convention stops feeling arbitrary.
  - question: What does a[-1] mean?
    answer: The last item. Negative indexes count backwards from the end, so -1 is last and -2 is second to last. It saves writing a[len(a)-1].
  - question: Why does a slice not raise IndexError?
    answer: Because a slice describes a region, and the overlap of that region with the data can legitimately be empty. Indexing asks for one specific item, and a missing one is a real error.
  - question: What does a[::-1] do?
    answer: Reverses the sequence — the third number is the step, and -1 walks backwards. It works on strings, lists and tuples alike.
---

Indexing gets **one** item. Slicing gets a **run** of them. Both count from zero.

:::syntax
```python
a[i]                # one item
a[start:stop]       # from start, up to but NOT including stop
a[start:stop:step]  # every step-th item
```
:::

## Indexing

```python index.py
letters = ["a", "b", "c", "d"]

print(letters[0], letters[2])
print(letters[-1], letters[-2])
print("hello"[1])
```

```output
a c
d c
e
```

Negative indexes count from the end:

| Index | `["a", "b", "c", "d"]` |
| --- | --- |
| `0` | `"a"` |
| `1` | `"b"` |
| `-2` | `"c"` |
| `-1` | `"d"` |

Going past either end is an error:

```python
letters = ["a", "b", "c"]
print(letters[5])
```

```output
Traceback (most recent call last):
  File "index.py", line 2, in <module>
    print(letters[5])
          ~~~~~~~^^^
IndexError: list index out of range
```

## Slicing

| Slice | Gives |
| --- | --- |
| `a[1:3]` | Items 1 and 2 |
| `a[:2]` | From the start |
| `a[3:]` | To the end |
| `a[:]` | A shallow copy |
| `a[::2]` | Every second item |
| `a[::-1]` | Reversed |
| `a[-2:]` | The last two |

```python
letters = ["a", "b", "c", "d", "e"]

print(letters[1:3])      # from 1, up to but not including 3
print(letters[:2])       # from the start
print(letters[3:])       # to the end
print(letters[:])        # a shallow copy
print(letters[::2])      # every second item
print(letters[::-1])     # reversed
print(letters[-2:])      # last two
```

```output
['b', 'c']
['a', 'b']
['d', 'e']
['a', 'b', 'c', 'd', 'e']
['a', 'c', 'e']
['e', 'd', 'c', 'b', 'a']
['d', 'e']
```

The same syntax works on strings and tuples, because all three are sequences:

```python
text = "hello"
print(text[1:4], text[::-1], text[:2])
```

```output
ell olleh he
```

## Why it works

The end being **excluded** is the convention that makes everything else tidy. It
buys two properties worth knowing by heart:

1. The length of `a[start:stop]` is exactly `stop - start`. No mental arithmetic.
2. `a[:n]` and `a[n:]` split with nothing lost and nothing repeated.

```python
letters = ["a", "b", "c", "d", "e"]
n = 2
print(letters[:n], letters[n:])
print(len(letters[1:4]) == 4 - 1)
```

```output
['a', 'b'] ['c', 'd', 'e']
True
```

### Why a slice never raises

Indexing asks for **one specific item**, so a missing one is a real error.

A slice describes a **region**, and the overlap between that region and your data
can legitimately be empty:

```python
letters = ["a", "b", "c"]
print(letters[5:10])
print(letters[1:99])
print(repr("abc"[99:]))   # repr, or an empty string prints as a blank line
```

```output
[]
['b', 'c']
''
```

| | Out of range |
| --- | --- |
| `a[99]` | `IndexError` |
| `a[99:]` | `[]` — no error |

:::warning
This is useful — `page = items[start:start + 20]` handles the last partial page
with no special case — and it is also a trap: a typo in a slice gives you an
empty result instead of a complaint.
:::

## Slices on the left-hand side

For lists, a slice can be **assigned to**, replacing a whole region at once:

```python
letters = ["a", "b", "c", "d"]
letters[1:3] = ["X"]
print(letters)

letters[:] = ["new", "contents"]     # replace in place, same object
print(letters)
```

```output
['a', 'X', 'd']
['new', 'contents']
```

The replacement need not be the same length.

:::tip
`letters[:] = ...` is worth knowing: it changes the **existing** list rather than
rebinding the name, so every other reference to that list sees the change.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Off by one at the end | `items[0:3]` gives three items, not four | Read the stop as "up to" |
| Expecting a slice to error | It silently gives `[]` | Check the numbers when a result is unexpectedly empty |
| Thinking `a[:]` is a deep copy | It copies the list, not the items inside | `copy.deepcopy()` for nested data |
| `a[::-1]` on a dict | `TypeError` — not a sequence | `reversed(d)` over its keys |

## Practice

```python
items = ["a", "b", "c", "d", "e"]
print(items[1:-1])
print(items[-2:-4:-1])
```

<details><summary>Answer</summary>

`['b', 'c', 'd']` then `['d', 'c']`. The first drops the first and last items.
The second starts at `-2` (`'d'`) and walks backwards, stopping before `-4`
(`'b'`) — so it collects `'d'` and `'c'`.

</details>

:::keypoints
- Indexing counts from zero; `-1` is the last item.
- A slice **excludes** its stop, so its length is `stop - start`.
- `a[:n]` and `a[n:]` split cleanly with nothing lost or repeated.
- Indexing out of range raises; slicing out of range gives an empty result.
- `a[:] = ...` replaces the contents of the existing list.
:::
