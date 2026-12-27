---
title: "C# error CS1503: Argument cannot convert from one type to another"
description: Reading the argument number in the message, why overload resolution reports this instead of a missing method, and the ref and out modifiers it also covers.
kind: error
track: csharp
slug: cs1503-argument-cannot-convert
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You passed the wrong type to a parameter. The message numbers the argument from one, so "Argument 2" is the second one. With overloads, it means no candidate accepted what you passed.
related:
  - cs0029-cannot-implicitly-convert
  - cs1061-no-definition-for
faq:
  - question: Are arguments numbered from zero or one?
    answer: From one. "Argument 1" is the first argument, which trips people up because almost everything else in C# counts from zero.
  - question: Why does the compiler not pick the overload that fits?
    answer: It tried. CS1503 on a method with overloads means every candidate was rejected, and the compiler reports the closest one. CS1501 is the related error for the wrong argument count.
  - question: Do I need ref or out at the call site?
    answer: Yes, both. C# requires the modifier on the argument as well as the parameter, so a reader can see at the call that the variable may be changed. Omitting it is CS1620.
  - question: Why does a derived type not satisfy an interface parameter?
    answer: It does, if the type declares it implements the interface. If you get CS1503 passing a class to an interface parameter, the class is missing the declaration — C# checks interfaces nominally.
---

```csharp Program.cs
Console.WriteLine(Describe("Ada"));

static string Describe(int id) => $"id {id}";
```

```output
Program.cs(1,28): error CS1503: Argument 1: cannot convert from 'string' to 'int'
```

**Argument 1** is the first argument. The numbering starts at one, unlike almost
everything else in C#.

## Cause 1 · the wrong type

```csharp Program.cs
Console.WriteLine(Describe(1));
Console.WriteLine(Describe(int.Parse("2")));

static string Describe(int id) => $"id {id}";
```

```output
id 1
id 2
```

Either pass the right type, or convert first. Converting text to a number is parsing —
there is no cast that does it.

## Cause 2 · arguments in the wrong order

```csharp Program.cs
Console.WriteLine(Repeat("ab", 3));

static string Repeat(string text, int times) => string.Concat(Enumerable.Repeat(text, times));
```

```output
ababab
```

Swap those arguments and you get `CS1503` twice — once for each — because both are wrong
at once.

Named arguments make this impossible to get wrong, and they are worth using when a call
takes two parameters of different types that could plausibly be confused:

```csharp Program.cs
Console.WriteLine(Repeat(times: 3, text: "ab"));

static string Repeat(string text, int times) => string.Concat(Enumerable.Repeat(text, times));
```

```output
ababab
```

Named arguments may appear in any order.

## Cause 3 · no overload accepted it

```csharp Program.cs
Console.WriteLine(Shapes.Area(2.0));
Console.WriteLine(Shapes.Area(2, 3));

static class Shapes
{
    public static double Area(double radius) => Math.PI * radius * radius;
    public static double Area(double width, double height) => width * height;
}
```

```output
12.566370614359172
6
```

Both calls resolve. Passing a `string` to either would report `CS1503` naming just one of
them — the compiler picks the closest candidate for the message, which can be misleading
when the real answer is "none of these".

Note these are **methods on a type**, not local functions. Two local functions named
`Area` would not compile at all, whatever their parameters — that is `CS0128`.

If the message names an overload you did not intend to call, check the argument **count**
first: the wrong number of arguments is `CS1501`, a different error.

## The modifiers count too

```csharp Program.cs
var value = 0;

Set(ref value);
Console.WriteLine($"after ref: {value}");

if (TryGet(out var fetched))
{
    Console.WriteLine($"out gave: {fetched}");
}

static void Set(ref int target) => target = 42;

static bool TryGet(out int result)
{
    result = 7;
    return true;
}
```

```output
after ref: 42
out gave: 7
```

`ref` and `out` must be written at the **call site** as well as in the signature. Leaving
one off is `CS1620`, which says the argument must be passed with that keyword.

The redundancy is deliberate. A reader scanning the call can see that `value` may be
modified, without looking up the method.

## Reading the message

| Message fragment | Means |
| --- | --- |
| `Argument 1` | The **first** argument, counting from one |
| `cannot convert from 'string' to 'int'` | The types, in that order: yours, then the expected one |
| Named an overload you did not expect | Probably the wrong argument count — see `CS1501` |
| `must be passed with the 'out' keyword` | `CS1620` — add the modifier at the call |
