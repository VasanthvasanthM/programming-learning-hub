---
title: "ValueError: invalid literal for int() with base 10"
description: Why int() rejects text that looks like a number, what the quoted value is really telling you, and how to convert input safely.
kind: error
track: python
slug: valueerror-invalid-literal
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: int() was given text that is not a whole number. The quoted value in the message is exactly what it received — print it with repr and the cause is usually visible immediately, because it is nearly always a decimal point, a newline or an empty string.
related:
  - typeerror-concatenate-str-int
  - keyerror
faq:
  - question: Why does int("3.7") fail when the number is obviously valid?
    answer: Because int() parsing text accepts only a whole number. Use int(float("3.7")), which truncates to 3, and decide deliberately whether truncating or rounding is what you want.
  - question: What does base 10 mean in the message?
    answer: It is the number base int() was parsing in, which is 10 unless you asked for another. int("ff", 16) reads hexadecimal. The phrase is not a hint about your bug.
  - question: How do I check before converting?
    answer: For simple cases "123".isdigit() works, but it rejects minus signs and decimals. The usual approach is to try the conversion and catch ValueError, which also covers input you did not anticipate.
  - question: Why is my error about an empty string?
    answer: Because something upstream produced nothing — a blank line in a file, an empty form field, or a split that produced an empty piece. The fix belongs there, not at the conversion.
---

```python age.py
age = int("thirty")
```

```output
Traceback (most recent call last):
  File "age.py", line 1, in <module>
    age = int("thirty")
ValueError: invalid literal for int() with base 10: 'thirty'
```

The quoted part is **exactly** what `int()` received. Read it carefully — the
quotes are doing real work.

**Which cause is yours?**

| What the text contains | Likely cause | Jump to |
| --- | --- | --- |
| A decimal point — `"3.7"` | `int()` accepts whole numbers only | [Cause 1](#cause-1-it-is-a-decimal) |
| Nothing, or only spaces | An empty or blank string | [Cause 2](#cause-2-the-string-is-empty-or-blank) |
| What looks like digits | An invisible character | [Cause 3](#cause-3-invisible-characters) |
| Anything a person typed | [Convert it safely](#converting-input-safely) | — |

## What int() will and will not accept

```python
print(int("42"), int("  42  "), int("-7"), int("+3"))

for bad in ("3.7", "", " ", "1,000", "12a", "thirty"):
    try:
        int(bad)
    except ValueError as error:
        print(f"{bad!r:>10} -> {error}")
```

```output
42 42 -7 3
     '3.7' -> invalid literal for int() with base 10: '3.7'
        '' -> invalid literal for int() with base 10: ''
       ' ' -> invalid literal for int() with base 10: ' '
   '1,000' -> invalid literal for int() with base 10: '1,000'
     '12a' -> invalid literal for int() with base 10: '12a'
  'thirty' -> invalid literal for int() with base 10: 'thirty'
```

Surrounding spaces are fine. A decimal point, a thousands separator, a trailing
letter and an empty string are not.

## Cause 1 · it is a decimal

```python
print(int(float("3.7")))      # truncates towards zero
print(round(float("3.7")))    # nearest
print(float("3.7"))           # keep it a float
```

```output
3
4
3.7
```

## Cause 2 · the string is empty or blank

```python
rows = ["10", "", "20"]

total = 0
for row in rows:
    try:
        total += int(row)
    except ValueError as error:
        print("skipping:", repr(row), "-", error)
print("total:", total)
```

```output
skipping: '' - invalid literal for int() with base 10: ''
total: 30
```

An empty value almost always means something upstream produced nothing: a blank
line at the end of a file, an unfilled form field, or a split that yielded an
empty piece. Decide there whether it should be skipped, defaulted, or treated
as an error.

## Cause 3 · invisible characters

```python
raw = "42" + chr(10)              # a trailing newline, as a file would give it
print(repr(raw))
print(int(raw))                   # int() tolerates surrounding whitespace

messy = "4" + chr(0x2009) + "2"   # a thin space between the digits
print(repr(messy))
try:
    int(messy)
except ValueError as error:
    print("ValueError:", error)
```

```output
'42\n'
42
'4\u20092'
ValueError: invalid literal for int() with base 10: '4\u20092'
```

A trailing newline is tolerated; a separator *inside* the number is not. This
is why `repr()` matters — `print(messy)` would have shown `4 2` and told you
nothing about which character that space really is. `repr` names it precisely as
`\u2009`, a thin space — the kind of thing that arrives from a spreadsheet or a
web page.

## Converting input safely

```python
def to_int(raw, default=None):
    try:
        return int(raw)
    except (ValueError, TypeError):
        return default

print(to_int("42"), to_int("x"), to_int("x", 0), to_int(None))
```

```output
42 None 0 None
```

Catching `TypeError` too covers `None`, which `int()` rejects with a different
exception.

When the value is required rather than optional, raise with context instead:

```python
def required_int(raw, field):
    try:
        return int(raw)
    except ValueError as error:
        raise ValueError(f"{field} must be a whole number, got {raw!r}") from error

try:
    required_int("abc", "age")
except ValueError as error:
    print("ValueError:", error)
```

```output
ValueError: age must be a whole number, got 'abc'
```

Now the message names the field as well as the value, which is what someone
reading a log needs.

## How to fix it, in 20 seconds

1. Copy the quoted value out of the message.
2. If it has a dot, use `int(float(x))`.
3. If it is empty, fix whatever produced it.
4. If it looks fine, `print(repr(raw))` — there is an invisible character in it.

:::keypoints
- `int()` on text accepts digits, an optional sign and surrounding spaces — nothing else.
- `int("3.7")` fails; `int(float("3.7"))` truncates to `3`.
- `print(repr(raw))` shows the newline, tab or zero-width character you cannot see.
- The quoted value in the message is exactly what was handed over — read it carefully.
- For anything typed by a person, catch `ValueError` rather than testing with `isdigit()`.
:::
