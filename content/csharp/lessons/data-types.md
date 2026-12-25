---
title: C# data types
description: The types you will use constantly, why decimal exists alongside double, how integer division truncates, and what overflow does when nobody is checking.
kind: lesson
track: csharp
block: A · Getting started
order: 4
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Use int for whole numbers, double for general decimals, decimal for money, string for text and bool for true or false. Integer division discards the remainder, and overflow wraps silently unless you ask it not to.
faq:
  - question: double or decimal?
    answer: double for measurements and science, decimal for money. decimal stores base-10 digits so 0.1 plus 0.2 is exactly 0.3, at the cost of being slower and holding a smaller range.
  - question: What is the difference between int and Int32?
    answer: Nothing at all. int is an alias for System.Int32, and the same goes for string and System.String. Use the lower-case keyword; it is the convention.
  - question: Why does my int overflow silently?
    answer: Because arithmetic is unchecked by default for speed. Wrap it in a checked block, or set CheckForOverflowUnderflow in the .csproj, to get an OverflowException instead.
  - question: What is a nullable value type?
    answer: int? is an int that can also be null, written Nullable<int>. It is how you distinguish "no value" from zero, which a plain int cannot do.
---

Five types cover most C# you will write.

| Type | Holds | Default |
| --- | --- | --- |
| `int` | whole numbers, ±2.1 billion | `0` |
| `double` | decimals, fast and inexact | `0` |
| `decimal` | decimals, exact base-10 — **money** | `0` |
| `string` | text, immutable | `null` |
| `bool` | `true` / `false` | `false` |

## The everyday types

```csharp Program.cs
int count = 42;
double ratio = 19.99;
decimal price = 19.99m;
string name = "Ada";
bool ready = true;

Console.WriteLine($"{count} {ratio} {price} {name} {ready}");
Console.WriteLine($"{count.GetType().Name} {ratio.GetType().Name} {price.GetType().Name}");
```

```output
42 19.99 19.99 Ada True
Int32 Double Decimal
```

Note the `m` on `19.99m`. Without it the literal is a `double`, and assigning it to a
`decimal` is a compile error — the suffix is how you say which you meant.

Note also that `bool` prints as `True`, capitalised. That is `ToString()` on
`System.Boolean`, and it catches people writing JSON by hand.

## Integer division truncates

```csharp Program.cs
Console.WriteLine($"{7 / 2} {7 % 2}");
Console.WriteLine($"{7 / 2.0}");
Console.WriteLine($"{(double)7 / 2}");

int total = 7, items = 2;
Console.WriteLine($"{total / items}");
Console.WriteLine($"{(double)total / items}");
```

```output
3 1
3.5
3.5
3
3.5
```

`7 / 2` is `3`, not `3.5`. Two integers means integer division, and `%` gives the
remainder separately.

The fix is to make one side a decimal — either by writing `2.0` or by casting with
`(double)`. Casting the **result** is too late: `(double)(total / items)` is `3`.

## double is not exact; decimal is

```csharp Program.cs
Console.WriteLine(0.1 + 0.2);

double a = 0.1, b = 0.2;
Console.WriteLine(a + b);

Console.WriteLine(0.1m + 0.2m);
Console.WriteLine(0.1m + 0.2m == 0.3m);
```

```output
0.30000000000000004
0.30000000000000004
0.3
True
```

Both `double` lines give the long answer. `decimal` gives exactly `0.3`, and compares
equal to `0.3m`.

:::warning
C# differs from Go here. Go computes `0.1 + 0.2` **as a constant, exactly**, and
prints `0.3`; C# gives `0.30000000000000004` whether the values are literals or
variables. If you have read the Go track, this is the one number that changes.
:::

That is why `decimal` exists. It stores base-10 digits, so a tenth is representable,
and money arithmetic comes out right. The cost is speed — roughly an order of
magnitude slower — and a smaller range.

**Use `decimal` for money. Use `double` for measurements.** Never the other way
round.

## Overflow wraps, silently

```csharp Program.cs
int max = int.MaxValue;
Console.WriteLine(max);

unchecked
{
    Console.WriteLine(max + 1);
}

byte small = 255;
unchecked
{
    small++;
}
Console.WriteLine(small);
```

```output
2147483647
-2147483648
0
```

One past the top is the bottom. Arithmetic is **unchecked by default**, for speed.

To get an exception instead:

```csharp Program.cs
int max = int.MaxValue;

try
{
    checked
    {
        Console.WriteLine(max + 1);
    }
}
catch (OverflowException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}
```

```output
caught: Arithmetic operation resulted in an overflow.
```

`checked` turns overflow into an `OverflowException`. Setting
`<CheckForOverflowUnderflow>true</CheckForOverflowUnderflow>` in the `.csproj` makes
it the default for the whole project, which is worth doing for anything financial.

## Nullable value types

```csharp Program.cs
int? maybe = null;
int definitely = 5;

Console.WriteLine($"{maybe.HasValue} {definitely}");
Console.WriteLine(maybe ?? -1);

maybe = 7;
Console.WriteLine($"{maybe.HasValue} {maybe.Value}");
```

```output
False 5
-1
True 7
```

`int?` is an `int` that can also be `null`. It is how you tell "no value" from zero,
which a plain `int` cannot do — exactly the problem Go solves with a pointer or a
separate flag.

## Why it works

`int`, `double` and `bool` are **value types**: the variable holds the bits. `string`
and arrays are **reference types**: the variable holds a reference to an object
elsewhere. Lesson 22 is about the consequences, and they are large.

`int` is an alias for `System.Int32`, `string` for `System.String`, and so on for
every built-in type. They are not different things, and the keyword is the convention.

The default value rule follows from value types holding bits: a zeroed `int` is `0`,
a zeroed `bool` is `false`, and a zeroed reference is `null`. That is why `default(T)`
works for any type at all.

Overflow being unchecked is a deliberate speed trade inherited from C. The checked
form compiles to an extra test per operation, which matters in a tight loop and
almost nowhere else — so if you are doing arithmetic on money or sizes, turn it on
project-wide and forget about it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Dividing two ints and expecting a decimal | The remainder is discarded | `(double)total / items` |
| Casting after the division | `(double)(a / b)` truncates first | Cast an operand |
| `double` for money | Errors accumulate; totals come out a penny wrong | `decimal`, with the `m` suffix |
| Comparing doubles with `==` | `0.1 + 0.2 == 0.3` is false | Compare against a tolerance, or use `decimal` |
| Assuming overflow throws | It wraps, silently | `checked`, or the project setting |

## Practice

```csharp Program.cs
int total = 10;
int count = 4;
Console.WriteLine(total / count);
```

<details><summary>What is printed, and how do you get 2.5?</summary>

`2`. Both are `int`, so the remainder is discarded.

For `2.5`, cast an operand: `(double)total / count`. Writing
`(double)(total / count)` is too late — the truncation already happened, and you get
`2`.

</details>

```csharp Program.cs
decimal a = 0.1m + 0.2m;
double b = 0.1 + 0.2;

Console.WriteLine(a == 0.3m);
Console.WriteLine(b == 0.3);
```

<details><summary>Why does one comparison succeed and the other fail?</summary>

`True` then `False`.

`decimal` stores base-10 digits, so a tenth is exact and the sum is exactly `0.3m`.
`double` stores base-2 fractions, where a tenth is not representable, so the sum is
very slightly off `0.3`.

This is the single best reason to use `decimal` for anything a person will check with
a calculator.

</details>

:::keypoints
- `int`, `double`, `decimal`, `string`, `bool` cover most code.
- Integer division truncates — cast an **operand**, not the result.
- `double` is inexact; `decimal` is exact base-10 and is the money type.
- Overflow wraps silently unless you use `checked`.
- `int?` distinguishes "no value" from zero.
:::
