---
title: "TypeError: method() takes 0 positional arguments but 1 was given"
description: Why a method you called with no arguments reports being given one, what self really is, and the four shapes of this error in classes.
kind: error
track: python
slug: typeerror-missing-self
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: The argument you did not pass is the instance. Python hands it to every method automatically, so a method defined without self has nowhere to put it — the count in the message is always one higher than what you typed.
related:
  - typeerror-not-callable
  - nameerror
faq:
  - question: Why is self needed at all?
    answer: Because a method is a plain function stored on the class, and it has to be told which instance it is working on. Python passes it as the first argument; self is just the conventional name.
  - question: Can I name it something other than self?
    answer: Technically yes — only the position matters. Do not. Every Python reader and every tool expects self, and a different name reads as a mistake.
  - question: When should a method not take self?
    answer: When it does not use the instance. Mark it @staticmethod, which tells Python not to pass one, or @classmethod if it needs the class instead.
  - question: Why does the same error appear with the wrong count?
    answer: The numbers shift with how many parameters you declared, but the cause is identical — one more argument arrived than the definition accepts, and that extra one is the instance.
---

```python dog.py
class Dog:
    def speak():
        return "woof"

Dog().speak()
```

```output
Traceback (most recent call last):
  File "dog.py", line 5, in <module>
    Dog().speak()
    ~~~~~~~~~~~^^
TypeError: Dog.speak() takes 0 positional arguments but 1 was given
```

You passed nothing and it says one was given. The one is the instance.

**Which shape is yours?**

| What the message says | Likely shape | Jump to |
| --- | --- | --- |
| `takes 0 positional arguments but 1 was given` | `self` missing entirely | [Shape 1](#shape-1-self-missing-entirely) |
| `takes 1 positional argument but 2 were given` | `self` missing, with other parameters | [Shape 2](#shape-2-self-missing-with-other-parameters) |
| `takes 2 positional arguments but 3 were given` | An extra argument at the call | [Shape 3](#shape-3-too-many-arguments) |
| A helper that uses nothing from the object | It should be static | [Shape 4](#shape-4-a-helper-that-should-be-static) |

## What is really happening

```python
class Dog:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} says woof"

rex = Dog("Rex")

print(rex.speak())          # the normal way
print(Dog.speak(rex))       # exactly what Python does
```

```output
Rex says woof
Rex says woof
```

`rex.speak()` is shorthand for `Dog.speak(rex)`. The instance always arrives as
the first argument, so the definition needs a parameter to receive it.

## Shape 1 · self missing entirely

```python
class Dog:
    def speak():
        return "woof"

try:
    Dog().speak()
except TypeError as error:
    print("TypeError:", error)

class Fixed:
    def speak(self):
        return "woof"

print(Fixed().speak())
```

```output
TypeError: Dog.speak() takes 0 positional arguments but 1 was given
woof
```

## Shape 2 · self missing with other parameters

```python
class Greeter:
    def greet(name):            # name is receiving the instance!
        return f"hello {name}"

g = Greeter()
print(g.greet())                # no error — but look at the result
print(str(g.greet()).startswith("hello <"))
```

```output
hello <__main__.Greeter object at 0x...>
True
```

This one is worse than an error. `name` silently received the instance, so the
code runs and produces nonsense. Any method whose first parameter is not `self`
is suspect.

## Shape 3 · too many arguments

```python
class Box:
    def __init__(self, size):
        self.size = size

try:
    Box(1, 2)
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: Box.__init__() takes 2 positional arguments but 3 were given
```

Two means `self` and `size`; three means `self`, `1` and `2`. Mentally subtract
one from both numbers and the message matches what you typed.

## Shape 4 · a helper that should be static

```python
class Temperature:
    @staticmethod
    def c_to_f(c):              # no self, and none is passed
        return c * 9 / 5 + 32

    @classmethod
    def describe(cls):          # gets the class, not an instance
        return cls.__name__

print(Temperature.c_to_f(100))
print(Temperature().c_to_f(0))
print(Temperature.describe())
```

```output
212.0
32.0
Temperature
```

`@staticmethod` is the correct way to say "this belongs with the class but
needs no instance". It works whether you call it on the class or on an object.

## How to fix it, in 20 seconds

1. Look at the method named in the message.
2. Is the first parameter `self`? If not, that is the bug.
3. If the method genuinely needs no instance, add `@staticmethod`.
4. If the counts are both higher than you expected, remember that `self` is
   included in the count.

:::keypoints
- `obj.method()` is really `Class.method(obj)` — Python always passes the instance.
- So "1 was given" when you passed nothing **is** that instance.
- Every instance method needs `self` as its first parameter.
- A method needing nothing from the object wants `@staticmethod`.
- A method needing the class but not the instance wants `@classmethod` and `cls`.
:::
