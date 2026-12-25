---
title: Python strings
description: The string methods you will actually use, why strings cannot be changed in place, and the three ways text goes wrong — with runnable examples.
kind: lesson
track: python
block: C · Data structures
order: 15
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A string is an unchangeable sequence of characters. Every method that looks like it edits a string actually returns a new one, which is why s.upper() on its own does nothing unless you keep the result.
faq:
  - question: Why does my replace or strip have no effect?
    answer: Because strings cannot be changed in place. These methods return a new string, so you must assign it — text = text.strip(), not just text.strip().
  - question: Single or double quotes?
    answer: They are identical. Pick one and stay consistent; use the other when the text itself contains a quote, which avoids escaping. Triple quotes hold several lines.
  - question: How do I join a list into one string?
    answer: With the separator first — ", ".join(items). It reads backwards at first, but the separator is what knows how to join, and join is far faster than adding strings in a loop.
  - question: What is the difference between find and index?
    answer: Both locate a substring. find returns -1 when it is absent; index raises ValueError. Use find when absence is normal and index when it means something is wrong.
---

A string is a sequence of characters, written in single or double quotes.

It **cannot be changed** after it is made. Every operation produces a new one.

## The methods you will use

| Method | Does | Example result |
| --- | --- | --- |
| `.strip()` | Remove surrounding whitespace | `"  hi  "` → `"hi"` |
| `.lower()` / `.upper()` | Change case | `"Hi"` → `"hi"` / `"HI"` |
| `.replace(a, b)` | Swap every occurrence | `"a-b"` → `"a+b"` |
| `.split(sep)` | Text → list | `"a,b"` → `['a','b']` |
| `sep.join(items)` | List → text | `['a','b']` → `"a, b"` |
| `.startswith()` / `.endswith()` | Test the ends | `True` / `False` |
| `.find(x)` | Position, or `-1` | `3` |
| `.isdigit()` | All digits? | `True` / `False` |

```python text.py
text = "  Hello, World  "

print(repr(text.strip()))
print(text.strip().lower())
print(text.strip().upper())
print(text.replace("World", "there").strip())
print("Hello, World".split(", "))
print(", ".join(["a", "b", "c"]))
```

```output
'Hello, World'
hello, world
HELLO, WORLD
Hello, there
['Hello', 'World']
a, b, c
```

:::tip
Get into the habit of `repr()` when debugging text. It shows the quotes, so you
can see the leftover spaces and newlines that `print` hides.
:::

:::note
`join` reads backwards at first — the **separator** goes first, as in
`", ".join(items)`. The separator is the thing that knows how to join, and this
way it works with any iterable.
:::

## Asking questions about text

```python
name = "ana.csv"

print(name.startswith("ana"), name.endswith(".csv"))
print("csv" in name)
print(name.find("."), name.find("z"))
print(len(name))
print("42".isdigit(), "4a".isdigit())
```

```output
True True
True
3 -1
7
True False
```

| You want to know | Use |
| --- | --- |
| Is it in there at all? | `"csv" in name` |
| Where is it? (absence is normal) | `.find()` — returns `-1` |
| Where is it? (absence is a bug) | `.index()` — raises `ValueError` |
| Does it start/end with it? | `.startswith()` / `.endswith()` |

## Why it works

Strings are **immutable**: once made, the characters never change. Every method
that looks like an edit returns a new string and leaves the original alone.

```python
text = "hello"
text.upper()                 # result thrown away
print(text)

text = text.upper()          # kept
print(text)
```

```output
hello
HELLO
```

:::warning
This is the single most common beginner surprise with text. `text.strip()` on its
own does nothing at all. You must assign the result.
:::

It is not an oversight. Immutability is what lets a string be used as a dictionary
key, be shared between parts of a program with no defensive copying, and be hashed
once and reused.

It also explains a performance rule — adding strings in a loop builds a brand new
string every pass:

```python
parts = ["a", "b", "c", "d"]

slow = ""
for part in parts:
    slow += part             # new string each pass

fast = "".join(parts)        # one allocation
print(slow, fast)
```

```output
abcd abcd
```

At four items it makes no difference. At a hundred thousand, `join` is the one
that finishes.

## Multi-line and escapes

| Written | Means |
| --- | --- |
| `\n` | Newline |
| `\t` | Tab |
| `\"` | A literal double quote |
| `\` | A literal backslash |
| `r"..."` | Raw — backslashes stay literal |
| `"""..."""` | Spans several lines |

```python
block = """line one
line two"""
print(block)

print("tab\there")
print("quote: \"hi\"")
print(r"C:\new\table")       # raw string: backslashes stay literal
```

```output
line one
line two
tab	here
quote: "hi"
C:\new\table
```

:::tip
The `r` prefix matters for Windows paths and regular expressions, where `\n` and
`\t` would otherwise be read as escapes. `"C:\new"` contains a newline.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `text.strip()` with no assignment | Nothing changes | `text = text.strip()` |
| `"Total: " + 7` | `TypeError` | `f"Total: {7}"` |
| `if text.find("x"):` | Wrong both ways — position `0` is falsy, `-1` is truthy | `if "x" in text:` |
| `+=` in a long loop | Quadratic work | `"".join(parts)` |

## Practice

```python
raw = "  Ana , Ravi ,Mei "
names = [part.strip() for part in raw.split(",")]
print(names)
print(len(names[0]))
```

<details><summary>Answer</summary>

`['Ana', 'Ravi', 'Mei']` then `3`. Splitting on the comma leaves ragged spaces,
so each part is stripped separately. Splitting on `", "` instead would have
failed on `,Mei`, which has no space after the comma — real input is rarely tidy.

</details>

:::keypoints
- Strings are immutable: every "edit" returns a new string, so assign the result.
- `split` turns text into a list; `sep.join(list)` turns it back.
- `in` is the clearest membership test; `.find()` returns `-1`, `.index()` raises.
- Use `"".join()` instead of `+=` when building a string in a loop.
- `repr()` shows you the whitespace that `print` hides.
:::
