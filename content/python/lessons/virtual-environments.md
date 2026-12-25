---
title: Virtual environments
description: Why every project needs its own environment, how to create and activate one, what activation actually changes, and how to tell which Python you are running.
kind: lesson
track: python
block: G · Real code
order: 43
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A virtual environment is a folder holding its own Python and its own packages, so two projects can need different versions of the same library without fighting. Activating one simply puts its folder first on PATH.
faq:
  - question: Do I really need one for a small script?
    answer: Once the script imports anything you installed, yes. The cost is one command, and it prevents the situation where upgrading a library for one project quietly breaks another.
  - question: Should the venv folder go in git?
    answer: No. It holds thousands of platform-specific files. Commit requirements.txt or pyproject.toml, which is what lets anyone rebuild the environment.
  - question: What does activation actually do?
    answer: It puts the environment's bin or Scripts folder at the front of PATH and sets VIRTUAL_ENV. That is all — nothing is installed and nothing global changes, which is why deleting the folder is a clean uninstall.
  - question: venv, virtualenv, conda or uv — which?
    answer: venv is built in and is the right default. uv is a much faster drop-in worth knowing. conda matters for scientific stacks with non-Python dependencies. virtualenv is the older third-party tool venv was based on.
---

A virtual environment is a folder containing its own Python and its own packages.

**One per project.**

:::syntax
```bash
python -m venv .venv          # create
source .venv/bin/activate     # activate (macOS, Linux)
.venv\Scripts\Activate.ps1    # activate (Windows PowerShell)
deactivate                    # leave
```
:::

## Creating and using one

```bash
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS and Linux
source .venv/bin/activate

python -m pip install requests
deactivate
```

Once activated, your prompt usually shows `(.venv)` and `python` means **that**
environment's Python.

## Knowing where you are

```python
import sys
import os

print("running:", sys.executable.endswith(("python.exe", "python3", "python")))
print("in a venv:", sys.prefix != sys.base_prefix)
print("VIRTUAL_ENV set:", "VIRTUAL_ENV" in os.environ)
```

```output
running: True
in a venv: False
VIRTUAL_ENV set: False
```

:::tip
`sys.prefix != sys.base_prefix` is the reliable check, and it works whether or not
the environment was activated. `sys.prefix` points at the environment;
`sys.base_prefix` at the Python it was built from. They differ exactly when you
are inside a venv.
:::

## Why it works

Creating an environment makes a folder with its own `site-packages`, a
`pyvenv.cfg` recording which interpreter it came from, and a small launcher:

```text
.venv/
├── pyvenv.cfg          home = C:\Python313
├── Scripts/            (bin/ on macOS and Linux)
│   ├── python.exe
│   └── pip.exe
└── Lib/site-packages/  the packages you install
```

Activation is deliberately unremarkable:

| Activation does | Activation does **not** |
| --- | --- |
| Prepend `.venv/Scripts` (or `bin`) to `PATH` | Install anything |
| Set `VIRTUAL_ENV` | Change anything global |
| Usually change your prompt | Copy your packages |

```python
import os

path_entries = os.environ.get("PATH", "").split(os.pathsep)
print("PATH has entries:", len(path_entries) > 0)
print("activation would prepend one, not replace them")
```

```output
PATH has entries: True
activation would prepend one, not replace them
```

Two useful consequences follow from how plain the mechanism is:

- **You do not have to activate.** `.venv/Scripts/python.exe script.py` uses that
  environment directly, which is what editors and CI systems usually do.
- **Deleting the folder is a complete uninstall.** Nothing was registered anywhere
  else, so removing `.venv` leaves no trace.

:::tip
If an environment gets into a strange state, deleting and recreating it is a
legitimate first move — and it is why `requirements.txt` matters more than the
folder does.
:::

## The workflow worth memorising

```bash
cd my-project
python -m venv .venv
source .venv/bin/activate          # or .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

And when you add a dependency:

```bash
python -m pip install rich
python -m pip freeze > requirements.txt
```

:::warning
Commit `requirements.txt`. **Never** commit `.venv` — add it to `.gitignore`.
:::

## Which tool

| Tool | When |
| --- | --- |
| `venv` | Built in — the right default |
| `uv` | A much faster drop-in, worth knowing |
| `conda` | Scientific stacks with non-Python dependencies |
| `virtualenv` | The older third-party tool `venv` was based on |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Committing `.venv` | Thousands of platform-specific files that will not work elsewhere | `.gitignore` it; commit `requirements.txt` |
| Forgetting to activate | "Where did my package go?" | Check `sys.prefix != sys.base_prefix` |
| `sudo pip install` to fix a permissions error | You modify the system Python | The error means you are outside an environment — make one |
| One environment for every project | Fails as soon as two need different versions | One per project |

## Practice

```python
import sys

in_venv = sys.prefix != sys.base_prefix
print(f"{in_venv=}")
print(f"{(sys.prefix == sys.base_prefix)=}")
```

<details><summary>Answer</summary>

Both lines report the same fact from opposite directions: `in_venv=False` and
`True` when run outside an environment. Run the same two lines inside an
activated venv and they swap. This is the check to reach for when an import
fails for a package you are sure you installed.

</details>

:::keypoints
- A venv is a folder with its own Python and its own `site-packages`.
- Activation only prepends a folder to `PATH` — nothing global changes.
- You can skip activation by calling `.venv/bin/python` directly.
- Deleting the folder is a complete uninstall; `requirements.txt` is what you keep.
- One environment per project, and never commit it.
:::
