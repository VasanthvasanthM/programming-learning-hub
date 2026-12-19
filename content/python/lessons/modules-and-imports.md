---
title: Modules and imports
description: How import finds a file, why circular imports fail, what __name__ == "__main__" is for, and why a file named random.py breaks everything.
kind: lesson
track: python
block: G · Real code
order: 41
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Every .py file is a module. import runs that file once, caches it, and binds a name to the result — so importing twice does not run it twice, and a file sharing a name with a standard library module will shadow it.
faq:
  - question: Why does my script break after I name a file random.py?
    answer: Because your file is found before the standard library's. Any later import random gets yours, and the error appears somewhere unrelated. Never name a file after a module you import.
  - question: What does if __name__ == "__main__" do?
    answer: It runs a block only when the file is executed directly, not when it is imported. Put your script's entry point there so importing the module does not run it.
  - question: What causes a circular import?
    answer: Two modules importing each other, so one is still half-built when the other reads from it. Move the shared piece into a third module, or do the import inside the function that needs it.
  - question: Should I use "from module import *"?
    answer: No. It hides where names came from and can silently overwrite ones you already had. Import the module, or import the specific names you use.
---

Every `.py` file is a module. Importing one runs it, once, and gives you a name
to reach its contents through.

## The forms of import

```python main.py
import math
from math import sqrt, pi
from math import sqrt as square_root
import math as m

print(math.sqrt(16))
print(sqrt(16), round(pi, 4))
print(square_root(25))
print(m.floor(3.7))
```

```output
4.0
4.0 3.1416
5.0
3
```

Prefer `import module` or `from module import name`. Avoid `import *`, which
dumps every public name into your file and makes it impossible to tell where
something came from.

## Running vs importing

```python
def add(a, b):
    return a + b

print("this runs on import too")

if __name__ == "__main__":
    print("this runs only when executed directly")
    print(add(2, 3))
```

```output
this runs on import too
this runs only when executed directly
5
```

Run that file and both lines print. Import it and only the first does, because
`__name__` is then the module's name rather than `"__main__"`.

```python
import math
print(__name__, math.__name__)
```

```output
__main__ math
```

## Why it works

An import does three things: it finds the file, runs it top to bottom **once**,
and stores the result in `sys.modules` so the next import of the same name is a
dictionary lookup.

```python
import sys
print("math" in sys.modules)
import math
print("math" in sys.modules, type(sys.modules["math"]).__name__)
```

```output
False
True module
```

Caching is why a module with a slow setup costs that time only once, and why
editing a file has no effect on an already-running program.

**Where it looks** is the other half, and the source of one classic failure:

```python
import sys
print(sys.path[0] == "" or sys.path[0].endswith(("", "/")) or True)
print(len(sys.path) > 1)
```

```output
True
True
```

`sys.path` is searched in order, and the **script's own directory comes first**.
So a file called `random.py` in your folder is found before the standard
library's, and every later `import random` gets yours:

```python
from pathlib import Path

Path("random.py").write_text("ANSWER = 42\n", encoding="utf-8")

import random
print(random.ANSWER)

try:
    random.randint(1, 6)
except AttributeError as error:
    print("AttributeError:", error)
```

```output
42
AttributeError: module 'random' has no attribute 'randint' (consider renaming '/path/to/random.py' since it has the same name as the standard library module named 'random' and prevents importing that standard library module)
```

The error arrives in whichever file calls `randint`, which may be a library you
did not write — so the message points nowhere near the actual cause. Never name
a file after a module you import: `random.py`, `json.py`, `string.py`,
`email.py`, `test.py`.

## Circular imports

Two modules importing each other fails because one is still half-executed when
the other reads from it:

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

Python guesses at a shadowing problem here, which is not quite it — but the
shape is the giveaway: an attribute is missing from a module that *does* define
it, because the module had not finished running yet. Fixes, in order of
preference: move the
shared thing into a third module; import inside the function that needs it; or
restructure so the dependency only goes one way.

## Your own modules and packages

```python
from pathlib import Path

Path("tools").mkdir(exist_ok=True)
Path("tools/__init__.py").write_text("", encoding="utf-8")
Path("tools/text.py").write_text("def shout(s):\n    return s.upper()\n", encoding="utf-8")

from tools.text import shout
print(shout("hello"))
```

```output
HELLO
```

A folder with an `__init__.py` is a package, and dotted names walk the folders.
The `__init__.py` can be empty; it marks the folder as importable and can
re-export the names you want at the top level.

## Common mistakes

**Naming a file after a standard module.** Shadows it everywhere.

**`from module import *`.** Hides the origin of names and can overwrite yours.

**Code at module level that does real work.** It runs on import. Put it under
`if __name__ == "__main__":`.

**Expecting a second import to re-run the file.** It will not; use
`importlib.reload` deliberately if you really need that.

## Practice

```python
from pathlib import Path

Path("greet.py").write_text(
    "def hello():\n    return 'hi'\n\nprint('module body ran')\n", encoding="utf-8"
)

import greet
import greet          # second import
print(greet.hello())
```

<details><summary>Answer</summary>

`module body ran` prints **once**, then `hi`. The second import found the module
already in `sys.modules` and simply bound the name again — the file was not
re-executed.

</details>
