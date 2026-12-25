---
title: "NameError: name 'x' is not defined"
description: The five reasons Python cannot find a name, how the suggestion in the message helps, and why a bare except turns this into a silent bug.
kind: error
track: python
slug: nameerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python looked for that name in the local, enclosing, global and built-in scopes and found nothing. It is usually a typo, a name used before the line that creates it, or a missing import — and Python 3 often tells you which in the message.
related:
  - unboundlocalerror
  - modulenotfounderror
faq:
  - question: Why does Python suggest a name in the error?
    answer: Since 3.10 it looks for a close match among names that do exist and adds "Did you mean" to the printed traceback. The suggestion is not part of str(error), only of the displayed traceback.
  - question: What is the difference from UnboundLocalError?
    answer: NameError means the name exists nowhere. UnboundLocalError means it is local to the function and has not been given a value yet. The second is a subclass of the first.
  - question: Why is my function not defined when it is right there?
    answer: Because the call runs before the def. Python executes top to bottom, so a def below the line that calls it has not happened yet.
  - question: Why did a bare except hide this?
    answer: Because a bare except catches everything, including NameError. A typo then becomes a silently wrong result instead of a clear error — which is why you should name the exceptions you expect.
---

```python app.py
total = 10
print(totl)
```

```output
Traceback (most recent call last):
  File "app.py", line 2, in <module>
    print(totl)
          ^^^^
NameError: name 'totl' is not defined. Did you mean: 'total'?
```

Python 3 looks for a close match among the names that do exist and appends the
suggestion. Note where it lives: it comes from the traceback display rather
than from the exception itself, so a handler that prints `str(error)` shows
only `name 'totl' is not defined`.

**Which cause is yours?**

| What the name is | Likely cause | Jump to |
| --- | --- | --- |
| Nearly right — one letter off | A typo | [Cause 1](#cause-1-a-typo) |
| Spelled correctly, assigned lower down | Used before it is created | [Cause 2](#cause-2-used-before-it-is-created) |
| From a library — `sqrt`, `datetime`, `Path` | A missing import | [Cause 3](#cause-3-a-missing-import) |
| Set inside a function or a loop you have left | It only exists in another scope | [Cause 4](#cause-4-it-only-exists-in-another-scope) |
| Meant to be text, not a name | Quotes missing on a string | [Cause 5](#cause-5-quotes-missing-on-a-string) |

## Cause 1 · a typo

The suggestion handles most of these. Where it does not, remember that names
are case-sensitive:

```python
Total = 10
try:
    print(total)
except NameError as error:
    print("NameError:", error)
```

```output
NameError: name 'total' is not defined
```

## Cause 2 · used before it is created

```python
try:
    greet()
except NameError as error:
    print("NameError:", error)

def greet():
    return "hello"

print(greet())
```

```output
NameError: name 'greet' is not defined
hello
```

The `def` is a statement that runs when reached. Calling above it is calling
something that does not exist yet. Define functions at the top; call them
below, or from inside `if __name__ == "__main__":`.

## Cause 3 · a missing import

```python
try:
    print(sqrt(16))
except NameError as error:
    print("NameError:", error)

from math import sqrt
print(sqrt(16))
```

```output
NameError: name 'sqrt' is not defined
4.0
```

`import math` alone gives you `math.sqrt`, not `sqrt`. The two import forms put
different names in scope.

## Cause 4 · it only exists in another scope

```python
def build():
    inside = 42
    return inside

print(build())

try:
    print(inside)
except NameError as error:
    print("NameError:", error)
```

```output
42
NameError: name 'inside' is not defined
```

A local name is gone when the function returns. If you need the value, return
it.

The same applies across files: a name defined in `other.py` is not in scope
here until you import it.

## Cause 5 · quotes missing on a string

```python
colour = "red"
try:
    if colour == red:
        print("matched")
except NameError as error:
    print("NameError:", error)

print(colour == "red")
```

```output
NameError: name 'red' is not defined
True
```

Without quotes, `red` is a variable name. This is common when converting a
value you thought was a string.

## The version that bites hardest

```python
def total(values):
    try:
        return sum(valeus)         # typo
    except:
        return 0

print(total([1, 2, 3]))
```

```output
0
```

No error, and a plausible answer. The bare `except` caught the `NameError` and
returned `0`, so the typo can survive for years. Name the exceptions you
actually expect:

```python
def total(values):
    try:
        return sum(values)
    except TypeError:
        return 0

print(total([1, 2, 3]))
print(total([1, "x"]))
```

```output
6
0
```

## How to fix it, in 20 seconds

1. Read the name in the message, and the suggestion if the traceback printed one.
2. Check spelling and case.
3. Check the definition is **above** the use.
4. Check whether it needs an import, and which import form.
5. If it should have been text, add the quotes.

:::keypoints
- The quoted name is exactly what Python looked for and could not find.
- Python finds it only when that line **runs**, so a typo can sit unnoticed for a long time.
- Check the spelling first, then the order of the lines, then the imports.
- A name assigned inside a function does not exist outside it.
- `NameError` means no such name; `AttributeError` means the name exists but has no such member.
:::
