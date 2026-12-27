---
title: Task vs Thread in C#
description: A Thread is an operating system resource; a Task is a promise of a future result. Why awaiting I/O uses no thread at all, and when a thread is still right.
kind: concept
track: csharp
slug: task-vs-thread
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A Thread is a real OS thread with its own stack, costing about a megabyte. A Task is an object representing work that will finish, usually run on a shared thread pool — and an awaited I/O operation occupies no thread while it waits.
related:
  - async-and-await
  - cancellation-and-streams
  - lambdas
faq:
  - question: Does await run my code on another thread?
    answer: Not by itself. For I/O there is no thread involved during the wait at all. Task.Run is what moves work to a thread pool thread, and that is for CPU-bound work.
  - question: When should I create a Thread directly?
    answer: Almost never. The cases left are a long-running loop that should not occupy a pool thread, and code needing a specific apartment state or a custom stack size.
  - question: What is the thread pool?
    answer: A set of reusable threads the runtime manages. Queuing work to it avoids the cost of creating and destroying a thread per operation, which is most of what made threads expensive.
  - question: Is Task.Run a way to make code faster?
    answer: Only for CPU-bound work on a machine with spare cores. Wrapping an I/O call in Task.Run adds a thread hop and makes it slower, which is the commonest misuse.
---

A `Thread` is an **operating system resource**. A `Task` is an **object representing work
that will complete**. They are not alternatives at the same level.

## Where the code runs

```csharp Program.cs
using System.Threading;

Console.WriteLine($"main is a pool thread:     {Thread.CurrentThread.IsThreadPoolThread}");

await Task.Run(() =>
{
    Console.WriteLine($"Task.Run is a pool thread: {Thread.CurrentThread.IsThreadPoolThread}");
});

var thread = new Thread(() =>
{
    Console.WriteLine($"new Thread is a pool thread: {Thread.CurrentThread.IsThreadPoolThread}");
});

thread.Start();
thread.Join();

Console.WriteLine("all three reported");
```

```output
main is a pool thread:     False
Task.Run is a pool thread: True
new Thread is a pool thread: False
all three reported
```

Three threads, three answers. `Task.Run` borrowed a **pool** thread. `new Thread` created
one of its own, which the pool does not own. The main thread belongs to neither.

That is the first real difference: `Task.Run` queues work to a set of threads the runtime
already has, while `new Thread` asks the operating system for a new one.

## Awaiting I/O uses no thread

```csharp Program.cs
Console.WriteLine("before the await");

await Task.Delay(100);

Console.WriteLine("after the await");

var tasks = Enumerable.Range(1, 1000).Select(async n =>
{
    await Task.Delay(50);
    return n;
});

var results = await Task.WhenAll(tasks);

Console.WriteLine($"one thousand concurrent waits completed: {results.Length}");
Console.WriteLine($"and they summed to: {results.Sum()}");
```

```output
before the await
after the await
one thousand concurrent waits completed: 1000
and they summed to: 500500
```

A thousand operations waited at once. A thousand **threads** would have cost roughly a
gigabyte of stack and overwhelmed the scheduler.

They cost almost nothing here, because an awaited `Task.Delay` is a timer with a
continuation attached — there is no thread sitting and waiting. The same is true of a
network read or a file read: the operating system signals completion, and only then does a
pool thread pick the work back up.

That is the entire argument for `async`/`await`, and it is why a web server handling ten
thousand connections does not need ten thousand threads.

## Task.Run is for CPU work

```csharp Program.cs
var results = await Task.WhenAll(
    Task.Run(() => Sum(1, 250_000)),
    Task.Run(() => Sum(250_001, 500_000)),
    Task.Run(() => Sum(500_001, 750_000)),
    Task.Run(() => Sum(750_001, 1_000_000)));

Console.WriteLine($"partial sums: {results.Length}");
Console.WriteLine($"total:        {results.Sum()}");
Console.WriteLine($"expected:     {1_000_000L * 1_000_001 / 2}");

static long Sum(int from, int to)
{
    var total = 0L;

    for (var i = from; i <= to; i++)
    {
        total += i;
    }

    return total;
}
```

```output
partial sums: 4
total:        500000500000
expected:     500000500000
```

Four chunks of genuine computation, spread across pool threads, recombined with `WhenAll`.

This is what `Task.Run` is for: work that **occupies a CPU**. Wrapping an I/O call in it
instead adds a pointless thread hop — the operation was already going to release its
thread.

:::warning
`Task.Run(() => SomethingAsync())` is the classic misuse. The async method already returns
immediately at its first `await`, so the `Task.Run` buys nothing and costs a thread
transition. Just `await SomethingAsync()`.
:::

## The comparison

| | `Thread` | `Task` |
| --- | --- | --- |
| What it is | An OS thread | An object describing future work |
| Costs | About 1 MB of stack | An allocation |
| Created by | `new Thread(...)` | `Task.Run`, or any `async` method |
| Returns a result | No — you share a variable | Yes — `Task<T>` |
| Exceptions | Terminate the process | Captured on the `Task` |
| Cancellation | `Abort`, which was removed | A `CancellationToken` |
| Awaitable | No — `Join` blocks | Yes |
| Composable | No | `WhenAll`, `WhenAny`, continuations |

Rows four to eight are the reason `Task` won. A thread gives you no way to get a value
back, no way to catch what went wrong inside it, and no way to combine two of them.

## Why it works

The thread pool exists because creating a thread is expensive and most work is short. The
pool keeps threads alive and hands them queued work, so a thousand small operations cost a
thousand queue entries rather than a thousand thread creations.

A `Task` is just an object with a state, a result slot and a list of continuations. When
the work finishes, the task is marked complete and its continuations are scheduled.
`await` is how the compiler registers the rest of your method as one of those
continuations.

So "is this work on a thread?" has three answers. CPU work queued with `Task.Run` runs on a
pool thread. A thread you create runs on its own. And an awaited I/O operation is on **no
thread at all** between starting and completing — which is the case that makes the whole
model worth learning.

Go reaches the same place differently. A goroutine is a real unit of execution multiplexed
onto OS threads by the runtime, and a blocking read parks only that goroutine. The
suspension is invisible, so Go needs no `Task` and no `await` — and cannot show you where
its suspension points are.
