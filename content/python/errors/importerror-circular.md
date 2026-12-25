---
title: "ImportError: cannot import name — circular imports"
description: Why two modules importing each other fails halfway, how to read the partially initialized message, and the three fixes in order of preference.
kind: error
track: python
slug: importerror-circular
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Two modules import each other, so when the second one runs the first is only half built and the name it wants does not exist yet. The import itself succeeds; reading a name out of the half-built module is what fails.
related:
  - modulenotfounderror
  - nameerror
faq:
  - question: Why does the order of imports change whether it works?
    answer: Because whichever module is imported first gets to run first, and the failure depends on how far it had got when the other one asked for a name. That is also why the bug can appear only in production.
  - question: Is from x import y worse than import x?
    answer: Yes, for this. from x import y needs the name to exist at import time; import x only needs the module object, and you read the name later when it is complete.
  - question: What is the best fix?
    answer: Move the thing both modules need into a third module that neither imports back. That removes the cycle instead of working around it.
  - question: Is importing inside a function acceptable?
    answer: As a pragmatic fix, yes — the import runs when the function is called, by which time both modules are fully loaded. It is a workaround, not a design, so leave a comment saying why.
---

```python mod_a.py
import mod_b
VALUE_A = "a"
```

```python mod_b.py
import mod_a
VALUE_B = mod_a.VALUE_A        # mod_a has not reached that line yet
```

Importing `mod_a` fails:

```python
from pathlib import Path

Path("mod_a.py").write_text("import mod_b\nVALUE_A = 'a'\n", encoding="utf-8")
Path("mod_b.py").write_text("import mod_a\nVALUE_B = mod_a.VALUE_A\n", encoding="utf-8")

try:
    import mod_a
except AttributeError as error:
    print("AttributeError:", error)
```

```output
AttributeError: module 'mod_a' has no attribute 'VALUE_A' (consider renaming '/path/to/mod_a.py' if it has the same name as a library you intended to import)
```

Python guesses at a shadowing problem, which is not what happened — but the
shape is the giveaway: **an attribute is missing from a module that clearly
defines it.**

**At a glance**

| | |
| --- | --- |
| What it means | Two modules import each other, so one is still **half-run** when the other reads from it |
| The tell | An attribute is missing from a module that clearly **does** define it |
| Best fix | [Move the shared thing to a third module](#fix-1-move-the-shared-thing-to-a-third-module-best) |
| Quick fix | [Import the module, not the name](#fix-2-import-the-module-not-the-name) |
| Last resort | [Import inside the function](#fix-3-import-inside-the-function) |

## What actually happens, step by step

1. You import `mod_a`. Python puts a half-built `mod_a` into `sys.modules` and
   starts running it.
2. Line 1 of `mod_a` imports `mod_b`. Python starts running `mod_b`.
3. Line 1 of `mod_b` imports `mod_a` — already in `sys.modules`, so it is
   handed back immediately. **Half built.**
4. Line 2 of `mod_b` reads `mod_a.VALUE_A`, which has not been assigned yet.

The module is in the registry before it has finished running. That is
deliberate — it is what stops the cycle from looping forever — and it is why
the failure is about a missing *name* rather than a missing module.

## The from-import version

```python
from pathlib import Path

Path("c_one.py").write_text("from c_two import TWO\nONE = 1\n", encoding="utf-8")
Path("c_two.py").write_text("from c_one import ONE\nTWO = 2\n", encoding="utf-8")

try:
    import c_one
except ImportError as error:
    print("ImportError:", error)
```

```output
ImportError: cannot import name 'ONE' from 'c_one' (consider renaming '/path/to/c_one.py' if it has the same name as a library you intended to import)
```

`from x import y` fails earlier than `import x` does, because it needs the name
immediately rather than later. Python's hint here is about shadowing and is a
red herring — but in other arrangements of the same cycle it says exactly what
is wrong: *cannot import name 'ONE' from partially initialized module 'c_one'
(most likely due to a circular import)*. Either message, same cause.

## Fix 1 · move the shared thing to a third module (best)

```python
from pathlib import Path

Path("shared.py").write_text("SETTING = 'shared value'\n", encoding="utf-8")
Path("f_one.py").write_text("from shared import SETTING\nONE = SETTING + ' one'\n", encoding="utf-8")
Path("f_two.py").write_text("from shared import SETTING\nTWO = SETTING + ' two'\n", encoding="utf-8")

import f_one
import f_two
print(f_one.ONE)
print(f_two.TWO)
```

```output
shared value one
shared value two
```

The cycle is gone rather than worked around. If two modules need the same
thing, that thing belongs to neither of them.

## Fix 2 · import the module, not the name

```python
from pathlib import Path

Path("g_one.py").write_text("import g_two\nONE = 1\n\ndef use():\n    return g_two.TWO\n", encoding="utf-8")
Path("g_two.py").write_text("import g_one\nTWO = 2\n", encoding="utf-8")

import g_one
print(g_one.ONE, g_one.use())
```

```output
1 2
```

`import g_two` only needs the module object, which exists from the start. The
attribute is read inside `use()`, long after both modules have finished
loading.

## Fix 3 · import inside the function

```python
from pathlib import Path

Path("h_one.py").write_text(
    "ONE = 1\n\ndef use():\n    import h_two          # deferred: breaks the cycle\n    return h_two.TWO\n",
    encoding="utf-8",
)
Path("h_two.py").write_text("import h_one\nTWO = h_one.ONE + 1\n", encoding="utf-8")

import h_one
print(h_one.use())
```

```output
2
```

A pragmatic last resort. Leave a comment saying why the import is not at the
top, or someone will tidy it back.

## How to diagnose it, in 20 seconds

1. Does the message say **partially initialized** or name a missing attribute
   on your own module? That is a cycle.
2. Draw the arrows: which module imports which? There will be a loop.
3. Ask what both ends actually need. That thing goes in a third module.
4. If you cannot restructure now, switch `from x import y` to `import x` and
   read the attribute later.

:::keypoints
- A module is added to `sys.modules` **before** its body finishes running.
- So a circular import gets a real but incomplete module, and fails on the first missing name.
- `from x import name` fails harder than `import x`, because it reads the name immediately.
- The durable fix is a one-way dependency: move the shared piece into a module both can import.
- An import inside a function works, but it hides the cycle rather than removing it.
:::
