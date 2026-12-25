---
title: Parameters and default values
description: Positional and keyword arguments, how defaults are evaluated once at definition time, and the keyword-only trick that stops silent mix-ups.
kind: lesson
track: python
block: D · Functions
order: 24
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Parameters can be passed by position or by name. A default makes an argument optional, but the default value is created once when the function is defined — never on each call, which matters enormously for lists and dicts.
faq:
  - question: Why must defaults come after non-defaults?
    answer: Because Python fills positional arguments left to right. If an optional one came first, a single positional argument would be ambiguous — it could belong to either parameter.
  - question: What does the star in a parameter list mean?
    answer: A bare * means everything after it must be passed by name. It prevents a caller from silently swapping two same-typed arguments, which is worth it for booleans and flags.
  - question: Can I pass arguments in any order?
    answer: By keyword, yes — greet(greeting="Hi", name="Ana") is fine. Positional arguments must stay in order, and must all come before any keyword argument.
  - question: Why is a list default dangerous?
    answer: Because it is created once and then shared by every call that uses it, so it accumulates. Use None as the default and build a new list inside the function.
---

Parameters are the names a function gives to the values it is handed. Defaults
make some of them optional.

:::syntax
```python
def f(required, optional="default", *, keyword_only=False):
    ...
```
:::

## Positional and keyword

```python greet.py
def greet(name, greeting="Hello", punctuation="."):
    return f"{greeting}, {name}{punctuation}"

print(greet("ana"))
print(greet("ravi", "Hi"))
print(greet("mei", punctuation="!"))
print(greet(greeting="Welcome", name="sam"))
```

```output
Hello, ana.
Hi, ravi.
Hello, mei!
Welcome, sam.
```

| Style | Rule |
| --- | --- |
| Positional — `greet("ana")` | Filled left to right, order matters |
| Keyword — `greet(name="ana")` | Any order |
| Mixed | Every positional argument must come **before** any keyword one |

## Defaults come last

```python
def broken(greeting="Hello", name):
    return f"{greeting}, {name}"
```

```output
  File "greet.py", line 1
    def broken(greeting="Hello", name):
                                 ^^^^
SyntaxError: parameter without a default follows parameter with a default
```

Python refuses the **definition**, not the call — which is the right time to find
out.

## Why it works

A default value is evaluated **once**, when the `def` line runs, and stored on the
function object. It is not re-evaluated per call.

For a number or a string that is invisible. For anything mutable it is the single
most notorious trap in the language:

```python
def add(item, basket=[]):
    basket.append(item)
    return basket

print(add("a"))
print(add("b"))
print(add.__defaults__)
```

```output
['a']
['a', 'b']
(['a', 'b'],)
```

That last line shows it directly: the default **is** the accumulating list, stored
on the function.

:::warning
Never use a list, dict or set as a default value. Default to `None` and build it
inside the function.
:::

```python
def add(item, basket=None):
    if basket is None:
        basket = []
    basket.append(item)
    return basket

print(add("a"))
print(add("b"))
```

```output
['a']
['b']
```

The same applies to anything **computed** at definition time:

```python
import time

def stamp(at=time.time()):        # evaluated ONCE
    return at

first = stamp()
time.sleep(0.01)
print(first == stamp())           # same value, later call
```

```output
True
```

A timestamp default freezes at import.

| Safe as a default | Not safe as a default |
| --- | --- |
| `0`, `""`, `None`, `True` | `[]`, `{}`, `set()` |
| A tuple of immutables | A call such as `time.time()` or `[]` built inline |

## Keyword-only parameters

```python
def connect(host, port=5432, *, secure=False, timeout=30):
    return f"{host}:{port} secure={secure} timeout={timeout}"

print(connect("db.local"))
print(connect("db.local", 5433, secure=True))

try:
    connect("db.local", 5433, True)
except TypeError as error:
    print("TypeError:", error)
```

```output
db.local:5432 secure=False timeout=30
db.local:5433 secure=True timeout=30
TypeError: connect() takes from 1 to 2 positional arguments but 3 were given
```

Everything after the bare `*` **must** be passed by name.

:::tip
That turns a silent mix-up — `connect(host, port, True)`, where nobody reading the
call knows what `True` means — into an error. Worth doing for every boolean flag.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A list or dict as a default | It accumulates across calls | Default to `None` |
| A computed default | Frozen at definition time | Compute it inside the body |
| `greet(name="ana", "Hi")` | `SyntaxError` | Positional arguments first |
| `save(data, True, False, True)` | Unreadable, and easy to swap | Make the flags keyword-only with `*` |

## Practice

```python
def tally(n, seen={}):
    seen[n] = seen.get(n, 0) + 1
    return seen

print(tally("a"))
print(tally("a"))
print(tally("b"))
```

<details><summary>Answer</summary>

`{'a': 1}`, `{'a': 2}`, then `{'a': 2, 'b': 1}`. One dictionary is shared by
every call, so the counts accumulate across calls that never meant to be
related. Use `seen=None` and create the dict inside.

</details>

:::keypoints
- Positional arguments fill left to right; keyword arguments can come in any order, after them.
- Parameters with defaults must come after those without.
- A default is created **once**, at definition time — never use a mutable one.
- A bare `*` makes every later parameter keyword-only, which kills ambiguous flag calls.
:::
