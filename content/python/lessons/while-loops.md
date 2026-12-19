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

A `while` loop repeats its block for as long as the condition is true. It is the
loop to use when you do not know in advance how many times you need to go round.

## A counter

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

The condition is tested **before** each pass, including the first. Set `n = 0` and
the body never runs at all.

## A sentinel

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

## while True with a break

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

This is the Python equivalent of a do-while, and the normal shape for validating
input: the test that ends the loop sits naturally in the middle of the body rather
than being forced to the top.

## Why it works

A `while` loop is the simplest control structure there is: test, run the body,
test again. Nothing advances on its own — which is the whole difference from a
`for` loop and the source of the one classic bug.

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

Without that `break`, nothing in the body changes `n`, so `n > 0` is true forever
and the program hangs with no error and no output. A `for` loop cannot do this,
because advancing is built into it.

So every `while` loop needs an answer to one question: **what in the body makes
the condition eventually false?** If you cannot point at it, you have an infinite
loop.

## Common mistakes

**Forgetting to advance the counter.** The loop hangs. Check that the variable in
the condition is changed somewhere in the body.

**Changing the wrong variable.** `while n > 0:` with `i -= 1` inside is the same
bug wearing a disguise.

**Using `while` to walk a list by index.** `while i < len(items):` with manual
indexing is more code and more risk than `for item in items:`.

**Modifying the list you are testing in a way that never empties it.** `pop(0)`
shrinks it; `append` inside the same loop may not.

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
