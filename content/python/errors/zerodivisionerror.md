---
title: "ZeroDivisionError: division by zero"
description: Why Python refuses to divide by zero, where the zero usually comes from, and the three ways to handle an average over an empty list.
kind: error
track: python
slug: zerodivisionerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You divided by zero, and the interesting question is where that zero came from — almost always an empty list, a count that was never incremented, or a value parsed from data that was blank.
related:
  - indexerror-list-index-out-of-range
  - valueerror-invalid-literal
faq:
  - question: Why not return infinity like some languages?
    answer: Because for integers there is no correct answer at all, and silently producing one would hide the bug that produced the zero. Floats can represent infinity, but Python still raises so the two behave consistently.
  - question: Does it happen with the modulo operator?
    answer: Yes. Both % and // raise the same error, with a slightly different message — "integer modulo by zero" and "integer division or modulo by zero".
  - question: What is the cleanest way to average a possibly-empty list?
    answer: Return a default when the list is empty, or use statistics.mean and catch StatisticsError. An explicit if is usually clearest, and it forces you to decide what an average of nothing means.
  - question: Can floats divide by zero?
    answer: Not with the / operator — that raises too. If you genuinely want infinity, use math.inf explicitly, which says so in the code.
---

```python average.py
scores = []
print(sum(scores) / len(scores))
```

```output
Traceback (most recent call last):
  File "average.py", line 2, in <module>
    print(sum(scores) / len(scores))
          ~~~~~~~~~~~~^~~~~~~~~~~~~
ZeroDivisionError: division by zero
```

The division is where it failed; the empty list is the actual problem.

**Which cause is yours?**

| What the divisor is | Likely cause | Jump to |
| --- | --- | --- |
| `len(items)` | The collection is empty | [Cause 1](#cause-1-averaging-an-empty-collection) |
| A total or a count | It legitimately came to zero | [Cause 2](#cause-2-a-percentage-of-a-total-that-is-zero) |
| Read from a file or an API | The data contained a zero | [Cause 3](#cause-3-a-value-parsed-from-data) |
| Deliberately zero | [Use floats, which give `inf`](#if-you-really-want-infinity) | — |

## The three operators that raise it

```python
for operation, label in ((lambda: 1 / 0, "/"), (lambda: 1 // 0, "//"), (lambda: 1 % 0, "%")):
    try:
        operation()
    except ZeroDivisionError as error:
        print(f"{label:>2} -> {error}")
```

```output
 / -> division by zero
// -> integer division or modulo by zero
 % -> integer modulo by zero
```

Slightly different wording, same cause.

## Cause 1 · averaging an empty collection

```python
def average(values):
    return sum(values) / len(values)

print(average([2, 4]))

try:
    average([])
except ZeroDivisionError as error:
    print("ZeroDivisionError:", error)
```

```output
3.0
ZeroDivisionError: division by zero
```

Three reasonable fixes, depending on what an average of nothing should mean:

```python
def average_or(values, default=0.0):
    return sum(values) / len(values) if values else default

def average_or_none(values):
    return sum(values) / len(values) if values else None

def average_strict(values):
    if not values:
        raise ValueError("average() of an empty sequence")
    return sum(values) / len(values)

print(average_or([]), average_or_none([]))
try:
    average_strict([])
except ValueError as error:
    print("ValueError:", error)
```

```output
0.0 None
ValueError: average() of an empty sequence
```

The third is often the right one: an average of no values is not zero, and
quietly returning `0.0` can make a report look fine when it is not.

## Cause 2 · a percentage of a total that is zero

```python
def percent(part, total):
    return part / total * 100

print(percent(3, 12))

try:
    percent(0, 0)
except ZeroDivisionError as error:
    print("ZeroDivisionError:", error)

def percent_safe(part, total):
    if total == 0:
        return 0.0
    return part / total * 100

print(percent_safe(0, 0))
```

```output
25.0
ZeroDivisionError: division by zero
0.0
```

A total of zero usually means no data arrived, which is worth noticing rather
than papering over — log it, or return `None` so the caller must decide.

## Cause 3 · a value parsed from data

```python
rows = ["10,2", "5,0"]

for row in rows:
    total, count = (int(part) for part in row.split(","))
    try:
        print(f"{row} -> {total / count:.1f}")
    except ZeroDivisionError:
        print(f"{row} -> no items, skipping")
```

```output
10,2 -> 5.0
5,0 -> no items, skipping
```

Real data contains zeros. Handle the row rather than letting one bad line stop
the whole run.

## If you really want infinity

```python
import math

print(math.inf, -math.inf)
print(1 / math.inf)
print(math.isinf(math.inf))
```

```output
inf -inf
0.0
True
```

Writing `math.inf` says in the code that infinity was intended, which a silent
division result never could.

## How to fix it, in 20 seconds

1. The traceback shows the division. Look at the **denominator**.
2. Print it on the line above: `print(repr(denominator))`.
3. If it is a `len()`, the collection is empty — the bug is upstream.
4. Decide what the empty case means: a default, `None`, or a raised error with
   a message that says which input was empty.

:::keypoints
- `/`, `//` and `%` all raise it; only float division can give `inf` instead.
- The commonest case by far is `total / len(items)` on an empty collection.
- Guard the divisor, not the division: `if items:` before you average.
- A zero that arrived from data is a data problem — decide what the answer should be.
- `0 / 0` is undefined in every form; `float("nan")` is what you want if you need a placeholder.
:::
