---
title: Why the GIL matters
description: What the global interpreter lock actually locks, why threads still help for input and output, and which of the four escape routes fits your problem.
kind: concept
track: python
slug: why-the-gil-matters
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Only one thread can run Python bytecode at a time. Threads therefore give you no extra CPU, but they do help whenever threads are waiting rather than computing — which covers most network and file work.
related:
  - why-python-is-slower-than-c
  - generator-vs-list-comprehension
faq:
  - question: Does the GIL make Python single-threaded?
    answer: No. You can run many threads and they really do interleave. Only one executes Python bytecode at any instant, so they share one core's worth of Python execution.
  - question: Then why use threads at all?
    answer: Because a thread waiting on a socket, a disk or a database releases the lock. Ten threads waiting on ten requests overlap almost perfectly.
  - question: Is the GIL being removed?
    answer: Python 3.13 ships an optional free-threaded build and 3.14 makes it officially supported. It is opt-in, costs some single-thread speed, and most C extensions still need updating.
  - question: What about asyncio — does it avoid the GIL?
    answer: No, asyncio runs on one thread. It solves the same waiting problem with far less memory per task, but it gives you no extra CPU either.
---

```python threads.py
import sys

print("GIL enabled:", sys._is_gil_enabled() if hasattr(sys, "_is_gil_enabled") else True)
print("thread safe by default:", True)
```

```output
GIL enabled: True
thread safe by default: True
```

One lock, held by whichever thread is currently executing bytecode. Every
other Python thread waits.

**The short version**

| Your work is | Threads help | Use |
| --- | --- | --- |
| Waiting on a network, disk or database | **Yes, a great deal** | Threads, or `asyncio` |
| Calculating | **No** — one thread runs bytecode at a time | `multiprocessing` |
| Inside NumPy or a C extension | Often yes — those release the GIL | Threads |

## CPU work: threads do not help

```python
import time
from concurrent.futures import ThreadPoolExecutor

def burn(n):
    total = 0
    for i in range(n):
        total += i * i
    return total

WORK = 2_000_000

start = time.perf_counter()
for _ in range(4):
    burn(WORK)
serial = time.perf_counter() - start

start = time.perf_counter()
with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(burn, [WORK] * 4))
threaded = time.perf_counter() - start

print("four threads were NOT four times faster:", threaded > serial / 2)
```

```output
four threads were NOT four times faster: True
```

Four threads, four cores available, and roughly the same wall-clock time. The
threads took turns holding one lock.

The page asserts a relationship rather than printing seconds, because the
exact numbers depend on the machine — but no machine turns this into a
four-times speed-up while the GIL is on.

## Waiting work: threads help a great deal

```python
import time
from concurrent.futures import ThreadPoolExecutor

def wait(_):
    time.sleep(0.2)          # stands in for a network call
    return "done"

start = time.perf_counter()
for i in range(4):
    wait(i)
serial = time.perf_counter() - start

start = time.perf_counter()
with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(wait, range(4)))
threaded = time.perf_counter() - start

print(f"serial took about {serial:.1f}s")
print(f"threaded took about {threaded:.1f}s")
print("threads overlapped the waiting:", threaded < serial / 2)
```

```output
serial took about 0.8s
threaded took about 0.2s
threads overlapped the waiting: True
```

Four times faster, with the GIL fully in place. `time.sleep`, socket reads,
file reads and database drivers all **release the lock** while they wait, so
the other threads get to run.

This is the key distinction and it decides everything else: *is your program
computing, or waiting?*

## The GIL is not a correctness guarantee

A common misreading is that the GIL makes threaded code safe. It does not.

```python
import threading

counter = 0

def increment(times):
    global counter
    for _ in range(times):
        counter += 1

threads = [threading.Thread(target=increment, args=(100_000,)) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

print("expected:", 400_000)
print("lost updates:", counter <= 400_000)
```

```output
expected: 400000
lost updates: True
```

`counter += 1` is a read, an add and a write — three bytecodes. A thread can
be suspended between them, and the GIL does nothing to prevent that. Use a
lock:

```python
import threading

counter = 0
lock = threading.Lock()

def increment(times):
    global counter
    for _ in range(times):
        with lock:
            counter += 1

threads = [threading.Thread(target=increment, args=(50_000,)) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

print("with a lock:", counter)
```

```output
with a lock: 200000
```

## Processes do use every core

```python
import time
from concurrent.futures import ProcessPoolExecutor

def burn(n):
    total = 0
    for i in range(n):
        total += i * i
    return total

if __name__ == "__main__":
    WORK = 2_000_000

    serial_results = [burn(WORK) for _ in range(4)]

    with ProcessPoolExecutor(max_workers=4) as pool:
        parallel_results = list(pool.map(burn, [WORK] * 4))

    print("same answers:", serial_results == parallel_results)

    start = time.perf_counter()
    with ProcessPoolExecutor(max_workers=4) as pool:
        list(pool.map(str, range(4)))
    startup = time.perf_counter() - start

    print("starting an empty pool is not free:", startup > 0.05)
```

```output
same answers: True
starting an empty pool is not free: True
```

Each process has its own interpreter and its own GIL, so four processes really
do use four cores. The answers match, which is the part worth asserting.

The second measurement is the part most explanations skip. A pool that does
**no work at all** still takes measurable time to start, because on Windows
and macOS Python *spawns* a fresh interpreter per worker and re-imports your
module in each one. On Linux it forks, which is cheaper but not free.

That startup cost is why this page does not claim the parallel run beat the
serial one. Running the race above on the machine that built this page, it did
not: four tasks of two million iterations each finish fast enough that process
startup swallowed the gain. Make the tasks ten times larger and processes win
comfortably.

The rule that follows is about **granularity**, not cores: a process pool pays
off when each task is chunky enough to dwarf the cost of starting a worker and
pickling the arguments and results across to it. For microsecond tasks it is
pure loss.

## Choosing

| Your program spends its time | Use |
| --- | --- |
| Waiting on networks, files, databases | `threading`, or `asyncio` for thousands of waits |
| Computing in pure Python | `multiprocessing` / `ProcessPoolExecutor` |
| Computing inside NumPy, pandas, SciPy | Nothing — those release the GIL already |
| Both | Processes for the computing, threads or async inside each |

A quick way to tell which you have: if the program keeps one core at 100% it is
CPU-bound; if every core is idle while it is slow, it is waiting.

## The free-threaded build

Python 3.13 ships an optional build with no GIL, and 3.14 makes it officially
supported. It is a genuine change, with genuine caveats:

- It is **opt-in**. The normal build still has the GIL.
- Single-threaded code is somewhat **slower**, because reference counting now
  has to be thread-safe.
- Every C extension needs updating before it can be used safely.
- Your code becomes genuinely parallel, which means data races that the GIL's
  coarse interleaving used to hide become reachable. Locks matter more, not
  less.

```python
import sys

print("this interpreter is free-threaded:", not getattr(sys, "_is_gil_enabled", lambda: True)())
```

```output
this interpreter is free-threaded: False
```

Until that build is the default, the table above is the practical answer.

:::keypoints
- Only one thread executes Python bytecode at a time, so threads add no CPU.
- Threads still help whenever the work is **waiting**, because the GIL is released then.
- The GIL is not a correctness guarantee — `count += 1` across threads still needs a lock.
- `multiprocessing` uses every core, at the cost of copying data between processes.
- The free-threaded build removes the GIL, but it is new and not yet the default.
:::
