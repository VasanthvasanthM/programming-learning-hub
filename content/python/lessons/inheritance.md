---
title: Inheritance
description: How a subclass reuses and overrides a parent, what super actually does, and why composition is usually the better answer.
kind: lesson
track: python
block: F · Objects
order: 38
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A subclass gets everything its parent has and can replace any part of it. super() calls the next class in the lookup order, which is how a subclass extends behaviour instead of copying it.
faq:
  - question: What does super() actually do?
    answer: It finds the next class in the method resolution order and calls the method on it. With single inheritance that is the parent; with multiple inheritance it follows the MRO, which is why it is better than naming the parent directly.
  - question: When should I use inheritance?
    answer: When the subclass genuinely is a kind of the parent and can be used anywhere the parent can. If you are inheriting to reuse a couple of methods, composition — holding the other object — is usually cleaner.
  - question: What is the MRO?
    answer: The method resolution order: the fixed sequence Python searches for an attribute. Read it with ClassName.__mro__. It explains every surprise about which method ran.
  - question: Can a class inherit from several parents?
    answer: Yes, and it is normal for mixins. Keep each mixin small and single-purpose, and always call super() so the chain is not broken.
---

A subclass starts with everything the parent has, and changes only what it needs
to.

## Extending and overriding

```python animals.py
class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} makes a sound"

    def describe(self):
        return f"{self.name}: {self.speak()}"

class Dog(Animal):
    def speak(self):                      # override
        return f"{self.name} says woof"

class Cat(Animal):
    def __init__(self, name, indoor=True):
        super().__init__(name)            # extend
        self.indoor = indoor

    def speak(self):
        return f"{self.name} says meow"

print(Dog("Rex").describe())
print(Cat("Mia").describe())
print(Animal("Thing").describe())
print(Cat("Mia").indoor)
```

```output
Rex: Rex says woof
Mia: Mia says meow
Thing: Thing makes a sound
True
```

`describe` was written once on `Animal` and calls `self.speak()` — which finds
the subclass's version. That is the whole value of inheritance.

## Why it works — the MRO

Attribute lookup walks a fixed list called the **method resolution order**.

```python
class Animal: pass
class Dog(Animal): pass

print([c.__name__ for c in Dog.__mro__])
```

```output
['Dog', 'Animal', 'object']
```

Python checks `Dog`, then `Animal`, then `object`, and stops at the first match.
`super()` means "continue from the next class in this list", which is why it is
better than writing `Animal.__init__(self, ...)` by hand:

```python
class Base:
    def greet(self):
        return "base"

class Left(Base):
    def greet(self):
        return "left -> " + super().greet()

class Right(Base):
    def greet(self):
        return "right -> " + super().greet()

class Both(Left, Right):
    def greet(self):
        return "both -> " + super().greet()

print(Both().greet())
print([c.__name__ for c in Both.__mro__])
```

```output
both -> left -> right -> base
['Both', 'Left', 'Right', 'Base', 'object']
```

`Left.greet`'s `super()` went to `Right`, not to `Base` — because the MRO of
`Both` puts it there. Hard-coding `Base.greet(self)` would have skipped `Right`
entirely. This is why `super()` exists and why naming the parent directly is
discouraged.

## isinstance and the point of substitutability

```python
class Animal: pass
class Dog(Animal): pass

rex = Dog()
print(isinstance(rex, Dog), isinstance(rex, Animal))
print(issubclass(Dog, Animal), type(rex) is Animal)
```

```output
True True
True False
```

`isinstance` accepts subclasses, which is what you almost always want.

The rule worth keeping: a subclass should be usable **anywhere** the parent is.
If `Square(Rectangle)` makes `set_width` behave surprisingly, the inheritance is
wrong even though a square is a rectangle in geometry.

## Composition is usually better

```python
class Engine:
    def start(self):
        return "engine running"

class Car:                      # has an engine, is not an engine
    def __init__(self):
        self.engine = Engine()

    def start(self):
        return f"car: {self.engine.start()}"

print(Car().start())
```

```output
car: engine running
```

`Car` uses `Engine` without inheriting it. Nothing about `Engine` leaks into
`Car`'s public surface, and `Engine` can be swapped out for a test double. Prefer
this unless the subclass really is a kind of the parent.

## Abstract base classes

```python
from abc import ABC, abstractmethod

class Shape(ABC):
    @abstractmethod
    def area(self):
        ...

class Square(Shape):
    def __init__(self, side):
        self.side = side
    def area(self):
        return self.side ** 2

print(Square(3).area())

try:
    Shape()
except TypeError as error:
    print("TypeError:", error)
```

```output
9
TypeError: Can't instantiate abstract class Shape without an implementation for abstract method 'area'
```

An abstract base makes the contract explicit and fails at construction time
rather than at the first call of a missing method.

## Common mistakes

**Forgetting `super().__init__()`.** The parent's attributes are never set.

**Calling the parent by name.** Breaks multiple inheritance; use `super()`.

**Deep hierarchies.** Three or four levels and nobody can tell where a method
comes from. Prefer composition.

**Inheriting for code reuse alone.** If the subclass is not substitutable for
the parent, hold the object instead of inheriting it.

## Practice

```python
class A:
    def who(self):
        return "A"

class B(A):
    def who(self):
        return "B then " + super().who()

class C(B):
    pass

print(C().who())
print([c.__name__ for c in C.__mro__])
```

<details><summary>Answer</summary>

`B then A`, and `['C', 'B', 'A', 'object']`. `C` defines nothing, so the lookup
finds `B.who`, whose `super()` continues to `A`. The MRO is the list being
walked.

</details>
