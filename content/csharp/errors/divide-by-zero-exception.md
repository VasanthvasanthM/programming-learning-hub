---
title: "C# DivideByZeroException: attempted to divide by zero"
description: Why integer division throws and floating-point division returns Infinity instead, what the modulo operator does, and the compile-time version of the same mistake.
kind: error
track: csharp
slug: divide-by-zero-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: An integer or decimal division had a zero divisor. Floating-point division does not throw — it gives Infinity or NaN instead, which is why a double can carry the mistake a long way before anything notices.
related:
  - format-exception
  - index-out-of-range-exception
  - cs0029-cannot-implicitly-convert
  - overflow-exception
faq:
  - question: Why does 1.0 / 0 not throw?
    answer: Because IEEE 754, which governs double and float, defines the result as Infinity. Integers have no such value, so there is nothing to return and the hardware raises an error instead.
  - question: What is NaN?
    answer: Not a Number — the result of an undefined operation such as zero divided by zero. It propagates through every later calculation and is not equal to itself, so compare with double.IsNaN.
  - question: Does decimal throw?
    answer: Yes. decimal has no Infinity, so dividing by zero throws just as an integer does. That is one more reason to use it for money, where a silent Infinity would be a disaster.
  - question: Does the compiler catch it?
    answer: Only when the divisor is a literal or constant zero, which is CS0020. A zero that arrives in a variable is a runtime matter.
---

```csharp Program.cs
var n = 0;

Console.WriteLine(10 / n);
```

```output
Unhandled exception. System.DivideByZeroException: Attempted to divide by zero.
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

Integer division by zero throws. There is no integer value that means infinity, so the
processor raises a fault and the runtime turns it into this exception.

## Floating point does not throw

```csharp Program.cs
Console.WriteLine($"1.0 / 0    = {1.0 / 0}");
Console.WriteLine($"-1.0 / 0   = {-1.0 / 0}");
Console.WriteLine($"0.0 / 0    = {0.0 / 0}");
Console.WriteLine($"is infinity: {double.IsInfinity(1.0 / 0)}");
Console.WriteLine($"is NaN:      {double.IsNaN(0.0 / 0)}");
Console.WriteLine($"NaN == NaN:  {double.NaN == double.NaN}");
```

```output
Program.cs(6,35): warning CS1718: Comparison made to same variable; did you mean to compare something else?
1.0 / 0    = ∞
-1.0 / 0   = -∞
0.0 / 0    = NaN
is infinity: True
is NaN:      True
NaN == NaN:  False
```

No exception at all. `double` follows IEEE 754, which defines these results.

Three things worth keeping:

- Dividing a non-zero by zero gives **Infinity**, signed.
- Dividing zero by zero gives **NaN**.
- `NaN == NaN` is **False**, which is why you must use `double.IsNaN` to test for it.

:::warning
This is the quieter failure. An integer divide-by-zero stops the program at the line that
caused it. A `double` carries `Infinity` or `NaN` silently through every later sum,
average and comparison until something far away looks wrong.
:::

## decimal throws like an integer

```csharp Program.cs
try
{
    decimal zero = 0m;
    Console.WriteLine(10m / zero);
}
catch (DivideByZeroException)
{
    Console.WriteLine("decimal threw, like an int");
}

Console.WriteLine($"double did not: {10.0 / 0.0}");
```

```output
decimal threw, like an int
double did not: ∞
```

`decimal` has no infinity, so it throws. For money that is the behaviour you want — a
balance of `Infinity` is never a useful outcome.

## Modulo has the same rule

```csharp Program.cs
Console.WriteLine($"7 % 3   = {7 % 3}");
Console.WriteLine($"-7 % 3  = {-7 % 3}");
Console.WriteLine($"7.0 % 0 = {7.0 % 0}");

try
{
    var zero = 0;
    Console.WriteLine(7 % zero);
}
catch (DivideByZeroException)
{
    Console.WriteLine("7 % 0 threw");
}
```

```output
7 % 3   = 1
-7 % 3  = -1
7.0 % 0 = NaN
7 % 0 threw
```

`%` divides, so it throws on zero too.

Note `-7 % 3` is **-1**. The sign of the result follows the **left** operand, so a negative
dividend gives a negative remainder — which is not what the mathematical definition of
modulo gives, and not what Python gives either.

For a guaranteed non-negative result, use `((a % n) + n) % n`. That matters for anything
cyclic, such as mapping an index onto a ring buffer or a day of the week.

## The compile-time version

```csharp Program.cs
Console.WriteLine(10 / 0);
```

```output
Program.cs(1,19): error CS0020: Division by constant zero
```

A **literal** zero is caught at compile time — `CS0020`, an error rather than an
exception.

The same applies to a `const`. Anything the compiler can evaluate, it checks; a zero that
arrives in a variable at runtime is your responsibility.

## Guarding

```csharp Program.cs
Console.WriteLine(SafeDivide(10, 2)?.ToString() ?? "(undefined)");
Console.WriteLine(SafeDivide(10, 0)?.ToString() ?? "(undefined)");

var items = Array.Empty<int>();
Console.WriteLine(items.Length == 0 ? "no average for an empty set" : $"{items.Average()}");

static int? SafeDivide(int a, int b) => b == 0 ? null : a / b;
```

```output
5
(undefined)
no average for an empty set
```

Returning `int?` makes "no answer" a value the caller must handle, rather than an
exception or a misleading zero.

The empty-average case is the one that bites in real code: `Average()` on an empty
sequence throws `InvalidOperationException`, not `DivideByZeroException`, so a length
check is the guard.
