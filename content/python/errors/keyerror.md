---
title: "KeyError: 'name'"
description: Why Python raises KeyError, the four causes in the order they actually happen, and how to decide between get, in and a try block.
kind: error
track: python
slug: keyerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You asked a dictionary for a key it does not have. The name in the message is the exact key that was missing, so the question is never what failed — it is why that key is not there, which is usually a typo, a different case, or data that simply did not include it.
related:
  - nonetype-not-subscriptable
  - unhashable-type-list
  - attributeerror-nonetype
faq:
  - question: Should I use get or a try block?
    answer: Use .get() when a missing key is normal and you have a sensible default. Use try/except KeyError when a missing key means something is wrong and you want to handle that case deliberately. Use square brackets when a missing key is a bug.
  - question: Why does the message only show the key?
    answer: Because that is all the exception carries. It does not know which dictionary it was, which is why printing the available keys is usually the fastest next step.
  - question: Does KeyError happen with anything other than dicts?
    answer: Yes — os.environ, configparser sections, JSON parsed into dicts, and pandas columns all raise it. The cause and the fixes are identical.
  - question: What is the difference between KeyError and IndexError?
    answer: KeyError is a missing dictionary key; IndexError is a position past the end of a list or string. Same idea, different lookup.
---

```python shop.py
prices = {"pen": 2, "pad": 5}
print(prices["eraser"])
```

```output
Traceback (most recent call last):
  File "shop.py", line 2, in <module>
    print(prices["eraser"])
          ~~~~~~^^^^^^^^^^
KeyError: 'eraser'
```

**Which cause is yours?**

| What you are doing | Likely cause | Jump to |
| --- | --- | --- |
| Reading a key you are sure you added | A typo, or different case or spacing | [Cause 1](#cause-1-the-key-was-never-added) |
| Reading a key that is sometimes absent | Brackets where `.get()` belongs | [Cause 2](#cause-2-absence-is-normal-and-you-used-brackets) |
| `counts[k] += 1` in a loop | Nothing to read on the first sighting | [Cause 3](#cause-3-counting-without-a-starting-value) |
| Reading a field from JSON or an API | The field was not in the response | [Cause 4](#cause-4-the-data-did-not-have-the-field) |

The quoted name is the exact key that was asked for and not found.

## Cause 1 · the key was never added

The commonest case by far, and usually a typo or a difference in case.

```python
prices = {"pen": 2}

print(prices.get("Pen"))        # capital P — a different key
print(prices.get("pen "))       # trailing space — a different key
print(sorted(prices))           # what is actually in there
```

```output
None
None
['pen']
```

Dictionary keys are compared exactly. `"Pen"`, `"pen "` and `"pen"` are three
different keys. Print `sorted(d)` and the mismatch is usually obvious
immediately.

## Cause 2 · absence is normal and you used brackets

Square brackets say "this must exist". When it legitimately may not, say so:

```python
settings = {"theme": "dark"}

print(settings.get("theme"))
print(settings.get("font"))             # None, no error
print(settings.get("font", "system"))   # your own default

if "font" in settings:
    print("set")
else:
    print("not set")
```

```output
dark
None
system
not set
```

## Cause 3 · counting without a starting value

```python
words = ["a", "b", "a"]
counts = {}

try:
    for word in words:
        counts[word] += 1
except KeyError as error:
    print("KeyError:", error)
```

```output
KeyError: 'a'
```

`counts["a"] += 1` reads before it writes, and on the first appearance there is
nothing to read. Three ways to fix it:

```python
from collections import Counter, defaultdict

words = ["a", "b", "a"]

one = {}
for word in words:
    one[word] = one.get(word, 0) + 1

two = defaultdict(int)
for word in words:
    two[word] += 1

print(one)
print(dict(two))
print(dict(Counter(words)))
```

```output
{'a': 2, 'b': 1}
{'a': 2, 'b': 1}
{'a': 2, 'b': 1}
```

## Cause 4 · the data did not have the field

Parsed JSON and API responses are dictionaries, and the field you expect is not
always present:

```python
import json

row = json.loads('{"name": "ana"}')

try:
    print(row["email"])
except KeyError as error:
    print("KeyError:", error, "— available keys:", sorted(row))
```

```output
KeyError: 'email' — available keys: ['name']
```

Printing the available keys alongside the error turns a mystery into a fact.

## How to find which one it is, in 20 seconds

1. Read the key in the message — that is exactly what was asked for.
2. Print `sorted(the_dict)` just above the failing line and compare. Look for
   case, spaces and plurals.
3. If the key really should be absent sometimes, switch to `.get()` or `in`.
4. If you are accumulating, use `.get(k, 0)`, `defaultdict` or `Counter`.

## Avoiding it in the first place

```python
settings = {"theme": "dark"}

theme = settings.get("theme", "light")
font = settings.get("font", "system")
print(theme, font)

required = {"theme", "locale"}
missing = required - settings.keys()
if missing:
    print("missing required keys:", sorted(missing))
```

```output
dark system
missing required keys: ['locale']
```

Checking a whole set of required keys at once gives a far better message than
discovering them one failed lookup at a time.

:::keypoints
- The key in the message is exactly what was asked for — the question is why it is absent.
- Keys compare exactly: `"Pen"`, `"pen "` and `"pen"` are three different keys.
- `print(sorted(the_dict))` above the failing line answers it in seconds.
- `[...]` means "this must exist"; `.get()` means "it might not".
- For counting, use `.get(k, 0)`, `defaultdict(int)` or `Counter`.
:::
