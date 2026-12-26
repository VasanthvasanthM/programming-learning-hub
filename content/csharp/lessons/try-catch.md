---
title: try, catch and finally in C#
description: Handling exceptions, catching the right type rather than everything, the when filter, and why finally runs even when nothing was caught.
kind: lesson
track: csharp
block: E · Errors and files
order: 30
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Put risky code in try and handle failures in catch, most specific type first. finally runs whether or not an exception happened, which is what makes it reliable for cleanup. Never catch Exception unless you are re-throwing or logging at the top level.
faq:
  - question: Why should I not catch Exception?
    answer: Because it catches bugs as well as expected failures — a NullReferenceException from your own mistake looks the same as a timeout. Catch the types you can actually do something about.
  - question: Does finally always run?
    answer: Almost always — on success, on a handled exception, and on an unhandled one as it unwinds. It does NOT run on StackOverflowException or if the process is killed outright.
  - question: What is the difference between throw and throw ex?
    answer: throw re-throws preserving the original stack trace; throw ex resets it to the current line, destroying the information about where the failure actually happened. Always use bare throw.
  - question: What does the when keyword do?
    answer: It filters a catch by a condition, and unlike catching then re-throwing it does not unwind the stack when the condition is false — so the original state is preserved for an outer handler.
---

Exceptions are C#'s mechanism for failure. Go returns errors as values instead; C#
throws.

:::syntax
```csharp
try { risky(); }
catch (SpecificException ex) { }   // most specific first
catch (Exception ex) when (cond) { }
finally { }                        // runs either way
```
:::

## The basic shape

```csharp Program.cs
try
{
    int[] numbers = { 1, 2, 3 };
    Console.WriteLine(numbers[10]);
}
catch (IndexOutOfRangeException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}
finally
{
    Console.WriteLine("finally always runs");
}

Console.WriteLine("carrying on");
```

```output
caught: Index was outside the bounds of the array.
finally always runs
carrying on
```

The exception was handled, so the program continued. Without the `catch`, it would have
terminated.

## finally runs either way

```csharp Program.cs
Console.WriteLine(Attempt(true));
Console.WriteLine(Attempt(false));

string Attempt(bool fail)
{
    try
    {
        if (fail)
        {
            throw new InvalidOperationException("asked to fail");
        }
        return "succeeded";
    }
    catch (InvalidOperationException)
    {
        return "handled";
    }
    finally
    {
        Console.WriteLine("  cleanup");
    }
}
```

```output
  cleanup
handled
  cleanup
succeeded
```

`finally` ran on both paths, and **before** the method's return value was printed —
because it runs as part of returning.

That reliability is why `finally` is the right place for cleanup. It also runs when an
exception is **not** caught, as the stack unwinds past it.

:::warning
`finally` does not run for `StackOverflowException`, or if the process is killed. Those
are the two cases where no managed code runs at all.
:::

## Catch the specific type first

```csharp Program.cs
foreach (var input in new[] { "42", "abc", "99999999999999999999" })
{
    try
    {
        Console.WriteLine($"{input} -> {int.Parse(input)}");
    }
    catch (FormatException)
    {
        Console.WriteLine($"{input} -> not a number");
    }
    catch (OverflowException)
    {
        Console.WriteLine($"{input} -> too large for an int");
    }
}
```

```output
42 -> 42
abc -> not a number
99999999999999999999 -> too large for an int
```

Two different failures, two different handlers, two different messages. A single
`catch (Exception)` could not tell them apart.

Order matters: a `catch` for a **base** type before a derived one is the compile error
`CS0160`, because the derived handler could never run.

## The when filter

```csharp Program.cs
Handle(new IOException("disk full"));
Handle(new IOException("file locked"));
Handle(new InvalidOperationException("something else"));

void Handle(Exception error)
{
    try
    {
        throw error;
    }
    catch (IOException ex) when (ex.Message.Contains("disk"))
    {
        Console.WriteLine($"disk problem: {ex.Message}");
    }
    catch (IOException ex)
    {
        Console.WriteLine($"other IO problem: {ex.Message}");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"unexpected: {ex.GetType().Name}");
    }
}
```

```output
disk problem: disk full
other IO problem: file locked
unexpected: InvalidOperationException
```

`when` adds a condition to a `catch`. It is better than catching and re-throwing,
because when the condition is **false** the stack is not unwound at all — so an outer
handler still sees the original state.

## Inner exceptions

```csharp Program.cs
try
{
    LoadConfig();
}
catch (InvalidOperationException ex)
{
    Console.WriteLine($"outer: {ex.Message}");
    Console.WriteLine($"inner: {ex.InnerException?.Message}");
    Console.WriteLine($"inner type: {ex.InnerException?.GetType().Name}");
}

void LoadConfig()
{
    try
    {
        int.Parse("not a number");
    }
    catch (FormatException ex)
    {
        throw new InvalidOperationException("could not load configuration", ex);
    }
}
```

```output
outer: could not load configuration
inner: The input string 'not a number' was not in a correct format.
inner type: FormatException
```

Passing the original as the second constructor argument keeps it as `InnerException` —
the C# equivalent of Go's `%w` wrapping. The outer message says what you were doing; the
inner says what actually broke.

## throw versus throw ex

```csharp Program.cs
Console.WriteLine(TraceOf(() => Rethrow()));
Console.WriteLine(TraceOf(() => RethrowBadly()));

string TraceOf(Action action)
{
    try
    {
        action();
        return "no exception";
    }
    catch (Exception ex)
    {
        var frames = ex.StackTrace?.Split('\n').Length ?? 0;
        return $"{ex.Message}: {frames} frame(s) in the trace";
    }
}

void Rethrow()
{
    try { Inner(); }
    catch (Exception) { throw; }
}

void RethrowBadly()
{
    try { Inner(); }
    catch (Exception ex) { throw ex; }
}

void Inner() => throw new InvalidOperationException("from Inner");
```

```output
from Inner: 4 frame(s) in the trace
from Inner: 3 frame(s) in the trace
```

The bare `throw` kept **four** frames; `throw ex` kept three — it reset the stack trace
to the re-throw line and lost where the failure actually came from.

:::warning
Always use bare `throw` to re-throw. `throw ex` compiles, looks identical, and destroys
the information you will want at three in the morning.
:::

## Why it works

An exception is an object that travels **up** the call stack until something catches it.
The runtime walks each frame looking for a matching `catch`, runs any `finally` blocks it
passes, and terminates the process if it reaches the top with nothing handled.

That search explains the ordering rule. The first matching `catch` wins, so a handler for
a base type placed first would shadow every derived one — and the compiler rejects it
rather than letting you write unreachable code.

It also explains why `when` is better than catch-and-rethrow. The filter is evaluated
**before** the stack unwinds, during the search phase. A `catch` that re-throws has
already unwound, so an outer handler sees a different stack and anything in between has
already had its `finally` run.

The cost of exceptions is worth knowing: **throwing is slow** — microseconds, not
nanoseconds — because the runtime captures a stack trace and searches frames. A `try`
block that does not throw costs essentially nothing. So exceptions are for the
exceptional; a parse that routinely fails should use `TryParse`, not a caught
`FormatException` in a loop.

That is the design difference from Go in one sentence. Go makes every failure a visible
return value and pays a small cost everywhere; C# makes failure invisible at the call
site and pays a large cost only when it happens.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `catch (Exception)` everywhere | Bugs are swallowed with real failures | Catch what you can handle |
| `throw ex` to re-throw | The original stack trace is lost | Bare `throw` |
| Base type caught before derived | `CS0160`, unreachable handler | Most specific first |
| An empty `catch { }` | The failure vanishes silently | Log it, or do not catch |
| Exceptions for normal control flow | Microseconds per throw | `TryParse` and friends |

## Practice

```csharp Program.cs
Console.WriteLine(Divide(10, 2));
Console.WriteLine(Divide(10, 0));

string Divide(int a, int b)
{
    try
    {
        return $"{a / b}";
    }
    catch (DivideByZeroException)
    {
        return "cannot divide by zero";
    }
    finally
    {
        Console.WriteLine("  (finally)");
    }
}
```

<details><summary>In what order do the lines appear?</summary>

```
  (finally)
5
  (finally)
cannot divide by zero
```

`finally` runs as part of the method returning, so it prints **before** the caller's
`Console.WriteLine` receives the value — on both the successful and the failing path.

</details>

```csharp Program.cs
try
{
    throw new ArgumentNullException("name");
}
catch (ArgumentException ex)
{
    Console.WriteLine($"caught as ArgumentException: {ex.GetType().Name}");
}
```

<details><summary>Why does a catch for ArgumentException catch an ArgumentNullException?</summary>

It prints `caught as ArgumentException: ArgumentNullException`.

`ArgumentNullException` **derives from** `ArgumentException`, and a `catch` matches the
type or any type derived from it. The `GetType().Name` shows what was actually thrown.

This is why ordering matters: a `catch (ArgumentException)` placed above a
`catch (ArgumentNullException)` would make the second unreachable.

</details>

:::keypoints
- `try` / `catch` / `finally`, with the most specific exception type first.
- `finally` runs on success, on a handled failure, and during unwinding.
- Use bare `throw` to re-throw; `throw ex` destroys the stack trace.
- `when` filters without unwinding, unlike catch-and-rethrow.
- Throwing is expensive — use `TryParse` for failures that are routine.
:::
