---
title: Encapsulation and privacy
description: What the single and double underscore really mean, why Python has no private keyword, and how to protect an invariant without pretending data is hidden.
kind: lesson
track: python
block: F · Objects
order: 39
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python has no private keyword. A single underscore is a convention meaning internal, and a double underscore triggers name mangling, which prevents accidental clashes in subclasses rather than providing security.
faq:
  - question: Is there any way to make an attribute truly private?
    answer: No. Everything is reachable through the instance dictionary. The underscore conventions communicate intent, and properties enforce rules on access, but nothing stops a determined caller.
  - question: What does the double underscore actually do?
    answer: Name mangling — inside class C, __x becomes _C__x. It exists so a subclass can define its own __x without clobbering the parent's, not to hide anything.
  - question: When should I use a single underscore?
    answer: On anything a user of your class should not touch, so that changing it later is not a breaking change. It is the normal choice; double underscore is rarely needed.
  - question: How do I actually protect an invariant?
    answer: With a property setter that validates, or by exposing methods that make illegal states impossible. Hiding the attribute is not what protects it — checking the change is.
---

Python has no `private` keyword. It has conventions, one piece of name-mangling
machinery, and properties for enforcing rules.

| Written | Means | Enforced? |
| --- | --- | --- |
| `name` | Public — part of the class's surface | — |
| `_name` | Internal, do not depend on it | No, convention only |
| `__name` | Renamed to `_ClassName__name` | No, just renamed |
| `@property` with validation | Every change is checked | **Yes** |

## The single underscore

```python account.py
class Account:
    def __init__(self, balance):
        self._balance = balance        # internal, by convention

    def deposit(self, amount):
        self._balance += amount
        return self._balance

a = Account(100)
print(a.deposit(50))
print(a._balance)                      # nothing stops this
```

```output
150
150
```

The underscore says "this is mine, do not depend on it". It is a message to other
programmers, and nothing more.

## The double underscore

```python
class Account:
    def __init__(self, balance):
        self.__balance = balance

a = Account(100)

try:
    print(a.__balance)
except AttributeError as error:
    print("AttributeError:", error)

print(a._Account__balance)             # still reachable
print([k for k in vars(a)])
```

```output
AttributeError: 'Account' object has no attribute '__balance'
100
['_Account__balance']
```

The attribute was **renamed**, not hidden. `vars(a)` shows exactly where it went.

## Why it works

Inside a class body, any name starting with two underscores and not ending with
two is rewritten to `_ClassName__name`. That is the entire mechanism, applied at
compile time.

Its purpose is **collision avoidance in subclasses**, not secrecy:

```python
class Parent:
    def __init__(self):
        self.__id = "parent's id"
    def show_parent(self):
        return self.__id               # becomes self._Parent__id

class Child(Parent):
    def __init__(self):
        super().__init__()
        self.__id = "child's id"       # becomes self._Child__id
    def show_child(self):
        return self.__id

c = Child()
print(c.show_parent())
print(c.show_child())
print(sorted(vars(c)))
```

```output
parent's id
child's id
['_Child__id', '_Parent__id']
```

Both exist side by side. With a single underscore, `Child` would have silently
overwritten `Parent`'s value and broken `show_parent` — a real bug in deep
hierarchies, and the problem mangling solves.

Because the rule is purely textual, nothing is secured:

```python
class Safe:
    def __init__(self):
        self.__secret = "not really"

s = Safe()
print(s._Safe__secret)
s.__dict__["_Safe__secret"] = "changed anyway"
print(s._Safe__secret)
```

```output
not really
changed anyway
```

:::note
Python's position is deliberate: *we are all adults here.* Protection comes from
being clear about what is internal, not from the language refusing access.
:::

## Protecting an invariant properly

```python
class Account:
    def __init__(self, balance=0):
        self._balance = 0
        self.balance = balance          # goes through the setter below

    @property
    def balance(self):
        return self._balance

    @balance.setter
    def balance(self, value):
        if not isinstance(value, (int, float)):
            raise TypeError(f"balance must be a number, got {type(value).__name__}")
        if value < 0:
            raise ValueError(f"balance must not be negative, got {value}")
        self._balance = value

a = Account(100)
a.balance = 20
print(a.balance)

for bad in (-5, "x"):
    try:
        a.balance = bad
    except (ValueError, TypeError) as error:
        print(f"{type(error).__name__}: {error}")

print(a.balance)
```

```output
20
ValueError: balance must not be negative, got -5
TypeError: balance must be a number, got str
20
```

The invariant held: after both rejected assignments the balance is still 20.

:::tip
That is encapsulation doing real work — not because the attribute is hidden, but
because **every change goes through a check**.

Note `__init__` assigns to `self.balance`, not `self._balance`, so the
constructor is validated by the same setter instead of having its own copy of the
rules.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Believing `__name` is private | It is a rename, reachable as `_Class__name` | Use `_name` and say what you mean |
| `__name` everywhere | Debugging and subclassing get awkward for no benefit | Single underscore is the normal choice |
| `return self._items` | Hands out the real list for the caller to mutate | `return list(self._items)` |
| Getters and setters for everything | Noise | Plain attribute; add a property when a rule appears |

## Practice

```python
class Box:
    def __init__(self):
        self._items = ["a"]

    @property
    def items(self):
        return list(self._items)       # a copy

b = Box()
b.items.append("b")
print(b.items)
```

<details><summary>Answer</summary>

`['a']`. The property handed back a copy, so appending to it changed nothing
inside the box. Had it returned `self._items`, the caller would have mutated the
object's internals through what looks like a read-only property.

</details>

:::keypoints
- Nothing in Python is truly private; the underscores communicate intent.
- `_name` means internal. `__name` is name-mangled to avoid subclass clashes.
- Invariants are protected by **validating every change**, not by hiding data.
- A property setter is how you do that, and `__init__` should go through it too.
- Return a copy of an internal collection, or callers will mutate it.
:::
