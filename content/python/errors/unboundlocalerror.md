---
title: "UnboundLocalError: cannot access local variable"
description: Why a variable that clearly exists is suddenly unavailable inside a function, what makes a name local, and the three ways to fix it.
kind: error
track: python
slug: unboundlocalerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Assigning to a name anywhere in a function makes that name local for the entire function — including lines above the assignment. So reading the outer value before that line fails, even though the outer variable exists.
related:
  - nameerror
  - indentationerror
faq:
  - question: Why does it fail on a line above the assignment?
    answer: Because Python decides whether a name is local when it compiles the function, not while running it. One assignment anywhere makes the name local everywhere in that function body.
  - question: Is global the right fix?
    answer: Rarely. It works, but it hides the function's effect from its call site. Prefer passing the value in and returning the new one, which makes the data flow visible in the signature.
  - question: What is the difference from NameError?
    answer: NameError means the name exists nowhere. UnboundLocalError means it is local to this function and has not been assigned yet — Python knows the name, it just has no value.
  - question: When do I need nonlocal instead of global?
    answer: When the variable belongs to an enclosing function rather than to the module, which is the case for a counter kept inside a closure.
---

```python counter.py
count = 0

def bump():
    print(count)
    count = count + 1

bump()
```

```output
Traceback (most recent call last):
  File "counter.py", line 7, in <module>
    bump()
    ~~~~^^
  File "counter.py", line 4, in bump
    print(count)
          ^^^^^
UnboundLocalError: cannot access local variable 'count' where it is not associated with a value
```

The failing line is the `print`, which is **above** the assignment. That is the
whole puzzle.

**At a glance**

| | |
| --- | --- |
| What Python decided | The name is **local** to this function |
| Why | It is assigned somewhere in the body — anywhere, including below |
| What failed | A read of it before that assignment ran |
| The honest fix | [Pass it in and return it](#fix-1-pass-it-in-and-return-it-best) |
| For a module counter | [`global`](#fix-2-global-for-a-module-level-counter) |
| Inside a closure | [`nonlocal`](#fix-3-nonlocal-inside-a-closure) |

## Why it happens

Python works out a function's local names when it compiles the function. The
rule is absolute: if a name is assigned anywhere in the body, it is local for
the whole body.

```python
count = 0

def reads_only():
    return count          # no assignment: reads the outer one

def assigns():
    count = 5             # assignment: count is local here
    return count

print(reads_only())
print(assigns())
print(count)              # the outer one is untouched
```

```output
0
5
0
```

`reads_only` works and `assigns` works. The error appears only when a function
**reads before it assigns**, which is exactly what `count = count + 1` does.

You can see the decision Python made:

```python
count = 0

def bump():
    count = count + 1

print(bump.__code__.co_varnames)       # names Python treats as local
print(bump.__code__.co_names)          # names looked up elsewhere
```

```output
('count',)
()
```

`count` is in the local list. The outer variable is not even consulted.

## The augmented assignment trap

```python
total = 0

def add(n):
    total += n            # this is a read and a write
    return total

try:
    add(5)
except UnboundLocalError as error:
    print("UnboundLocalError:", error)
```

```output
UnboundLocalError: cannot access local variable 'total' where it is not associated with a value
```

`+=` reads the old value before writing the new one, so it triggers this even
though it does not look like a plain assignment.

The same applies to `for total in ...:` and `with open(...) as total:` — both
assign, and both make the name local.

## Fix 1 · pass it in and return it (best)

```python
def add(total, n):
    return total + n

total = 0
total = add(total, 5)
total = add(total, 3)
print(total)
```

```output
8
```

No hidden state. The signature says everything.

## Fix 2 · global, for a module-level counter

```python
count = 0

def bump():
    global count
    count += 1

bump()
bump()
print(count)
```

```output
2
```

Works, but every caller now has to know the function reaches outside itself.

## Fix 3 · nonlocal, inside a closure

```python
def make_counter():
    total = 0
    def step():
        nonlocal total
        total += 1
        return total
    return step

counter = make_counter()
print(counter(), counter(), counter())
```

```output
1 2 3
```

`nonlocal` binds to the enclosing function's variable. Without it, `total += 1`
would create a new local inside `step` and raise the same error.

## How to fix it, in 20 seconds

1. The message names the variable. Search the function for that name followed
   by `=`, `+=`, or used as a `for` or `with` target.
2. That assignment is what made it local.
3. Decide: should the function **own** this value (pass it in, return it), or
   **share** it (`global` / `nonlocal`)? Prefer the first.

:::keypoints
- Assigning a name **anywhere** in a function makes it local for the **whole** function.
- So a read on a line above the assignment fails, even though the module has that name.
- `count += 1` is a read and a write, which is why it triggers this on its own.
- The clean fix is a parameter and a return value, not `global`.
- `global` reaches the module's name; `nonlocal` reaches the enclosing function's.
:::
