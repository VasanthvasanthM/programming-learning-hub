---
title: Defining a function
description: How to define and call a function, what happens when you forget the brackets, and why a function with no return hands back None.
kind: lesson
track: python
block: D · Functions
order: 23
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: def names a block of code so you can run it later by calling it. The brackets are what call it — without them you get the function object itself, which is a real and silent source of bugs.
faq:
  - question: What happens if I forget the brackets when calling?
    answer: You get the function object rather than its result, and nothing runs. Printing it shows something like <function greet at 0x...>, which is the clue.
  - question: Does a function need a return?
    answer: No. Without one it returns None, which is fine for a function that only prints or changes something. It becomes a bug when the caller expected a value.
  - question: Where should functions be defined?
    answer: Anywhere before they are called at runtime. The usual convention is all definitions at the top of the file or module, with the code that calls them below.
  - question: What does pass do?
    answer: Nothing — it is a placeholder so an empty block is valid syntax. Use it while sketching, and replace it with a real body or a raise NotImplementedError.
---

A function is a named block of code you can run whenever you want, with different
inputs each time.

:::syntax
```python
def name(parameters):
    body
    return value        # optional

name(arguments)         # the brackets are what CALL it
```
:::

## Defining and calling

```python greet.py
def greet(name):
    print(f"Hello, {name}.")

greet("ana")
greet("ravi")
```

```output
Hello, ana.
Hello, ravi.
```

| Part | Job |
| --- | --- |
| `def` | Names it |
| `(name)` | Lists what it needs |
| `:` | Opens the block |
| The indented lines | The body |
| `greet("ana")` | Runs it |

Nothing in the body runs until the function is called.

## Returning a value

```python
def area(width, height):
    return width * height

result = area(3, 4)
print(result)
print(area(2, 5) + 1)
```

```output
12
11
```

`return` hands a value back to whoever called the function, **and ends the
function immediately**.

## Why it works

`def` does not run the body. It builds a **function object** and points a name at
it — exactly like any other assignment. Calling is a separate step, and the
brackets are what does it.

```python
def greet(name):
    return f"Hello, {name}."

print(type(greet))
print(greet)                     # the object
print(greet("ana"))              # the call
```

```output
<class 'function'>
<function greet at 0x...>
Hello, ana.
```

Because a function is just an object held by a name, you can pass it around:

```python
def shout(text):
    return text.upper()

action = shout                   # no brackets: the function itself
print(action("hello"))
print([f("hi") for f in (shout, str.strip)])
```

```output
HELLO
['HI', 'hi']
```

:::warning
That is also the bug. Forgetting the brackets is **not an error** — it is a valid
expression that produces the function object.
:::

```python
def total():
    return 42

value = total                    # forgot the brackets
print(value)
print(value + 1 if callable(value) is False else "cannot add a function")
```

```output
<function total at 0x...>
cannot add a function
```

A truthiness test makes it worse: `if total:` is **always** true, because a
function object is truthy. `if total():` is what you meant.

| Written | Means |
| --- | --- |
| `greet` | The function itself |
| `greet()` | Run it with no arguments |
| `greet("ana")` | Run it with one argument |

## A function with no return

```python
def log(message):
    print(f"[log] {message}")

result = log("saved")
print(result)
```

```output
[log] saved
None
```

The function printed, then returned `None` because it had no `return`.

:::note
Assigning that `None` to a name is where `'NoneType' object is not subscriptable`
comes from, one step later. The traceback points at the second line, but the
mistake is on the first.
:::

## Empty bodies

```python
def not_yet():
    pass

def also_not_yet():
    raise NotImplementedError("planned for the next version")

print(not_yet())
try:
    also_not_yet()
except NotImplementedError as error:
    print("NotImplementedError:", error)
```

```output
None
NotImplementedError: planned for the next version
```

| Placeholder | Use when |
| --- | --- |
| `pass` | You will fill it in before anything calls it |
| `raise NotImplementedError` | It might be called first — you want to hear about it |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting the brackets | You get the function object, silently | `greet()` runs it |
| Expecting a value from a function that only prints | You get `None` | `return` the value |
| Defining a function below the line that calls it | `NameError` | Definitions above the code that calls them |
| A verb-less name | `data()` tells a reader nothing | `load_data()` |

## Practice

```python
def double(n):
    print(n * 2)

answer = double(5)
print(answer)
```

<details><summary>Answer</summary>

`10` then `None`. The function printed the doubled value but returned nothing, so
`answer` is `None`. Change `print(n * 2)` to `return n * 2` and the caller gets
the value.

</details>

:::keypoints
- `def` builds a function object and names it; the body runs only when called.
- The brackets are the call — `greet` is the function, `greet()` is its result.
- No `return` means the function returns `None`.
- A function is an ordinary object, so it can be stored, passed and returned.
:::
