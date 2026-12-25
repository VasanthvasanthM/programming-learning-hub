---
title: async and await — the basics
description: What async actually speeds up, why awaiting in a loop is no faster than blocking, and how gather turns waiting into overlap.
kind: lesson
track: python
block: G · Real code
order: 44
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: async lets one thread work on something else while a task waits for the network or a disk. It does not make computation faster, and awaiting one call after another gains nothing — the speed comes from running several at once with gather.
faq:
  - question: Does async make my code faster?
    answer: Only code that waits. If the work is calculation, async adds overhead and no benefit — that needs multiprocessing. If the work is network or disk, async can overlap hundreds of waits in one thread.
  - question: Why is my async code no faster than before?
    answer: Almost always because you awaited each call in a loop, which just waits in order. Collect the coroutines and pass them to asyncio.gather so they overlap.
  - question: Can I call an async function normally?
    answer: No. Calling it returns a coroutine object and runs nothing. It must be awaited from inside async code, or started with asyncio.run at the top level.
  - question: Is async the same as threads?
    answer: No. Threads are switched by the operating system at any point; async switches only at an await, in one thread. That makes async easier to reason about and useless for CPU-bound work.
---

`async` is about **waiting efficiently**, not about computing faster.

| Your program spends its time | Use |
| --- | --- |
| Waiting on a network or disk | `async` with `gather` |
| Calculating | `multiprocessing` |
| Waiting, in existing blocking libraries | Threads |

:::syntax
```python
async def name():       # defines a coroutine function
    await other()       # waits, yielding to the event loop

asyncio.run(name())     # starts the loop, at the top level
```
:::

## Defining and running

```python wait.py
import asyncio

async def fetch(name, seconds):
    await asyncio.sleep(seconds)          # pretend network call
    return f"{name} done"

async def main():
    result = await fetch("first", 0.01)
    print(result)

asyncio.run(main())
```

```output
first done
```

Inside async code you `await`. At the top level you use `asyncio.run`.

## Calling without awaiting does nothing

```python
import asyncio

async def work():
    return 42

coro = work()
print(type(coro).__name__)
print(asyncio.run(work()))
coro.close()
```

```output
coroutine
42
```

:::warning
Calling an async function builds a coroutine object and runs **none** of the body.
Forgetting the `await` is silent: no error, no work.
:::

## Why it works — the part that actually matters

```python
import asyncio
import time

async def task(name, seconds):
    await asyncio.sleep(seconds)
    return name

async def one_at_a_time():
    start = time.perf_counter()
    for name in ("a", "b", "c"):
        await task(name, 0.05)
    return time.perf_counter() - start

async def all_at_once():
    start = time.perf_counter()
    await asyncio.gather(task("a", 0.05), task("b", 0.05), task("c", 0.05))
    return time.perf_counter() - start

serial = asyncio.run(one_at_a_time())
overlapped = asyncio.run(all_at_once())

print("serial took about 0.15s:", 0.13 < serial < 0.30)
print("overlapped took about 0.05s:", overlapped < 0.12)
print("overlap is faster:", overlapped < serial)
```

```output
serial took about 0.15s: True
overlapped took about 0.05s: True
overlap is faster: True
```

Both versions are `async`:

| Written | Three 50 ms waits take |
| --- | --- |
| `for x in items: await task(x)` | ~150 ms — no faster than blocking code |
| `await asyncio.gather(*tasks)` | ~50 ms — the waits overlap |

:::warning
This is the whole lesson. `async` on its own buys **nothing**. `gather` is where
the time comes from.
:::

The mechanism is **cooperative**: the event loop runs one task until it hits an
`await`, then switches to another that is ready. Nothing is pre-empted — so code
that never awaits blocks everything:

```python
import asyncio
import time

async def blocking():
    time.sleep(0.05)              # NOT awaited — blocks the loop
    return "blocked"

async def polite():
    await asyncio.sleep(0.05)     # yields to the loop
    return "polite"

async def main():
    start = time.perf_counter()
    await asyncio.gather(blocking(), blocking())
    blocked = time.perf_counter() - start

    start = time.perf_counter()
    await asyncio.gather(polite(), polite())
    yielded = time.perf_counter() - start

    print("two blocking calls did not overlap:", blocked > yielded)

asyncio.run(main())
```

```output
two blocking calls did not overlap: True
```

:::warning
`time.sleep` inside a coroutine stops the **entire** event loop. So does any
blocking library call — a synchronous HTTP request, a heavy computation, a
database driver that is not async.
:::

## Results and failures

```python
import asyncio

async def ok(n):
    return n * 2

async def fails():
    raise ValueError("task failed")

async def main():
    print(await asyncio.gather(ok(1), ok(2), ok(3)))

    results = await asyncio.gather(ok(1), fails(), return_exceptions=True)
    print([type(r).__name__ if isinstance(r, Exception) else r for r in results])

asyncio.run(main())
```

```output
[2, 4, 6]
[2, 'ValueError']
```

| `gather` behaviour | |
| --- | --- |
| Result order | The order you **passed** them, not the order they finished |
| On the first exception | Cancels the rest and raises |
| With `return_exceptions=True` | Collects exceptions as results |

## When not to use it

```python
import asyncio

async def square(n):
    return n * n          # no await: nothing to overlap

async def main():
    return await asyncio.gather(*(square(n) for n in range(5)))

print(asyncio.run(main()))
```

```output
[0, 1, 4, 9, 16]
```

Correct, and pointless — there is no waiting to overlap, so this is **slower**
than a list comprehension.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `await` | A coroutine object and no work, with no error | `await` it, or `asyncio.run` it |
| Awaiting in a loop | No overlap at all | Collect them and `asyncio.gather` |
| A blocking call inside a coroutine | Every other task stalls | An async library, or `asyncio.to_thread` |
| `async` for CPU-bound work | Overhead and no parallelism | `multiprocessing` |

## Practice

```python
import asyncio

async def get(n):
    await asyncio.sleep(0.01)
    return n

async def main():
    serial = [await get(n) for n in range(3)]
    parallel = await asyncio.gather(*(get(n) for n in range(3)))
    return serial, parallel

print(asyncio.run(main()))
```

<details><summary>Answer</summary>

`([0, 1, 2], [0, 1, 2])` — identical results, very different timing. The
comprehension awaits each call before starting the next, so the waits add up;
`gather` starts all three and waits once. On three tasks of 10ms that is 30ms
against 10ms, and on three hundred network calls it is the difference between a
minute and a second.

</details>

:::keypoints
- `async` speeds up **waiting**, never computation.
- Calling an async function without `await` runs nothing, silently.
- `await` in a loop is as slow as blocking code — `asyncio.gather` is what overlaps.
- The loop only switches at an `await`, so one blocking call stalls everything.
- `gather` returns results in call order; `return_exceptions=True` collects failures.
:::
