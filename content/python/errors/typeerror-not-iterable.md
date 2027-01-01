---
title: "TypeError: 'x' object is not iterable"
description: Why Python cannot loop over a value, the four causes including the None returned by a function, and the difference from not subscriptable.
kind: error
track: python
slug: typeerror-not-iterable
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You tried to loop over, unpack or expand something that cannot produce items one at a time. The quoted type says what it was — 'NoneType' means a function returned nothing, and 'int' usually means a missing range().
related:
  - nonetype-not-subscriptable
  - indexerror-list-index-out-of-range
  - recursionerror
faq:
  - question: What makes an object iterable?
    answer: Having an __iter__ method, or being a sequence with __getitem__. Lists, strings, dicts, sets, files and generators all qualify; numbers and None do not.
  - question: Why does for i in 5 not work?
    answer: Because a number is a single value, not a collection of them. Use range(5), which produces 0 to 4 one at a time.
  - question: What is the difference from not subscriptable?
    answer: Not iterable means you cannot loop over it; not subscriptable means you cannot use square brackets on it. A set is iterable but not subscriptable, which shows they are separate abilities.
  - question: Why can I loop over a dictionary but get its keys rather than its values?
    answer: Because iterating a dict yields keys by design. Ask for .values() or .items() when you want the rest.
---

```python app.py
for n in 5:
    print(n)
```

```output
Traceback (most recent call last):
  File "app.py", line 1, in <module>
    for n in 5:
             ^
TypeError: 'int' object is not iterable
```

**Which cause is yours?**

| What you are looping over | Likely cause | Jump to |
| --- | --- | --- |
| A number | `range(n)` was meant | [Cause 1](#cause-1-a-number-where-a-range-was-meant) |
| A function's result | It returned `None` | [Cause 2](#cause-2-a-function-that-returned-none) |
| `a, b = something` | The right side is not a collection | [Cause 3](#cause-3-unpacking-something-that-is-not-a-collection) |
| `f(*value)` | The star needs something iterable | [Cause 4](#cause-4-expanding-with-a-star) |

## Cause 1 · a number where a range was meant

```python
for n in range(3):
    print(n)
```

```output
0
1
2
```

`range(3)` produces the numbers; `3` is only a number.

## Cause 2 · a function that returned None

```python
def get_names():
    names = ["ana", "ravi"]
    # forgot to return

try:
    for name in get_names():
        print(name)
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: 'NoneType' object is not iterable
```

`'NoneType' object is not iterable` nearly always means a missing `return`.
The fix belongs in the function, not at the loop.

## Cause 3 · unpacking something that is not a collection

```python
def coords():
    return 5                     # should return a pair

try:
    x, y = coords()
except TypeError as error:
    print("TypeError:", error)

def fixed():
    return 5, 6

x, y = fixed()
print(x, y)

a, *rest = [1, 2, 3]
print(a, rest)
```

```output
TypeError: cannot unpack non-iterable int object
5 6
1 [2, 3]
```

A different wording for the same idea: unpacking needs something that can hand
over its items one at a time.

## Cause 4 · expanding with a star

```python
def show(*args):
    return args

print(show(*[1, 2]))

try:
    show(*7)
except TypeError as error:
    print("TypeError:", error)
```

```output
(1, 2)
TypeError: __main__.show() argument after * must be an iterable, not int
```

## Iterable is not the same as subscriptable

```python
numbers = {1, 2, 3}

for n in sorted(numbers):
    print(n)

try:
    print(numbers[0])
except TypeError as error:
    print("TypeError:", error)
```

```output
1
2
3
TypeError: 'set' object is not subscriptable
```

A set can be looped over and cannot be indexed — two separate abilities, two
separate error messages.

## Checking before you loop

```python
from collections.abc import Iterable

for value in ([1, 2], "abc", {"a": 1}, 5, None):
    print(repr(value), isinstance(value, Iterable))
```

```output
[1, 2] True
'abc' True
{'a': 1} True
5 False
None False
```

Note that a string **is** iterable — looping over it gives characters, which is
occasionally a surprise of its own when you meant to loop over a list of words.

## How to fix it, in 20 seconds

1. Read the quoted type.
2. `NoneType` → a function is missing a `return`. Find it and fix it there.
3. `int` → you probably wanted `range(n)`.
4. Otherwise print `repr(value)` just above the loop and see what you really
   have.

:::keypoints
- `for x in 5:` is a type error — use `range(5)`.
- A `None` here came from somewhere earlier, usually a function with a missing `return`.
- Unpacking, `*` expansion and `in` all require an iterable, and report it the same way.
- Iterable is not the same as subscriptable: a set is iterable but has no `[0]`.
- Test with `iter(x)` in a `try`, not with `isinstance` against a long list of types.
:::
