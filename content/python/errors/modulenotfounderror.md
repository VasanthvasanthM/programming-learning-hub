---
title: "ModuleNotFoundError: No module named 'x'"
description: Why Python cannot find a module you believe is installed, the four causes in order, and the one command that settles which interpreter you are running.
kind: error
track: python
slug: modulenotfounderror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python looked through every folder on sys.path and found no module by that name. Usually it is installed — into a different interpreter than the one running your code, which is why python -m pip install is the fix rather than pip install.
related:
  - importerror-circular
  - filenotfounderror
faq:
  - question: I just installed it and it still says not found. Why?
    answer: You almost certainly installed into a different Python. Run python -m pip install instead of pip install, so the package lands in the interpreter you are actually running.
  - question: What is the difference between ModuleNotFoundError and ImportError?
    answer: ModuleNotFoundError is a subclass of ImportError raised when no module of that name exists at all. A plain ImportError usually means the module was found but a name inside it was not.
  - question: Why does it work in my editor but not in the terminal?
    answer: Because they are running different interpreters. The editor is probably using a virtual environment that your terminal has not activated.
  - question: How do I see where Python is looking?
    answer: print(sys.path) shows the folders it searches, in order, and sys.executable shows which interpreter is running. Those two answer almost every case.
---

```python app.py
import requests_toolbelt_that_is_not_installed
```

```output
Traceback (most recent call last):
  File "app.py", line 1, in <module>
    import requests_toolbelt_that_is_not_installed
ModuleNotFoundError: No module named 'requests_toolbelt_that_is_not_installed'
```

Substitute whichever package you were importing — `requests`, `pandas`,
`numpy`. The message always names it, and the causes below are the same.

**Which cause is yours?**

| What you know | Likely cause | Jump to |
| --- | --- | --- |
| Start here, always | Find out which interpreter is running | [First](#first-which-python-is-this) |
| `pip install` said it succeeded | It went into a different interpreter | [Cause 1](#cause-1-installed-into-a-different-interpreter) |
| It worked yesterday, in a venv | The environment is not active | [Cause 2](#cause-2-the-virtual-environment-is-not-active) |
| `import cv2`, `import yaml`, `import PIL` | The import name differs from the install name | [Cause 3](#cause-3-the-name-is-not-what-you-install) |
| It is a file you wrote | It is not where Python looks | [Cause 4](#cause-4-your-own-module-in-the-wrong-place) |

## First: which Python is this?

Before anything else, settle which interpreter is running and where it looks.

```python
import sys

print("interpreter:", sys.executable.endswith(("python.exe", "python3", "python")))
print("in a venv:", sys.prefix != sys.base_prefix)
print("paths searched:", len(sys.path) > 0)
```

```output
interpreter: True
in a venv: False
paths searched: True
```

On your own machine, print the values themselves:

```bash
python -c "import sys; print(sys.executable)"
python -c "import sys; print('\n'.join(sys.path))"
```

## Cause 1 · installed into a different interpreter

The commonest cause by a wide margin.

```bash
pip install requests          # which pip? which Python?
python -m pip install requests   # this Python, guaranteed
```

A bare `pip` is whichever one PATH finds first, and on a machine with several
Pythons that is often not the one you are about to run. `python -m pip` uses
the interpreter you just named.

## Cause 2 · the virtual environment is not active

```bash
source .venv/bin/activate        # macOS and Linux
.venv\Scripts\Activate.ps1       # Windows PowerShell
python -m pip install requests
```

If your editor runs the code and the terminal does not — or the reverse — this
is why. Check `sys.prefix != sys.base_prefix` in both.

## Cause 3 · the name is not what you install

Install name and import name differ more often than you would expect.

| `pip install` | `import` |
|---|---|
| `beautifulsoup4` | `bs4` |
| `pillow` | `PIL` |
| `python-dateutil` | `dateutil` |
| `pyyaml` | `yaml` |
| `opencv-python` | `cv2` |
| `scikit-learn` | `sklearn` |

So `pip install bs4` installs a different, near-empty package, and
`import beautifulsoup4` never works.

## Cause 4 · your own module, in the wrong place

```python
from pathlib import Path

Path("pkg").mkdir(exist_ok=True)
Path("pkg/tool.py").write_text("VALUE = 1\n", encoding="utf-8")

from pkg.tool import VALUE
print(VALUE)

try:
    import tool                      # not at the top level
except ModuleNotFoundError as error:
    print("ModuleNotFoundError:", error)
```

```output
1
ModuleNotFoundError: No module named 'tool'
```

Python searches `sys.path`, not your whole project. A file inside a folder is
reached as `folder.file`, and the folder must be under a directory that is on
the path. Running a script from a different working directory changes which
folder that is — which is why `python src/app.py` and `python -m src.app`
behave differently.

## How to fix it, in order

1. `python -m pip install <name>` — not bare `pip`.
2. Check you are in the environment you think:
   `python -c "import sys; print(sys.prefix != sys.base_prefix)"`.
3. Check the install name against the import name in the table above.
4. For your own code, check the folder layout and how you launch it.

## A note on the opposite problem

If the module is found but a *name inside it* is missing, you get a plain
`ImportError` instead:

```python
try:
    from math import not_a_real_function
except ImportError as error:
    print(type(error).__name__ + ":", error)
```

```output
ImportError: cannot import name 'not_a_real_function' from 'math' (unknown location)
```

That one is a version mismatch or a typo, not an installation problem.

:::keypoints
- Always answer "which Python is this?" first — `python -c "import sys; print(sys.executable)"`.
- Packages are installed per interpreter, so `python -m pip install` is the form that cannot miss.
- "Installed successfully" and "not found" at once nearly always means two different Pythons.
- The import name is often not the install name: `pip install opencv-python`, `import cv2`.
- For your own modules, `sys.path` is what decides — print it.
:::
