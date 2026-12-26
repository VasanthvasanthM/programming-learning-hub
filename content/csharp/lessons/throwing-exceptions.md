---
title: Throwing exceptions in C#
description: Which built-in exception to throw, the guard-clause helpers that replace a page of null checks, and when to write your own exception type.
kind: lesson
track: csharp
block: E · Errors and files
order: 31
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Throw the most specific built-in exception that fits — ArgumentNullException, ArgumentOutOfRangeException or InvalidOperationException cover most cases. Use the ThrowIfNull-style helpers for guard clauses, and write your own type only when a caller needs to catch it specifically.
faq:
  - question: Which exception should I throw for a bad argument?
    answer: ArgumentNullException for null, ArgumentOutOfRangeException for a value outside a range, and ArgumentException for anything else wrong with it. All three take the parameter name, which the message then includes.
  - question: When should I write my own exception type?
    answer: When a caller needs to catch that failure specifically and nothing built-in fits. If the only difference is the message, a built-in type with a good message is better.
  - question: What is ArgumentNullException.ThrowIfNull?
    answer: A static helper that throws if the argument is null, using CallerArgumentExpression to work out the parameter name automatically. It replaces four lines of guard clause with one.
  - question: Should an exception type end in Exception?
    answer: Yes, by convention, and it should derive from Exception with the three standard constructors. Analysers will tell you if you miss either.
---

Throw the most specific built-in exception that fits. There are enough of them that you
rarely need your own.

## The ones you will actually throw

```csharp Program.cs
Try(() => throw new ArgumentNullException("name"));
Try(() => throw new ArgumentOutOfRangeException("age", -1, "must not be negative"));
Try(() => throw new ArgumentException("must contain an @", "email"));
Try(() => throw new InvalidOperationException("the queue is empty"));
Try(() => throw new NotSupportedException("read-only collection"));

void Try(Action action)
{
    try { action(); }
    catch (Exception ex) { Console.WriteLine($"{ex.GetType().Name}: {ex.Message}"); }
}
```

```output
ArgumentNullException: Value cannot be null. (Parameter 'name')
ArgumentOutOfRangeException: must not be negative (Parameter 'age')
Actual value was -1.
ArgumentException: must contain an @ (Parameter 'email')
InvalidOperationException: the queue is empty
NotSupportedException: read-only collection
```

Note what the argument exceptions do with the parameter name: it is **appended** to the
message as `(Parameter 'name')`, and `ArgumentOutOfRangeException` adds the offending
value on its own line.

| Throw | When |
| --- | --- |
| `ArgumentNullException` | an argument is null |
| `ArgumentOutOfRangeException` | a number or index is outside its range |
| `ArgumentException` | anything else wrong with an argument |
| `InvalidOperationException` | the object is in the wrong **state** for this call |
| `NotSupportedException` | this operation is never available here |
| `FormatException` | a string could not be parsed |

The distinction worth learning: **`Argument*` means the caller passed something wrong;
`InvalidOperationException` means the call was wrong for now.** Calling `Dequeue` on an
empty queue is the second, not the first.

## Guard clauses, the modern way

```csharp Program.cs
Try(() => Register(null!, 30));
Try(() => Register("", 30));
Try(() => Register("Ada", -1));
Console.WriteLine(Register("Ada", 30));

string Register(string name, int age)
{
    ArgumentNullException.ThrowIfNull(name);
    ArgumentException.ThrowIfNullOrWhiteSpace(name);
    ArgumentOutOfRangeException.ThrowIfNegative(age);

    return $"registered {name}, {age}";
}

void Try(Action action)
{
    try { action(); }
    catch (Exception ex) { Console.WriteLine($"{ex.GetType().Name}: {ex.Message}"); }
}
```

```output
ArgumentNullException: Value cannot be null. (Parameter 'name')
ArgumentException: The value cannot be an empty string or composed entirely of whitespace. (Parameter 'name')
ArgumentOutOfRangeException: age ('-1') must be a non-negative value. (Parameter 'age')
Actual value was -1.
registered Ada, 30
```

Three guard clauses, three lines. Each helper works out the **parameter name on its own**
through `CallerArgumentExpression`, so there is no string to get out of step with a
rename.

The older form was four lines each:

```csharp
if (name is null)
{
    throw new ArgumentNullException(nameof(name));
}
```

Both are correct; the helpers are shorter and cannot have a stale name. Other useful
ones are `ThrowIfZero`, `ThrowIfGreaterThan` and `ObjectDisposedException.ThrowIf`.

## Writing your own

```csharp Program.cs
Try(() => Withdraw(100, 500));
Console.WriteLine(Withdraw(100, 30));

string Withdraw(decimal balance, decimal amount)
{
    if (amount > balance)
    {
        throw new InsufficientFundsException(balance, amount);
    }
    return $"withdrew {amount}, {balance - amount} left";
}

void Try(Action action)
{
    try { action(); }
    catch (InsufficientFundsException ex)
    {
        Console.WriteLine($"{ex.Message} (short by {ex.Shortfall})");
    }
}

class InsufficientFundsException : Exception
{
    public InsufficientFundsException(decimal balance, decimal requested)
        : base($"balance {balance} cannot cover {requested}")
    {
        Balance = balance;
        Requested = requested;
    }

    public decimal Balance { get; }
    public decimal Requested { get; }
    public decimal Shortfall => Requested - Balance;
}
```

```output
balance 100 cannot cover 500 (short by 400)
withdrew 30, 70 left
```

Write your own when a caller needs **data** from the failure, not just its text —
`Shortfall` here. If the only difference would be the message, a built-in type with a
good message is better.

Conventions: the name ends in `Exception`, it derives from `Exception`, and it carries
the message in `base(...)`.

## Rethrowing with context

```csharp Program.cs
try
{
    LoadSettings("broken");
}
catch (InvalidOperationException ex)
{
    Console.WriteLine(ex.Message);
    Console.WriteLine($"  caused by {ex.InnerException?.GetType().Name}");
}

void LoadSettings(string source)
{
    try
    {
        int.Parse(source);
    }
    catch (FormatException ex)
    {
        throw new InvalidOperationException($"could not load settings from '{source}'", ex);
    }
}
```

```output
could not load settings from 'broken'
  caused by FormatException
```

The outer exception says **what you were doing**; the inner says what broke. Passing the
original as the second argument is what preserves it — dropping it is the C# equivalent
of Go's `%v` instead of `%w`.

## When not to throw

```csharp Program.cs
var inputs = new[] { "42", "abc" };

foreach (var input in inputs)
{
    if (int.TryParse(input, out int value))
    {
        Console.WriteLine($"{input} -> {value}");
    }
    else
    {
        Console.WriteLine($"{input} -> skipped");
    }
}
```

```output
42 -> 42
abc -> skipped
```

A value that routinely fails to parse is **not exceptional**. `TryParse` costs nothing;
catching a `FormatException` in a loop costs microseconds per failure and buries the
normal case in a `try` block.

The rule: throw for things that should not happen. Return a result for things that
regularly do.

## Why it works

An exception carries a message, a stack trace, and optionally an inner exception. The
type is what callers match on, which is why choosing it matters more than the message —
a caller can only react to what it can catch.

That is the reasoning behind the `Argument*` family. They all derive from
`ArgumentException`, so a caller can catch the whole family or one member, and the
parameter name is a property rather than only prose.

`CallerArgumentExpression` is the newer piece. The helper's parameter is attributed so
the **compiler** fills in the caller's expression text as a string — which is how
`ThrowIfNull(name)` knows the word "name" without being told. It is a compile-time
substitution, so it costs nothing and cannot go stale.

On cost: throwing captures a stack trace and walks frames looking for a handler, which is
microseconds. That is irrelevant for a genuine failure and significant in a loop, and it
is the whole reason the `Try*` pattern exists alongside the throwing one.

Go's position is the opposite end of this trade. Every failure is a returned value, so
there is no cost and no invisible path — and `if err != nil` three times in twenty lines
is the price. Neither language is wrong; they optimise for different things.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `throw new Exception("...")` | Callers cannot catch it specifically | The most specific built-in type |
| `ArgumentException` for bad state | Misleads the caller about the cause | `InvalidOperationException` |
| Dropping the inner exception | The real cause is lost | Pass it as the second argument |
| A hard-coded parameter name | Goes stale on a rename | `nameof(x)`, or a `ThrowIf` helper |
| Throwing for a routine failure | Microseconds per call, unreadable | `TryParse` and friends |

## Practice

```csharp Program.cs
Try(() => Take(new List<int>()));
Console.WriteLine(Take(new List<int> { 7 }));

int Take(List<int> items)
{
    if (items.Count == 0)
    {
        throw new InvalidOperationException("the list is empty");
    }
    return items[0];
}

void Try(Action action)
{
    try { action(); }
    catch (Exception ex) { Console.WriteLine($"{ex.GetType().Name}: {ex.Message}"); }
}
```

<details><summary>Why InvalidOperationException rather than ArgumentException?</summary>

```
InvalidOperationException: the list is empty
7
```

The argument is perfectly valid — an empty list is a real list. What is wrong is the
**state**: there is nothing to take.

`ArgumentException` would tell the caller they passed something malformed, which is not
what happened. This is the same reasoning behind `Queue.Dequeue` on an empty queue
throwing `InvalidOperationException`.

</details>

```csharp Program.cs
Try(() => Check(null!));

void Check(string value)
{
    ArgumentNullException.ThrowIfNull(value);
    Console.WriteLine("fine");
}

void Try(Action action)
{
    try { action(); }
    catch (ArgumentNullException ex) { Console.WriteLine($"param name: {ex.ParamName}"); }
}
```

<details><summary>How does the helper know the parameter is called "value"?</summary>

It prints `param name: value`.

`ThrowIfNull` has a second parameter attributed with `CallerArgumentExpression`, so the
**compiler** passes the text of the argument expression — `"value"` — automatically.

That is why it cannot go stale on a rename, where a hand-written
`nameof(value)` would at least have to be updated and a literal `"value"` would silently
become wrong.

</details>

:::keypoints
- Throw the most specific built-in type; `Argument*` for bad input, 
  `InvalidOperationException` for bad state.
- `ArgumentNullException.ThrowIfNull(x)` and friends replace four-line guard clauses.
- Pass the original exception as the inner one when wrapping.
- Write your own type only when a caller needs data from the failure.
- Throwing is expensive — return a result for failures that are routine.
:::
