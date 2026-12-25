---
title: "RecursionError: maximum recursion depth exceeded"
description: Why Python stops at about a thousand nested calls, the three causes, and when to raise the limit rather than rewrite the algorithm — almost never.
kind: error
track: python
slug: recursionerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A function called itself about a thousand times without reaching a stopping point. Either the base case is missing or never reached, or the data is simply deeper than the stack allows — and the fix is usually a loop, not a higher limit.
related:
  - unboundlocalerror
  - typeerror-not-iterable
faq:
  - question: Can I just raise the limit?
    answer: You can with sys.setrecursionlimit, and you usually should not. The limit protects you from exhausting the C stack, which crashes the interpreter outright rather than raising. If you need more depth, use a loop.
  - question: Why is the limit a thousand?
    answer: It is a conservative default chosen so that typical frames fit in the available stack. The real constraint is memory per frame, which varies, so the number is a safe approximation rather than a measurement.
  - question: Does Python optimise tail calls?
    answer: No, and this is deliberate — keeping every frame is what makes tracebacks complete and debuggable. A tail-recursive function in Python still uses one frame per call.
  - question: My recursion is correct but the data is deep. What now?
    answer: Convert it to a loop with your own stack, which is a list of pending items. That moves the depth from the call stack to the heap, where there is far more room.
---

```python count.py
def countdown(n):
    return countdown(n - 1)

countdown(5)
```

```output
Traceback (most recent call last):
  File "count.py", line 4, in <module>
    countdown(5)
    ~~~~~~~~~^^^
  File "count.py", line 2, in countdown
    return countdown(n - 1)
  File "count.py", line 2, in countdown
    return countdown(n - 1)
  File "count.py", line 2, in countdown
    return countdown(n - 1)
  [Previous line repeated 996 more times]
RecursionError: maximum recursion depth exceeded
```

Note the line Python inserts to keep the traceback readable:
`[Previous line repeated 996 more times]`. Three frames plus 996 repeats plus
the call itself is the thousand-deep limit.

**Which cause is yours?**

| What your function does | Likely cause | Jump to |
| --- | --- | --- |
| Calls itself with no stopping condition | No base case | [Cause 1](#cause-1-no-base-case) |
| Has a base case that never matches | The argument never reaches it | [Cause 2](#cause-2-the-base-case-is-never-reached) |
| Calls itself without meaning to | A property or `__getattr__` loop | [Cause 3](#cause-3-accidental-recursion) |
| Walks genuinely deep data | Correct, but too deep for the stack | [The deep-data case](#the-deep-data-case-and-the-real-fix) |

## The limit

```python
import sys
print(sys.getrecursionlimit())

def depth(n=0):
    try:
        return depth(n + 1)
    except RecursionError:
        return n

reached = depth()
print(900 < reached < 1000)
```

```output
1000
True
```

Each call puts a **frame** on the stack holding that call's parameters and
locals. The limit stops the stack growing until the process dies.

## Cause 1 · no base case

```python
def countdown(n):
    return countdown(n - 1)        # nothing stops it

try:
    countdown(5)
except RecursionError as error:
    print("RecursionError:", error)

def fixed(n):
    if n <= 0:
        return "done"
    return fixed(n - 1)

print(fixed(5))
```

```output
RecursionError: maximum recursion depth exceeded
done
```

## Cause 2 · the base case is never reached

```python
def halve(n):
    if n == 0:                      # never true for a float
        return "done"
    return halve(n / 2)

try:
    halve(10.0)
except RecursionError as error:
    print("RecursionError:", error)

def halve_fixed(n):
    if n < 1:
        return "done"
    return halve_fixed(n / 2)

print(halve_fixed(10.0))
```

```output
RecursionError: maximum recursion depth exceeded
done
```

`n / 2` approaches zero without ever equalling it. A base case must be
reachable from every input, which usually means a comparison rather than an
equality test.

## Cause 3 · accidental recursion

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @property
    def celsius(self):
        return self.celsius          # calls itself!

    @celsius.setter
    def celsius(self, value):
        self.celsius = value         # and so does this

try:
    Temperature(20)
except RecursionError as error:
    print("RecursionError:", error)
```

```output
RecursionError: maximum recursion depth exceeded
```

A property that reads or writes its own name recurses forever. Store the value
under a different name:

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        self._celsius = value

t = Temperature(20)
print(t.celsius)
```

```output
20
```

## The deep-data case, and the real fix

```python
import sys

def sum_list(items):
    if not items:
        return 0
    return items[0] + sum_list(items[1:])

print(sum_list(list(range(100))))

try:
    sum_list(list(range(5000)))
except RecursionError:
    print("RecursionError on 5000 items")

print(sum(range(5000)))
```

```output
4950
RecursionError on 5000 items
12497500
```

The recursive version is correct and cannot handle real input. Where the data
is genuinely a tree rather than a list, keep your own stack:

```python
tree = {"v": 1, "kids": [{"v": 2, "kids": []}, {"v": 3, "kids": [{"v": 4, "kids": []}]}]}

def total_iterative(root):
    total = 0
    pending = [root]
    while pending:
        node = pending.pop()
        total += node["v"]
        pending.extend(node["kids"])
    return total

print(total_iterative(tree))
```

```output
10
```

The depth now lives in a list on the heap, where there is far more room than
on the call stack.

## How to fix it, in 20 seconds

1. Find the function calling itself.
2. Is there a base case? If not, add one.
3. Can the base case actually be reached from every input? Prefer `<` over
   `==` for numbers that shrink.
4. If both are fine and the data is just deep, rewrite as a loop with your own
   stack. Raising the limit postpones a crash rather than fixing anything.

:::keypoints
- Python stops at roughly 1000 frames to protect the process — the limit is a symptom, not the bug.
- Every recursion needs a base case **and** calls that move towards it.
- Check the argument actually changes: `f(n)` calling `f(n)` recurses forever despite a base case.
- Inside a property, `self.x` calls the property again — use a different internal name.
- Raising the limit converts a clean error into a crash; rewrite as a loop instead.
:::
