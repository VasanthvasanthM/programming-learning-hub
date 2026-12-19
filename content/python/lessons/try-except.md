---
title: try and except
description: How to catch errors without hiding them, why a bare except is dangerous, and what else and finally are actually for.
kind: lesson
track: python
block: E · Errors and files
order: 30
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: try runs code that might fail and except handles a named failure. Catch the specific exception you expect — a bare except also swallows typos, interrupts and memory errors, turning a loud bug into a silent one.
faq:
  - question: Why is bare except bad?
    answer: It catches everything, including your own NameError typos and the KeyboardInterrupt that stops a runaway program. The bug then disappears instead of being reported, which costs far more time than it saves.
  - question: What is the difference between except Exception and bare except?
    answer: except Exception leaves SystemExit, KeyboardInterrupt and GeneratorExit alone, so Ctrl-C still works. Bare except catches those too. If you must catch broadly, catch Exception.
  - question: What is else for in a try?
    answer: It runs only when no exception happened, which lets you keep the try block down to the single line that can fail. That matters because a wide try can catch an error from a line you never meant to guard.
  - question: Does finally run even if I return?
    answer: Yes. finally runs on the way out whatever happens — normal end, exception, or return — which is why it is the right place for cleanup that must not be skipped.
---

`try` runs code that might fail; `except` says what to do when a particular
failure happens.

## The basic shape

```python parse.py
raw = "not a number"

try:
    value = int(raw)
except ValueError:
    value = 0

print(value)
```

```output
0
```

## Catch what you expect, by name

```python
def parse(raw):
    try:
        return int(raw)
    except ValueError as error:
        return f"bad input: {error}"

print(parse("42"))
print(parse("4x"))
```

```output
42
bad input: invalid literal for int() with base 10: '4x'
```

`as error` gives you the exception object, which carries the message. Printing it
is usually better than inventing your own, because it names the actual value
that failed.

Several kinds at once:

```python
def lookup(data, key):
    try:
        return data[key]
    except (KeyError, IndexError, TypeError) as error:
        return f"{type(error).__name__}: {error}"

print(lookup({"a": 1}, "a"))
print(lookup({"a": 1}, "b"))
print(lookup([1, 2], 9))
print(lookup(None, "a"))
```

```output
1
KeyError: 'b'
IndexError: list index out of range
TypeError: 'NoneType' object is not subscriptable
```

## Why a bare except is dangerous

```python
def risky(values):
    try:
        total = sum(values)
        return totl            # a typo
    except:
        return 0

print(risky([1, 2, 3]))
```

```output
0
```

The function returns `0` and looks like it worked. There is no typo in the data —
there is a typo in the code, and the bare `except` swallowed the `NameError`
that would have pointed straight at it. This bug can live in a codebase for
years.

Name the exception, and the real problem surfaces:

```python
def risky(values):
    try:
        total = sum(values)
        return totl
    except TypeError:
        return 0

try:
    risky([1, 2, 3])
except NameError as error:
    print("NameError:", error)
```

```output
NameError: name 'totl' is not defined
```

## Why it works

When something fails, Python creates an exception object and starts walking back
up the call stack looking for a handler that matches its **type**. The first
matching `except` wins; if none matches, the program stops and prints the
traceback.

That matching is by class, and exceptions form a hierarchy:

```python
print(ValueError.__mro__)
```

```output
(<class 'ValueError'>, <class 'Exception'>, <class 'BaseException'>, <class 'object'>)
```

So `except Exception` catches `ValueError`, and `except BaseException` — which is
what a bare `except` means — also catches `KeyboardInterrupt` and `SystemExit`.
That is why Ctrl-C stops working in a loop with a bare `except` in it.

Order matters, because the first match wins:

```python
try:
    int("x")
except Exception:
    print("general handler ran")
except ValueError:
    print("never reached")
```

```output
general handler ran
```

Put the specific handlers first.

## else and finally

```python
def read(data, key):
    try:
        value = data[key]
    except KeyError:
        print("missing", key)
        return None
    else:
        print("found", key)      # only when nothing was raised
        return value
    finally:
        print("done with", key)  # always, even after return

print(read({"a": 1}, "a"))
print(read({"a": 1}, "b"))
```

```output
found a
done with a
1
missing b
done with b
None
```

`finally` ran after the `return` in both paths. That is its purpose: closing a
file, releasing a lock, restoring a setting.

`else` keeps the `try` block narrow. Without it, the `return value` line would
sit inside the `try`, and any `KeyError` raised *by the caller's code* further
down would be caught by this handler by mistake.

## Common mistakes

**Bare `except:`.** Catch `Exception` at minimum, and a named type when you can.

**A `try` block that is too wide.** Guard the one line that can fail, and put the
rest in `else`.

**Catching and then ignoring.** `except Exception: pass` deletes the evidence.
Log it, or re-raise with a bare `raise`.

**Using exceptions for ordinary control flow.** `dict.get()` is better than
`try`/`except KeyError` when the key is routinely absent.

## Practice

```python
def safe_divide(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        return None
    finally:
        print("checked", a, b)

print(safe_divide(6, 3))
print(safe_divide(6, 0))
```

<details><summary>Answer</summary>

`checked 6 3`, `2.0`, then `checked 6 0`, `None`. The `finally` line prints
before the value is returned in both cases — it runs on the way out of the
function, including the path that already has a return value.

</details>
