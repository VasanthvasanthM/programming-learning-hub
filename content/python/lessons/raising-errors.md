---
title: Raising your own errors
description: How to raise a built-in or custom exception, why raise from keeps the original cause, and when failing loudly beats returning None.
kind: lesson
track: python
block: E · Errors and files
order: 31
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: raise stops the function and reports a problem to the caller. Raise a specific built-in type with a message that names the bad value, and define your own exception class when callers need to catch your failures specifically.
faq:
  - question: Should a function return None or raise on bad input?
    answer: Raise, when the input means the caller has a bug. None travels silently until it causes a confusing error far away; an exception reports the problem where it happened, with a message.
  - question: Which built-in exception should I raise?
    answer: ValueError for a value of the right type but the wrong content, TypeError for the wrong type, KeyError or IndexError for a missing item, and NotImplementedError for an unfinished path.
  - question: What does raise from do?
    answer: It records the original exception as the cause of the new one, so the traceback shows both. Without it the first error is still shown, but as context rather than cause, which reads as less deliberate.
  - question: How do I re-raise the exception I just caught?
    answer: A bare raise inside the except block. It preserves the original traceback, whereas raising a new copy of the same exception loses where it came from.
---

`raise` reports a problem and stops the current function.

:::syntax
```python
raise SomeError("a message naming the bad value")
raise SomeError(...) from original_error     # keep the cause
raise                                        # re-raise the current one
```
:::

## Which exception to raise

| Situation | Raise |
| --- | --- |
| Right type, wrong content | `ValueError` |
| Wrong type altogether | `TypeError` |
| A missing key or index | `KeyError` / `IndexError` |
| An unfinished code path | `NotImplementedError` |
| A rule specific to your program | Your own `Exception` subclass |

## Raising a built-in

```python age.py
def set_age(years):
    if not isinstance(years, int):
        raise TypeError(f"years must be an int, got {type(years).__name__}")
    if years < 0:
        raise ValueError(f"years must not be negative, got {years}")
    return years

print(set_age(30))

try:
    set_age(-1)
except ValueError as error:
    print("ValueError:", error)

try:
    set_age("30")
except TypeError as error:
    print("TypeError:", error)
```

```output
30
ValueError: years must not be negative, got -1
TypeError: years must be an int, got str
```

:::tip
Note what those messages contain: what was expected, **and what was actually
received**. A message reading "invalid input" costs the reader a debugging
session.
:::

## Your own exception type

```python
class ConfigError(Exception):
    """Raised when the configuration cannot be used."""

def load(config):
    if "host" not in config:
        raise ConfigError("missing required key: host")
    return config["host"]

print(load({"host": "db.local"}))

try:
    load({})
except ConfigError as error:
    print("ConfigError:", error)
except Exception:
    print("not reached")
```

```output
db.local
ConfigError: missing required key: host
```

A custom class is worth it when callers need to catch **your** failures without
also catching every `ValueError` in the standard library.

## Why it works

Raising creates an exception object and hands control to the nearest matching
handler up the call stack.

The value of that over returning `None` is **where the problem gets reported**:

```python
def parse_port(raw):
    return None if not raw.isdigit() else int(raw)

def connect(raw):
    port = parse_port(raw)
    return f"connecting on {port + 1}"

try:
    connect("abc")
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: unsupported operand type(s) for +: 'NoneType' and 'int'
```

That error names `+`, `NoneType` and `int` — and says nothing about `"abc"`, the
actual cause, which is two functions away.

Raise instead, and the report arrives at the scene:

```python
def parse_port(raw):
    if not raw.isdigit():
        raise ValueError(f"port must be digits, got {raw!r}")
    return int(raw)

try:
    parse_port("abc")
except ValueError as error:
    print("ValueError:", error)
```

```output
ValueError: port must be digits, got 'abc'
```

:::note
`{raw!r}` uses `repr`, which shows the quotes — so `'abc'` and `'abc '` are
distinguishable in the message. Use `!r` for every value you put in an error.
:::

## Chaining with raise from

```python
class ConfigError(Exception):
    pass

def load(raw):
    try:
        return int(raw)
    except ValueError as error:
        raise ConfigError(f"bad port in config: {raw!r}") from error

try:
    load("abc")
except ConfigError as error:
    print("ConfigError:", error)
    print("caused by:", type(error.__cause__).__name__, error.__cause__)
```

```output
ConfigError: bad port in config: 'abc'
caused by: ValueError invalid literal for int() with base 10: 'abc'
```

The caller gets your meaningful error, and the traceback still shows the original
underneath it.

## Re-raising

```python
def process(value):
    try:
        return 10 / value
    except ZeroDivisionError:
        print("logging the failure")
        raise                      # bare: keeps the original traceback

try:
    process(0)
except ZeroDivisionError as error:
    print("caller saw:", error)
```

```output
logging the failure
caller saw: division by zero
```

A bare `raise` inside `except` re-raises the exception being handled, with its
traceback intact.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning `None` for an error | It travels until it causes a confusing failure elsewhere | `raise` at the point of the problem |
| A message with no values in it | "Invalid input" tells the reader nothing | Include the value with `!r` |
| `raise Exception(...)` | Callers must catch everything | Pick a specific type |
| `raise Exception(error)` instead of `from error` | You lose the cause chain and the traceback | `raise NewError(...) from error` |

## Practice

```python
def head(items):
    if not items:
        raise ValueError("head() of an empty sequence")
    return items[0]

for case in ([1, 2], []):
    try:
        print(head(case))
    except ValueError as error:
        print("ValueError:", error)
```

<details><summary>Answer</summary>

`1`, then `ValueError: head() of an empty sequence`. Compare with returning
`None` for the empty case: the caller would then do `head([]) + 1` and get a
`TypeError` about `NoneType`, naming neither `head` nor the empty list.

</details>

:::keypoints
- `raise` reports the problem where it happened, instead of letting `None` travel.
- Pick the specific built-in type, or define your own `Exception` subclass.
- Put the offending value in the message, with `!r`.
- `raise ... from error` keeps the original cause in the traceback.
- A bare `raise` inside `except` re-raises with the traceback intact.
:::
