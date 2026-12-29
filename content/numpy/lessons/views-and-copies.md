---
title: Views and copies
description: Why slicing a NumPy array gives a window into the original instead of a copy, which operations copy instead, and how to check before you write to one.
kind: lesson
track: numpy
block: C · Memory and layout
order: 10
runtime: python
version: NumPy 2.5.4 on Python 3.13
tested: yes
reviewed: 2026-12-27
answer: Basic slicing returns a view that shares memory with the original, so writing to the slice changes the original too. Fancy indexing and boolean masks return copies instead. Check which one you are holding with np.shares_memory before you assign.
faq:
  - question: Does slicing a NumPy array copy it?
    answer: No. Basic slicing returns a view that shares the original memory, which is the opposite of a Python list, where a slice is a new list. Writing to a NumPy slice writes to the original.
  - question: How do I check whether I have a view or a copy?
    answer: Call np.shares_memory(original, result). It is exact. The flag result.flags['OWNDATA'] and the attribute result.base answer the same question from the other side.
  - question: Why did assigning to a filtered array do nothing?
    answer: Because a boolean mask returns a copy. Writing to that copy cannot reach the original. Assign in one expression instead — scores[scores > 80] = 100 — so NumPy assigns in place.
  - question: Is a view slower or faster than a copy?
    answer: Faster to make, because nothing is allocated or moved. The cost is elsewhere: a view keeps the whole original buffer alive, so a three-element view of a million-element array still holds eight megabytes.
  - question: Does reshape copy the array?
    answer: Usually not — reshape returns a view when the new shape can be described with strides over the same memory. When it cannot, as after a transpose, it copies instead. It can be either, so check.
---

Slicing a NumPy array does **not** copy it. You get a view: a second window
onto the same memory.

Writing through that window writes to the original. This is the opposite of a
Python list, where `items[1:4]` is a genuinely new list, and it is the single
most common source of NumPy bugs that pass every test.

On this page you will learn:

- which operations give a view and which give a copy
- how to check, rather than guess, which one you are holding
- why an assignment to a filtered array silently does nothing
- why a view is the feature and not only the trap

## Example

:::syntax
```python
a[1:4]          # basic slicing   -> VIEW, shares memory
a[[1, 2, 3]]    # fancy indexing  -> COPY, own memory
a[a > 2]        # boolean mask    -> COPY, own memory
a[1:4].copy()   # explicit        -> COPY, own memory
```

Square brackets with a colon share memory. Square brackets with a list or a
mask inside do not.
:::

```python
import numpy as np

original = np.array([10, 20, 30, 40, 50])

view = original[1:4]          # a VIEW - shares memory with original
copy = original[1:4].copy()   # a COPY - has memory of its own

view[0] = 999                 # writes straight through to original
copy[0] = 111                 # writes to the copy and nowhere else

print(original)
print(view)
print(copy)
print(np.shares_memory(original, view))
print(np.shares_memory(original, copy))
```

```output
[ 10 999  30  40  50]
[999  30  40]
[111  30  40]
True
False
```

Two assignments, written identically. One reached `original` and one did not.

Nothing in `view[0] = 999` says it will modify another variable. That is why
this is worth a page.

## Which operations give a view

The rule is not "slicing copies" or "slicing does not copy". It depends on
what is inside the brackets.

```python
import numpy as np

a = np.arange(12).reshape(3, 4)

results = [
    ('a[:2]',            a[:2]),
    ('a[:, 1:3]',        a[:, 1:3]),
    ('a[[0, 2]]',        a[[0, 2]]),
    ('a[a > 5]',         a[a > 5]),
    ('a.reshape(2, 6)',  a.reshape(2, 6)),
    ('a.T',              a.T),
    ('a.copy()',         a.copy()),
]

print(f'{"expression":<16} {"shares memory":<14} {"owns data":<10} verdict')
for name, result in results:
    shares = np.shares_memory(a, result)
    print(f'{name:<16} {str(shares):<14} {str(result.flags["OWNDATA"]):<10} {"view" if shares else "copy"}')
```

```output
expression       shares memory  owns data  verdict
a[:2]            True           False      view
a[:, 1:3]        True           False      view
a[[0, 2]]        False          True       copy
a[a > 5]         False          True       copy
a.reshape(2, 6)  True           False      view
a.T              True           False      view
a.copy()         False          True       copy
```

Written out as a rule:

| What you wrote | Called | Result |
| --- | --- | --- |
| `a[1:4]`, `a[:, 2]`, `a[::2]` | basic slicing | **view** |
| `a[[0, 2]]`, `a[np.array([0, 2])]` | fancy indexing | copy |
| `a[a > 5]` | boolean mask | copy |
| `a.T`, `a.transpose()` | transpose | **view** |
| `a.reshape(...)` | reshape | **view** where possible, else copy |
| `a.ravel()` | flatten, cheaply | **view** where possible, else copy |
| `a.flatten()` | flatten, always | copy |
| `a.copy()`, `np.array(a)` | explicit copy | copy |
| `a.astype(int)` | type change | copy, even to the same dtype |

Two entries on that list say "where possible", which means you cannot read
them off the page:

```python
import numpy as np

a = np.arange(6).reshape(2, 3)

print(np.shares_memory(a, a.ravel()))
print(np.shares_memory(a, a.flatten()))
print(np.shares_memory(a, a.T.ravel()))
print(a.T.strides, a.strides)
```

```output
True
False
False
(8, 24) (24, 8)
```

`a.ravel()` is a view. The same call on the transpose is a copy, because the
transposed layout cannot be walked in flat order with one fixed step.

:::warning
`reshape` and `ravel` return a view **sometimes**. Code that relies on either
behaviour is relying on a layout detail, and an upstream transpose or slice
will change it without touching your line. Call `.copy()` when you need a copy
rather than hoping for one.
:::

## How to check

Four tools answer this, and they are not interchangeable.

| Call | Asks | Answer |
| --- | --- | --- |
| `np.shares_memory(a, b)` | do these overlap? | exact |
| `np.may_share_memory(a, b)` | could these overlap? | fast, and conservative |
| `b.flags['OWNDATA']` | did `b` allocate its own buffer? | exact, about `b` alone |
| `b.base` | which array does `b` borrow from? | the owner, or `None` |

The difference between the first two bites people:

```python
import numpy as np

a = np.arange(12).reshape(3, 4)
column = a[:, 1]

print(np.shares_memory(a, column))
print(np.may_share_memory(a, a[:, 2]))
print(np.shares_memory(a[:, 1], a[:, 2]))
print(np.may_share_memory(a[:, 1], a[:, 2]))
```

```output
True
True
False
True
```

Columns 1 and 2 are interleaved in the same buffer but never land on the same
byte. `shares_memory` works that out and says no. `may_share_memory` only
compares the address ranges, sees them overlap, and says yes.

:::note
`may_share_memory` is the cheap one, and NumPy uses it internally for exactly
that reason. Reach for `shares_memory` when you are debugging and want a real
answer.
:::

## The assignment that vanishes

This is the bug the copy rule actually causes, and it is silent.

```python
import numpy as np

scores = np.array([50, 90, 40, 95])

high = scores[scores > 80]   # a COPY, because a boolean mask always copies
high[:] = 100                # so this writes to the copy, not to scores
print(scores)

scores[scores > 80] = 100    # one expression, so NumPy assigns in place
print(scores)
```

```output
[50 90 40 95]
[ 50 100  40 100]
```

Same intent, written twice. The first version raised no error, printed no
warning, and changed nothing.

The difference is where the brackets are. Splitting the mask across two lines
makes a copy and then edits the copy. Keeping it in one expression calls
NumPy's own assignment, which writes through to the original.

| Written as | What happens |
| --- | --- |
| `high = a[mask]` then `high[:] = 100` | edits a copy; `a` is untouched |
| `a[mask] = 100` | assigns in place; `a` changes |
| `a[mask] += 10` | assigns in place; `a` changes |

:::warning
pandas raises `SettingWithCopyWarning` for the equivalent mistake. NumPy says
nothing at all. The only protection is knowing the rule.
:::

## The function that changed your data

The same rule turns an ordinary-looking function into one with a side effect.

```python
import numpy as np

def baseline_first_row(table):
    row = table[0]      # a VIEW of the caller array
    row -= row.min()    # -= is in place, so the caller data changes too
    return row

data = np.array([[5, 7, 9], [1, 2, 3]])
baseline_first_row(data)
print(data)
```

```output
[[0 2 4]
 [1 2 3]]
```

The caller never passed anything by reference on purpose. It passed an array,
the function sliced a row, and the slice was a window onto the caller's
memory.

Two things had to be true. `table[0]` is basic indexing, so it is a view. And
`-=` is in place, where `row = row - row.min()` would have rebound the local
name and left the caller alone.

**The fix is one word.** Write `row = table[0].copy()` and the function
becomes honest.

:::tip
If a function takes an array and returns a derived array, copy on the way in.
The allocation is cheap next to the hour spent finding out why a caller's data
drifted.
:::

## Views are the feature, not only the trap

It would be easy to read all of the above as "copy everything". That throws
away the reason views exist.

```python
import numpy as np

grid = np.ones((3, 4), dtype=int)
grid[:, 2] = 0     # assigns through a view, which is the whole point of them
print(grid)
```

```output
[[1 1 0 1]
 [1 1 0 1]
 [1 1 0 1]]
```

Zeroing a column of a million-row table touches only that column. No
allocation, no copy of the other columns, no second array in memory. On a
large array this is the difference between instant and noticeable.

There is one real cost, and it is not speed:

```python
import numpy as np

big = np.arange(1_000_000)
small = big[:3]

print(small.nbytes)
print(small.base.nbytes)
print(small.base is big)
print(big.dtype)
```

```output
24
8000000
True
int64
```

`small` reports 24 bytes and is keeping 8 MB alive. A view holds a reference
to the buffer it borrows from, so the original cannot be freed while any view
of it survives.

**Returning a small slice of a big array is how a program leaks memory in
NumPy.** `return big[:3].copy()` releases the rest.

## Why it works

An ndarray is not the numbers. It is a small header that *describes* where the
numbers are:

```text
data     a pointer into one flat block of memory
dtype    how many bytes each element takes, and how to read them
shape    (3, 4)
strides  how many BYTES to step to move one position along each axis
```

A view is a new header pointing at the same block.

That explains every row of the table above. Basic slicing can always be
expressed as a change of offset, shape and strides — `a[::2]` just doubles a
stride — so it needs no new memory. Transposing swaps the strides, which is
why `a.T.strides` came back as `(8, 24)` where `a.strides` was `(24, 8)`.
Nothing moved.

Fancy indexing cannot be expressed that way. `a[[0, 2, 1]]` asks for rows in
an order no fixed step can produce, so NumPy has no choice but to allocate and
gather. The same goes for a boolean mask, where the number of selected
elements is not even known until the mask is read.

So the rule is not arbitrary:

> An operation returns a view when the result can be described by new strides
> over the same memory, and a copy when it cannot.

`reshape` sits on the boundary, which is exactly why it is sometimes one and
sometimes the other. Flattening `(2, 3)` row by row is a single step of 8
bytes. Flattening its transpose is not, so that one allocates.

This is also why `astype` always copies, even `astype(int)` on an int array.
The dtype is part of how bytes are read, so a different dtype needs different
bytes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a slice to copy, as a list slice does | writing to the slice edits the original | `.copy()` when you want independence |
| `high = a[a > 5]` then `high[:] = 0` | the copy is edited and `a` is unchanged, silently | one expression: `a[a > 5] = 0` |
| A function slicing its argument and using `-=` | the caller's array changes | copy on the way in: `table[0].copy()` |
| Assuming `reshape` always returns a view | true until an upstream transpose makes it a copy | do not depend on it; copy explicitly |
| Using `may_share_memory` as a real answer | false positives on interleaved views | `shares_memory` when correctness matters |
| Returning `big[:3]` from a function | the whole buffer stays alive behind 24 bytes | `return big[:3].copy()` |
| `a.flatten()` in a hot loop | copies the entire array every pass | `a.ravel()` when you only read it |
| Reading `OWNDATA` as "is a view of `a`" | it only says whether this array allocated its own buffer | `np.shares_memory(a, b)` names the pair |
| `b = a` and expecting a new array | that is a second name, not even a view | `b = a.copy()` |

## Practice

<details><summary>Write a function that returns a scaled copy of the top-left 2x2 corner, without touching the caller's table.</summary>

```python
import numpy as np

def corner_scaled(table, factor):
    # .copy() comes FIRST, so the in-place multiply below cannot reach
    # the caller array. Without it, *= would scale the real table.
    corner = table[:2, :2].copy()
    corner *= factor
    return corner

table = np.arange(1, 10).reshape(3, 3)
result = corner_scaled(table, 10)

print(result)
print(table)
print(np.shares_memory(table, result))
```

```output
[[10 20]
 [40 50]]
[[1 2 3]
 [4 5 6]
 [7 8 9]]
False
```

Three choices make this correct:

- **Copy before mutating, not after.** `table[:2, :2]` is a view, so the
  `.copy()` has to happen before `*=` touches anything.
- **`*=` rather than `corner = corner * factor`.** Both work here, but the
  in-place form is the one that would have been a bug without the copy, so it
  is the one worth getting right.
- **Assert it.** `np.shares_memory` printing `False` is the test. Delete the
  `.copy()` and that line prints `True` and the printed table changes.

</details>

:::keypoints
- Basic slicing returns a **view**; fancy indexing and boolean masks return **copies**.
- Writing to a view writes to the original, with no error and no warning.
- `np.shares_memory(a, b)` is exact. `may_share_memory` is fast and gives false positives.
- `a[mask] = 0` assigns in place; `h = a[mask]` then `h[:] = 0` edits a copy and does nothing.
- `reshape` and `ravel` are views *where possible* — never depend on it.
- A view keeps the whole original buffer alive, so returning a small slice leaks the big array.
- A view is a new header — offset, shape, strides — over the same memory. Everything above follows from that.
:::
