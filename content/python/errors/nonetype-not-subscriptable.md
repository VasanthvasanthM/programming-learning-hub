---
title: "TypeError: 'NoneType' object is not subscriptable"
description: Why Python says NoneType is not subscriptable, the three causes in the order they actually happen, and how to find which one is yours in 20 seconds.
kind: error
track: python
slug: nonetype-not-subscriptable
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Something returned None, and you then used square brackets on it. The fault is almost never on the line that failed — it is wherever that None came from, which is usually one line above.
related:
  - unhashable-type-list
  - keyerror
faq:
  - question: What does subscriptable mean?
    answer: Subscripting is the square-bracket operation — thing[0] or thing["name"]. A subscriptable object is one that supports it, like a list, dictionary, string or tuple. None supports nothing of the kind, so Python stops.
  - question: Why does the error point at the wrong line?
    answer: It points at the line that used the brackets, which is where Python noticed the problem. The line that produced the None is the one to fix, and it is usually immediately above.
  - question: Is this the same as NoneType has no attribute?
    answer: Almost. Both mean you have a None you did not expect. The attribute version comes from using a dot on it, this one from using brackets. The hunt for where the None came from is identical.
---

Python raises this the moment you use `[...]` on `None`:

```python example.py
value = None
print(value["name"])
```

```output
Traceback (most recent call last):
  File "example.py", line 2, in <module>
    print(value["name"])
          ~~~~~^^^^^^^^
TypeError: 'NoneType' object is not subscriptable
```

The message is accurate and almost never useful, because the interesting question
is not "can you subscript None" — it is **where did that None come from**.

`None` has no items, so it cannot be indexed. The real question is where the
`None` came from — never the line that failed.

**Which cause is yours?**

| Where the value came from | Likely cause | Jump to |
| --- | --- | --- |
| Your own function | It falls off the end without returning | [Cause 1](#cause-1-a-function-that-forgot-to-return) |
| `.sort()`, `.append()`, `.reverse()` | An in-place method returns `None` | [Cause 2](#cause-2-a-method-that-changes-the-object-and-returns-none) |
| `.get()`, `re.match()`, `find_one()` | The lookup found nothing | [Cause 3](#cause-3-a-lookup-that-found-nothing) |

## Cause 1 · a function that forgot to return

This is roughly seven out of ten cases.

```python
def load():
    data = {"a": 1}
    # no return statement

print(load()["a"])
```

```output
Traceback (most recent call last):
  File "example.py", line 5, in <module>
    print(load()["a"])
          ~~~~~~^^^^^
TypeError: 'NoneType' object is not subscriptable
```

A Python function with no `return` returns `None`. It is not an error, it is the
default, which is exactly why it is so easy to miss. The fix is the obvious one:

```python
def load():
    data = {"a": 1}
    return data

print(load()["a"])
```

```output
1
```

Watch for the version where a `return` exists but one path misses it — an `if` with
no `else`, or a `return` indented one level too deep so it sits inside the loop.

## Cause 2 · a method that changes the object and returns None

`sort()`, `append()`, `reverse()`, `update()` and friends change the thing in place
and hand back `None`. Assigning their result throws the object away.

```python
rows = [3, 1, 2].sort()
print(rows[0])
```

```output
Traceback (most recent call last):
  File "example.py", line 2, in <module>
    print(rows[0])
          ~~~~^^^
TypeError: 'NoneType' object is not subscriptable
```

Use the function that returns a new list instead:

```python
rows = sorted([3, 1, 2])
print(rows[0])
```

```output
1
```

The rule worth memorising: **if the name of the thing suggests it changes the
object, it returns `None`.** `list.sort()` sorts the list; `sorted(list)` gives you
a sorted one.

## Cause 3 · a lookup that found nothing

Search functions return `None` when there is no match, and the code that uses the
result often assumes there was one.

```python
import re

match = re.search(r"\d+", "no digits here")
print(match[0])
```

```output
Traceback (most recent call last):
  File "example.py", line 4, in <module>
    print(match[0])
          ~~~~~^^^
TypeError: 'NoneType' object is not subscriptable
```

Check before you use it:

```python
import re

match = re.search(r"\d+", "no digits here")
if match:
    print(match[0])
else:
    print("nothing matched")
```

```output
nothing matched
```

The same shape appears with `dict.get()` on a missing key, a database row that was
not found, and `json.loads` on a field that is absent.

## How to find which one it is, in 20 seconds

1. Read the traceback **from the bottom up**. The last frame names your file and
   the line that used the brackets.
2. Look at what produced that value — usually the line above, or the function it
   calls.
3. Print it: `print(repr(value))`. If it says `None`, you have found the real line,
   and the fix is one of the three above.

A faster habit for the long run: when a function can return nothing, make that
explicit at the call site rather than at the crash site.

```python
settings = load_settings()
if settings is None:
    raise SystemExit("settings file is missing or empty")
print(settings["theme"])
```

:::keypoints
- The failing line is where the `None` was **used**, not where it came from.
- Work backwards: print `repr()` of the value one line above.
- A function with no `return` on some path returns `None` silently.
- In-place methods such as `sort` and `append` return `None`, never the object.
- A lookup that can miss — `.get()`, `re.match()` — must be checked before use.
:::
