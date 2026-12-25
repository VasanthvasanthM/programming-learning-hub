---
title: "TypeError: 'x' object is not callable"
description: Why Python says an object is not callable, the four causes including the shadowed built-in and the missing comma, and how to spot each.
kind: error
track: python
slug: typeerror-not-callable
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You put brackets after something that is not a function. The quoted type is the clue — 'int' means a number got called, 'list' usually means you named a variable list, and 'tuple' is almost always a missing comma between items.
related:
  - nameerror
  - typeerror-missing-self
faq:
  - question: Why does the error name a type rather than my variable?
    answer: Because the exception only knows what it was asked to call. The type is still the best clue — 'int' means a number, 'str' a string, 'list' usually a shadowed built-in.
  - question: What does shadowing a built-in mean?
    answer: Using a name Python already uses, such as list, dict, str, sum or id. Your value is found first, so the original function becomes unreachable for the rest of that scope.
  - question: Why do I get this from a property?
    answer: Because a property is accessed without brackets. Writing obj.area() calls the computed value, so if area returns a number you get 'int' object is not callable.
  - question: How does a missing comma cause it?
    answer: Two values side by side with brackets between them look like a call or an index. (1, 2)(3, 4) calls a tuple and ["a"]["b"] indexes a list — both are silent until they run.
---

```python app.py
total = 10
print(total())
```

```output
Traceback (most recent call last):
  File "app.py", line 2, in <module>
    print(total())
          ~~~~~^^
TypeError: 'int' object is not callable
```

Read the quoted type first. It tells you what the thing actually is.

Something that is not a function was called with brackets after it.

**Which cause is yours?**

| What the name is | Likely cause | Jump to |
| --- | --- | --- |
| `list`, `dict`, `str`, `sum`, `id` | A shadowed built-in | [Cause 1](#cause-1-a-shadowed-built-in) |
| An attribute defined with `@property` | Calling a property | [Cause 2](#cause-2-calling-a-property) |
| A tuple or list you did not mean to write | A missing comma | [Cause 3](#cause-3-a-missing-comma) |
| A function you defined earlier | A variable overwrote it | [Cause 4](#cause-4-a-variable-overwriting-a-function) |

## Cause 1 · a shadowed built-in

```python
list = [1, 2, 3]            # the built-in is now hidden

try:
    print(list("abc"))
except TypeError as error:
    print("TypeError:", error)

del list                    # restore it
print(list("abc"))
```

```output
TypeError: 'list' object is not callable
['a', 'b', 'c']
```

The names worth avoiding: `list`, `dict`, `set`, `str`, `int`, `sum`, `max`,
`min`, `id`, `type`, `input`, `next`, `filter`, `format`. Editors colour them
differently — if your variable name is coloured like a built-in, rename it.

## Cause 2 · calling a property

```python
class Rectangle:
    def __init__(self, w, h):
        self.width, self.height = w, h

    @property
    def area(self):
        return self.width * self.height

r = Rectangle(3, 4)
print(r.area)               # no brackets

try:
    print(r.area())
except TypeError as error:
    print("TypeError:", error)
```

```output
12
TypeError: 'int' object is not callable
```

`r.area` already **is** the number. Adding brackets tries to call `12`.

## Cause 3 · a missing comma

```python
try:
    pairs = (1, 2)(3, 4)
except TypeError as error:
    print("TypeError:", error)

try:
    rows = ["a", "b"]["c", "d"]
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: 'tuple' object is not callable
TypeError: list indices must be integers or slices, not tuple
SCRIPT:2: SyntaxWarning: 'tuple' object is not callable; perhaps you missed a comma?
  pairs = (1, 2)(3, 4)
SCRIPT:7: SyntaxWarning: list indices must be integers or slices, not tuple; perhaps you missed a comma?
  rows = ["a", "b"]["c", "d"]
```

Read the last four lines: Python spotted this **while compiling** and said
`perhaps you missed a comma?` before the file even ran. Those warnings go to
the error stream, so in a terminal they appear before the printed output rather
than after it.

A missing comma between two items in a multi-line literal is invisible to the
eye and obvious to the parser. If the error names `tuple` or `list` and you are
looking at a literal spread over several lines, count the commas — and look for
that warning, which names the line directly.

## Cause 4 · a variable overwriting a function

```python
def total(values):
    return sum(values)

print(total([1, 2]))

total = 99                  # the function is gone

try:
    total([1, 2])
except TypeError as error:
    print("TypeError:", error)
```

```output
3
TypeError: 'int' object is not callable
```

Same name, two meanings, and the later assignment wins. This often happens when
a result is given the same name as the function that produced it.

## What is callable, and how to check

```python
def f():
    pass

class C:
    def __call__(self):
        return "instances of C are callable"

print(callable(f), callable(C), callable(C()), callable(42), callable("x"))
print(C()())
```

```output
True True True False False
instances of C are callable
```

`callable(x)` answers the question directly. A class is callable — calling it
builds an instance — and an instance is callable only if its class defines
`__call__`.

## How to fix it, in 20 seconds

1. Read the quoted type. That is what your name is currently bound to.
2. Search the file for that name followed by `=`. Something reassigned it.
3. If the type is `int`, `str` or `float`, you probably called a value or a
   property.
4. If the type is `list` or `tuple` and you are looking at a literal, you are
   missing a comma.

:::keypoints
- The type in the message says what the thing actually is — `'list' object`, `'int' object`.
- Never name a variable `list`, `dict`, `str`, `set`, `sum`, `id`, `type` or `input`.
- A `@property` is read without brackets; adding them calls its result.
- A missing comma between two values makes a call out of what should have been a pair.
- `callable(x)` answers whether something can be called at all.
:::
