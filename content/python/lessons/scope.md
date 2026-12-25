---
title: Scope — where names live
description: Which names a function can see, why assigning to a global raises UnboundLocalError, and what global and nonlocal actually change.
kind: lesson
track: python
block: D · Functions
order: 26
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A function can read names from the enclosing scopes, but assigning to a name anywhere in a function makes that name local for the whole function — which is why reading it before the assignment raises UnboundLocalError.
faq:
  - question: Why do I get UnboundLocalError when the variable clearly exists?
    answer: Because you assign to it somewhere in the function, so Python treats it as local throughout — including on lines above the assignment. Use global or nonlocal, or better, pass it in and return the new value.
  - question: What is the LEGB rule?
    answer: The order Python searches for a name — Local, Enclosing function, Global (module), Built-in. The first match wins, which is why naming a variable list hides the built-in list.
  - question: When should I use the global keyword?
    answer: Rarely. It makes a function's effect invisible from its call site. Prefer passing the value in and returning the new one; reserve global for a module-level cache or configuration set once.
  - question: What does nonlocal do?
    answer: It binds to a name in the enclosing function rather than the module, which is what you need for a counter kept in a closure. Without it, assigning creates a new local in the inner function.
---

A name you create inside a function belongs to that function.

Python looks for names in a fixed order, and knowing that order explains every
surprise on this page.

## The LEGB order

Python searches for a name in exactly this sequence, and the **first match wins**:

| Order | Scope | Example |
| --- | --- | --- |
| **L** | Local — this function | `inside = 5` |
| **E** | Enclosing — a function around this one | a closure's variable |
| **G** | Global — this module | `limit = 10` at the top of the file |
| **B** | Built-in | `len`, `list`, `print` |

## Local and global

```python scope.py
limit = 10              # module level, often called global

def show():
    inside = 5          # local to show
    print(limit, inside)

show()
print(limit)
print("inside" in dir())
```

```output
10 5
10
False
```

The function could **read** `limit` from the module. `inside` did not survive the
call.

## The error everyone meets

```python
count = 0

def bump():
    print(count)        # looks like a read
    count = count + 1

bump()
```

```output
Traceback (most recent call last):
  File "scope.py", line 7, in <module>
    bump()
    ~~~~^^
  File "scope.py", line 4, in bump
    print(count)        # looks like a read
          ^^^^^
UnboundLocalError: cannot access local variable 'count' where it is not associated with a value
```

The `print` is on the line **before** the assignment, and it still failed.

## Why it works

Python decides whether a name is local **when it compiles the function**, not
while running it.

:::warning
The rule is simple and absolute: **if a name is assigned anywhere in the function
body, it is local for the whole body** — including the lines above the assignment.
:::

So in `bump`, the line `count = count + 1` makes `count` local everywhere in the
function, including the `print` above it, where nothing has been assigned yet.

The LEGB search happens for every name that is **not** local:

```python
value = "global"

def outer():
    value = "enclosing"
    def inner():
        print(value)        # not local here, found in the enclosing function
    inner()

outer()
print(len("abc"))           # len comes from the Built-in scope
```

```output
enclosing
3
```

### Shadowing a built-in

The same order explains a confusing class of error:

```python
list = [1, 2, 3]            # now 'list' is a list, not the type
try:
    print(list("abc"))
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: 'list' object is not callable
```

The global name was found before the built-in.

:::warning
Avoid `list`, `dict`, `str`, `set`, `sum`, `id`, `type`, `input` and `next` as
variable names. The error appears wherever the built-in was needed, which can be
a long way from where you shadowed it.
:::

## global and nonlocal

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

| Keyword | Binds to |
| --- | --- |
| `global x` | The **module's** `x` |
| `nonlocal x` | The **enclosing function's** `x` |

Without `nonlocal`, `total += 1` would create a new local inside `step` and raise
the same `UnboundLocalError`.

:::tip
Both are worth avoiding when a parameter and a return value will do. A function
that reads its inputs and returns its output can be understood from its
signature; one that reaches out to a global cannot.
:::

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Assigning to a module-level name inside a function | `UnboundLocalError` | `global`/`nonlocal`, or better: pass it in and return it |
| Shadowing a built-in | `'list' object is not callable`, often far away | Rename your variable |
| Expecting a loop variable to be scoped to the loop | It survives after the loop ends | Do not read it afterwards |
| `global` as the normal way to share state | Every call's effect becomes invisible at the call site | Parameters and return values |

## Practice

```python
total = 0

def add(n):
    total = total + n
    return total

try:
    print(add(5))
except UnboundLocalError as error:
    print("UnboundLocalError:", error)
```

<details><summary>Answer</summary>

It raises. `total = total + n` makes `total` local, so the right-hand side reads
a local that has no value yet. The clean fix is not `global` — it is
`def add(total, n): return total + n`, which has no hidden state at all.

</details>

:::keypoints
- Names are searched Local → Enclosing → Global → Built-in, first match wins.
- Assigning a name anywhere in a function makes it local **everywhere** in that function.
- That is what `UnboundLocalError` means, even on a line above the assignment.
- `global` reaches the module's name, `nonlocal` the enclosing function's — prefer neither.
- Never name a variable after a built-in.
:::
