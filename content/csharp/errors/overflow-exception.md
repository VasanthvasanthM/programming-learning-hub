---
title: "C# OverflowException: value was too large or too small"
description: Why integer arithmetic wraps silently by default, what checked and unchecked do, and the cast that turns 300 into 44 without a word.
kind: error
track: csharp
slug: overflow-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A value did not fit the type. Parsing throws, but arithmetic wraps around silently unless you wrap it in checked. A narrowing cast truncates the extra bits with no warning at all.
related:
  - format-exception
  - cs0029-cannot-implicitly-convert
  - divide-by-zero-exception
faq:
  - question: Why does arithmetic wrap instead of throwing?
    answer: Because overflow checking costs a comparison on every operation. C# defaults to unchecked for speed and gives you checked where correctness matters more.
  - question: How do I turn checking on everywhere?
    answer: Add CheckForArithmeticOverflow to the project file for a whole build configuration. Many teams enable it for Debug and leave it off for Release.
  - question: Does a cast ever throw?
    answer: Only inside checked. A plain narrowing cast keeps the low bits and discards the rest, which is why (byte)300 is 44 rather than an error.
  - question: What about decimal and double?
    answer: decimal throws on overflow always, since it has no wrap-around and no infinity. double goes to Infinity instead, quietly.
---

```csharp Program.cs
Console.WriteLine(int.Parse("99999999999"));
```

```output
Unhandled exception. System.OverflowException: Value was either too large or too small for an Int32.
   at System.Number.ThrowOverflowException[TInteger]()
   at System.Int32.Parse(String s)
   at Program.<Main>$(String[] args) in Program.cs:line 1
```

The characters **are** a valid number. It simply does not fit in 32 bits, which is why
this is `OverflowException` rather than `FormatException`.

## Arithmetic does not throw

```csharp Program.cs
int max = int.MaxValue;

Console.WriteLine($"max      {max}");
Console.WriteLine($"max + 1  {max + 1}");
Console.WriteLine($"unchecked {unchecked(max + 1)}");

try
{
    Console.WriteLine(checked(max + 1));
}
catch (OverflowException)
{
    Console.WriteLine("checked threw OverflowException");
}
```

```output
max      2147483647
max + 1  -2147483648
unchecked -2147483648
checked threw OverflowException
```

`max + 1` is **negative**. The largest `int` plus one is the smallest `int`, and nothing
reported a problem.

That is the default, and it is deliberate: checking every arithmetic operation costs a
comparison each time. `checked` opts in where it matters.

:::warning
This is the one to take seriously. A running total, a file size, a count of milliseconds —
all of them wrap round to a large negative number with no exception and no warning.

The symptom appears far from the cause, usually as a negative value where one is
impossible.
:::

## A narrowing cast truncates

```csharp Program.cs
int big = 300;
byte wrapped = (byte)big;

Console.WriteLine($"300 as byte: {wrapped}");

try
{
    byte guarded = checked((byte)big);
    Console.WriteLine(guarded);
}
catch (OverflowException)
{
    Console.WriteLine("checked cast threw");
}

Console.WriteLine($"TryParse too big: {int.TryParse("99999999999", out var v)} -> {v}");
```

```output
300 as byte: 44
checked cast threw
TryParse too big: False -> 0
```

`(byte)300` is **44**. A `byte` holds 0 to 255, and the cast keeps the low eight bits:
300 is 100101100 in binary, and the bottom eight of those are 00101100, which is 44.

`checked` turns that into an exception. `TryParse` reports `False` rather than throwing,
which is why it is the right choice for untrusted input here as well.

## Where checking applies

```csharp Program.cs
var max = int.MaxValue;

checked
{
    try
    {
        Console.WriteLine(max + 1);
    }
    catch (OverflowException)
    {
        Console.WriteLine("inside a checked block");
    }

    Console.WriteLine($"unchecked island: {unchecked(max + 1)}");
}

Console.WriteLine($"outside again: {max + 1}");
```

```output
inside a checked block
unchecked island: -2147483648
outside again: -2147483648
```

`checked` works as a **block** as well as an expression, and `unchecked` carves an
exception out of it.

Note the scope is lexical, not dynamic: a method **called** from inside a `checked` block
is not itself checked. Only the arithmetic written inside the braces is.

## Constants are always checked

```csharp Program.cs
Console.WriteLine(int.MaxValue + 1);
```

```output
Program.cs(1,19): error CS0220: The operation overflows at compile time in checked mode
```

`int.MaxValue + 1` is a **constant expression**, so the compiler evaluates it during the
build — and constant arithmetic is checked regardless of context.

That is why the examples above assign `int.MaxValue` to a variable first. A variable makes
the addition a runtime operation, which is the unchecked default.

`unchecked(int.MaxValue + 1)` compiles for the same reason in reverse: it tells the
compiler the wrap-around is intended.

## Which behaviour each type has

| Type | On overflow |
| --- | --- |
| `int`, `long`, `short`, `byte` | Wraps silently — unless `checked` |
| A narrowing cast | Keeps the low bits — unless `checked` |
| `int.Parse` | **Throws** `OverflowException` |
| `int.TryParse` | Returns `false` |
| `decimal` | **Throws**, always |
| `double`, `float` | Goes to `Infinity`, quietly |

Two rows are easy to miss. `decimal` always throws, which is one more reason it suits
money. And `double` never throws at all.

## Turning it on for a whole project

```xml
<PropertyGroup>
  <CheckForArithmeticOverflow>true</CheckForArithmeticOverflow>
</PropertyGroup>
```

That makes `checked` the default for every operation in the project. A common arrangement
is to enable it for `Debug` only, so tests and development catch overflow while release
builds keep the speed.

If you are handling money, counters or anything derived from user input, it is worth the
comparison.
