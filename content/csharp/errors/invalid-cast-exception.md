---
title: "C# InvalidCastException: unable to cast object of type"
description: Why a cast that compiles still fails at runtime, the three safe alternatives, and the boxing case where the cast has to be exact.
kind: error
track: csharp
slug: invalid-cast-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The object was not the type you cast it to. Use pattern matching with is, which tests and assigns in one step, or as when you want null instead of an exception.
related:
  - cs0029-cannot-implicitly-convert
  - null-reference-exception
  - format-exception
faq:
  - question: Why does the compiler allow a cast that cannot work?
    answer: Because a cast is you asserting the type. The compiler only checks that the conversion is possible for some object of that static type, and defers the real check to runtime.
  - question: Should I use as or is?
    answer: is with a pattern, in almost every case. It tests and gives you the typed variable together, so there is no nullable result to handle afterwards.
  - question: Why must an unboxing cast match exactly?
    answer: Because unboxing reads the stored value with a known layout. An int boxed as object must be unboxed as int — not long — even though int widens to long freely.
  - question: What exception does a failed as produce?
    answer: None. It returns null, which is why a NullReferenceException later is the usual symptom of using as without checking.
---

```csharp Program.cs
object value = 42;

Console.WriteLine((string)value);
```

```output
Unhandled exception. System.InvalidCastException: Unable to cast object of type 'System.Int32' to type 'System.String'.
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

The message names **both** types: what it was, and what you asked for. That is usually the
whole diagnosis.

The compiler allowed it because `value` is declared `object`, and some `object` could be a
`string`. The check it cannot do is whether *this* one is.

## Fix 1 · pattern matching

```csharp Program.cs
object[] values = { 42, "Ada", 3.5, true };

foreach (var value in values)
{
    var described = value switch
    {
        int n => $"int {n}",
        string s => $"string of {s.Length}",
        double d => $"double {d}",
        _ => $"something else: {value.GetType().Name}",
    };

    Console.WriteLine(described);
}
```

```output
int 42
string of 3
double 3.5
something else: Boolean
```

`int n =>` tests the type **and** gives you the typed variable. No cast, no exception, and
the `_` arm handles everything you did not list.

This is the modern answer and it should be your default.

## Fix 2 · is with a pattern

```csharp Program.cs
object value = "Ada";

if (value is string text)
{
    Console.WriteLine($"length {text.Length}");
}

object number = 42;

if (number is string notText)
{
    Console.WriteLine(notText);
}
else
{
    Console.WriteLine("not a string, and nothing threw");
}
```

```output
length 3
not a string, and nothing threw
```

One test, one typed variable, no exception on failure. `text` exists only where the test
succeeded, which the compiler enforces.

## Fix 3 · as, when null is a useful answer

```csharp Program.cs
object value = 42;

var asText = value as string;

Console.WriteLine($"as string: {asText ?? "(null)"}");
Console.WriteLine($"length:    {asText?.Length.ToString() ?? "(no value)"}");

object real = "Ada";
Console.WriteLine($"real:      {(real as string) ?? "(null)"}");
```

```output
as string: (null)
length:    (no value)
real:      Ada
```

`as` returns `null` rather than throwing. It only works for reference types and nullable
value types — `value as int` does not compile.

The risk is that `null` travels. If you use `as` and do not check, the failure surfaces
later as a `NullReferenceException` with no clue about the cast that caused it.

## Unboxing has to be exact

```csharp Program.cs
object boxed = 42;

Console.WriteLine($"as int:  {(int)boxed}");

try
{
    Console.WriteLine((long)boxed);
}
catch (InvalidCastException)
{
    Console.WriteLine("unboxing to long threw, even though int widens to long");
}

Console.WriteLine($"two steps: {(long)(int)boxed}");
Console.WriteLine($"convert:   {Convert.ToInt64(boxed)}");
```

```output
as int:  42
unboxing to long threw, even though int widens to long
two steps: 42
convert:   42
```

An `int` boxed into an `object` must be unboxed **as an `int`**, even though `int` converts
to `long` freely in ordinary code.

Unboxing reads the stored bits with a known layout. It is not a conversion, so no widening
applies — you unbox to the exact type, then convert.

## Which to use

| Situation | Use |
| --- | --- |
| Several possible types | `switch` with type patterns |
| One possible type, failure is normal | `is T value` |
| One possible type, failure is a bug | A cast — let it throw |
| You want `null` on failure | `as` |
| Converting between numeric types | `Convert`, or unbox then cast |
| Unboxing | The **exact** boxed type |

Row three is deliberate. If the object genuinely must be that type, a cast failing loudly
at the point of the mistake is better than a `null` discovered twenty lines later.
