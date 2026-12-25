---
title: Closing resources properly
description: What a context manager is, how to write your own with a class or a decorator, and why cleanup in a finally block beats cleanup at the end of a function.
kind: lesson
track: python
block: E · Errors and files
order: 33
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A context manager is an object that sets something up on entry and tears it down on exit, no matter how the block ends. with uses it, and you can write your own in a few lines when you have a resource that must be released.
faq:
  - question: Why not just call close at the end of the function?
    answer: Because an exception or an early return skips it. A with block runs its cleanup on every exit path, which is the difference between usually closed and always closed.
  - question: Can I open several files in one with?
    answer: Yes — with open(a) as f, open(b) as g: works, and both are closed. For a variable number, use contextlib.ExitStack.
  - question: How do I write my own context manager?
    answer: Either a class with __enter__ and __exit__, or a generator decorated with contextlib.contextmanager where the code before yield is setup and the code after is cleanup.
  - question: Does returning True from __exit__ do something?
    answer: Yes, and it is dangerous — it swallows the exception so the caller never sees it. Return False or nothing unless suppressing is genuinely the point.
---

Anything you open, lock or acquire has to be released. `with` makes that
automatic.

## The problem it solves

```python cleanup.py
def without_with(values):
    handle = open("out.txt", "w", encoding="utf-8")
    handle.write("start\n")
    total = sum(values)        # raises if values holds a string
    handle.write(f"{total}\n")
    handle.close()             # never reached on failure
    return total

try:
    without_with([1, "x"])
except TypeError as error:
    print("TypeError:", error)
print("the file was left open")
```

```output
TypeError: unsupported operand type(s) for +: 'int' and 'str'
the file was left open
```

The `close()` sits on the happy path only.

| Cleanup written as | Runs on a normal end | Runs on an exception | Runs on an early `return` |
| --- | --- | --- | --- |
| A line at the end of the function | Yes | **No** | **No** |
| A `finally` block | Yes | Yes | Yes |
| A `with` block | Yes | Yes | Yes |

With a `with` block, there is no happy path to miss:

```python
def with_with(values):
    with open("out.txt", "w", encoding="utf-8") as handle:
        handle.write("start\n")
        total = sum(values)
        handle.write(f"{total}\n")
    return total

try:
    with_with([1, "x"])
except TypeError:
    print("raised, and the file is closed anyway")
```

```output
raised, and the file is closed anyway
```

## Several at once

```python
with open("a.txt", "w", encoding="utf-8") as a, open("b.txt", "w", encoding="utf-8") as b:
    a.write("one\n")
    b.write("two\n")

print(open("a.txt", encoding="utf-8").read().rstrip())
print(open("b.txt", encoding="utf-8").read().rstrip())
```

```output
one
two
```

:::note
For a **variable** number of resources, use `contextlib.ExitStack` rather than
nesting `with` blocks you cannot count in advance.
:::

## Why it works

`with X as y:` calls `X.__enter__()`, binds its result to `y`, runs the body, then
calls `X.__exit__(...)` — always, on every exit path.

```python
class Timer:
    def __enter__(self):
        print("start")
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        print("stop (exception was:", exc_type.__name__ if exc_type else None, ")")
        return False

with Timer():
    print("body")

try:
    with Timer():
        raise ValueError("boom")
except ValueError:
    print("caught outside")
```

```output
start
body
stop (exception was: None )
start
stop (exception was: ValueError )
caught outside
```

`__exit__` receives the exception, so it can log it — and its **return value
decides whether the exception continues**:

| `__exit__` returns | Effect |
| --- | --- |
| `False`, or nothing | The exception propagates (what you want) |
| `True` | The exception is **swallowed** |

```python
class Swallow:
    def __enter__(self):
        return self
    def __exit__(self, exc_type, exc_value, traceback):
        return True            # dangerous

with Swallow():
    raise ValueError("this never reaches you")

print("execution continues as if nothing happened")
```

```output
execution continues as if nothing happened
```

:::warning
That is a bare `except` wearing a different hat. Return `True` only when
suppressing is the documented purpose of the manager.
:::

## The short way to write one

```python
from contextlib import contextmanager

@contextmanager
def tag(name):
    print(f"<{name}>")
    try:
        yield name
    finally:
        print(f"</{name}>")

with tag("p") as t:
    print(f"  inside {t}")

try:
    with tag("div"):
        raise RuntimeError("failed")
except RuntimeError:
    print("closing tag still printed")
```

```output
<p>
  inside p
</p>
<div>
</div>
closing tag still printed
```

Everything before `yield` is setup, everything after is cleanup.

:::warning
The `try`/`finally` around the `yield` is **not optional**. Without it, an
exception in the body propagates out of the generator and the cleanup line is
never reached.
:::

## suppress, for the one case where ignoring is right

```python
import os
from contextlib import suppress

with suppress(FileNotFoundError):
    os.remove("never-existed.txt")

print("no error, and the intent is explicit")
```

```output
no error, and the intent is explicit
```

Better than `try/except/pass`, because the name says what is being ignored, in one
line.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Cleanup at the end of a function | Skipped by exceptions and early returns | `with`, or `try`/`finally` |
| Returning `True` from `__exit__` by accident | Every exception inside the block vanishes | Return `False` or nothing |
| Opening files without `with` in a loop | Handles accumulate; on Windows the file stays locked | One `with` per file |
| No `finally` in a `@contextmanager` | Cleanup is skipped exactly when it matters most | Wrap the `yield` |

## Practice

```python
from contextlib import contextmanager

@contextmanager
def guard():
    print("acquire")
    yield
    print("release")           # no try/finally

try:
    with guard():
        raise ValueError("x")
except ValueError:
    print("caught")
```

<details><summary>Answer</summary>

`acquire` then `caught` — `release` never prints. Without `try/finally` around
the `yield`, the exception propagates out of the generator and the cleanup line
is never reached. This is the single most common mistake when writing a context
manager.

</details>

:::keypoints
- A context manager sets up on entry and tears down on exit, on **every** path.
- Cleanup written at the end of a function is skipped by exceptions and returns.
- Write one as a class with `__enter__`/`__exit__`, or a `@contextmanager` generator.
- `__exit__` returning `True` swallows the exception — almost always wrong.
- A `@contextmanager` needs `try`/`finally` around its `yield`.
:::
