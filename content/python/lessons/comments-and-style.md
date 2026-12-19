---
title: Comments, naming and Python style
description: How to write comments worth keeping, the naming conventions every Python codebase follows, and why indentation is part of the language rather than taste.
kind: lesson
track: python
block: A · Getting started
order: 7
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A comment starts with # and is ignored by Python. Write comments that say why, not what — the code already says what. Indentation is four spaces and is part of the syntax, not decoration.
faq:
  - question: How much should I comment?
    answer: Less than beginners expect. A comment repeating the code goes stale and then lies. Comment the reason for an unobvious choice, the unit of a number, or the bug a line is working around.
  - question: Tabs or spaces?
    answer: Spaces, four of them. Python forbids mixing tabs and spaces in the same block, so a file with both can raise TabError. Set your editor to insert spaces when Tab is pressed.
  - question: What is a docstring?
    answer: A string as the first statement in a function, class or module. Unlike a comment it survives into the running program as __doc__, so help() and editors can show it.
  - question: Does style actually matter?
    answer: For a reader, yes. PEP 8 is the convention nearly all Python follows, so code that departs from it costs every future reader a moment. Tools such as ruff or black apply it automatically.
---

A comment starts with `#` and the interpreter ignores the rest of the line.
Everything else in this lesson is convention — but convention that every Python
codebase you will ever read follows.

## Comments

```python style.py
# A whole-line comment.
total = 42        # and a trailing one

# Retry three times: the upstream service drops the first
# connection after an idle period. Two was not enough.
attempts = 3

print(total, attempts)
```

```output
42 3
```

The first two comments are noise — the code says the same thing. The third is
worth keeping, because nothing in the code can tell you *why* the number is three,
and the next person will otherwise "simplify" it back to one.

## Docstrings

A string as the first statement of a function is a docstring, and unlike a comment
it survives into the running program:

```python
def area(width, height):
    """Return the area of a rectangle, in square metres."""
    return width * height

print(area(3, 4))
print(area.__doc__)
```

```output
12
Return the area of a rectangle, in square metres.
```

## Naming

```python
total_items = 10            # snake_case for variables and functions
MAX_RETRIES = 3             # UPPER_CASE for constants

class OrderLine:            # CapWords for classes
    pass

_internal = "private by convention"

print(total_items, MAX_RETRIES, OrderLine.__name__, _internal)
```

```output
10 3 OrderLine private by convention
```

A leading underscore means "this is internal, do not rely on it". Python does not
enforce it; it is a message to a reader.

## Why it works

Indentation in Python is not formatting — it is **syntax**. Other languages use
braces to say where a block starts and ends, and let you indent however you like.
Python uses the indentation itself, so getting it wrong changes what the program
means, or stops it running:

```python
def check(n):
    if n > 0:
        print("positive")
    print("always runs")

check(1)
check(-1)
```

```output
positive
always runs
always runs
```

Move that last `print` one level in and it belongs to the `if`, so `check(-1)`
would print nothing at all. The indentation *is* the structure.

This is why mixing tabs and spaces is a real error rather than an annoyance: two
lines can look identical and be at different depths. Python 3 refuses the
ambiguity outright with `TabError`.

Four spaces is the convention, from PEP 8 — the style document the standard
library follows. The other rules worth adopting on day one: lines under about 80
characters, two blank lines between top-level functions, spaces around operators
but not inside brackets.

## Common mistakes

**`IndentationError: unexpected indent`** — a line is indented where no block was
opened. Usually a stray space at the start of a line.

**`IndentationError: expected an indented block`** — a line ending in `:` must be
followed by an indented line. An empty function body needs `pass`.

**`TabError: inconsistent use of tabs and spaces in indentation`** — exactly what
it says. Turn on "show whitespace" in your editor and convert the file to spaces.

**Commenting out code and leaving it there.** Version control remembers it;
commented-out blocks just make the file harder to read.

## Practice

```python
def total(a, b):
    result = a + b
return result
```

<details><summary>What is wrong, and what does Python say?</summary>

`return` is outside the function — it is at the left margin, so the function body
ended at the line above. Python raises
`SyntaxError: 'return' outside function`. Indent the `return` by four spaces.

</details>
