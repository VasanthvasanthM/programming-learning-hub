---
title: "AttributeError: 'NoneType' object has no attribute 'x'"
description: Why Python says NoneType has no attribute, the three places the None came from, and the fast way to find the real line.
kind: error
track: python
slug: attributeerror-nonetype
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Something returned None and you then used a dot on it. The line that failed is rarely the line to fix — the bug is wherever that None came from, which is usually a function with a missing return or a method that changes an object in place.
related:
  - nonetype-not-subscriptable
  - keyerror
faq:
  - question: Is this the same as NoneType is not subscriptable?
    answer: Almost. Both mean you have an unexpected None. This one comes from using a dot, the other from using square brackets. Finding where the None came from is identical.
  - question: Why does my sort or append return None?
    answer: Because they change the object in place, so there is nothing new to return. Python returns None, and assigning that result throws the object away. Use sorted() when you want a new list.
  - question: How do I guard against it?
    answer: Test with "if value is not None" before using it, or raise early where the None is produced rather than letting it travel. Returning None for an error is what makes it travel.
  - question: What about an optional chaining operator?
    answer: Python has none. The idiomatic equivalents are an explicit if, or value.attr if value else default.
---

```python load.py
def find_user(users, name):
    for user in users:
        if user["name"] == name:
            return user
    # falls off the end: returns None

user = find_user([{"name": "ana"}], "ravi")
print(user["name"].upper())
```

```output
Traceback (most recent call last):
  File "load.py", line 8, in <module>
    print(user["name"].upper())
          ~~~~^^^^^^^^
TypeError: 'NoneType' object is not subscriptable
```

That example happens to fail on the brackets. Use a dot instead and you get the
attribute version:

```python
def find_user(users, name):
    for user in users:
        if user["name"] == name:
            return user

user = find_user([{"name": "ana"}], "ravi")
print(user.get("name"))
```

```output
Traceback (most recent call last):
  File "load.py", line 7, in <module>
    print(user.get("name"))
          ^^^^^^^^
AttributeError: 'NoneType' object has no attribute 'get'
```

**Which cause is yours?**

| Where the value came from | Likely cause | Jump to |
| --- | --- | --- |
| Your own function | It falls off the end without returning | [Cause 1](#cause-1-a-function-that-falls-off-the-end) |
| `.sort()`, `.append()`, `.update()` | An in-place method returns `None` | [Cause 2](#cause-2-a-method-that-changes-in-place) |
| `.get()`, `re.match()`, a database query | The search found nothing | [Cause 3](#cause-3-a-search-that-found-nothing) |

## Cause 1 · a function that falls off the end

The function above has a `return` — but only inside the `if`. When nothing
matches, execution reaches the end and Python returns `None`.

```python
def find_user(users, name):
    for user in users:
        if user["name"] == name:
            return user
    raise LookupError(f"no user named {name!r}")

try:
    find_user([{"name": "ana"}], "ravi")
except LookupError as error:
    print("LookupError:", error)
```

```output
LookupError: no user named 'ravi'
```

Raising at the point of failure reports the actual problem — the missing name —
instead of a `NoneType` complaint two functions away.

## Cause 2 · a method that changes in place

```python
names = ["b", "a"]

result = names.sort()
print(result)

try:
    result.index("a")
except AttributeError as error:
    print("AttributeError:", error)

print(sorted(["b", "a"]).index("a"))
```

```output
None
AttributeError: 'NoneType' object has no attribute 'index'
0
```

`sort`, `append`, `reverse`, `extend`, `update`, `add` and `clear` all return
`None`. The rule: if the name suggests it changes the object, it returns
nothing.

## Cause 3 · a search that found nothing

```python
import re

match = re.search(r"\d+", "no digits")
print(match)

try:
    print(match.group())
except AttributeError as error:
    print("AttributeError:", error)

if match:
    print(match.group())
else:
    print("nothing matched")
```

```output
None
AttributeError: 'NoneType' object has no attribute 'group'
nothing matched
```

`re.search`, `dict.get`, `next(..., None)` and most database "fetch one" calls
return `None` when there is nothing. Check before using.

## How to find the real line, in 20 seconds

1. The traceback names the attribute — `.get`, `.group`, `.upper`. That tells
   you what you *expected* the value to be.
2. Look at the line above, or the function it called. That is where the `None`
   was produced.
3. Print it: `print(repr(value))`. If it says `None`, you have found it.
4. Fix it **there** — add the missing `return`, or raise, or check for the
   empty case.

## Guarding properly

```python
def describe(user):
    if user is None:
        return "no user"
    return user["name"]

print(describe({"name": "ana"}))
print(describe(None))

value = None
print(value.upper() if value else "nothing to shout")
```

```output
ana
no user
nothing to shout
```

Note `is None` rather than `if not value:` — the second also catches an empty
string and a zero, which may be perfectly valid values.

:::keypoints
- The attribute name in the message is a clue to what you *expected* — not to what went wrong.
- `None` reached that line from somewhere earlier; find that place, do not guard the symptom.
- A function with no `return` on one path hands back `None` with no warning.
- In-place methods return `None`, so chaining off them always fails.
- Guard with `if value is not None:`, not with a bare truthiness test.
:::
