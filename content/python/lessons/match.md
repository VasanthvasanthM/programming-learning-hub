---
title: match — structural pattern matching
description: What match does that a chain of elif cannot, how patterns bind variables, and the capitalisation trap that silently matches everything.
kind: lesson
track: python
block: B · Control flow
order: 14
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: match compares a value against patterns and runs the first that fits. Unlike a switch in other languages it matches the shape of data — lists, dicts and objects — and binds parts of it to names as it goes.
faq:
  - question: Is match just a switch statement?
    answer: No. A switch compares values; match compares shapes. It can destructure a list or a dictionary and bind the pieces to names in the same step, which is why it exists at all.
  - question: Why does my case name match everything?
    answer: A bare lowercase name is a capture pattern — it matches anything and binds it. To compare against a constant, use a dotted name such as Colour.RED or a literal.
  - question: What Python version do I need?
    answer: 3.10 or newer. On older versions it is a SyntaxError, so a library that must support 3.9 cannot use it.
  - question: Do I need a default case?
    answer: Not necessarily — if nothing matches, the whole match simply does nothing. Add case _ when silence would hide a bug.
---

`match` compares a value against a series of patterns and runs the first one that
fits. It arrived in Python 3.10.

:::syntax
```python
match value:
    case pattern:
        ...
    case _:
        ...
```
:::

| Pattern | Matches |
| --- | --- |
| `case 200:` | The literal `200` |
| `case 500 \| 502:` | Either literal |
| `case [a, b]:` | A two-item sequence, binding both |
| `case [first, *rest]:` | Any non-empty sequence |
| `case {"type": t}:` | A mapping with that key, binding the value |
| `case int():` | Any integer |
| `case int() if n > 0:` | Any integer, with an extra condition |
| `case _:` | Anything — the catch-all |

## Matching literals

```python status.py
def describe(code):
    match code:
        case 200:
            return "ok"
        case 404:
            return "not found"
        case 500 | 502 | 503:
            return "server error"
        case _:
            return "something else"

print(describe(200), describe(502), describe(301))
```

```output
ok server error something else
```

So far this is a tidier `elif` chain.

## Matching shapes

This is the part an `elif` chain cannot do cleanly:

```python
def handle(event):
    match event:
        case {"type": "click", "x": x, "y": y}:
            return f"click at {x},{y}"
        case {"type": "key", "name": name}:
            return f"key {name}"
        case [first, *rest]:
            return f"list starting with {first}, {len(rest)} more"
        case _:
            return "unknown"

print(handle({"type": "click", "x": 3, "y": 9}))
print(handle({"type": "key", "name": "esc"}))
print(handle([1, 2, 3]))
```

```output
click at 3,9
key esc
list starting with 1, 2 more
```

Each pattern checks the structure **and** pulls the pieces out into names in one
step. Writing that with `if` would need a type check, a key check and three
lookups per branch.

## Guards

```python
def size(n):
    match n:
        case int() if n < 0:
            return "negative"
        case 0:
            return "zero"
        case int() if n > 100:
            return "large"
        case int():
            return "small"
        case _:
            return "not a number"

print(size(-5), size(0), size(7), size(500), size("x"))
```

```output
negative zero small large not a number
```

`int()` is a class pattern — it matches any integer — and the `if` after it is a
**guard**, an extra condition that must also hold.

## Why it works

A pattern is not an expression that is evaluated and compared. It is a
**description of a shape**, and Python walks the value against it.

That is why the single most common mistake exists.

:::warning
A bare lowercase name in a pattern is **not** a comparison against a variable of
that name. It is a **capture**: it matches anything, and binds it.
:::

Python protects you from the worst version. If a capture is followed by other
cases, they could never run, so the compiler refuses the file outright:

```python
expected = 404

def check(code):
    match code:
        case expected:            # NOT a comparison!
            return "matched expected"
        case _:
            return "something else"

print(check(404), check(200))
```

```output
  File "patterns.py", line 5
    case expected:            # NOT a comparison!
         ^^^^^^^^
SyntaxError: name capture 'expected' makes remaining patterns unreachable
```

That is a good error — it names the problem exactly. But it only fires when the
capture makes something else unreachable. Put the capture **last** and the file
compiles, then quietly matches everything:

```python
expected = 404

def check(code):
    match code:
        case 200:
            return "ok"
        case expected:            # still a capture, still matches anything
            return "matched expected"

print(check(200), check(999))
```

```output
ok matched expected
```

`999` is not 404, and it still reported a match.

To compare against a constant, the pattern must be a **dotted name** or a literal:

```python
class Code:
    EXPECTED = 404

def check(code):
    match code:
        case Code.EXPECTED:
            return "matched expected"
        case _:
            return "something else"

print(check(404), check(200))
```

```output
matched expected something else
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A bare name used as a constant | It captures instead of comparing — matching everything | A dotted name (`Code.EXPECTED`), a literal, or a guard |
| Expecting fall-through | Only one case runs; there is no `break` | Combine with `\|` if you want shared handling |
| Using it on Python 3.9 or older | `SyntaxError`, not a runtime failure | Keep an `if` chain if you must support 3.9 |
| Reaching for it instead of `if` | More machinery than two value comparisons need | `match` earns its place when taking data apart |

:::note
If nothing matches, the whole `match` simply does nothing — no error. Add
`case _:` whenever that silence would hide a bug.
:::

## Practice

```python
point = (0, 7)

match point:
    case (0, 0):
        print("origin")
    case (0, y):
        print(f"on the y axis at {y}")
    case (x, 0):
        print(f"on the x axis at {x}")
    case (x, y):
        print(f"at {x},{y}")
```

<details><summary>Answer</summary>

`on the y axis at 7`. The first pattern needs both to be zero. The second matches
because the first element is literally 0, and binds the second to `y`. Order
matters: the last pattern would match anything, so it must come last.

</details>

:::keypoints
- `match` compares **shapes**, not just values, and binds the pieces as it goes.
- A bare lowercase name is a capture that matches anything — use a dotted name or literal for a constant.
- Guards (`case int() if n > 0:`) add a condition to a pattern.
- Only one case runs; an unmatched value falls through silently unless you add `case _:`.
- Needs Python 3.10 or newer.
:::
