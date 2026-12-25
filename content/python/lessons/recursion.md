---
title: Recursion
description: How a function that calls itself works, why every recursion needs a base case, what the recursion limit protects you from, and when a loop is better.
kind: lesson
track: python
block: D · Functions
order: 29
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A recursive function calls itself on a smaller version of the problem until it reaches a case it can answer directly. Without that base case it calls itself forever, and Python stops it with RecursionError at around a thousand calls deep.
faq:
  - question: What is a base case?
    answer: The input the function can answer without calling itself — an empty list, zero, a leaf node. Every recursive function needs at least one, and every recursive call must move towards it.
  - question: Why does Python limit recursion to about 1000?
    answer: Each call uses a frame on the call stack, and the limit stops a runaway recursion from exhausting memory and crashing the interpreter. You can raise it with sys.setrecursionlimit, but that usually means the algorithm should be a loop.
  - question: Is recursion slower than a loop?
    answer: In Python, yes — each call has real overhead and there is no tail-call optimisation. Use recursion when it makes the code clearer, which is mostly for trees and nested structures.
  - question: When is recursion genuinely the right tool?
    answer: When the data is nested — a folder tree, JSON, an expression, a graph. Walking those with a loop means managing your own stack, which is more code and easier to get wrong.
---

A recursive function calls itself on a smaller piece of the same problem.

Every one needs two parts:

| Part | Job |
| --- | --- |
| **Base case** | An input it can answer without calling itself |
| **Recursive case** | Calls itself on something **closer** to the base case |

Miss either and it never stops.

## The shape

```python factorial.py
def factorial(n):
    if n <= 1:          # base case: answerable directly
        return 1
    return n * factorial(n - 1)

print(factorial(5))
print(factorial(1))
```

```output
120
1
```

## Without a base case

```python
def forever(n):
    return forever(n - 1)

try:
    forever(5)
except RecursionError as error:
    print("RecursionError:", error)
```

```output
RecursionError: maximum recursion depth exceeded
```

Python stopped it rather than letting it exhaust memory.

## Why it works

Each call gets its own **frame** on the call stack, holding that call's parameters
and local variables. Frames stack up as the calls go deeper, and unwind as each
one returns.

```python
def countdown(n, depth=0):
    print("  " * depth + f"enter {n}")
    if n == 0:
        print("  " * depth + "base case")
        return 0
    result = countdown(n - 1, depth + 1)
    print("  " * depth + f"leave {n}")
    return result

countdown(3)
```

```output
enter 3
  enter 2
    enter 1
      enter 0
      base case
    leave 1
  leave 2
leave 3
```

Read that twice. The indentation going in is the **stack growing**; the lines
coming back out are the frames **unwinding** in reverse.

:::note
Nothing is "repeated" the way a loop repeats. Four separate frames existed at the
same time, each with its own `n`.
:::

That is also why there is a limit:

```python
import sys
print(sys.getrecursionlimit())
```

```output
1000
```

A thousand frames deep, Python raises `RecursionError` rather than letting the
stack grow until the process dies.

:::warning
Raising the limit with `sys.setrecursionlimit` is almost always the wrong fix. It
means the algorithm should be iterative.
:::

## Where recursion is the right tool

Nested data, where the structure itself is recursive:

```python
tree = {
    "name": "root",
    "children": [
        {"name": "a", "children": []},
        {"name": "b", "children": [
            {"name": "b1", "children": []},
        ]},
    ],
}

def names(node):
    found = [node["name"]]
    for child in node["children"]:
        found.extend(names(child))
    return found

print(names(tree))
```

```output
['root', 'a', 'b', 'b1']
```

Writing that as a loop means keeping your own stack of pending nodes — more code,
and easier to get wrong.

| Recursion fits | A loop fits |
| --- | --- |
| Folder trees, JSON, the DOM | A flat list |
| Expressions and grammars | A counted repeat |
| Graph and tree walks | Anything with a running total |
| Divide and conquer (quicksort, binary search) | Depth that could exceed ~1000 |

## Where a loop is better

```python
def fib_slow(n):
    if n < 2:
        return n
    return fib_slow(n - 1) + fib_slow(n - 2)

def fib_fast(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

print(fib_slow(10), fib_fast(10))
print(fib_fast(100))
```

```output
55 55
354224848179261915075
```

`fib_slow` recomputes the same values exponentially often. `fib_slow(35)` takes
seconds, and `fib_slow(100)` would not finish in your lifetime. The loop is
instant.

:::tip
When a recursive solution recomputes overlapping work, either memoise it or write
the loop.
:::

```python
from functools import cache

@cache
def fib_memo(n):
    if n < 2:
        return n
    return fib_memo(n - 1) + fib_memo(n - 2)

print(fib_memo(100))
```

```output
354224848179261915075
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No base case, or one never reached | `RecursionError` | Make every call move towards it |
| A call that does not shrink the problem | Recurses forever despite a base case | Check the argument actually changes |
| Raising the recursion limit | Trades an error for a crash | Rewrite as a loop |
| Recursing over a long flat list | 10,000 items means 10,000 frames | Lists are for loops; trees are for recursion |

## Practice

```python
def total(items):
    if not items:
        return 0
    return items[0] + total(items[1:])

print(total([1, 2, 3, 4]))
```

<details><summary>Answer</summary>

`10`. The base case is the empty list. Note the hidden cost: `items[1:]` copies
the rest of the list on every call, so this is quadratic work on a long list —
correct, elegant, and the wrong tool for ten thousand numbers.

</details>

:::keypoints
- Every recursion needs a base case and a recursive case that moves towards it.
- Each call is a separate stack frame with its own variables.
- Python stops at about 1000 frames with `RecursionError` — that limit is protecting you.
- Use recursion for nested structures; use a loop for flat sequences.
- Overlapping recomputation means memoise with `@cache`, or write the loop.
:::
