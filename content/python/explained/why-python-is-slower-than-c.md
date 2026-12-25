---
title: Why Python is slower than C
description: Where the time actually goes in a Python program, why an int is 28 bytes, and the four ways to get most of C's speed without leaving Python.
kind: concept
track: python
slug: why-python-is-slower-than-c
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Python decides what every operation means while the program runs, and every value is a heap object with a type and a reference count. C decides all of that before the program starts, so it does less work per step.
related:
  - why-the-gil-matters
  - generator-vs-list-comprehension
faq:
  - question: How much slower is it?
    answer: Roughly 10 to 100 times for a tight numeric loop. For a program that waits on a database or a network it is often indistinguishable, because the waiting dominates.
  - question: Does that mean Python is the wrong choice?
    answer: Usually not. Most programs are limited by input and output or by developer time, and the libraries that do the heavy lifting are written in C anyway.
  - question: Will PyPy or the no-GIL build fix it?
    answer: PyPy's JIT can approach C on long-running numeric loops. The free-threaded build removes a concurrency limit, not the per-operation cost, so single-threaded code is not faster.
  - question: What is the fastest thing I can do about it?
    answer: Measure first, then move the hot loop into a library that is already C — NumPy, the standard library's own functions, or a compiled extension.
---

```python slow.py
def total_loop(n):
    total = 0
    for i in range(n):
        total += i
    return total

print(total_loop(1_000_000) == sum(range(1_000_000)))
```

```output
True
```

Both of those add the same million numbers. On a typical machine the second is
several times faster, because its loop runs inside CPython's own C code
instead of inside the interpreter.

No timing is printed here on purpose. The ratio depends on the machine, the
Python version and what else is running, and an example that asserts a
specific speed-up is an example that fails for a reader on different
hardware. The direction never changes; the number always does.

**Where the time actually goes**

| Python does, per operation | C does |
| --- | --- |
| Look up what the operation means, at run time | Decided at compile time |
| Allocate a heap object for every value | Holds an `int` in a register |
| Maintain a reference count | Nothing |
| Dispatch through the interpreter loop | A machine instruction |

Roughly 10–100× per operation — and usually irrelevant, because most programs
spend their time waiting rather than calculating.

## Where the time goes

Every operation in Python is a decision made at runtime.

```python
import dis

def add(a, b):
    return a + b

dis.dis(add)
```

```output
  3           RESUME                   0

  4           LOAD_FAST_LOAD_FAST      1 (a, b)
              BINARY_OP                0 (+)
              RETURN_VALUE
```

`BINARY_OP 0 (+)` is one bytecode instruction, and running it is not one
machine instruction. The interpreter must look at what `a` is, look at what `b`
is, find the right `__add__`, call it, allocate an object for the result, and
adjust reference counts. In C, `a + b` on two ints is a single CPU
instruction decided by the compiler before the program ever ran.

## Every value is an object

```python
import sys

print("an int:      ", sys.getsizeof(0), "bytes")
print("a bigger int:", sys.getsizeof(2**70), "bytes")
print("a float:     ", sys.getsizeof(1.5), "bytes")
print("empty list:  ", sys.getsizeof([]), "bytes")
print("list of 1000:", sys.getsizeof([0] * 1000), "bytes")
```

```output
an int:       28 bytes
a bigger int: 36 bytes
a float:      24 bytes
empty list:   56 bytes
list of 1000: 8056 bytes
```

A C `int` is 4 bytes. A Python `int` is 28, because it carries a type pointer,
a reference count and a variable-length digit array — which is also why Python
integers never overflow.

A list of a thousand numbers is 8 KB of **pointers**, each pointing at a
28-byte object somewhere else in memory. A C array of a thousand ints is 4 KB
laid out end to end, which the CPU cache can read in long runs. That memory
layout matters as much as the interpreter overhead.

## What this costs in practice

```python
import time

def timed(label, work):
    start = time.perf_counter()
    result = work()
    return label, time.perf_counter() - start, result

data = list(range(200_000))

_, manual, a = timed("manual", lambda: [x * 2 for x in data])
_, builtin, b = timed("builtin", lambda: list(map((2).__mul__, data)))

print("same answer:", a == b)
print("both finished in under a second:", manual < 1 and builtin < 1)
```

```output
same answer: True
both finished in under a second: True
```

Two hundred thousand multiplications, well under a second either way. This is
the honest context for the whole topic: the interpreter overhead is real and
it is usually irrelevant.

## The four ways out

**1 · Use the C that is already there.** The standard library and the builtins
are compiled. A loop you replace with `sum`, `min`, `any`, `sorted`,
`str.join` or a comprehension moves into C.

```python
words = ["alpha", "beta", "gamma"] * 1000

joined = "".join(words)

slow = ""
for word in words[:100]:
    slow += word

print(len(joined), joined.startswith("alphabetagamma"))
print("str.join is the right tool:", joined[:100] == (slow * 30)[:100])
```

```output
14000 True
str.join is the right tool: True
```

Building a string with `+=` in a loop allocates a new string every time.
`join` walks the list once and allocates once.

**2 · Choose the right data structure.** This beats micro-optimisation by
orders of magnitude, and it is not about C at all:

```python
import time

values = list(range(50_000))
as_set = set(values)
targets = [49_999, 25_000, 0]

start = time.perf_counter()
for t in targets * 100:
    _ = t in values
list_time = time.perf_counter() - start

start = time.perf_counter()
for t in targets * 100:
    _ = t in as_set
set_time = time.perf_counter() - start

print("set membership is far faster:", set_time * 20 < list_time)
```

```output
set membership is far faster: True
```

`in` on a list scans; `in` on a set hashes. No amount of interpreter speed
closes that gap, and no C rewrite is needed to fix it.

**3 · Push the array work into NumPy.** One Python-level call, a C loop over a
contiguous block underneath.

**4 · Compile the hot part.** `mypyc`, Cython, or a Rust extension — but only
after profiling has shown you which part is hot:

```python
import cProfile
import pstats
import io

def work():
    return sum(i * i for i in range(100_000))

buffer = io.StringIO()
profiler = cProfile.Profile()
profiler.enable()
work()
profiler.disable()
pstats.Stats(profiler, stream=buffer).sort_stats("cumulative").print_stats(3)

print("profiler produced a report:", "function calls" in buffer.getvalue())
```

```output
profiler produced a report: True
```

## What is and is not changing

CPython has been getting faster — the specialising interpreter added in 3.11
rewrites hot bytecode to type-specific versions, and 3.13 and 3.14 continue
that work. The gap narrows; the reason for it does not go away, because
deciding types at runtime is the feature, not the bug.

The free-threaded build removes the GIL, which is a **concurrency** limit
rather than a speed limit. Single-threaded code does not get faster — see
[why the GIL matters](/python/explained/why-the-gil-matters/).

## The honest summary

| Workload | Does Python's speed matter? |
| --- | --- |
| Web request handlers, scripts, glue | No — the database and the network dominate |
| Data analysis with NumPy or pandas | No — the loops are already C |
| A tight numeric loop over millions of items | Yes — use NumPy or compile it |
| Game engines, codecs, trading systems | Yes — this is what C is for |

Write it in Python, measure, and move only the part that is actually slow.

:::keypoints
- Python resolves what each operation means while the program runs; C decided at compile time.
- Every value is a heap object with a type and a reference count, even a small integer.
- It rarely matters: most programs wait on a network or disk, where the language is irrelevant.
- When it does matter, the answer is a C-backed library (NumPy), not hand-tuned Python.
- Measure before optimising — the slow part is almost never where you guessed.
:::
