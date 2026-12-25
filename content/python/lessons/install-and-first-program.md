---
title: Install Python and run your first file
description: Install Python on Windows, macOS or Linux, check it worked, run a file from the terminal, and understand the one setting that causes most install trouble.
kind: lesson
track: python
block: A · Getting started
order: 2
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Install Python from python.org, confirm it with python --version in a terminal, save your code in a file ending .py, and run it with python yourfile.py from the folder that file is in.
faq:
  - question: Do I need to install anything to follow this track?
    answer: No. Every example here runs in your browser. Install Python when you want to keep your work, use libraries, or build something that runs outside a page.
  - question: python or python3 — which do I type?
    answer: On Windows, python. On macOS and most Linux systems, python3, because python may not exist or may point at an old version. Check with python3 --version first.
  - question: What does "python is not recognized" mean?
    answer: The terminal cannot find the interpreter, almost always because it was installed without being added to PATH. Re-run the installer and tick "Add python.exe to PATH", or use the full path to the executable.
  - question: Which editor should I use?
    answer: Any text editor works. VS Code with the Python extension is the common free choice, and gives you autocomplete and inline errors. Do not use a word processor — it saves formatting that Python cannot read.
---

:::tip
You do not need Python installed to follow this track — the examples run in your
browser. Install it when you want to keep your work, use libraries, or run
something outside a web page.
:::

Getting to your first running file is four steps:

1. Install the interpreter.
2. Check the terminal can find it.
3. Save your code in a `.py` file.
4. Run it with `python yourfile.py`.

## Step 1 — Install

### Windows

Download the installer from [python.org](https://www.python.org/downloads/).

:::warning
On the **first** installer screen, tick **Add python.exe to PATH** before clicking
Install. That one checkbox is behind most of the "python is not recognized"
questions on the internet.
:::

### macOS

The system has an old Python that Apple uses for its own purposes. Leave it alone
and install your own:

```bash
brew install python
```

Or download the installer from [python.org](https://www.python.org/downloads/).

### Linux

Almost always already present. If not:

| Distribution | Command |
| --- | --- |
| Debian, Ubuntu | `sudo apt install python3` |
| Fedora | `sudo dnf install python3` |
| Arch | `sudo pacman -S python` |

## Step 2 — Check it worked

Open a terminal — PowerShell on Windows, Terminal on macOS, your shell on Linux —
and ask the interpreter its version:

```bash
python --version
```

```text
Python 3.13.2
```

| What you see | What it means | What to do |
| --- | --- | --- |
| `Python 3.13.2` | Working | Go to step 3 |
| `Python 2.7.18` | An old Python answered first | Try `python3 --version` |
| `not recognized` / `command not found` | The terminal cannot find it | Reinstall with the PATH option ticked |

:::note
**`python` or `python3`?** On Windows, `python`. On macOS and most Linux systems,
`python3` — because `python` may not exist at all, or may point at an old version.
:::

## Step 3 — Save a file

Save this as `hello.py` in any folder:

```python hello.py
name = "world"
print(f"Hello, {name}.")
print("Running from a file.")
```

```output
Hello, world.
Running from a file.
```

## Step 4 — Run it

Move to that folder, then run the file:

```bash
cd path/to/your/folder
python hello.py
```

## Why it works

`python hello.py` is two separate things:

- `python` — the name of a program to start
- `hello.py` — an argument handed to that program

The shell looks for a program called `python` by searching each folder listed in
an environment variable called **PATH**, in order, and runs the **first match**.
It then passes `hello.py` to that program, which opens the file and executes it.

That one sentence explains both of the common install problems:

| Symptom | Cause |
| --- | --- |
| "not recognized" | **No** folder on PATH contains the interpreter |
| The wrong version runs | An **earlier** folder on PATH contains a different one |

Which is why `python --version` is worth checking before you trust anything else.

:::note
The `.py` ending matters to you and your editor, not to the interpreter — it is
what makes an editor highlight the file as Python. The interpreter will run a file
with any name at all.
:::

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Running from the wrong folder | `can't open file 'hello.py': [Errno 2] No such file or directory` | `dir` on Windows, `ls` elsewhere, to see what is actually there |
| Typing code into the interactive prompt | A `>>>` prompt that forgets everything when closed | Ctrl-Z then Enter on Windows, Ctrl-D elsewhere, to leave it |
| Saving as `hello.py.txt` | "No such file" even though you can see the file | Windows hides known extensions — turn them on in Explorer's View menu |
| Using a word processor | `SyntaxError: invalid character '“'` | It saves styling and curly quotes. Any plain text editor is fine |

## Practice

<details><summary>You run python --version and see Python 2.7.18. What now?</summary>

Python 2 is long past end of life and this track will not work with it. Try
`python3 --version`: on macOS and Linux you almost certainly have a 3.x installed
alongside, and `python3` is the name to use. On Windows, install the current
version from python.org.

</details>

:::keypoints
- Install from python.org, and on Windows tick **Add python.exe to PATH**.
- Confirm with `python --version` (or `python3 --version`) before anything else.
- Save code in a `.py` file and run it with `python yourfile.py` from that file's folder.
- PATH decides which interpreter answers — that is the cause of nearly every install problem.
:::
