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

A name you create inside a function belongs to that function. Python looks for
names in a fixed order, and knowing that order explains every surprise here.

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

The function could read `limit` from the module. `inside` did not survive the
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

The `print` is on the line *before* the assignment and it still failed.

## Why it works

Python decides whether a name is local **when it compiles the function**, not
while running it. The rule is simple and absolute: if a name is assigned
anywhere in the function body, it is local for the whole body.

So in `bump`, the line `count = count + 1` makes `count` local everywhere in the
function — including the `print` above it, where nothing has been assigned yet.

The search order for a name that is *not* local is **LEGB**: Local, Enclosing
function, Global (module), Built-in.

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

This also explains a confusing class of error: shadowing a built-in.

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

The local or global name was found before the built-in. Avoid `list`, `dict`,
`str`, `sum`, `id` and `type` as variable names.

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

`nonlocal` binds to the enclosing *function's* variable; `global` binds to the
module's. Without `nonlocal`, `total += 1` would create a new local inside
`step` and raise the same `UnboundLocalError`.

Both are worth avoiding when a parameter and a return value will do. A function
that reads its inputs and returns its output can be understood from its
signature; one that reaches out to a global cannot.

## Common mistakes

**`UnboundLocalError`** — you assign to the name somewhere in the function. Add
`global`/`nonlocal`, or pass it in and return it.

**Shadowing a built-in.** `list = [...]` then `list(...)` fails later, often far
away.

**Expecting a loop variable to be scoped to the loop.** It is not — it survives
after the loop ends.

**Using `global` as the normal way to share state.** It makes every call's effect
invisible at the call site.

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
