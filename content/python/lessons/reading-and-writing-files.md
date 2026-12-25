---
title: Reading and writing files
description: Opening files with with, the difference between the modes, why encoding should always be given, and how to read a huge file without loading it.
kind: lesson
track: python
block: E · Errors and files
order: 32
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Open a file with a with block so it is always closed, pass encoding="utf-8" so the result does not depend on the machine, and loop over the file object itself to read a large file one line at a time.
faq:
  - question: Why should I always pass encoding?
    answer: Because the default depends on the operating system, so the same code reads correctly on your machine and mangles accented characters on someone else's. Pass encoding="utf-8" every time you open a text file.
  - question: What is the difference between w and a?
    answer: w truncates the file to empty before writing, so existing content is gone. a appends to the end. Opening with w by mistake is a common way to destroy data.
  - question: Should I use read() or loop over the file?
    answer: Loop over it unless you genuinely need the whole thing at once. read() loads everything into memory; iterating hands you one line at a time, so file size stops mattering.
  - question: What does newline do when writing?
    answer: By default Python translates "\\n" to the platform line ending. For csv files pass newline="" so the csv module controls it, otherwise you get blank lines between rows on Windows.
---

Opening a file in a `with` block is the only form worth learning. It closes the
file for you, including when an error happens.

:::syntax
```python
with open(path, mode, encoding="utf-8") as handle:
    ...
```

Always pass `encoding`. Always use `with`.
:::

## Writing, then reading

```python files.py
with open("notes.txt", "w", encoding="utf-8") as handle:
    handle.write("first line\n")
    handle.write("second line\n")

with open("notes.txt", "r", encoding="utf-8") as handle:
    content = handle.read()

print(repr(content))
print(len(content.splitlines()))
```

```output
'first line\nsecond line\n'
2
```

The file is closed as soon as the block ends. There is no `close()` to forget.

## The modes

| Mode | Means | If the file exists | If it does not |
| --- | --- | --- | --- |
| `"r"` | Read (the default) | Reads it | `FileNotFoundError` |
| `"w"` | Write | **Empties it** | Creates it |
| `"a"` | Append | Adds to the end | Creates it |
| `"x"` | Create | `FileExistsError` | Creates it |
| `"rb"` / `"wb"` | The same, in bytes | — | For images and other binary |

```python
with open("log.txt", "w", encoding="utf-8") as handle:
    handle.write("one\n")

with open("log.txt", "a", encoding="utf-8") as handle:   # append
    handle.write("two\n")

with open("log.txt", "w", encoding="utf-8") as handle:   # truncates!
    handle.write("three\n")

with open("log.txt", encoding="utf-8") as handle:
    print(handle.read())
```

```output
three

```

:::warning
`"one"` and `"two"` are gone. `"w"` empties the file **the moment it opens it**,
before a single byte is written.

Internalise that before you point it at something you care about.
:::

## Reading line by line

```python
with open("rows.txt", "w", encoding="utf-8") as handle:
    handle.write("alpha\nbeta\ngamma\n")

with open("rows.txt", encoding="utf-8") as handle:
    for line in handle:
        print(line.rstrip())
```

```output
alpha
beta
gamma
```

| You want | Use |
| --- | --- |
| One line at a time, any file size | `for line in handle:` |
| A list of lines | `handle.readlines()` |
| The whole thing as one string | `handle.read()` |

:::tip
Looping over the handle reads one line at a time, so a ten-gigabyte file costs the
same memory as a small one. `read()` loads everything.
:::

`rstrip()` removes the newline each line carries.

## Why it works

`with` uses the **context manager** protocol: the object is asked to set itself up
on entry and to clean up on exit — and the clean-up runs whatever happens: normal
end, `return`, or exception.

```python
class Noisy:
    def __enter__(self):
        print("opened")
        return self
    def __exit__(self, exc_type, exc_value, traceback):
        print("closed")
        return False          # do not swallow the exception

try:
    with Noisy():
        print("working")
        raise ValueError("something failed")
except ValueError as error:
    print("caught:", error)
```

```output
opened
working
closed
caught: something failed
```

`closed` printed even though the body raised. That is exactly what a file needs,
and why the manual alternative is worse:

```python
handle = open("leak.txt", "w", encoding="utf-8")
try:
    handle.write("data\n")
finally:
    handle.close()
print("the with block does this for you")
```

```output
the with block does this for you
```

:::note
An unclosed file may hold buffered data that never reaches the disk, and on
Windows it keeps the file locked against other programs.
:::

The `encoding` argument matters for a different reason: without it Python uses a
**platform default**, so the same program reads a file correctly on one machine
and produces mojibake on another. Name it and the behaviour is identical
everywhere.

## Handling a missing file

```python
try:
    with open("nope.txt", encoding="utf-8") as handle:
        print(handle.read())
except FileNotFoundError as error:
    print("FileNotFoundError:", error.filename)
```

```output
FileNotFoundError: nope.txt
```

## Paths

```python
from pathlib import Path

path = Path("sub") / "data.txt"
path.parent.mkdir(exist_ok=True)
path.write_text("written via pathlib\n", encoding="utf-8")

print(path.read_text(encoding="utf-8").rstrip())
print(path.exists(), path.suffix, path.name)
```

```output
written via pathlib
True .txt data.txt
```

:::tip
`pathlib` joins paths with `/` correctly on every operating system — far better
than gluing strings together with backslashes.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `"w"` where you meant `"a"` | The old contents are gone instantly | `"a"` to append |
| Omitting `encoding` | Works on your machine, mangles text on another | `encoding="utf-8"`, every time |
| `read()` on a large file | Memory exhausted | Loop over the handle |
| Forgetting a line keeps its `\n` | `line == "a"` is `False` | `.rstrip()` before comparing |

## Practice

```python
with open("data.txt", "w", encoding="utf-8") as handle:
    handle.write("a\nb\n")

with open("data.txt", encoding="utf-8") as handle:
    lines = handle.readlines()

print(lines)
print([line.rstrip() for line in lines])
```

<details><summary>Answer</summary>

`['a\n', 'b\n']` then `['a', 'b']`. `readlines()` keeps the newline on each
line, which is why a comparison like `line == "a"` fails until it is stripped.

</details>

:::keypoints
- Always open files with `with`, so they close on every exit path.
- Always pass `encoding="utf-8"` — the default is platform-dependent.
- `"w"` empties the file on open; `"a"` appends.
- Loop over the handle to read a file of any size one line at a time.
- Use `pathlib.Path` to build paths, not string concatenation.
:::
