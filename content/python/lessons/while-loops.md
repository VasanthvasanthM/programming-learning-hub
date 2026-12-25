---
title: while loops
description: When to use while instead of for, how to avoid an infinite loop, and the two patterns — a counter and a sentinel — that cover almost every real use.
kind: lesson
track: python
block: B · Control flow
order: 10
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A while loop repeats its block for as long as its condition stays true. Use it when you do not know in advance how many times to repeat — otherwise a for loop says what you mean more clearly.
faq:
  - question: When should I use while instead of for?
    answer: When the number of repetitions is not known in advance — waiting for valid input, retrying until something succeeds, or consuming a queue. If you are counting through a known collection, for is clearer.
  - question: How do I stop an infinite loop I started by accident?
    answer: Press Ctrl-C in the terminal, which raises KeyboardInterrupt and stops the program. If it is in a browser playground, reload the page.
  - question: What does while True mean?
    answer: Loop forever, until something inside calls break or returns. It is a normal and readable pattern when the exit condition is awkward to write at the top, such as validating input.
  - question: Does Python have a do-while?
    answer: No. The usual equivalent is while True with the test at the bottom and a break, which runs the body at least once.
---

A `while` loop repeats its block for as long as the condition is true.

Use it when you do **not** know in advance how many times you need to go round.
When you do, a `for` loop says what you mean more clearly.

:::syntax
```python
while condition:
    ...
```
:::

| Situation | Loop to use |
| --- | --- |
| Go through a known collection | `for` |
| Repeat a known number of times | `for` with `range()` |
| Wait for valid input | `while` |
| Retry until something succeeds | `while` |
| Drain a queue | `while` |

## Pattern 1 — a counter

```python countdown.py
n = 3
while n > 0:
    print(n)
    n -= 1
print("go")
```

```output
3
2
1
go
```

:::note
The condition is tested **before** each pass, including the first. Set `n = 0` and
the body never runs at all.
:::

## Pattern 2 — a sentinel

```python
queue = ["a", "b", "c"]
while queue:
    item = queue.pop(0)
    print("handling", item)
print("queue empty")
```

```output
handling a
handling b
handling c
queue empty
```

Here the condition is the list itself: a non-empty list is truthy, an empty one is
falsy, so the loop ends when the work runs out.

## Pattern 3 — while True with a break

```python
attempts = ["", "abc", "42"]
i = 0

while True:
    raw = attempts[i]
    i += 1
    if raw.isdigit():
        print("got", int(raw))
        break
    print("not a number:", repr(raw))
```

```output
not a number: ''
not a number: 'abc'
got 42
```

This is Python's equivalent of a do-while, and the normal shape for validating
input: the test that ends the loop sits naturally in the middle of the body
instead of being forced to the top.

## Why it works

A `while` loop is the simplest control structure there is: test, run the body,
test again.

**Nothing advances on its own.** That is the whole difference from a `for` loop,
and the source of the one classic bug.

```python
n = 3
while n > 0:
    print(n)
    # n -= 1 is missing
    break        # here only so this page terminates
print("stopped")
```

```output
3
stopped
```

Without that `break`, nothing in the body changes `n`, so `n > 0` is true forever.
The program hangs — no error, no output, no clue.

:::warning
Every `while` loop needs an answer to one question: **what in the body makes the
condition eventually false?**

If you cannot point at it, you have an infinite loop. A `for` loop cannot have
this bug, because advancing is built into it.
:::

:::tip
Started one by accident? Press **Ctrl-C** in the terminal to stop the program. In
a browser playground, reload the page.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting to advance the counter | The loop hangs forever | Check the condition's variable changes in the body |
| Changing the wrong variable | Same hang, in disguise — `while n > 0:` with `i -= 1` inside | Read the condition and the body together |
| `while i < len(items):` with manual indexing | More code, more risk | `for item in items:` |
| Growing the list you are draining | It may never empty | `pop(0)` shrinks it; an `append` inside can outpace that |

## Practice

```python
total = 0
n = 5
while n:
    total += n
    n -= 1
print(total)
```

<details><summary>Answer</summary>

`15` — that is 5+4+3+2+1. `while n:` relies on truthiness: the loop ends when `n`
reaches `0`, because zero is falsy. It would run forever for a negative starting
value, since `-1` is truthy.

</details>

:::keypoints
- `while` repeats while its condition is true, and tests **before** each pass.
- Use it when the number of repetitions is unknown; otherwise prefer `for`.
- Three patterns cover nearly everything: a counter, a sentinel, and `while True` with a `break`.
- The body must change what the condition reads, or the program hangs silently.
:::
