---
title: Classes and objects
description: What a class is, what an instance is, how self works, and when a class is the right answer instead of a dictionary or a function.
kind: lesson
track: python
block: F · Objects
order: 35
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A class is a template describing what its objects know and can do. Calling the class builds an instance, and self inside a method is that particular instance — passed automatically by Python when you call the method on it.
faq:
  - question: What is the difference between a class and an object?
    answer: The class is the template and the object is one thing built from it. Account is the class; the account belonging to Ana is an object. One class, any number of objects.
  - question: Why does every method take self?
    answer: Because a method is a plain function stored on the class, and it needs to know which instance it was called on. Python passes the instance as the first argument, and self is the conventional name for it.
  - question: When should I use a class instead of a dictionary?
    answer: When data and the behaviour that belongs with it travel together, or when you want a fixed set of fields. For a plain bag of values with no behaviour, a dict or a dataclass is often lighter.
  - question: Do I need classes to write good Python?
    answer: No. Plenty of excellent Python is functions and dictionaries. Reach for a class when you find yourself passing the same group of values into every function.
---

A **class** describes a kind of thing. An **object** is one actual thing of that
kind.

:::syntax
```python
class Name:
    def __init__(self, arg):
        self.arg = arg

    def method(self):
        return self.arg

thing = Name("value")       # calling the class builds an object
```
:::

| Term | Means |
| --- | --- |
| Class | The template — `Dog` |
| Object / instance | One thing built from it — Ana's dog |
| Attribute | Data on an object — `dog.name` |
| Method | Behaviour on the class — `dog.speak()` |
| `self` | The particular object a method was called on |
| `__init__` | Runs when an object is built |

## Defining and using

```python dog.py
class Dog:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} says woof"

first = Dog("Rex")
second = Dog("Bella")

print(first.speak())
print(second.speak())
print(first.name, second.name)
print(type(first).__name__, isinstance(first, Dog))
```

```output
Rex says woof
Bella says woof
Rex Bella
Dog True
```

One class, two independent objects. Each has its own `name`.

## Why it works — what self actually is

A method is an **ordinary function stored on the class**. When you call it
through an instance, Python passes that instance as the first argument. `self` is
just the conventional name for that parameter.

The two calls below are the same call:

```python
class Dog:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} says woof"

rex = Dog("Rex")

print(rex.speak())            # the normal way
print(Dog.speak(rex))         # what Python actually does
```

```output
Rex says woof
Rex says woof
```

So `self.name = name` in `__init__` is not special syntax. It sets an attribute on
whichever object was passed in.

Forget `self` in the parameter list and the error says exactly that:

```python
class Broken:
    def speak():
        return "hello"

try:
    Broken().speak()
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: Broken.speak() takes 0 positional arguments but 1 was given
```

:::note
"1 was given" **is** the instance. Python passed it and the method had nowhere to
put it.
:::

## Class attributes vs instance attributes

```python
class Dog:
    species = "Canis familiaris"      # shared by every instance

    def __init__(self, name):
        self.name = name              # one per instance

a = Dog("Rex")
b = Dog("Bella")

print(a.species, b.species)
Dog.species = "changed"
print(a.species, b.species)           # both see it

a.species = "only mine"               # now a has its own
print(a.species, b.species)
```

```output
Canis familiaris Canis familiaris
changed changed
only mine changed
```

| Written | Lives on | Shared? |
| --- | --- | --- |
| `species = "..."` at class level | The class | Yes, by every instance |
| `self.name = ...` in `__init__` | The instance | No |

An attribute is looked up on the instance **first**, then on the class. Assigning
through the instance creates an instance attribute that hides the class one.

```python
class Basket:
    items = []                 # shared!

    def add(self, item):
        self.items.append(item)

a, b = Basket(), Basket()
a.add("apple")
print(b.items)
```

```output
['apple']
```

:::warning
`b` sees `a`'s apple, because there is only **one** list, on the class.

Create it in `__init__` instead — `self.items = []` — so each instance gets its
own. This is the same trap as a mutable default argument.
:::

## When a class earns its place

```python
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

    def distance_from_origin(self):
        return (self.x ** 2 + self.y ** 2) ** 0.5

p = Point(3, 4)
print(p)
print(p.distance_from_origin())
```

```output
Point(x=3, y=4)
5.0
```

`@dataclass` writes `__init__`, `__repr__` and `__eq__` for you.

| Use | When |
| --- | --- |
| A `dict` | A bag of values, no behaviour |
| A `@dataclass` | A fixed set of fields, maybe a method or two |
| A full class | Data and behaviour that belong together |
| A function | One operation, no state to keep |

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| No `self` in the parameter list | `takes 0 positional arguments but 1 was given` | `def speak(self):` |
| A mutable class attribute | Every instance shares one list | Assign it in `__init__` |
| Getters and setters out of habit | Noise — `get_name()` | A plain attribute, and `@property` later if needed |
| A class with one method and no state | A function with extra steps | Write the function |

## Practice

```python
class Counter:
    def __init__(self):
        self.count = 0

    def bump(self):
        self.count += 1
        return self.count

a = Counter()
b = Counter()
a.bump()
a.bump()
b.bump()
print(a.count, b.count)
```

<details><summary>Answer</summary>

`2 1`. Each instance got its own `count` because it was assigned in `__init__`
via `self`. Had `count = 0` been written at class level and mutated through
`self.count += 1`, the first bump would still create an instance attribute — but
a list or dict at class level would genuinely be shared.

</details>

:::keypoints
- A class is the template; calling it builds an instance.
- A method is a function on the class; Python passes the instance to it as `self`.
- `self.x = ...` in `__init__` gives each object its own data.
- A class-level mutable value is shared by every instance — a common bug.
- Reach for a class when data and behaviour travel together; a dict or dataclass otherwise.
:::
