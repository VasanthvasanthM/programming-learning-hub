---
title: Lambda — small anonymous functions
description: What a lambda can and cannot contain, where it genuinely helps, and the late-binding trap that makes a list of lambdas all return the same value.
kind: lesson
track: python
block: D · Functions
order: 28
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A lambda is a function written in one expression with no name. It is useful as a short argument to sort, filter or map — and a poor substitute for def anywhere the logic needs a name or more than one line.
faq:
  - question: When should I use a lambda instead of def?
    answer: When the function is one short expression passed straight to another function, such as a sort key. If you assign it to a name, use def instead — you get a real name in tracebacks for free.
  - question: Can a lambda have an if?
    answer: Only the expression form — lambda n: "even" if n % 2 == 0 else "odd". It cannot contain statements, so no assignment, no loop, no try.
  - question: Why do all my lambdas in a loop return the same value?
    answer: Because the lambda looks the variable up when it runs, not when it is created, and by then the loop has finished. Capture the value with a default argument, as in lambda x, n=n.
  - question: Is lambda slower than def?
    answer: No. They produce the same kind of function object; the only differences are the missing name and the single-expression restriction.
---

A `lambda` is a function with no name, written in a single expression.

:::syntax
```python
lambda parameters: expression
```

One expression. No statements, no `return`, no multiple lines.
:::

## The same function, two ways

```python lambda.py
def double_def(n):
    return n * 2

double_lambda = lambda n: n * 2

print(double_def(5), double_lambda(5))
print(type(double_lambda).__name__)
```

```output
10 10
function
```

Both produce a function object. The lambda version has no name of its own, which
matters when something goes wrong.

## Where it earns its place

```python
people = [("ana", 31), ("ravi", 24), ("mei", 29)]

print(sorted(people, key=lambda person: person[1]))
print(max(people, key=lambda person: person[1]))
print(list(filter(lambda n: n % 2 == 0, [1, 2, 3, 4])))
print(list(map(lambda n: n * n, [1, 2, 3])))
```

```output
[('ravi', 24), ('mei', 29), ('ana', 31)]
('ana', 31)
[2, 4]
[1, 4, 9]
```

The `sorted(key=...)` case is the one you will use most: a tiny function that
exists only to say which part to sort on.

| Task | Prefer |
| --- | --- |
| A sort or `max`/`min` key | `lambda` |
| Transform every item | A comprehension |
| Keep some items | A comprehension |
| Anything with a name worth having | `def` |

For `filter` and `map`, a comprehension is usually clearer:

```python
numbers = [1, 2, 3, 4]
print([n for n in numbers if n % 2 == 0])
print([n * n for n in numbers])
```

```output
[2, 4]
[1, 4, 9, 16]
```

## What it cannot do

```python
# lambda n: 
#     total = n * 2      <- assignment is a statement: not allowed
#     return total

conditional = lambda n: "even" if n % 2 == 0 else "odd"
print(conditional(4), conditional(5))
```

```output
even odd
```

One expression only: no assignment, no loop, no `try`, no multiple lines. The
conditional *expression* is allowed, because it is an expression.

## Why it works — and the late-binding trap

A lambda's body is evaluated when it is **called**, and names inside it are looked
up at that moment — not when the lambda was written.

```python
makers = []
for n in [1, 2, 3]:
    makers.append(lambda: n)

print([m() for m in makers])
```

```output
[3, 3, 3]
```

:::warning
All three return `3`. Each lambda looks up `n` when called, and by then the loop
has finished with `n` at 3.

The lambdas did not capture the **value**. They captured the **variable**.
:::

Bind the value at creation time with a default argument:

```python
makers = []
for n in [1, 2, 3]:
    makers.append(lambda n=n: n)

print([m() for m in makers])
```

```output
[1, 2, 3]
```

`n=n` is evaluated when the lambda is created, which freezes that pass's value.

:::note
The same trap and the same fix apply to nested `def` functions. This is about
closures, not about `lambda`.
:::

## Why a name still helps

```python
named = lambda n: n * 2

def also_named(n):
    return n * 2

print(named.__name__, also_named.__name__)
```

```output
<lambda> also_named
```

Every lambda is called `<lambda>`. That is what you see in a traceback, in a
profiler and in a debugger — so a file with twenty of them tells you nothing about
which one failed. A `def` costs one extra line and names itself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `f = lambda x: ...` | A `def` with worse tracebacks — style checkers flag it | Write `def f(x):` |
| Expecting a loop to capture values | Every lambda sees the final value | `lambda n=n:` |
| `map`/`filter` plus `lambda` | Longer than the alternative | A comprehension |
| `lambda x: print(x) or x` | A statement smuggled into an expression | The logic wants a `def` |

## Practice

```python
words = ["banana", "fig", "cherry"]
print(sorted(words, key=lambda w: len(w)))
print(sorted(words, key=len))
```

<details><summary>Answer</summary>

Both print `['fig', 'cherry', 'banana']`. The second is better: when the lambda
does nothing but call one function, pass that function directly.

</details>

:::keypoints
- A lambda is one expression, with no name and no statements.
- Its best use is a short `key=` argument to `sorted`, `max` or `min`.
- Assigning a lambda to a name is a worse `def`.
- Closures capture the **variable**, not the value — use `lambda n=n:` in a loop.
:::
