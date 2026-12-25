---
title: Build one small project
description: Put the whole track together — a command-line expense tracker with a data layer, validation, file storage, tests and a real entry point.
kind: lesson
track: python
block: G · Real code
order: 45
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: This lesson builds a working expense tracker in four files, using the things the track covered — a dataclass, validation that raises, JSON storage with a context manager, functions with clear returns, and tests that run with no framework installed.
faq:
  - question: Why a command-line tool and not a web app?
    answer: Because a web app would spend most of its lines on a framework rather than on Python. Everything here — the data model, validation, storage, tests — is the same in a web app; only the entry point changes.
  - question: How should I lay out a Python project?
    answer: Source in one package folder, tests beside it, pyproject.toml at the root. Keep the entry point thin so the logic can be imported and tested without running the program.
  - question: Do I need pytest to write tests?
    answer: No. The standard library has unittest, and simple assert functions work for a small project. pytest is worth adding when you want fixtures and better failure output.
  - question: What should I build after this?
    answer: Something you will actually use, with a real input you did not choose — a folder of files, an export from an app you use, a public API. Real data is what teaches error handling.
---

This is the whole track in one small program: an expense tracker you can run.

What it uses from each block:

| Piece | Lesson it comes from |
| --- | --- |
| `@dataclass(frozen=True)` | Equality and printing objects |
| Validation that raises | Raising your own errors |
| JSON storage with `pathlib` | Reading and writing files |
| Functions with clear returns | Return values |
| `if __name__ == "__main__":` | Modules and imports |

## The layout

```text
expenses/
├── expenses/
│   ├── __init__.py
│   ├── model.py        the data, and what makes it valid
│   ├── storage.py      reading and writing the file
│   └── cli.py          the entry point
├── tests/
│   └── test_model.py
└── pyproject.toml
```

Logic in importable modules, one thin entry point. That split is what makes it
testable.

## The model

```python model.py
from dataclasses import dataclass, asdict
from datetime import date

CATEGORIES = ("food", "transport", "tools", "other")

@dataclass(frozen=True)
class Expense:
    description: str
    amount: float
    category: str
    on: str                      # ISO date, e.g. "2026-12-19"

    def __post_init__(self):
        if not self.description.strip():
            raise ValueError("description must not be empty")
        if self.amount <= 0:
            raise ValueError(f"amount must be positive, got {self.amount}")
        if self.category not in CATEGORIES:
            raise ValueError(f"category must be one of {CATEGORIES}, got {self.category!r}")
        date.fromisoformat(self.on)        # raises ValueError if malformed

    def as_dict(self):
        return asdict(self)

e = Expense("coffee", 2.5, "food", "2026-12-19")
print(e)
print(e.as_dict())

for bad in (("", 2.0), ("tea", -1.0)):
    try:
        Expense(bad[0], bad[1], "food", "2026-12-19")
    except ValueError as error:
        print("ValueError:", error)
```

```output
Expense(description='coffee', amount=2.5, category='food', on='2026-12-19')
{'description': 'coffee', 'amount': 2.5, 'category': 'food', 'on': '2026-12-19'}
ValueError: description must not be empty
ValueError: amount must be positive, got -1.0
```

:::note
`frozen=True` gives immutability, equality and a hash for free.
`__post_init__` runs after the generated `__init__`, so validation happens once —
and no later code has to wonder whether an `Expense` is sane.
:::

## Storage

```python storage.py
import json
from dataclasses import dataclass, asdict
from pathlib import Path

@dataclass(frozen=True)
class Expense:
    description: str
    amount: float
    category: str
    on: str

def save(expenses, path):
    payload = [asdict(e) for e in expenses]
    Path(path).write_text(json.dumps(payload, indent=2), encoding="utf-8")

def load(path):
    file = Path(path)
    if not file.exists():
        return []                            # a missing file is not an error
    raw = json.loads(file.read_text(encoding="utf-8"))
    return [Expense(**row) for row in raw]

items = [Expense("coffee", 2.5, "food", "2026-12-19"),
         Expense("bus", 1.8, "transport", "2026-12-19")]

save(items, "expenses.json")
print(load("expenses.json") == items)
print(load("never-created.json"))
print(Path("expenses.json").read_text(encoding="utf-8").count("description"))
```

```output
True
[]
2
```

Two decisions worth copying:

- A **missing file returns an empty list** rather than raising — "no expenses
  yet" is a normal state, not a failure.
- `encoding="utf-8"` is named, so the file reads the same on every machine.

Round-tripping works because the dataclass is frozen: equality compares the
fields, not identity.

## Reporting

```python
from collections import defaultdict

rows = [
    ("coffee", 2.5, "food"),
    ("bus", 1.8, "transport"),
    ("lunch", 9.0, "food"),
]

def totals_by_category(rows):
    totals = defaultdict(float)
    for _, amount, category in rows:
        totals[category] += amount
    return dict(sorted(totals.items()))

def report(totals):
    width = max(len(name) for name in totals)
    lines = [f"{name:<{width}}  {amount:>6.2f}" for name, amount in totals.items()]
    lines.append(f"{'total':<{width}}  {sum(totals.values()):>6.2f}")
    return "\n".join(lines)

print(report(totals_by_category(rows)))
```

```output
food        11.50
transport    1.80
total       13.30
```

`defaultdict(float)` removes the "first time this key appears" special case, and
the f-string format specs do the column alignment.

## The entry point

```python cli.py
import argparse

def build_parser():
    parser = argparse.ArgumentParser(prog="expenses")
    sub = parser.add_subparsers(dest="command", required=True)

    add = sub.add_parser("add", help="record an expense")
    add.add_argument("description")
    add.add_argument("amount", type=float)
    add.add_argument("--category", default="other")

    sub.add_parser("report", help="show totals by category")
    return parser

parser = build_parser()
print(vars(parser.parse_args(["add", "coffee", "2.50", "--category", "food"])))
print(vars(parser.parse_args(["report"])))
```

```output
{'command': 'add', 'description': 'coffee', 'amount': 2.5, 'category': 'food'}
{'command': 'report'}
```

`argparse` is in the standard library and gives you `--help`, type conversion and
error messages for free. The real file ends with:

```text
if __name__ == "__main__":
    main()
```

so importing the module for tests does not run the program.

## Tests, with nothing installed

```python test_model.py
def check(name, condition):
    print(("PASS " if condition else "FAIL ") + name)

def totals_by_category(rows):
    totals = {}
    for _, amount, category in rows:
        totals[category] = totals.get(category, 0) + amount
    return totals

check("empty input gives empty totals", totals_by_category([]) == {})
check("one row", totals_by_category([("a", 2.0, "food")]) == {"food": 2.0})
check("two rows in one category",
      totals_by_category([("a", 2.0, "food"), ("b", 3.0, "food")]) == {"food": 5.0})
```

```output
PASS empty input gives empty totals
PASS one row
PASS two rows in one category
```

:::tip
That is a real test suite. `unittest` or `pytest` gives better failure messages,
but the value is in the three cases — **empty, one, many** — not in the framework.
:::

## Why it works

Every piece of this program is something the track covered, and the structure is
what makes it testable:

| Module | Knows nothing about | So you can |
| --- | --- | --- |
| `model.py` | Files | Validate an `Expense` without touching the disk |
| `storage.py` | The command line | Save and load inside a test |
| `cli.py` | The rules | Change the interface without touching the logic |

Push the logic down into importable functions and keep the entry point thin. That
one habit is what separates a script you can maintain from one you rewrite.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| All the logic inside `if __name__ == "__main__":` | Nothing can be imported or tested | Functions in modules, a thin entry point |
| Validating in three places | Three chances to disagree | Validate once, at construction |
| Crashing on a missing data file | The first run always fails | Return empty — it is a normal state |
| No `encoding="utf-8"` | Works for you, mangles accented text for others | Always name the encoding |

## Practice

Extend it, in roughly this order of difficulty:

1. Add a `--since DATE` filter to the report.
2. Write the report as CSV with the `csv` module.
3. Add a `delete` command that needs an id — which means giving each expense one.
4. Replace the JSON file with `sqlite3`, also in the standard library, no server
   needed.

Each of those forces a decision this lesson did not make for you, which is the
point.

:::keypoints
- Keep logic in importable modules and the entry point thin — that is what makes it testable.
- Validate once at construction, with `__post_init__` on a frozen dataclass.
- A missing data file on first run is a normal state, not an error.
- `argparse`, `json`, `pathlib`, `sqlite3` and `csv` ship with Python — no install needed.
- Three test cases — empty, one, many — are worth more than any framework.
:::
