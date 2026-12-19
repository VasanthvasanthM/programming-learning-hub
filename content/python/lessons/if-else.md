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

An `if` chooses whether to run a block of code. The condition goes before the
colon; the block is everything indented under it.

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

Three rules do all the work: the condition ends with a colon, the block is
indented four spaces, and the chain stops at the first branch that matches.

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
condition. Put the **narrowest** condition first.

Contrast that with separate `if` statements, which are tested independently:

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

Both ran, because these are two unrelated questions rather than one chain. Which
you want depends on whether the cases exclude each other.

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

`if items:` is the normal, idiomatic way to ask whether a list has anything in it
— shorter than `len(items) > 0` and what every Python reader expects.

## Why it works

Python evaluates the expression after `if` and then asks the resulting object
whether it is truthy. Every object can answer: numbers are falsy when zero,
containers are falsy when empty, `None` is always falsy, and anything with no
opinion is truthy.

This is why `if items:` works on a list, a string, a dict and a set without
change, and it is also the trap in the next section — because "empty" and
"missing" become indistinguishable:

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

A legitimate `0` is reported as missing. When the difference matters, test for it
exactly: `if value is not None:`.

## The one-line form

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

**Writing `if x = 5:`.** That is assignment. The comparison is `==`, and Python
raises a `SyntaxError` here rather than letting the bug through.

**Treating `0` or `""` as missing.** Use `is None` when you need to distinguish a
real empty value from an absent one.

**`if x == True:`.** Just write `if x:`. The comparison adds nothing and breaks
for truthy values that are not literally `True`.

**Testing a range as `if 0 < x and x < 10:`.** Python chains: `if 0 < x < 10:`.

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
