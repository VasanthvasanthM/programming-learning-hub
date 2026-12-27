---
title: "C# warning CS4014: Because this call is not awaited"
description: The abandoned task, the exception it swallows, why this is only a warning, and the one case where ignoring it is correct.
kind: error
track: csharp
slug: cs4014-call-is-not-awaited
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You called an async method and did nothing with the Task it returned. The work may never finish and any exception it throws is discarded. Add await, or assign the task and await it later.
related:
  - null-reference-exception
  - cs0161-not-all-code-paths-return-a-value
  - collection-was-modified
faq:
  - question: Why is this a warning and not an error?
    answer: Because ignoring a task is occasionally deliberate — fire-and-forget logging, for instance. The compiler cannot tell intent, so it warns and leaves the decision to you.
  - question: What happens to an exception in an unawaited task?
    answer: It is stored on the Task and never observed. Since .NET 4.5 that no longer crashes the process on finalisation, so it vanishes completely — which is worse.
  - question: How do I deliberately fire and forget?
    answer: Assign it to a discard, _ = DoWorkAsync(), which silences the warning and documents the intent. Better still, attach a continuation that logs failures so they are not lost.
  - question: Does this fire for a method returning ValueTask?
    answer: Yes, and ignoring a ValueTask is worse than ignoring a Task — it may be backed by a pooled object that gets reused, so not awaiting it is undefined behaviour rather than merely wasteful.
---

```csharp Program.cs
WriteLater();

Console.WriteLine("main finished, and the process is about to exit");

static async Task WriteLater()
{
    await Task.Delay(500);
    Console.WriteLine("this line never gets the chance to run");
}
```

```output
Program.cs(1,1): warning CS4014: Because this call is not awaited, execution of the current method continues before the call is completed. Consider applying the 'await' operator to the result of the call.
main finished, and the process is about to exit
```

The second `Console.WriteLine` never ran. `WriteLater()` returned a `Task` at its first
`await`, nothing held onto it, and the process exited while it was still suspended.

:::tip
The half-second delay makes this reproducible. The real version has no visible delay and
fails only sometimes, which is why the warning matters more than the demonstration.
:::

## The exception it swallows

```csharp Program.cs
try
{
    FailAsync();
    Console.WriteLine("the try block completed normally");
}
catch (InvalidOperationException)
{
    Console.WriteLine("this catch never runs");
}

await Task.Delay(200);
Console.WriteLine("still here, and nothing was reported");

static async Task FailAsync()
{
    await Task.Delay(10);
    throw new InvalidOperationException("nobody is listening");
}
```

```output
Program.cs(3,5): warning CS4014: Because this call is not awaited, execution of the current method continues before the call is completed. Consider applying the 'await' operator to the result of the call.
the try block completed normally
still here, and nothing was reported
```

The method threw and the `catch` did not run. The `try` had already finished by the time
the exception happened, so there was nothing to catch it.

The exception went onto the `Task` that nobody is holding. Since .NET 4.5 an unobserved
task exception no longer crashes the process, so it is discarded in silence — which makes
this the most expensive warning in the list to ignore.

## Fix 1 · await it

```csharp Program.cs
await WriteLater();

Console.WriteLine("main finished, after the work");

static async Task WriteLater()
{
    await Task.Delay(50);
    Console.WriteLine("this line does run");
}
```

```output
this line does run
main finished, after the work
```

One keyword. The warning is gone, the work completed, and an exception would now surface
at the `await`.

## Fix 2 · start now, await later

```csharp Program.cs
var first = WorkAsync("a");
var second = WorkAsync("b");

Console.WriteLine("both started");

Console.WriteLine(await first);
Console.WriteLine(await second);

static async Task<string> WorkAsync(string name)
{
    await Task.Delay(50);
    return $"  {name} done";
}
```

```output
both started
  a done
  b done
```

Assigning the task to a variable silences the warning, because you are visibly keeping it.
Awaiting both at the end gives the overlap.

This is the shape for running independent work concurrently, and it is the reason the rule
is a warning rather than an error — not awaiting *immediately* is often right.

## Fix 3 · say you meant it

```csharp Program.cs
_ = LogAsync("something happened");

Console.WriteLine("carried on without waiting");

await Task.Delay(100);

static async Task LogAsync(string message)
{
    await Task.Delay(10);
    Console.WriteLine($"  logged: {message}");
}
```

```output
carried on without waiting
  logged: something happened
```

`_ =` is a **discard**. It silences the warning and documents that abandoning the task is
deliberate.

Use it sparingly, and only where losing the result and the exception is genuinely
acceptable. The `await Task.Delay(100)` at the end is what gave the log line time to
appear — without it, the process would have exited first.

## What to do

| Situation | Do |
| --- | --- |
| You need the result or the completion | `await` it |
| Several independent operations | Assign each, then `await` them |
| You genuinely do not care | `_ =`, and log failures |
| A `ValueTask` | **Always** await it exactly once |
| Inside a constructor | Do not — expose an async factory method instead |

The `ValueTask` row is stricter for a reason. A `ValueTask` may be backed by a pooled
object that is recycled after it is awaited, so awaiting it twice or never is undefined
rather than merely wasteful.
