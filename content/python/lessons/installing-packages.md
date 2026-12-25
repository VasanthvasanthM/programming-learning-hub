---
title: Installing packages with pip
description: How pip installs, why you should run it as python -m pip, how to pin versions for a reproducible install, and how to check what a package brought with it.
kind: lesson
track: python
block: G · Real code
order: 42
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: pip downloads a package from PyPI and installs it into one Python's site-packages. Always run it as python -m pip, so it installs into the interpreter you are actually using rather than whichever pip happens to be first on PATH.
faq:
  - question: Why python -m pip instead of just pip?
    answer: Because a bare pip may belong to a different Python than the one you run. python -m pip uses the interpreter you just named, so the package lands where your code will look for it.
  - question: What is the difference between requirements.txt and pyproject.toml?
    answer: requirements.txt is a flat list for reproducing an environment, usually pinned. pyproject.toml declares what your project needs, with looser ranges, and is what you publish. Applications use both; libraries mostly use the second.
  - question: Should I pin versions?
    answer: For an application, yes — pin exactly so a deploy next month installs what you tested. For a library, use ranges, because pinning forces your constraints onto everyone who installs you.
  - question: Is it safe to install anything from PyPI?
    answer: Treat it like running a downloaded program, because that is what it is. Check the name carefully — typosquatting is common — and look at the project's age, source link and download count before installing.
---

A package is someone else's code you install and import. `pip` is the tool that
fetches it.

:::syntax
```bash
python -m pip install <name>
```

Always `python -m pip`. Never a bare `pip`.
:::

## Installing

| Command | Does |
| --- | --- |
| `python -m pip install requests` | Install the newest version |
| `python -m pip install "requests>=2.31,<3"` | Install within a range |
| `python -m pip install --upgrade requests` | Upgrade it |
| `python -m pip uninstall requests` | Remove it |
| `python -m pip install -r requirements.txt` | Install a whole list |

```bash
python -m pip install requests
python -m pip install "requests>=2.31,<3"
python -m pip install --upgrade requests
python -m pip uninstall requests
```

:::warning
On a machine with several Pythons — which is most machines — a bare `pip` may
install into one interpreter while your script runs under another.

That produces the most confusing error in the ecosystem: `ModuleNotFoundError`
for a package you just watched install successfully.
:::

## Seeing what you have

```python
import sys
import importlib.metadata as meta

print(sys.version_info[:2])
print(meta.version("pip") is not None)
names = sorted(dist.metadata["Name"].lower() for dist in meta.distributions())
print("pip" in names)
```

```output
(3, 13)
True
True
```

`importlib.metadata` reads the installed distributions from inside Python, which
is more reliable than parsing `pip list` output.

On the command line:

```bash
python -m pip list
python -m pip show requests
python -m pip freeze > requirements.txt
```

## requirements.txt vs pyproject.toml

| | `requirements.txt` | `pyproject.toml` |
| --- | --- | --- |
| Purpose | Reproduce an exact environment | Declare what your project needs |
| Versions | Pinned (`==`) | Ranges (`>=2.31,<3`) |
| Used by | Applications you deploy | Libraries you publish |
| Written by | `pip freeze` | You |

```text
requests==2.32.3
rich==13.9.4
```

```bash
python -m pip install -r requirements.txt
```

`pip freeze` writes exactly what is installed, pinned. That is what you want for
an application: next month's install is the one you tested.

For a library, declare looser ranges instead — pinning there forces your exact
versions onto everyone who depends on you.

```text
[project]
name = "my-tool"
dependencies = ["requests>=2.31,<3"]
```

## Why it works

`pip install X` resolves `X` against the Python Package Index, downloads a
**wheel** — a zip file with a defined layout — and unpacks it into the
**site-packages** folder of one particular interpreter.

Nothing else happens. There is no central registry on your machine, and no
versioning beyond what is in that folder.

```python
import sys
import sysconfig

print(sysconfig.get_path("purelib").endswith(("site-packages", "dist-packages")))
print(any("site-packages" in p or "dist-packages" in p for p in sys.path))
```

```output
True
True
```

`sys.path` includes that folder, which is why `import requests` finds it. Two
consequences follow:

- **Packages are per interpreter.** Install into Python 3.11, run Python 3.13, and
  the import fails. This is the whole reason for `python -m pip`.
- **One version of each package per environment.** Two projects needing different
  versions of the same library cannot share one — which is what virtual
  environments exist to solve, in the next lesson.

Dependencies are installed too, so one `install` can add twenty folders:

```bash
python -m pip install requests
#   installs requests, plus urllib3, certifi, idna, charset-normalizer
```

That is normal, and it is why `pip freeze` output is far longer than the list of
things you actually chose.

## Safety

Installing a package runs its code on your machine, now or later.

:::warning
Two habits that cost nothing:

- **Read the name twice.** `requsts`, `python-dateutils` and `beautifulsoup`
  (rather than `beautifulsoup4`) are the kind of names typosquatters register.
- **Look at the project page.** Age, release history, a link to a real source
  repository, and a plausible download count.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Bare `pip` | Installs into a different interpreter than you expect | `python -m pip` |
| `sudo pip install` | Changes the system Python your OS depends on | A virtual environment |
| An unpinned `requirements.txt` for an application | Builds stop being reproducible the moment a dependency releases | `pip freeze`, pinned |
| Installing with no environment at all | Every project shares one set of versions | One environment per project |

## Practice

```python
import importlib.metadata as meta

try:
    print(meta.version("definitely-not-a-real-package-xyz"))
except meta.PackageNotFoundError as error:
    print("PackageNotFoundError:", error)
```

<details><summary>Answer</summary>

`PackageNotFoundError: No package metadata was found for
definitely-not-a-real-package-xyz`. This is how you check whether something is
installed from inside a program — catching the specific exception rather than
shelling out to `pip`.

</details>

:::keypoints
- `python -m pip install X` unpacks a wheel into **one interpreter's** site-packages.
- Always `python -m pip`, so the package lands where your code will look for it.
- Pin versions in `requirements.txt` for applications; use ranges in `pyproject.toml` for libraries.
- One version of each package per environment — hence virtual environments.
- Installing runs someone else's code: check the name and the project page.
:::
