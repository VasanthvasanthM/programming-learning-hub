---
title: "*args and **kwargs"
description: How to accept any number of arguments, what the stars really do in a definition and in a call, and how to forward arguments to another function.
kind: lesson
track: python
block: D · Functions
order: 27
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: "*args collects extra positional arguments into a tuple and **kwargs collects extra keyword arguments into a dict. The same stars used at a call site do the opposite — they unpack a collection into separate arguments."
faq:
  - question: Are the names args and kwargs required?
    answer: No, only the stars matter — *values and **options work identically. args and kwargs are a strong convention, so use them unless a better name genuinely helps the reader.
  - question: What is the difference between the star in a definition and in a call?
    answer: In a definition it collects several arguments into one collection. In a call it spreads one collection into several arguments. Same symbol, opposite directions.
  - question: Can I mix normal parameters with these?
    answer: Yes, in a fixed order — normal, then *args, then keyword-only, then **kwargs. Anything after *args must be passed by name.
  - question: Should I use them everywhere just in case?
    answer: No. They hide what a function accepts, so editors and readers lose the signature. Use them for wrappers that forward arguments, and for genuinely variable input such as sum-like functions.
---

A star in a parameter list means "collect whatever is left".

## Collecting

```python collect.py
def total(*numbers):
    return sum(numbers)

print(total(1, 2))
print(total(1, 2, 3, 4))
print(total())

def describe(**options):
    return options

print(describe(colour="red", size=3))
```

```output
3
10
0
{'colour': 'red', 'size': 3}
```

`*numbers` is a **tuple** of the extra positional arguments; `**options` is a
**dict** of the extra keyword arguments.

## Together, in order

```python
def log(level, *parts, sep=" ", **fields):
    message = sep.join(str(p) for p in parts)
    return f"[{level}] {message} {fields}"

print(log("info", "disk", "full"))
print(log("warn", "cpu", 93, sep="/", host="db1", region="eu"))
```

```output
[info] disk full {}
[warn] cpu/93 {'host': 'db1', 'region': 'eu'}
```

The order in a definition is fixed: normal parameters, `*args`, keyword-only
parameters, `**kwargs`.

## Unpacking at a call site

```python
def point(x, y, z):
    return f"{x},{y},{z}"

coords = [1, 2, 3]
options = {"x": 7, "y": 8, "z": 9}

print(point(*coords))        # spreads the list into three arguments
print(point(**options))      # spreads the dict by name
```

```output
1,2,3
7,8,9
```

## Why it works

The star is not one feature but two, and they are mirror images.

**In a definition, it collects.** Python gathers whatever arguments are left over
into a tuple or a dict and binds that one object to the name.

**At a call site, it spreads.** Python takes one collection and hands its items
over as separate arguments, as if you had typed them out.

That symmetry is what makes forwarding possible — a wrapper can accept anything
and pass it straight through without knowing what it is:

```python
def actual(a, b=2, *, c=3):
    return f"a={a} b={b} c={c}"

def wrapper(*args, **kwargs):
    print("wrapper saw", args, kwargs)
    return actual(*args, **kwargs)

print(wrapper(1))
print(wrapper(1, 5, c=9))
```

```output
wrapper saw (1,) {}
a=1 b=2 c=3
wrapper saw (1, 5) {'c': 9}
a=1 b=5 c=9
```

`wrapper` never names `a`, `b` or `c`, and still passes them correctly. This is
how decorators, logging wrappers and test helpers are written.

The cost is that the signature disappears. `wrapper(*args, **kwargs)` tells a
reader nothing about what is acceptable, and editors cannot help. Use it where
forwarding is the point, not as a default style.

## Common mistakes

**Forgetting the stars when forwarding.** `actual(args, kwargs)` passes the tuple
and the dict as two positional arguments — a confusing `TypeError`.

**Putting a normal parameter after `*args`.** It becomes keyword-only, which may
not be what you intended.

**Unpacking a dict with the wrong keys.** `point(**{"q": 1})` raises
`TypeError: point() got an unexpected keyword argument 'q'`.

**Using `**kwargs` to avoid deciding what a function takes.** It postpones the
decision and pushes the error to runtime.

## Practice

```python
def f(a, *rest, **named):
    return a, rest, named

print(f(1, 2, 3, x=4))
print(f(*[1, 2], **{"y": 5}))
```

<details><summary>Answer</summary>

`(1, (2, 3), {'x': 4})` then `(1, (2,), {'y': 5})`. In the second call the list
is spread so `1` fills `a` and `2` lands in `rest`, while the dict becomes a
keyword argument.

</details>
