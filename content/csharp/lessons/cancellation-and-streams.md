---
title: Cancellation and async streams in C#
description: Stopping async work with a CancellationToken, producing values over time with await foreach, and the Channel type that is C#'s answer to a Go channel.
kind: lesson
track: csharp
block: G · Real code
order: 44
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A CancellationToken is a request to stop that the work itself has to honour, usually by passing it down or calling ThrowIfCancellationRequested. An async stream returns many values over time and is consumed with await foreach.
faq:
  - question: Does cancelling a token stop the work?
    answer: No. It sets a flag and runs callbacks. The work stops only if it checks the token or passes it to something that does, which is why a token you accept and ignore is worse than none.
  - question: Should I catch TaskCanceledException or OperationCanceledException?
    answer: The second. TaskCanceledException derives from it, so catching the base type handles both, and which one you get depends on what was cancelled rather than on anything you control.
  - question: What is the difference between IEnumerable and IAsyncEnumerable?
    answer: Each step of an async stream can await. A normal iterator must produce its next value synchronously, so reading from a network a page at a time needs the async version.
  - question: Is a Channel the same as a Go channel?
    answer: Very nearly. Both are a thread-safe queue with a producer, a consumer and a completion signal. The differences are that a C# Channel is unbounded by default and that its writer must be completed explicitly.
---

Two problems this lesson solves: stopping async work that is already running, and
returning more than one value from it.

## A token is a request, not a command

```csharp Program.cs
using var cts = new CancellationTokenSource();

try
{
    await WorkAsync(cts, 3);
}
catch (OperationCanceledException ex)
{
    Console.WriteLine($"caught {ex.GetType().Name}");
}

static async Task WorkAsync(CancellationTokenSource cts, int cancelAt)
{
    for (var i = 1; i <= 5; i++)
    {
        cts.Token.ThrowIfCancellationRequested();
        Console.WriteLine($"  step {i}");

        if (i == cancelAt)
        {
            Console.WriteLine("  requesting cancellation");
            cts.Cancel();
        }

        await Task.Delay(10, CancellationToken.None);
    }
}
```

```output
  step 1
  step 2
  step 3
  requesting cancellation
caught OperationCanceledException
```

Five steps were asked for and three ran. `cts.Cancel()` did not stop anything by itself —
it set a flag, and the **next** `ThrowIfCancellationRequested()` is what ended the loop.

That is the whole model. A `CancellationTokenSource` holds the switch, the
`CancellationToken` it hands out is read-only, and cooperation is the caller's
responsibility.

:::warning
A method that accepts a `CancellationToken` and never looks at it is worse than one that
does not accept it at all — the signature promises something the body does not do.
:::

## Passing it down instead

```csharp Program.cs
using var cts = new CancellationTokenSource();
cts.Cancel();

try
{
    await Task.Delay(1000, cts.Token);
}
catch (OperationCanceledException ex)
{
    Console.WriteLine($"type:            {ex.GetType().Name}");
    Console.WriteLine($"is Operation...: {ex is OperationCanceledException}");
    Console.WriteLine($"token matches:   {ex.CancellationToken == cts.Token}");
}

Console.WriteLine($"IsCancellationRequested: {cts.Token.IsCancellationRequested}");
```

```output
type:            TaskCanceledException
is Operation...: True
token matches:   True
IsCancellationRequested: True
```

Most of the time you do not check the token yourself — you **pass it on**, and the
framework method does the checking. `Task.Delay(1000, cts.Token)` returned immediately
because the token was already cancelled.

Note the type: `TaskCanceledException`, which **derives from**
`OperationCanceledException`. Catch the base type and you handle both. The exception also
carries the token that caused it, so you can tell your own cancellation from someone
else's.

:::tip
`CancellationTokenSource` has a constructor taking a timeout, and `CancelAfter`. Both are
how you turn "give up after 30 seconds" into a token, without writing any timing code.
:::

## Returning values over time

A normal method returns once. An **async stream** returns many values, and can await
between them:

```csharp Program.cs
await foreach (var line in ReadLinesAsync())
{
    Console.WriteLine(line);
}

static async IAsyncEnumerable<string> ReadLinesAsync()
{
    for (var i = 1; i <= 3; i++)
    {
        await Task.Delay(10);
        yield return $"  line {i}";
    }
}
```

```output
  line 1
  line 2
  line 3
```

Three new things, all small. The return type is `IAsyncEnumerable<T>`, the method
contains both `await` and `yield return`, and the caller writes `await foreach`.

The point is that each value can cost a round trip. A paged API, a file read line by line,
a query streaming rows — the consumer gets the first item without waiting for the last.

## Cancelling a stream

```csharp Program.cs
using System.Runtime.CompilerServices;

using var cts = new CancellationTokenSource();

try
{
    await foreach (var line in CountAsync().WithCancellation(cts.Token))
    {
        Console.WriteLine(line);

        if (line.EndsWith("2"))
        {
            cts.Cancel();
        }
    }
}
catch (OperationCanceledException)
{
    Console.WriteLine("  stream cancelled");
}

static async IAsyncEnumerable<string> CountAsync(
    [EnumeratorCancellation] CancellationToken token = default)
{
    for (var i = 1; i <= 5; i++)
    {
        await Task.Delay(10, token);
        yield return $"  line {i}";
    }
}
```

```output
  line 1
  line 2
  stream cancelled
```

`WithCancellation` hands the token to the iterator, and `[EnumeratorCancellation]` is
what marks the parameter it should arrive in. Without that attribute the token is
silently ignored — the code compiles and the stream runs to completion.

Two lines were consumed out of five, and the `await Task.Delay(10, token)` inside the
iterator is what noticed.

## Channels

`System.Threading.Channels` is a queue connecting a producer to a consumer, and it is
close enough to a Go channel to be worth the comparison:

```csharp Program.cs
using System.Threading.Channels;

var channel = Channel.CreateUnbounded<string>();

var producer = Task.Run(async () =>
{
    foreach (var item in new[] { "a", "b", "c" })
    {
        await channel.Writer.WriteAsync(item);
    }
    channel.Writer.Complete();
});

await foreach (var item in channel.Reader.ReadAllAsync())
{
    Console.WriteLine($"  received {item}");
}

await producer;
Console.WriteLine("channel closed");
```

```output
  received a
  received b
  received c
channel closed
```

A producer writes, a consumer reads with `await foreach`, and the order is first in,
first out.

`channel.Writer.Complete()` is the important line. It is what ends the `await foreach` —
without it the consumer waits for an item that never arrives and the program hangs, with
no error and no exception. That is the same mistake as a Go channel nobody closes, and it
is why `Complete()` belongs in a `finally` in real code.

:::tip
`CreateBounded<T>(capacity)` gives you back-pressure: once the queue is full,
`WriteAsync` suspends until the consumer catches up. That is usually what you want for a
real pipeline, because an unbounded queue facing a fast producer is a memory leak with
extra steps.
:::

## Why it works

A `CancellationToken` is a **struct** wrapping a reference to the source's internal state.
Copying one is free, which is why it is passed by value everywhere, and all copies see the
same flag because they share that state. `Cancel()` sets the flag and then runs every
callback registered through `Register`, which is how a framework method waiting on a
socket learns to abort.

Nothing about it can interrupt running code. There is no mechanism in .NET to safely stop
a thread mid-instruction — `Thread.Abort` tried and was removed, because terminating code
at an arbitrary point leaves locks held and invariants broken. Cooperative cancellation is
the only safe design, and the cost is that every layer must take part.

An async stream is the two compiler transformations from earlier lessons applied at once.
`yield return` makes a state machine that pauses between values; `async` makes one that
pauses at awaits. `IAsyncEnumerable<T>` is the result of fusing them: `MoveNextAsync`
returns a `ValueTask<bool>`, so advancing the sequence is itself awaitable.

`Channel<T>` is a lock-free queue plus the awaiter machinery. `ReadAllAsync` is an async
stream over it, which is why `await foreach` works on it with no adapter. A bounded
channel's `WriteAsync` returns a `ValueTask` that completes when space appears — the
suspension is the back-pressure.

The Go comparison is close, and the differences are instructive. A Go channel is a
language feature with its own syntax, `<-`, and `select` for waiting on several at once; a
C# `Channel<T>` is an ordinary library type, and the equivalent of `select` is
`Task.WhenAny`. Go channels are **unbuffered by default**, so a send blocks until a
receive is ready — a rendezvous rather than a queue — while
`Channel.CreateUnbounded<T>()` never blocks the writer at all. The failure modes mirror
each other exactly: forget to close a Go channel and the range loop blocks forever;
forget `Complete()` and `await foreach` does the same.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Accepting a token and ignoring it | The signature lies | Pass it on, or check it |
| Catching `TaskCanceledException` only | Misses other cancellations | Catch `OperationCanceledException` |
| Forgetting `[EnumeratorCancellation]` | The token is silently ignored | Add the attribute |
| Forgetting `Writer.Complete()` | The consumer hangs forever | `Complete()` in a `finally` |
| An unbounded channel with a fast producer | Memory grows without limit | `CreateBounded` |

## Practice

```csharp Program.cs
using var cts = new CancellationTokenSource();
cts.Cancel();

Console.WriteLine($"requested: {cts.Token.IsCancellationRequested}");

await NoisyAsync(cts.Token);

Console.WriteLine("finished anyway");

static async Task NoisyAsync(CancellationToken token)
{
    for (var i = 1; i <= 3; i++)
    {
        Console.WriteLine($"  step {i}");
        await Task.Delay(10);
    }
}
```

<details><summary>The token is cancelled before the call. Why do all three steps run?</summary>

```
requested: True
  step 1
  step 2
  step 3
finished anyway
```

Because `NoisyAsync` never looks at the token. It accepts one, and the body neither calls
`ThrowIfCancellationRequested()` nor passes it to `Task.Delay`.

This is the single most common cancellation bug, and nothing reports it — the code
compiles, the signature looks correct, and a reviewer scanning the parameter list would
assume it works.

Passing the token to `Task.Delay(10, token)` is enough to fix this one.

</details>

```csharp Program.cs
using System.Threading.Channels;

var channel = Channel.CreateUnbounded<int>();

for (var i = 1; i <= 3; i++)
{
    await channel.Writer.WriteAsync(i);
}

channel.Writer.Complete();

var total = 0;
await foreach (var n in channel.Reader.ReadAllAsync())
{
    total += n;
}

Console.WriteLine($"total {total}");
Console.WriteLine($"can write now? {channel.Writer.TryWrite(4)}");
```

<details><summary>Why does writing before reading work here, and what does the last line print?</summary>

```
total 6
can write now? False
```

An unbounded channel never makes the writer wait, so all three writes completed with no
consumer present at all. The items simply sat in the queue.

That is also the warning: with no bound, a producer that outruns its consumer grows the
queue until memory runs out. A bounded channel would have suspended the fourth write.

`TryWrite` returns `False` because the writer is **completed**. Completion is permanent —
`WriteAsync` after it throws `ChannelClosedException`, and `TryWrite` reports failure
rather than throwing.

</details>

:::keypoints
- Cancellation is **cooperative** — a token is a flag, not an interrupt.
- Pass the token down; the framework method usually does the checking for you.
- Catch `OperationCanceledException`, the base type of `TaskCanceledException`.
- `IAsyncEnumerable<T>` plus `await foreach` returns values over time.
- A `Channel<T>` needs `Writer.Complete()`, or the consumer waits forever.
:::
