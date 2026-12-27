---
title: async and await in C#
description: What await actually does, how to run work concurrently instead of one call at a time, and the three mistakes that turn async code into a hang or a lost exception.
kind: lesson
track: csharp
block: G · Real code
order: 43
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: An async method returns a Task and await suspends it until that Task completes, without blocking a thread. Awaiting each call in turn runs them one at a time; start them all first and await together to overlap them.
faq:
  - question: Does await create a new thread?
    answer: No. It registers the rest of the method as a continuation and returns. For I/O there is no thread waiting at all, which is the entire point — a thread blocked on a socket is a thread doing nothing.
  - question: Why does my program hang when I use .Result?
    answer: Because in a context with a single UI or request thread, the continuation needs that thread to finish, and .Result is blocking it. Each waits for the other. Await all the way up instead.
  - question: When is async void acceptable?
    answer: Only for an event handler, where the signature is forced on you. Anywhere else it is unawaitable and its exceptions cannot be caught — they go straight to the process.
  - question: Is this the same as goroutines?
    answer: They solve the same problem differently. A goroutine is a scheduled unit of execution; a Task is a promise of a future result. Go hides the suspension entirely, while C# makes you mark it with await.
---

An `async` method returns a `Task`, and `await` suspends until that task completes —
without blocking a thread.

:::syntax
```csharp
static async Task<int> GetAsync()        // async + Task<T>
{
    await Task.Delay(50);                // suspend here
    return 42;                           // becomes the Task's result
}

int value = await GetAsync();            // unwraps the Task<int>
```
:::

## The basic shape

```csharp Program.cs
Console.WriteLine("before");

var answer = await GetAnswerAsync();
Console.WriteLine($"got {answer}");

Console.WriteLine("after");

static async Task<int> GetAnswerAsync()
{
    await Task.Delay(50);
    return 42;
}
```

```output
before
got 42
after
```

Three things to notice. `GetAnswerAsync` is declared `async Task<int>` but `return 42;`
returns an `int` — the compiler wraps it. `await` unwraps it again. And the lines print in
the order they are written, which is the whole appeal: asynchronous code that reads like
ordinary code.

:::warning
The `Async` suffix is a convention, not a keyword. It is worth following — a method
returning `Task` that you forget to await is a silent bug, and the name is your reminder.
:::

## One at a time

```csharp Program.cs
Console.WriteLine("-- awaited one at a time --");

foreach (var name in new[] { "a", "b", "c" })
{
    Console.WriteLine(await StepAsync(name));
}

static async Task<string> StepAsync(string name)
{
    Console.WriteLine($"  {name} started");
    await Task.Delay(50);
    return $"  {name} done";
}
```

```output
-- awaited one at a time --
  a started
  a done
  b started
  b done
  c started
  c done
```

Each one finishes before the next begins. `b` did not start until `a` was done.

This is correct code and often the wrong shape. Three independent calls just took three
times as long as one.

## All at once

```csharp Program.cs
Console.WriteLine("-- all three started before any finished --");

var tasks = new[] { StepAsync("a", 150), StepAsync("b", 100), StepAsync("c", 50) };

foreach (var line in await Task.WhenAll(tasks))
{
    Console.WriteLine(line);
}

static async Task<string> StepAsync(string name, int ms)
{
    Console.WriteLine($"  {name} started");
    await Task.Delay(ms);
    return $"  {name} done";
}
```

```output
-- all three started before any finished --
  a started
  b started
  c started
  a done
  b done
  c done
```

All three `started` lines come before any `done` line. The work overlapped.

The difference is **where the await is**. Here the tasks are created first — and calling
an async method starts it — then `Task.WhenAll` waits for all of them together.

## WhenAll gives you input order

```csharp Program.cs
var tasks = new[]
{
    FetchAsync("slow", 300),
    FetchAsync("medium", 200),
    FetchAsync("fast", 100),
};

string[] results = await Task.WhenAll(tasks);

foreach (var result in results)
{
    Console.WriteLine(result);
}

static async Task<string> FetchAsync(string name, int ms)
{
    await Task.Delay(ms);
    return $"{name} finished";
}
```

```output
slow finished
medium finished
fast finished
```

`fast` completed first and is printed last. `Task.WhenAll` returns results in the order
you **passed the tasks in**, never completion order.

That is a guarantee worth relying on — it means you can zip the results back against the
inputs that produced them.

:::tip
If you do want completion order, that is `Task.WhenAny` in a loop. Reach for it when you
want the first answer and can abandon the rest, not as a default.
:::

## Exceptions

```csharp Program.cs
try
{
    await FailAsync();
}
catch (InvalidOperationException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}

var results = await Task.WhenAll(OkAsync(1), OkAsync(2));
Console.WriteLine($"both: {string.Join(",", results)}");

static async Task FailAsync()
{
    await Task.Delay(10);
    throw new InvalidOperationException("the operation failed");
}

static async Task<int> OkAsync(int n)
{
    await Task.Delay(10);
    return n * 10;
}
```

```output
caught: the operation failed
both: 10,20
```

An ordinary `try`/`catch` works. The exception was thrown after a suspension point, on
some other thread, and `await` re-raised it at the awaiting line with its stack intact.

## When several fail at once

```csharp Program.cs
var task = Task.WhenAll(FailAsync("first"), FailAsync("second"));

try
{
    await task;
}
catch (InvalidOperationException)
{
    Console.WriteLine("await rethrew a single InvalidOperationException");
    Console.WriteLine($"the task itself recorded {task.Exception!.InnerExceptions.Count}");
}

static async Task FailAsync(string which)
{
    await Task.Delay(10);
    throw new InvalidOperationException($"{which} failed");
}
```

```output
await rethrew a single InvalidOperationException
the task itself recorded 2
```

Both tasks failed. `await` rethrew **one** of them, and the `Task` kept both.

:::warning
Which one `await` rethrows is **not defined**. Running the example above eight times
while checking this page gave `first failed` three times and `second failed` five times,
on one machine, with identical code.

So never branch on the message of an exception from `WhenAll`. If you need all the
failures, read `task.Exception.InnerExceptions` as the example does.
:::

## The forgotten await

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

The compiler warned — `CS4014` is one of the most useful warnings in C#. An exception
thrown inside an unawaited task is discarded in exactly the same way.

:::tip
The half-second delay is there to make this reproducible. The real version of this bug
has no delay you can see and fails only sometimes, which is why the warning matters more
than the example.
:::

## The two that do not have a safe version

These cannot be demonstrated on this page, for opposite reasons. The first would hang the
build:

```csharp
// Do not do this.
var result = GetAnswerAsync().Result;      // or .Wait(), or .GetAwaiter().GetResult()
```

In a console program this usually works. In anything with a single dedicated thread — a
desktop UI, a classic ASP.NET request — the suspended method needs that thread to resume,
and `.Result` is blocking it. Neither side can proceed, and the program hangs with no
error at all.

The rule that avoids it: **async all the way up**. If a method awaits, its caller awaits,
all the way to `Main`.

The second would take the process down:

```csharp
// Do not do this either.
static async void FireAndForget()          // void, not Task
{
    await Task.Delay(10);
    throw new InvalidOperationException("nobody can catch this");
}
```

`async void` has no `Task`, so there is nothing to await and nothing to hold its
exception. The exception goes straight to the runtime's unhandled handler and terminates
the process — a `try`/`catch` around the **call** does not see it.

The one legitimate use is an event handler, where the signature is fixed. Everywhere
else, return `Task`.

## Why it works

`async` makes the compiler rewrite your method as a **state machine**. Each `await`
becomes a labelled resumption point: the method registers the remainder of itself as a
continuation on the awaited task, then returns to its caller. When the task completes, the
continuation runs and the method picks up at that label with its locals restored.

So `await` is not "wait here". It is "return now, resume here later".

That is why no thread is consumed. An awaited network read is a device-level operation
with a completion callback — there is no thread sitting in a `read()` call, which is the
difference between handling ten thousand connections and ten thousand threads.

It also explains the deadlock. By default a continuation resumes on the **context** it
was captured in, and a UI framework's context means one specific thread. Block that
thread with `.Result` and the continuation can never run. Library code avoids the problem
by writing `.ConfigureAwait(false)`, which says the continuation does not need the
original context.

And it explains why `Task` is returned rather than the value: the value does not exist yet
when the method returns. A `Task<int>` is a promise of an `int`, and `await` is how you
redeem it.

Go reaches the same destination from the other end. A goroutine is a real unit of
execution that the runtime multiplexes onto OS threads, and a blocking read inside it
parks only the goroutine. The suspension is **invisible** — `conn.Read(buf)` looks
synchronous and is not — so Go needs no `async`, no `await` and no `Task`, and has no
colour problem where an async method can only be awaited by another async method. The
trade is discoverability: in C# you can see every suspension point, and in Go you cannot.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `await` inside a loop over independent work | Runs one at a time | Create the tasks, then `WhenAll` |
| `.Result` or `.Wait()` | Deadlock in a UI or request context | `await` all the way up |
| `async void` on anything but an event handler | Unawaitable, uncatchable | Return `Task` |
| Ignoring `CS4014` | The task is abandoned, exceptions vanish | `await` it |
| Branching on a `WhenAll` exception's message | Which one surfaces is undefined | `InnerExceptions` |

## Practice

```csharp Program.cs
var first = SlowAsync("a");
var second = SlowAsync("b");

Console.WriteLine(await first);
Console.WriteLine(await second);

static async Task<string> SlowAsync(string name)
{
    Console.WriteLine($"  {name} started");
    await Task.Delay(100);
    return $"  {name} done";
}
```

<details><summary>Does this run concurrently, even though each is awaited separately?</summary>

```
  a started
  b started
  a done
  b done
```

Yes. Both `started` lines come first, so the work overlapped.

What matters is that **both tasks were created before either was awaited**. Calling
`SlowAsync` starts it; `await` only decides when you collect the result. Awaiting them one
after the other at the end costs nothing.

Compare the one-at-a-time example earlier, where `await` was on the same line as the call
— that is the difference between overlapping and not.

</details>

```csharp Program.cs
Console.WriteLine(await AddAsync(2, 3));

static async Task<int> AddAsync(int a, int b)
{
    return a + b;
}
```

<details><summary>This has no await inside it. Does it compile, and what does it warn?</summary>

```
Program.cs(3,24): warning CS1998: This async method lacks 'await' operators and will run synchronously. Consider using the 'await' operator to await non-blocking API calls, or 'await Task.Run(...)' to do CPU-bound work on a background thread.
5
```

It compiles, warns with `CS1998`, and prints `5`.

The method is marked `async` but never suspends, so the state machine is built for
nothing and the whole thing runs synchronously. The caller still gets a `Task<int>`,
which is why it is a warning rather than an error.

The fix for a method with nothing to await is to drop `async` and return the value in a
completed task: `static Task<int> AddAsync(int a, int b) => Task.FromResult(a + b);`

</details>

:::keypoints
- `await` means "return now, resume here later" — it blocks no thread.
- `await` on each call runs them one at a time; create the tasks first to overlap them.
- `Task.WhenAll` returns results in **input** order, not completion order.
- Which exception `WhenAll` rethrows is undefined — read `InnerExceptions`.
- Never `.Result`, never `async void` outside an event handler, never ignore `CS4014`.
:::
