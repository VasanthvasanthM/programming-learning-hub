---
title: staticmethod vs classmethod in Python
description: What each one receives, why classmethod is the one that survives inheritance, and the alternative-constructor pattern that justifies both.
kind: concept
track: python
slug: staticmethod-vs-classmethod
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A classmethod receives the class as its first argument, so it can build instances and respects subclasses. A staticmethod receives nothing special — it is a plain function that happens to live in the class.
related:
  - class-vs-instance-variable
  - str-vs-repr
faq:
  - question: When do I need a classmethod?
    answer: For alternative constructors, and for anything that touches class-level state. It is the only one that knows which subclass it was called on.
  - question: Why use a staticmethod instead of a plain function?
    answer: Only for grouping — when a helper is meaningful solely in the context of that class. If it would make sense at module level, put it there.
  - question: Can a staticmethod be overridden in a subclass?
    answer: Yes, it is looked up normally. What it cannot do is discover which class called it, which is the difference that matters.
  - question: What about the instance method I forgot to add self to?
    answer: That gives TypeError about positional arguments. Adding @staticmethod is the right fix only if the method genuinely does not use self.
---

```python methods.py
class Example:
    def instance_method(self):
        return f"instance, got {type(self).__name__} object"

    @classmethod
    def class_method(cls):
        return f"class, got {cls.__name__}"

    @staticmethod
    def static_method():
        return "static, got nothing"

e = Example()
print(e.instance_method())
print(Example.class_method())
print(Example.static_method())
```

```output
instance, got Example object
class, got Example
static, got nothing
```

Three kinds of method, distinguished entirely by what Python passes in front
of your arguments.

**The short version**

| | `@staticmethod` | `@classmethod` |
| --- | --- | --- |
| First argument | None | `cls`, the class it was called on |
| Can build an instance | No | Yes — `cls(...)` |
| Respects subclasses | No | **Yes** |
| Use for | A helper that needs nothing | An alternative constructor, class-level state |

## What each receives

```python
class Demo:
    def instance(self, x):
        return ("instance", type(self).__name__, x)

    @classmethod
    def klass(cls, x):
        return ("classmethod", cls.__name__, x)

    @staticmethod
    def static(x):
        return ("staticmethod", None, x)

d = Demo()

print(d.instance(1))
print(d.klass(1))
print(d.static(1))
print(Demo.klass(1))
print(Demo.static(1))

try:
    Demo.instance(1)
except TypeError as error:
    print(f"needs an instance: {error}")
```

```output
('instance', 'Demo', 1)
('classmethod', 'Demo', 1)
('staticmethod', None, 1)
('classmethod', 'Demo', 1)
('staticmethod', None, 1)
needs an instance: Demo.instance() missing 1 required positional argument: 'x'
```

Note that `classmethod` and `staticmethod` work identically whether called on
the class or on an instance. That is what makes them useful before any object
exists.

## The difference that matters: inheritance

```python
class Base:
    @classmethod
    def create(cls):
        return cls()

    @staticmethod
    def create_static():
        return Base()

class Child(Base):
    pass

print("classmethod gives:", type(Child.create()).__name__)
print("staticmethod gives:", type(Child.create_static()).__name__)
```

```output
classmethod gives: Child
staticmethod gives: Base
```

This is the whole argument. `cls` is whichever class the call came through, so
a `classmethod` builds the right type automatically. The `staticmethod`
hard-codes `Base` and every subclass inherits the wrong answer.

Any factory, parser or `from_*` helper should be a `classmethod` for this
reason alone.

## Alternative constructors

```python
from datetime import date

class User:
    def __init__(self, name, year_of_birth):
        self.name = name
        self.year_of_birth = year_of_birth

    @classmethod
    def from_csv_row(cls, row):
        name, year = row.split(",")
        return cls(name.strip(), int(year))

    @classmethod
    def from_age(cls, name, age, today=None):
        current = (today or date(2026, 12, 20)).year
        return cls(name, current - age)

    def __repr__(self):
        return f"{type(self).__name__}(name={self.name!r}, year_of_birth={self.year_of_birth})"

class Admin(User):
    pass

print(User.from_csv_row("ana, 1996"))
print(User.from_age("ravi", 30))
print(Admin.from_csv_row("lin, 2001"))
```

```output
User(name='ana', year_of_birth=1996)
User(name='ravi', year_of_birth=1996)
Admin(name='lin', year_of_birth=2001)
```

`Admin.from_csv_row` returned an `Admin`, with no code in `Admin` at all. One
`__init__` for the canonical form, a named `classmethod` for every other way
of building the object — this is the pattern that `dict.fromkeys`,
`datetime.fromisoformat` and `Path.cwd` all use.

## Where a staticmethod earns its place

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @staticmethod
    def is_valid(celsius):
        return -273.15 <= celsius <= 1000

    @classmethod
    def from_fahrenheit(cls, f):
        celsius = (f - 32) * 5 / 9
        if not cls.is_valid(celsius):
            raise ValueError(f"{celsius:.1f}C is out of range")
        return cls(celsius)

    def __repr__(self):
        return f"Temperature({self.celsius:.1f})"

print(Temperature.is_valid(20), Temperature.is_valid(-300))
print(Temperature.from_fahrenheit(212))

try:
    Temperature.from_fahrenheit(-500)
except ValueError as error:
    print(error)
```

```output
True False
Temperature(100.0)
-295.6C is out of range
```

`is_valid` needs neither the instance nor the class. It is a pure function
that belongs with `Temperature` for discoverability, and nothing more. That is
the honest use of `staticmethod`.

If you cannot say why it belongs in the class, it belongs at module level.

## Class-level state

```python
class Registry:
    _handlers = {}

    @classmethod
    def register(cls, name, handler):
        cls._handlers[name] = handler

    @classmethod
    def get(cls, name):
        return cls._handlers.get(name)

    @classmethod
    def count(cls):
        return len(cls._handlers)

Registry.register("json", str)
Registry.register("csv", repr)

print(Registry.count(), Registry.get("json") is str)
```

```output
2 True
```

No instance is ever created, and none needs to be. A `classmethod` is the
right tool whenever the method's subject is the class itself.

## The common mistake

```python
class Broken:
    def helper(x):            # no self, not decorated
        return x * 2

print("works on the class:", Broken.helper(5))

try:
    Broken().helper(5)
except TypeError as error:
    print(f"fails on an instance: {error}")

class Fixed:
    @staticmethod
    def helper(x):
        return x * 2

print("works both ways:", Fixed.helper(5), Fixed().helper(5))
```

```output
works on the class: 10
fails on an instance: Broken.helper() takes 1 positional argument but 2 were given
works both ways: 10 10
```

A method without `self` works when called on the class and breaks the moment
anyone has an instance — see
[TypeError: missing self](/python/errors/typeerror-missing-self/).

## Choosing

| The method needs | Use |
| --- | --- |
| The object's data (`self.x`) | a normal method |
| To create an instance, including of a subclass | `@classmethod` |
| To read or write class-level state | `@classmethod` |
| Neither, but it belongs with the class | `@staticmethod` |
| Neither, and it would make sense anywhere | a module-level function |

When undecided between the last two, prefer `classmethod`: it costs one
unused parameter and keeps the door open for subclasses.

:::keypoints
- A `classmethod` receives the class, so `cls(...)` builds the **right** subclass.
- A `staticmethod` receives nothing special — it is a plain function kept next to the class.
- Alternative constructors (`from_string`, `from_file`) should always be classmethods.
- Hard-coding the class name inside a staticmethod is the mistake a classmethod prevents.
- If it uses `self`, it is neither — it is an ordinary method.
:::
