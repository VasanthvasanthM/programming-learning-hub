---
title: Nested loops
description: How a loop inside a loop runs, why the work multiplies rather than adds, and the two ways to flatten nesting when it starts to hurt.
kind: lesson
track: python
block: B · Control flow
order: 13
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A nested loop runs its whole inner loop once for every single pass of the outer loop. Ten by ten is a hundred passes, not twenty — the work multiplies, which is why nesting is where slow code usually comes from.
faq:
  - question: How slow is a nested loop really?
    answer: Two nested loops over n items do n squared passes. At 1000 items that is a million, which is fine; at 100000 it is ten billion, which is not. The fix is usually a dictionary or a set lookup replacing the inner loop.
  - question: Can I nest more than two deep?
    answer: You can, but three levels is usually a sign that something wants to be a function or a different data structure. Readability falls faster than the indentation grows.
  - question: How do I loop over a grid?
    answer: Outer loop over rows, inner over columns, as in for row in grid, then for cell in row. Use enumerate on both when you need the coordinates.
  - question: Does itertools.product replace nested loops?
    answer: It replaces the nesting with one loop over pairs, which is flatter to read when there is no work to do between the levels. The pass count is identical.
---

A loop inside a loop runs the inner one **completely** for each pass of the outer
one.

## The basic shape

```python grid.py
for row in range(2):
    for col in range(3):
        print(row, col)
```

```output
0 0
0 1
0 2
1 0
1 1
1 2
```

Two outer passes, three inner passes each — **six** lines, not five. The inner
loop starts again from the beginning every time.

## Walking a grid

```python
grid = [
    ["a", "b"],
    ["c", "d"],
]

for row in grid:
    for cell in row:
        print(cell, end=" ")
    print()
```

```output
a b 
c d 
```

The bare `print()` after the inner loop ends the line. It belongs to the **outer**
loop, which the indentation shows.

With coordinates:

```python
grid = [["a", "b"], ["c", "d"]]

for r, row in enumerate(grid):
    for c, cell in enumerate(row):
        print(f"({r},{c}) = {cell}")
```

```output
(0,0) = a
(0,1) = b
(1,0) = c
(1,1) = d
```

## Why it works

Nothing special happens. The inner loop is simply a statement in the outer loop's
body, and a loop statement runs to completion every time it is reached.

The consequence is arithmetic: the passes **multiply**.

```python
outer = 0
inner = 0
for i in range(4):
    outer += 1
    for j in range(5):
        inner += 1
print(outer, inner)
```

```output
4 20
```

Four and twenty, not four and five.

| Items | Passes (two nested loops) | Feels like |
| --- | --- | --- |
| 100 | 10,000 | Instant |
| 1,000 | 1,000,000 | Fine |
| 100,000 | 10,000,000,000 | Hung |

That is why a nested loop over a few thousand items is instant and the same code
over a few hundred thousand appears to freeze.

### The fix: replace the inner scan with a lookup

```python
names = ["ana", "ravi", "mei"]
blocked = ["ravi"]

# n x m — for every name, scan the whole blocked list
for name in names:
    for bad in blocked:
        if name == bad:
            print("blocked:", name)

# n — one lookup per name, whatever the size of the set
blocked_set = set(blocked)
for name in names:
    if name in blocked_set:
        print("blocked (fast):", name)
```

```output
blocked: ravi
blocked (fast): ravi
```

Both print the same thing. With 10,000 names and 10,000 blocked entries, the first
does 100 million comparisons and the second does 10,000 lookups.

:::tip
"Is this one in that collection?" inside a loop is the signal. Turn the inner
collection into a `set` or a `dict` once, before the loop. It is the single
highest-value performance habit in Python.
:::

## Flattening the nesting

```python
import itertools

for row, col in itertools.product(range(2), range(2)):
    print(row, col)
```

```output
0 0
0 1
1 0
1 1
```

The same passes in the same order, one level of indentation shallower.

| Use `product` when | Keep the nesting when |
| --- | --- |
| There is nothing to do between the levels | Each row needs setup or a running total |
| You only want the pairs | The outer loop prints or resets something |

:::note
`itertools.product` changes how the code reads, not how much work it does. The
pass count is identical.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Initialising the inner total outside the outer loop | The total accumulates across rows instead of resetting | Assign it inside the outer loop |
| Expecting `break` to leave both loops | Only the inner loop ends | A function plus `return` |
| Reusing the same variable name in both loops | The inner loop overwrites the outer one | Give them different names |
| Nested loops over large lists | Appears to hang | A `set` or `dict` lookup instead of the inner scan |

:::warning
Three levels of nesting is usually a sign that something wants to be a function or
a different data structure. Readability falls faster than the indentation grows.
:::

## Practice

```python
count = 0
for i in range(3):
    for j in range(3):
        if i == j:
            continue
        count += 1
print(count)
```

<details><summary>Answer</summary>

`6`. Nine passes in total, minus the three where `i == j`, which `continue`
skips before the increment.

</details>

:::keypoints
- The inner loop runs in full for every single pass of the outer one.
- Passes multiply: n × m, and n² when both loops walk the same collection.
- A nested scan asking "is this in that?" should become a `set` or `dict` lookup.
- `itertools.product` flattens the indentation but does the same work.
:::
