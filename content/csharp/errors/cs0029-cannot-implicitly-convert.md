---
title: "C# error CS0029: Cannot implicitly convert type"
description: The difference between a conversion C# refuses outright and one it will do if you ask, why a cast is not a parse, and what the missing-cast hint really means.
kind: error
track: csharp
slug: cs0029-cannot-implicitly-convert
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The two types are unrelated, so no conversion exists at all. If an explicit one does exist you get CS0266 instead, which names the cast. Converting text to a number is neither — that is parsing.
related:
  - cs1061-no-definition-for
  - cs0246-type-or-namespace-not-found
  - cs0019-operator-cannot-be-applied
  - invalid-cast-exception
faq:
  - question: What is the difference between CS0029 and CS0266?
    answer: CS0029 means no conversion exists. CS0266 means one exists but loses information, so the compiler wants you to request it with a cast and take responsibility for the loss.
  - question: Why can I not cast a string to an int?
    answer: Because a cast reinterprets a value, and the characters "12" are not a number in any representation. Turning text into a number is parsing, which is int.Parse or int.TryParse.
  - question: Is a cast ever unsafe?
    answer: Yes, in two ways. A numeric cast can silently truncate or overflow, and a reference cast that is wrong throws InvalidCastException at runtime. Prefer as with a null check, or pattern matching.
  - question: Why does var not solve this?
    answer: Because var infers from the right-hand side, it does not convert. It removes the mismatch by changing the variable's type, which is sometimes right and sometimes hides the real intent.
---

```csharp Program.cs
int count = "12";

Console.WriteLine(count);
```

```output
Program.cs(1,13): error CS0029: Cannot implicitly convert type 'string' to 'int'
```

No conversion exists between `string` and `int`. Not a narrowing one, not a lossy one —
none at all.

Note what the message does **not** say. There is no "are you missing a cast?" hint here,
because a cast would not help either.

## The other one: a conversion that exists

```csharp Program.cs
double price = 9.99;
int rounded = price;

Console.WriteLine(rounded);
```

```output
Program.cs(2,15): error CS0266: Cannot implicitly convert type 'double' to 'int'. An explicit conversion exists (are you missing a cast?)
```

A **different code**, and the extra sentence is the whole difference. `double` to `int`
is possible, it loses the fractional part, and C# wants you to say so.

```csharp Program.cs
double price = 9.99;

Console.WriteLine($"cast      {(int)price}");
Console.WriteLine($"rounded   {(int)Math.Round(price)}");
Console.WriteLine($"ceiling   {(int)Math.Ceiling(price)}");
Console.WriteLine($"truncated {Math.Truncate(price)}");
```

```output
cast      9
rounded   10
ceiling   10
truncated 9
```

`(int)price` gives **9**, not 10. A numeric cast truncates towards zero; it does not
round. If you wanted 10 you had to say `Math.Round` — the cast will not guess.

:::warning
This is the quiet one. `(int)9.99` compiling to `9` is correct and often not what was
meant. The compiler asked you to confirm the loss, and a cast is you confirming it.
:::

## Text to number is parsing, not casting

```csharp Program.cs
Console.WriteLine(int.Parse("12") + 1);

if (int.TryParse("not a number", out var parsed))
{
    Console.WriteLine($"parsed {parsed}");
}
else
{
    Console.WriteLine($"could not parse, parsed is {parsed}");
}
```

```output
13
could not parse, parsed is 0
```

`int.Parse` throws on bad input; `int.TryParse` returns `false` and sets the output to
`0`.

Use `TryParse` whenever the text came from outside your program. Use `Parse` only for
input you control, such as a literal in a test.

## The conversions C# will and will not do implicitly

| From → To | Implicit | Why |
| --- | --- | --- |
| `int` → `long` | yes | No value can be lost |
| `int` → `double` | yes | No value can be lost |
| `long` → `int` | **no** — `CS0266` | Can overflow |
| `double` → `int` | **no** — `CS0266` | Loses the fraction |
| `double` → `decimal` | **no** — `CS0266` | Different representation |
| `string` → `int` | **no** — `CS0029` | Not a conversion at all |
| Derived → base | yes | Every derived object is a base |
| Base → derived | **no** — `CS0266` | Not every base object is a derived |

The pattern: **widening is implicit, narrowing needs a cast, and unrelated is neither.**

## The reference case fails at runtime

```csharp Program.cs
object boxed = "a string";

Console.WriteLine($"as:      {boxed as string}");
Console.WriteLine($"is:      {boxed is string}");

object number = 42;
Console.WriteLine($"wrong as: {(number as string) ?? "(null)"}");

try
{
    Console.WriteLine((string)number);
}
catch (InvalidCastException)
{
    Console.WriteLine("cast threw InvalidCastException");
}
```

```output
as:      a string
is:      True
wrong as: (null)
cast threw InvalidCastException
```

A reference cast compiles and then fails at runtime if the object is the wrong type.

`as` returns `null` instead of throwing, and `is` asks without converting. Prefer
pattern matching — `if (boxed is string text)` tests and assigns in one step, which is why
it has largely replaced both.
