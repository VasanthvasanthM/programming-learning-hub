---
title: "IndentationError: unexpected indent"
description: The four indentation errors Python raises, what each one means, and why mixing tabs and spaces produces a file that looks correct and is not.
kind: error
track: python
slug: indentationerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python uses indentation as syntax, so a line indented where no block was opened, or not indented where one was, stops the file compiling. Nothing runs at all — not even the lines above the mistake.
related:
  - syntaxerror-invalid-syntax
  - unboundlocalerror
faq:
  - question: Tabs or spaces?
    answer: Four spaces. Python 3 refuses a file that mixes them in the same block, because two lines can look identical and be at different depths. Set your editor to insert spaces when Tab is pressed.
  - question: Why does nothing run, not even the earlier lines?
    answer: Because indentation errors are found while the file is being parsed, before any of it executes. A runtime error lets earlier lines run; a syntax or indentation error does not.
  - question: How much should I indent?
    answer: Four spaces per level, consistently. Python accepts any consistent amount, but every codebase and every style tool expects four.
  - question: Can I write an empty function or loop?
    answer: Not with an empty body. Use pass, which is a statement that does nothing and satisfies the requirement for an indented block.
---

Indentation in Python is not formatting — it is how blocks are delimited. There
are four distinct messages, and each names a different mistake.

**Which message did you get?**

| Message | Means | Jump to |
| --- | --- | --- |
| `unexpected indent` | A line is indented where no block was opened | [1](#1-unexpected-indent) |
| `expected an indented block` | A line ending in `:` has no indented body | [2](#2-expected-an-indented-block) |
| `unindent does not match any outer indentation level` | A closing line lines up with nothing | [3](#3-unindent-does-not-match-any-outer-indentation-level) |
| `TabError: inconsistent use of tabs and spaces` | Both are used in one block | [4](#4-inconsistent-use-of-tabs-and-spaces) |

## 1 · unexpected indent

```python app.py
total = 1
    print(total)
```

```output
  File "app.py", line 2
    print(total)
IndentationError: unexpected indent
```

A line is indented where no block was opened. The line above does not end in a
colon, so nothing is expecting an indented body. Usually a stray space or a
pasted line.

## 2 · expected an indented block

```python
def total():
print("inside?")
```

```output
  File "app.py", line 2
    print("inside?")
    ^^^^^
IndentationError: expected an indented block after function definition on line 1
```

A line ending in `:` must be followed by an indented line. Python 3.13 even
names which construct it was — "after function definition on line 1".

The same happens after `if`, `for`, `while`, `with`, `try` and `class`. For a
deliberately empty body:

```python
def not_yet():
    pass

class Empty:
    pass

for _ in range(1):
    pass

print("all valid")
```

```output
all valid
```

## 3 · unindent does not match any outer indentation level

```python
def check(n):
    if n > 0:
        print("positive")
      print("misaligned")
```

```output
  File "app.py", line 4
    print("misaligned")
                       ^
IndentationError: unindent does not match any outer indentation level
```

The closing line is at six spaces, which matches neither the `if` body (eight)
nor the function body (four). Python cannot tell which block you meant to
return to.

## 4 · inconsistent use of tabs and spaces

```python
def check(n):
    if n > 0:
        print("four spaces")
	print("one tab")
```

```output
  File "app.py", line 4
    	print("one tab")
    ^
TabError: inconsistent use of tabs and spaces in indentation
```

This is the dangerous one, because the file **looks** correct in most editors.
A tab may display as four columns or eight, so two lines that appear aligned
are at different depths. Python 3 refuses the ambiguity outright.

## Why indentation matters this much

```python
def check(n):
    if n > 0:
        print("positive")
    print("always runs")

check(1)
print("---")
check(-1)
```

```output
positive
always runs
---
always runs
```

Now move that last `print` one level in:

```python
def check(n):
    if n > 0:
        print("positive")
        print("always runs")

check(1)
print("---")
check(-1)
```

```output
positive
always runs
---
```

Same characters, different meaning, no error either way. The indentation **is**
the structure — which is why the parser is strict about it rather than
forgiving.

## How to fix it, in 20 seconds

1. The error names a line. Look at that line **and the one above it**.
2. Does the line above end in `:`? Then the failing line must be indented.
3. Does it not? Then the failing line must not be.
4. Turn on "show whitespace" in your editor and look for a tab among spaces.
5. Convert the file to spaces: most editors have "Convert indentation to
   spaces" in the command palette.

## Settings worth changing once

- Insert spaces when Tab is pressed.
- Tab size 4.
- Show whitespace characters.
- Trim trailing whitespace on save.

Those four make this entire class of error disappear permanently.

:::keypoints
- Indentation is **syntax** in Python, not formatting — it is what marks a block.
- Four spaces per level, and never a tab mixed in.
- A line ending in `:` must be followed by an indented line, or by `pass`.
- Turn on "show whitespace" and "insert spaces for Tab" once, and most of these stop happening.
- The reported line is sometimes the line **after** the real mistake.
:::
