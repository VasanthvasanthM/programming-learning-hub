---
title: "C# error CS0019: Operator cannot be applied to operands"
description: Why plus works on strings and minus does not, the bool and int mix-up behind most of these, and the operators a custom type has to define itself.
kind: error
track: csharp
slug: cs0019-operator-cannot-be-applied
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The operator is not defined for those two types together. Most often it is a string where a number was meant, or a bool compared with an integer as if C# allowed truthiness.
related:
  - cs0029-cannot-implicitly-convert
  - cs1503-argument-cannot-convert
  - format-exception
faq:
  - question: Why can I add strings but not subtract them?
    answer: Because + is defined for string as concatenation and - is not defined at all. Addition got a meaning for text; subtraction has no obvious one, so the language declines to invent it.
  - question: Why can I not use an int where a bool is expected?
    answer: C# has no truthiness. Zero is not false and one is not true, so a condition must be an actual bool. That is deliberate — it removes the if (x = 1) class of bug entirely.
  - question: Why does == fail on my own class?
    answer: It does not fail, it compares references. If you get CS0019 it is usually with a struct, which has no == unless you define one. Classes get reference equality for free; structs get none.
  - question: How do I add two values of a generic type?
    answer: Constrain it with where T : INumber<T>. Generic maths arrived in .NET 7 and is the supported way to write arithmetic over a type parameter.
---

```csharp Program.cs
var flag = true;
var number = 5;

Console.WriteLine(flag + number);
```

```output
Program.cs(4,19): error CS0019: Operator '+' cannot be applied to operands of type 'bool' and 'int'
```

The message names the operator and both types. That triple is the whole diagnosis.

## Cause 1 · a string where a number was meant

```csharp Program.cs
var a = "5";
var b = "3";

Console.WriteLine(a - b);
```

```output
Program.cs(4,19): error CS0019: Operator '-' cannot be applied to operands of type 'string' and 'string'
```

The asymmetry catches people out: `a + b` compiles and gives `"53"`, while `a - b` does
not compile at all.

`+` is defined for `string` as concatenation. `-` has no sensible meaning for text, so it
was never defined.

```csharp Program.cs
var a = "5";
var b = "3";

Console.WriteLine($"concatenated: {a + b}");
Console.WriteLine($"subtracted:   {int.Parse(a) - int.Parse(b)}");
Console.WriteLine($"added:        {int.Parse(a) + int.Parse(b)}");
```

```output
concatenated: 53
subtracted:   2
added:        8
```

`"5" + "3"` is `"53"` and `5 + 3` is `8`. If a total ever comes out as a long string of
digits, this is why.

## Cause 2 · expecting truthiness

```csharp Program.cs
var count = 0;

if (count == 0)
{
    Console.WriteLine("explicit comparison, which C# requires");
}

var items = new List<string>();

if (items.Count == 0)
{
    Console.WriteLine("not: if (items.Count)");
}

Console.WriteLine($"any: {items.Any()}");
```

```output
explicit comparison, which C# requires
not: if (items.Count)
any: False
```

`if (count)` is `CS0029` — an `int` is not a `bool`. C# has **no truthiness**: zero is not
false, `null` is not false, and an empty string is not false.

It costs a few extra characters and removes a whole family of bugs, including the classic
`if (x = 1)` assignment-in-a-condition, which in C# does not compile unless `x` is a
`bool`.

## Cause 3 · a type with no operator defined

```csharp Program.cs
var a = new Money(10);
var b = new Money(5);

Console.WriteLine($"added:   {(a + b).Amount}");
Console.WriteLine($"equal:   {a == new Money(10)}");
Console.WriteLine($"compared: {a.Amount > b.Amount}");

readonly struct Money
{
    public Money(decimal amount) => Amount = amount;

    public decimal Amount { get; }

    public static Money operator +(Money left, Money right) => new(left.Amount + right.Amount);

    public static bool operator ==(Money left, Money right) => left.Amount == right.Amount;
    public static bool operator !=(Money left, Money right) => !(left == right);

    public override bool Equals(object? obj) => obj is Money m && m == this;
    public override int GetHashCode() => Amount.GetHashCode();
}
```

```output
added:   15
equal:   True
compared: True
```

A `struct` has **no** operators by default — not even `==`. Using one is `CS0019` until
you define it.

A `class` gets `==` for free, but it compares references rather than contents, which is
the subject of the equality lesson.

## Which operators exist by default

| Types | `+` | `-` | `==` | `<` |
| --- | --- | --- | --- | --- |
| Two numbers | yes | yes | yes | yes |
| Two strings | concatenation | **no** | yes, by value | **no** |
| `string` and a number | concatenation | **no** | **no** | **no** |
| `bool` and a number | **no** | **no** | **no** | **no** |
| Two classes | no | no | yes, by reference | no |
| Two structs | **no** | **no** | **no** | **no** |
| `DateTime` minus `DateTime` | no | yes → `TimeSpan` | yes | yes |

The `DateTime` row is worth noticing: subtracting two dates gives a `TimeSpan`, and
*adding* two dates is not defined, because the result would be meaningless.

## Arithmetic in a generic method

```csharp Program.cs
using System.Numerics;

Console.WriteLine(Sum(new[] { 1, 2, 3 }));
Console.WriteLine(Sum(new[] { 1.5, 2.5 }));
Console.WriteLine(Sum(new[] { 10m, 0.5m }));

static T Sum<T>(IEnumerable<T> values) where T : INumber<T>
{
    var total = T.Zero;

    foreach (var value in values)
    {
        total += value;
    }

    return total;
}
```

```output
6
4
10.5
```

Without the constraint, `total += value` is `CS0019` — the compiler has no reason to
believe `T` supports `+`.

`where T : INumber<T>` is **generic maths**, added in .NET 7. One method, three numeric
types, and `T.Zero` gives the right zero for each.
