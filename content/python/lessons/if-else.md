---
title: if, elif and else
description: How Python decides which branch to run, what counts as true, and why the order of your conditions changes the answer — with runnable examples.
kind: lesson
track: python
block: B · Control flow
order: 9
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: An if runs its block when its condition is truthy. elif branches are tested in order and only the first match runs. else catches everything left. The colon and the indentation are what mark the block.
faq:
  - question: Why does only the first matching elif run?
    answer: Because if, elif and else form one chain, not separate statements. Python tests each condition in order and stops at the first that is true. Writing separate if statements instead tests all of them.
  - question: What counts as true in a condition?
    answer: Anything except zero, the empty string, empty list, tuple, dict or set, None, and False. So if items: is the normal way to ask whether a list has anything in it.
  - question: Is there a ternary in Python?
    answer: Yes, written in reading order — status = "on" if enabled else "off". Keep it to one short line; nested ternaries are far harder to read than an if block.
  - question: Why do I get an IndentationError after an if?
    answer: A line ending in a colon must be followed by an indented line. If you genuinely want an empty branch, write pass, which is a statement that does nothing.
---

An `if` chooses whether to run a block of code.

The condition goes before the colon. The block is everything indented under it.

:::syntax
```python
if condition:
    ...
elif other_condition:
    ...
else:
    ...
```
:::

## The shape of it

```python grade.py
score = 72

if score >= 90:
    print("excellent")
elif score >= 60:
    print("pass")
else:
    print("fail")
```

```output
pass
```

Three rules do all the work:

1. The condition ends with a **colon**.
2. The block is **indented** four spaces.
3. The chain stops at the **first** branch that matches.

:::note
`elif` is Python's spelling of "else if". There is no limit on how many you chain,
and `else` is optional.
:::

## Order matters

```python
score = 95

if score >= 60:
    print("pass")
elif score >= 90:
    print("excellent")
```

```output
pass
```

The `elif` never runs. 95 is also ≥ 60, and the chain stopped at the first true
condition.

:::warning
Put the **narrowest** condition first. A chain tested widest-first silently never
reaches its later branches — and it produces no error, just a wrong answer.
:::

Separate `if` statements are tested independently:

```python
score = 95

if score >= 60:
    print("pass")
if score >= 90:
    print("excellent")
```

```output
pass
excellent
```

| You want | Write |
| --- | --- |
| Exactly one branch to run | One `if` / `elif` / `else` chain |
| Each question answered on its own | Separate `if` statements |

## Truthiness

```python
items = []
name = ""
count = 0

if items:
    print("has items")
if not name:
    print("name is empty")
if count:
    print("never printed")
print("done")
```

```output
name is empty
done
```

`if items:` is the normal, idiomatic way to ask whether a list has anything in it —
shorter than `len(items) > 0`, and what every Python reader expects.

## Why it works

Python evaluates the expression after `if`, then asks the resulting object whether
it is truthy. Every object can answer:

| Object | Falsy when |
| --- | --- |
| Number | It is zero |
| `str`, `list`, `tuple`, `dict`, `set` | It is empty |
| `None` | Always |
| Anything else | Never — it is truthy |

That is why `if items:` works unchanged on a list, a string, a dict and a set.

It is also the trap, because "empty" and "missing" become indistinguishable:

```python
def describe(value):
    if value:
        return "has a value"
    return "empty or missing"

print(describe([1]), describe([]), describe(0), describe(None))
```

```output
has a value empty or missing empty or missing empty or missing
```

A legitimate `0` is reported as missing.

:::tip
When the difference matters, test for it exactly: `if value is not None:`.
:::

## The one-line form

:::syntax
```python
value_if_true if condition else value_if_false
```
:::

```python
enabled = True
status = "on" if enabled else "off"
print(status)
```

```output
on
```

It reads in the order it happens: the value, the condition, the alternative. Fine
for one short line, poor for anything longer.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `if x = 5:` | `SyntaxError` | `==` compares; `=` assigns |
| Treating `0` or `""` as missing | A real zero is handled as absent | `if value is not None:` |
| `if x == True:` | Breaks for truthy values that are not literally `True` | `if x:` |
| `if 0 < x and x < 10:` | Works, but says it twice | `if 0 < x < 10:` |
| No indented line after the colon | `IndentationError: expected an indented block` | Indent the body, or write `pass` |

## Practice

```python
value = 0

if value:
    print("truthy")
elif value == 0:
    print("exactly zero")
else:
    print("something else")
```

<details><summary>Answer</summary>

`exactly zero`. `0` is falsy so the first branch is skipped, and the `elif` is the
first condition that is true. Note how easily the first branch could have been
intended to catch "has a value" and quietly failed for a real zero.

</details>

:::keypoints
- A chain of `if` / `elif` / `else` runs **one** branch — the first that matches.
- Separate `if` statements each run independently.
- Narrowest condition first, or later branches become unreachable.
- Truthiness means empty and zero are false; use `is not None` to tell empty from missing.
- `a if cond else b` is the one-line form, for short lines only.
:::
