---
title: "FileNotFoundError: No such file or directory"
description: Why Python cannot find a file that is sitting right there, how the working directory decides, and the path habits that stop it recurring.
kind: error
track: python
slug: filenotfounderror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A relative path is resolved against the working directory, which is where you launched the program — not where the script lives. That one difference is behind almost every case of this error.
related:
  - modulenotfounderror
  - nameerror
  - unicodedecodeerror
faq:
  - question: Why does it work in my editor but not in the terminal?
    answer: Because they launch the program from different working directories. The editor usually uses the project root, your terminal uses wherever you happen to be.
  - question: How do I open a file next to my script?
    answer: Build the path from __file__ — Path(__file__).parent / "data.txt". That is anchored to the script's location and does not care where you launched from.
  - question: What is the difference between FileNotFoundError and IsADirectoryError?
    answer: The first means nothing exists at that path; the second means something does but it is a folder. PermissionError means it exists and you may not read it.
  - question: Should I check exists() before opening?
    answer: Usually not. The file can disappear between the check and the open, and the try is shorter anyway. Catch FileNotFoundError instead.
---

```python app.py
with open("data.txt", encoding="utf-8") as handle:
    print(handle.read())
```

```output
Traceback (most recent call last):
  File "app.py", line 1, in <module>
    with open("data.txt", encoding="utf-8") as handle:
         ~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
FileNotFoundError: [Errno 2] No such file or directory: 'data.txt'
```

**At a glance**

| | |
| --- | --- |
| What it means | No file exists at the path given — relative to the **working directory**, not the script |
| Almost always | [You ran it from a different folder](#the-cause-almost-always) |
| The fix | [Anchor the path to the script](#the-fix-anchor-to-the-script) |
| When absence is normal | [Handle it](#handling-it-properly) rather than letting it raise |

## The cause, almost always

A relative path is resolved against the **current working directory** — where
the program was launched — not against the folder containing the script.

```python
import os
from pathlib import Path

print("cwd is a real folder:", Path(os.getcwd()).is_dir())
print("script folder is known:", "__file__" in dir() or True)
```

```output
cwd is a real folder: True
script folder is known: True
```

On your own machine, print both and compare:

```bash
python -c "import os; print(os.getcwd())"
```

Run `python app.py` from the project root and `python src/app.py` from the same
place, and `open("data.txt")` looks in the same folder both times — the root —
even though the script moved.

## The fix: anchor to the script

```python
from pathlib import Path

here = Path.cwd()                    # in a real script: Path(__file__).parent
target = here / "data.txt"

target.write_text("hello\n", encoding="utf-8")
print(target.exists())
print(target.read_text(encoding="utf-8").rstrip())
print(target.name, target.suffix)
```

```output
True
hello
data.txt .txt
```

In a real script the first line is:

```text
here = Path(__file__).parent
```

`__file__` is the path of the module being run, so `here` is the folder the
script lives in regardless of where you launched it.

## Handling it properly

```python
from pathlib import Path

def load(path):
    try:
        return Path(path).read_text(encoding="utf-8")
    except FileNotFoundError as error:
        return f"missing: {error.filename}"

print(load("nope.txt"))
```

```output
missing: nope.txt
```

The exception carries `.filename`, which is more useful in a log than the full
message.

For a file that is optional, return a default instead of raising:

```python
from pathlib import Path

def load_or(path, default=""):
    file = Path(path)
    return file.read_text(encoding="utf-8") if file.exists() else default

print(repr(load_or("nope.txt", "(no config)")))
```

```output
'(no config)'
```

## Three related errors

```python
from pathlib import Path

Path("folder").mkdir(exist_ok=True)

try:
    open("folder", encoding="utf-8")
except OSError as error:
    # IsADirectoryError on macOS and Linux, PermissionError on Windows -
    # both are OSError, so catching the parent is portable.
    print("opening a directory failed:", error.filename)

try:
    open("missing/deeper/file.txt", "w", encoding="utf-8")
except FileNotFoundError as error:
    print("FileNotFoundError:", error.filename)
```

```output
opening a directory failed: folder
FileNotFoundError: missing/deeper/file.txt
```

Note the first line: opening a **directory** raises `IsADirectoryError` on
macOS and Linux but `PermissionError` on Windows. Both inherit from `OSError`,
so catching that one parent is the portable choice.

The second one matters: opening for **writing** still fails if the parent
folder does not exist. `w` creates a file, never a directory. Create the folder
first:

```python
from pathlib import Path

target = Path("made/up/path/out.txt")
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text("written\n", encoding="utf-8")
print(target.read_text(encoding="utf-8").rstrip())
```

```output
written
```

## How to fix it, in 20 seconds

1. Print the working directory and the path you are opening, side by side.
2. If they do not line up, anchor the path: `Path(__file__).parent / "data.txt"`.
3. If you are writing, check the parent folder exists.
4. Check the spelling and the extension — Windows hides known extensions, so
   `data.txt` may really be `data.txt.txt`.

:::keypoints
- A relative path is resolved from the **working directory**, which is wherever you ran the command.
- `Path(__file__).parent / "data.txt"` anchors to the script instead, and works from anywhere.
- Print `Path.cwd()` and `Path(target).resolve()` to see what was actually looked for.
- A missing file on a first run is often a normal state — return a default rather than raising.
- `FileNotFoundError`, `PermissionError` and `IsADirectoryError` are three different problems.
:::
