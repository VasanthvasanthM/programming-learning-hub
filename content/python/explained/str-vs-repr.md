---
title: __str__ vs __repr__ in Python
description: Which one print uses, which one the debugger shows, why a list of objects ignores __str__, and the one rule for writing a good __repr__.
kind: concept
track: python
slug: str-vs-repr
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: __repr__ is for you, the programmer — unambiguous and ideally something you could paste back into Python. __str__ is for the person using your program. If you only write one, write __repr__, because everything falls back to it.
related:
  - class-vs-instance-variable
  - staticmethod-vs-classmethod
faq:
  - question: Which one should I implement first?
    answer: __repr__. str() falls back to it, so one method covers both; the reverse is not true.
  - question: Why does printing a list ignore my __str__?
    answer: Because a container renders its elements with repr, not str. That is deliberate, so a list of strings shows the quotes.
  - question: What makes a good __repr__?
    answer: Something that looks like the call that would rebuild the object, such as User(name='ana', age=30). If that is impractical, use angle brackets to signal it is not evaluable.
  - question: Does f-string formatting choose between them?
    answer: It uses str by default. Add !r to force repr, which is what you almost always want inside a log or error message.
---

```python objects.py
class User:
    def __init__(self, name):
        self.name = name

    def __repr__(self):
        return f"User(name={self.name!r})"

    def __str__(self):
        return f"user {self.name}"

u = User("ana")

print(u)
print(repr(u))
print([u])
print(f"{u} / {u!r}")
```

```output
user ana
User(name='ana')
[User(name='ana')]
user ana / User(name='ana')
```

`print` used `__str__`. The list used `__repr__` for its element. `!r` forced
`__repr__` inside the f-string.

**The short version**

| | `__repr__` | `__str__` |
| --- | --- | --- |
| Audience | You, the programmer | The person using the program |
| Goal | Unambiguous, ideally pasteable back into Python | Readable |
| Called by | `repr()`, the REPL, **every container** | `print()`, `str()`, f-strings |
| If only one is defined | `str()` falls back to it | `repr()` does **not** fall back to it |
| Write it | Always | Only when it should differ |

## Who calls which

```python
class Thing:
    def __repr__(self):
        return "<repr>"

    def __str__(self):
        return "<str>"

t = Thing()

print("print():   ", end="")
print(t)
print("str():     ", str(t))
print("repr():    ", repr(t))
print("f-string:  ", f"{t}")
print("f-string !r:", f"{t!r}")
print("in a list: ", [t])
print("in a dict: ", {"k": t})
print("in a tuple:", (t,))
print("format():  ", format(t))
print("%s:        ", "%s" % t)
print("%r:        ", "%r" % t)
```

```output
print():   <str>
str():      <str>
repr():     <repr>
f-string:   <str>
f-string !r: <repr>
in a list:  [<repr>]
in a dict:  {'k': <repr>}
in a tuple: (<repr>,)
format():   <str>
%s:         <str>
%r:         <repr>
```

The pattern: anything aimed at a **person** uses `str`; anything aimed at a
**programmer**, and every container, uses `repr`.

## Only one? Write `__repr__`

```python
class OnlyRepr:
    def __repr__(self):
        return "OnlyRepr()"

class OnlyStr:
    def __str__(self):
        return "a friendly string"

print("str of OnlyRepr:", str(OnlyRepr()))
print("repr of OnlyRepr:", repr(OnlyRepr()))

print("str of OnlyStr: ", str(OnlyStr()))
print("repr of OnlyStr:", repr(OnlyStr()).split(" object")[0] + " object ...>")
print("in a list:      ", str([OnlyStr()]).split(" object")[0] + " object ...>]")
```

```output
str of OnlyRepr: OnlyRepr()
repr of OnlyRepr: OnlyRepr()
str of OnlyStr:  a friendly string
repr of OnlyStr: <__main__.OnlyStr object ...>
in a list:       [<__main__.OnlyStr object ...>]
```

`str()` falls back to `__repr__` when there is no `__str__`. There is no
fallback the other way, so a class with only `__str__` is useless in a
debugger, a log, or a list — exactly where you need it most.

(The memory address is stripped above so the output is stable; in a real
session it is a hex number.)

## Why the difference exists at all

```python
value = "3"
number = 3

print(value, number)
print(repr(value), repr(number))
print([value, number])

from datetime import date
d = date(2026, 12, 20)
print(d)
print(repr(d))
```

```output
3 3
'3' 3
['3', 3]
2026-12-20
datetime.date(2026, 12, 20)
```

`print("3")` and `print(3)` look identical. Their `repr`s do not. That is the
whole reason containers use `repr`: a list has to show you which elements are
strings.

The `date` example shows the ideal. `str` gives the readable form; `repr`
gives something you could paste back into Python and get the same object.

## The round-trip goal

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"

    def __eq__(self, other):
        return (self.x, self.y) == (other.x, other.y)

p = Point(3, 4)
text = repr(p)
print(text)

rebuilt = eval(text)
print("round-tripped:", rebuilt, rebuilt == p)
```

```output
Point(3, 4)
round-tripped: Point(3, 4) True
```

`eval(repr(x)) == x` is the target, not a rule. When it is impractical — a
file handle, a database connection, a huge array — use the angle-bracket form
to say so plainly:

```python
class Connection:
    def __init__(self, host, port):
        self.host, self.port = host, port

    def __repr__(self):
        return f"<Connection {self.host}:{self.port} open>"

print(repr(Connection("db.internal", 5432)))
print(Connection("db.internal", 5432))
```

```output
<Connection db.internal:5432 open>
<Connection db.internal:5432 open>
```

Angle brackets are a convention meaning "this is a description, not code".

## Use `!r` in messages

```python
class Item:
    def __init__(self, name):
        self.name = name

    def __repr__(self):
        return f"Item({self.name!r})"

item = Item("  spaced  ")

print(f"could not save {item.name}")
print(f"could not save {item.name!r}")

try:
    raise ValueError(f"unexpected {item!r}")
except ValueError as error:
    print(error)
```

```output
could not save   spaced  
could not save '  spaced  '
unexpected Item('  spaced  ')
```

The first message hides the leading and trailing spaces that caused the bug.
The second shows them. In a log line or an exception message, `!r` is almost
always the right choice.

## Dataclasses write it for you

```python
from dataclasses import dataclass

@dataclass
class Book:
    title: str
    pages: int

b = Book("Dune", 412)
print(b)
print(repr(b))
print([b])
```

```output
Book(title='Dune', pages=412)
Book(title='Dune', pages=412)
[Book(title='Dune', pages=412)]
```

A `dataclass` generates a round-trippable `__repr__` and no `__str__`, which
is exactly the right default. Add `__str__` only when a human-facing form is
genuinely different.

## The rule

| | `__repr__` | `__str__` |
| --- | --- | --- |
| Audience | programmers | end users |
| Goal | unambiguous, ideally evaluable | readable |
| Used by | `repr()`, containers, the REPL, debuggers, `%r`, `!r` | `print()`, `str()`, f-strings, `format()` |
| Fallback | none needed | falls back to `__repr__` |
| Write it? | always | only when it differs |

:::keypoints
- Write `__repr__` first — a list, dict or log line always uses it, never `__str__`.
- `__str__` falls back to `__repr__`, so defining only `__repr__` gives you both.
- The goal for `__repr__` is `eval(repr(x)) == x`, even where that is not literally achievable.
- Use `!r` in error messages, so `'5 '` and `'5'` are distinguishable.
- `@dataclass` writes a good `__repr__` for you.
:::
