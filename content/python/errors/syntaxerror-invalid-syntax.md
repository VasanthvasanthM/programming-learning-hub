---
title: "SyntaxError: invalid syntax"
description: Why the error points at a line that looks fine, the five causes in order of frequency, and the one habit that finds them in seconds.
kind: error
track: python
slug: syntaxerror-invalid-syntax
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python could not parse the file, so nothing ran at all. The reported line is where the parser gave up, which is often one line after the real mistake — an unclosed bracket on the line above is the classic case.
related:
  - indentationerror
  - nameerror
faq:
  - question: Why does the error point at the wrong line?
    answer: Because an unclosed bracket or quote lets the parser keep reading into the next line before it finds something impossible. Always check the line above the one reported.
  - question: Why did none of my earlier code run?
    answer: Syntax errors are found while the whole file is parsed, before any of it executes. That is different from a runtime error, which lets everything above it run first.
  - question: What is a walrus and why do I keep getting an error about it?
    answer: := assigns inside an expression. If you wrote = inside an if or while condition, Python suggests := in the message — but usually you meant == instead.
  - question: Does the Python version matter?
    answer: Yes. match, := and f-string nesting all need recent versions, so code that is valid on 3.13 can be a SyntaxError on 3.8. Check the version before assuming the code is wrong.
---

A `SyntaxError` means the file could not be parsed. **Nothing ran** — not even
the lines above the mistake.

**Which cause is yours?**

| What you see | Likely cause | Jump to |
| --- | --- | --- |
| The named line looks perfectly fine | An unclosed bracket on the line **before** | [Cause 1](#cause-1-an-unclosed-bracket-on-the-line-before) |
| The caret sits on an `=` inside an `if` | `=` instead of `==` | [Cause 2](#cause-2-instead-of) |
| The caret is at the end of a `def`, `if` or `for` | A missing colon | [Cause 3](#cause-3-a-missing-colon) |
| `unterminated string literal` | A quote is not closed | [Cause 4](#cause-4-an-unterminated-string) |
| `print "hello"` | Python 2 code | [Cause 5](#cause-5-python-2-code) |

## Cause 1 · an unclosed bracket on the line before

```python app.py
values = [1, 2, 3
print("next line")
```

```output
  File "app.py", line 1
    values = [1, 2, 3
             ^
SyntaxError: '[' was never closed
```

Python 3.13 names the bracket and points at where it opened, which is a large
improvement on older versions — those reported line 2 and left you staring at
a perfectly good `print`.

The rule survives anyway: **when a syntax error makes no sense, look at the
line above.**

## Cause 2 · = instead of ==

```python
value = 5
if value = 5:
    print("yes")
```

```output
  File "app.py", line 2
    if value = 5:
       ^^^^^^^^^
SyntaxError: invalid syntax. Maybe you meant '==' or ':=' instead of '='?
```

The message offers both possibilities. You almost always want `==`.

## Cause 3 · a missing colon

```python
for n in range(3)
    print(n)
```

```output
  File "app.py", line 1
    for n in range(3)
                     ^
SyntaxError: expected ':'
```

Every `if`, `for`, `while`, `def`, `class`, `with`, `try` and `else` line ends
in a colon.

## Cause 4 · an unterminated string

```python
message = "hello
print(message)
```

```output
  File "app.py", line 1
    message = "hello
              ^
SyntaxError: unterminated string literal (detected at line 1)
```

A quote opened and never closed. For text containing a quote, use the other
kind, or a triple-quoted string for several lines.

## Cause 5 · Python 2 code

```python
print "hello"
```

```output
  File "app.py", line 1
    print "hello"
    ^^^^^^^^^^^^^
SyntaxError: Missing parentheses in call to 'print'. Did you mean print(...)?
```

If a tutorial shows `print` without brackets, it predates 2020 and other parts
of it will be wrong too.

## Version-dependent syntax

```python
import sys
print(sys.version_info >= (3, 10))      # match needs 3.10+
print(sys.version_info >= (3, 8))       # := needs 3.8+
```

```output
True
True
```

Code that is valid here can be a `SyntaxError` on an older interpreter. When a
colleague reports one in code that works for you, compare versions first.

## How to find it, in 20 seconds

1. Read the line the error names, then **read the line above it**.
2. Count brackets and quotes on that earlier line. Most editors highlight the
   matching pair — put the cursor on a bracket and look.
3. Check the line ends with `:` if it opens a block.
4. Check for `=` where `==` was meant.
5. If it still looks right, check the Python version.

## The habit that prevents most of them

Let an editor parse as you type. Any editor with Python support underlines a
syntax error the moment it exists, which turns a five-minute hunt into a red
squiggle. `python -m py_compile app.py` does the same from the command line
without running the file.

:::keypoints
- A `SyntaxError` stops the whole file — **nothing** runs, not even line 1.
- The reported line is where Python gave up, which is often one line **after** the mistake.
- An unclosed bracket is the commonest cause, and it always blames the next line.
- Check the line above before you study the line named.
- An editor that matches brackets and highlights strings prevents most of these.
:::
