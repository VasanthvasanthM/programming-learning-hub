---
title: How to debug Python
description: Read a traceback from the bottom up, use repr instead of print, and find a bug with bisection and breakpoint instead of guessing.
kind: lesson
track: python
block: E · Errors and files
order: 34
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Read the traceback from the bottom up — the last lines name the error and the line that raised it. Then print repr of the value that line used, because the problem is almost always a value that is not what you assume.
faq:
  - question: Which end of a traceback do I read first?
    answer: The bottom. The last line is the error type and message, the line above it is the code that failed, and the frames above that are how you got there. Work upwards only when the bottom is not enough.
  - question: Why repr instead of print?
    answer: Because print hides the difference between "5" and 5, and between "a" and "a ". repr shows quotes and escapes, so you can see spaces, newlines and types at a glance.
  - question: What is breakpoint() for?
    answer: It stops the program and opens an interactive debugger at that line, where you can inspect any variable. It is built in from Python 3.7 — no import needed.
  - question: My code has no error but the answer is wrong. Now what?
    answer: Bisect. Print at the halfway point to decide whether the value is already wrong there, then halve the remaining region. Ten halvings locate a bug in a thousand lines.
---

Debugging is not guessing. Three habits find almost every bug faster than
rereading the code.

## 1. Read the traceback from the bottom

```python shop.py
def price_of(item, catalogue):
    return catalogue[item]["price"]

def total(items, catalogue):
    return sum(price_of(item, catalogue) for item in items)

catalogue = {"pen": {"price": 2}, "pad": {}}
print(total(["pen", "pad"], catalogue))
```

```output
Traceback (most recent call last):
  File "shop.py", line 8, in <module>
    print(total(["pen", "pad"], catalogue))
          ~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "shop.py", line 5, in total
    return sum(price_of(item, catalogue) for item in items)
  File "shop.py", line 5, in <genexpr>
    return sum(price_of(item, catalogue) for item in items)
               ~~~~~~~~^^^^^^^^^^^^^^^^^
  File "shop.py", line 2, in price_of
    return catalogue[item]["price"]
           ~~~~~~~~~~~~~~~^^^^^^^^^
KeyError: 'price'
```

Read it in this order:

1. **Last line** — `KeyError: 'price'`. A dictionary had no `"price"` key.
2. **Line above it** — `catalogue[item]["price"]` in `price_of`, line 2. That is
   where it broke.
3. **The carets** — `^^^^^^^^^` sits under `["price"]`, not under
   `catalogue[item]`, so the outer lookup succeeded and the inner one failed.
4. **Upwards only if needed** — to see which call passed the bad data.

The frames above are the route, not the fault. Beginners read from the top and
end up in library code; the bottom is almost always your line.

## 2. Print repr, not print

```python
value = input_value = "5 "
print(value)
print(repr(value))
print(repr(int("5")), repr("5"))
print(repr(["a ", "a"]))
```

```output
5 
'5 '
5 '5'
['a ', 'a']
```

`print` showed `5` for a string with a trailing space. `repr` showed `'5 '`.
When a comparison "should obviously be true" and is not, this is why — a space, a
newline, or a string where you expected a number.

A compact way to dump several values:

```python
name, count = "ana", 3
print(f"{name=} {count=}")
```

```output
name='ana' count=3
```

The `=` inside an f-string prints the expression and its value, using `repr`.
It is the fastest debugging print there is.

## 3. Bisect

When there is no exception and the answer is simply wrong, do not reread the
code — find where the value stops being right.

```python
def clean(rows):
    rows = [r.strip() for r in rows]
    rows = [r for r in rows if r]
    rows = [r.lower() for r in rows]
    return rows

rows = [" A ", "", "b"]
step1 = [r.strip() for r in rows]
print(f"{step1=}")
step2 = [r for r in step1 if r]
print(f"{step2=}")
print(f"{clean(rows)=}")
```

```output
step1=['A', '', 'b']
step2=['A', 'b']
clean(rows)=['a', 'b']
```

Print once in the middle. If the value is already wrong there, the bug is above;
if it is still right, the bug is below. Each print halves the search, so ten of
them locate a bug in a thousand lines.

## Why it works

An exception carries a **traceback**: a chain of frames, innermost last, each
recording the file, line and function. Python prints it in call order, so the
deepest frame — the one that actually raised — is at the bottom, immediately
above the error message. That ordering is the whole reason to read upwards.

You can inspect the chain yourself, which makes the structure obvious:

```python
import traceback

def inner():
    raise ValueError("deep failure")

def outer():
    inner()

try:
    outer()
except ValueError:
    frames = traceback.extract_tb(__import__("sys").exc_info()[2])
    for frame in frames:
        print(f"{frame.name} at line {frame.lineno}")
```

```output
<module> at line 10
outer at line 7
inner at line 4
```

Three frames, innermost last — exactly the order the printed traceback uses.

## breakpoint()

```python
def total(items):
    # breakpoint()        # uncomment to stop here and inspect
    return sum(items)

print(total([1, 2, 3]))
```

```output
6
```

Uncomment it and the program stops at that line in an interactive debugger.
Useful commands: `p name` to print, `n` for the next line, `s` to step into a
call, `c` to continue, `q` to quit. It is built in — no import, no install.

## Common mistakes

**Reading the traceback from the top.** You end up inside a library. Start at the
bottom.

**`print(value)` instead of `print(repr(value))`.** Hides whitespace and type.

**Changing several things at once.** Then you do not know which fixed it, or
what else broke.

**Deleting the print statements after fixing.** If a value was confusing once, a
permanent log line there is often worth keeping.

## Practice

```python
rows = ["10", "20", " 30"]
total = 0
for row in rows:
    total += int(row)
print(total)

bad = ["10", "x"]
try:
    sum(int(r) for r in bad)
except ValueError as error:
    print("ValueError:", error)
```

<details><summary>Answer</summary>

`60`, then `ValueError: invalid literal for int() with base 10: 'x'`. Note that
`int()` tolerated the leading space in `" 30"` but not the letter — and that the
message names the offending value, which is why reading it beats guessing.

</details>
