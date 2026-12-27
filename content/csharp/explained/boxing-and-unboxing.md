---
title: Boxing and unboxing in C#
description: What happens when an int becomes an object, why two boxes of the same number are not the same object, and where boxing hides in ordinary-looking code.
kind: concept
track: csharp
slug: boxing-and-unboxing
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: Boxing copies a value type onto the heap inside an object wrapper so it can be treated as a reference. Each box is a separate allocation, which is why two boxes of the same number are not the same object.
related:
  - class-vs-struct
  - type-conversion
  - data-types
faq:
  - question: When does boxing happen without me asking?
    answer: Assigning a value type to object or to an interface it implements, and using one where a reference is expected. Generics avoid it, which is why List<int> does not box and the old ArrayList did.
  - question: Why must unboxing name the exact type?
    answer: Because it reads the stored bits with a known layout rather than converting. An int boxed as object must come out as int, even though int converts to long freely elsewhere.
  - question: Does string interpolation box?
    answer: Not since C# 10. The interpolated string handler takes the value generically and formats it without boxing, which removed a lot of accidental allocation from logging code.
  - question: Is boxing actually slow?
    answer: One box is trivial. A million in a loop is an allocation and a collection each, which is why it matters in hot paths and not in ordinary code.
---

Boxing puts a value type **inside an object on the heap** so it can be used where a
reference is expected.

## Each box is its own object

```csharp Program.cs
int value = 42;
object boxed1 = value;
object boxed2 = value;

Console.WriteLine($"values equal:     {boxed1.Equals(boxed2)}");
Console.WriteLine($"same reference:   {ReferenceEquals(boxed1, boxed2)}");
Console.WriteLine($"unboxed equal:    {(int)boxed1 == (int)boxed2}");
Console.WriteLine($"type of boxed:    {boxed1.GetType().Name}");

object small = 1;
object small2 = 1;
Console.WriteLine($"even 1 is boxed twice: {ReferenceEquals(small, small2)}");
```

```output
values equal:     True
same reference:   False
unboxed equal:    True
type of boxed:    Int32
even 1 is boxed twice: False
```

Two boxes of the same number are **different objects**. `Equals` says they are equal and
`ReferenceEquals` says they are not, because each box is a separate allocation.

There is no cache. Even boxing `1` twice allocates twice — unlike some languages, which
keep small integers interned.

Note `GetType()` returns `Int32`, not `Object`. The box remembers exactly what it holds,
which is what makes unboxing possible at all.

## Unboxing must be exact

```csharp Program.cs
object boxed = 42;

Console.WriteLine($"as int:   {(int)boxed}");

try
{
    Console.WriteLine((long)boxed);
}
catch (InvalidCastException)
{
    Console.WriteLine("as long:  InvalidCastException");
}

Console.WriteLine($"two steps: {(long)(int)boxed}");
Console.WriteLine($"convert:   {Convert.ToInt64(boxed)}");
```

```output
as int:   42
as long:  InvalidCastException
two steps: 42
convert:   42
```

An `int` widens to a `long` silently in ordinary code, and **not** when unboxing.

Unboxing is not a conversion. It checks the box's type, then reads four bytes with the
layout of an `int`. Reading them as a `long` would read eight bytes of something else, so
it is refused.

## Where it hides

```csharp Program.cs
var list = new List<int> { 1, 2, 3 };
var sum = 0;

foreach (var n in list)
{
    sum += n;
}

Console.WriteLine($"generic list, no boxing: {sum}");

var objects = new List<object> { 1, 2, 3 };
var objectSum = 0;

foreach (var o in objects)
{
    objectSum += (int)o;
}

Console.WriteLine($"list of object, boxed:   {objectSum}");
Console.WriteLine($"interface on a struct:   {Compare(1, 2)}");

static int Compare(int a, int b) => ((IComparable<int>)a).CompareTo(b);
```

```output
generic list, no boxing: 6
list of object, boxed:   6
interface on a struct:   -1
```

Same answer, different cost.

`List<int>` stores `int` values directly — the generic type parameter is substituted for
real, so nothing is boxed. `List<object>` boxes every element on the way in.

That is what generics were **for**. Before them, `ArrayList` held `object`, so every
number in a collection was boxed and every read was an unboxing cast.

The last line shows the subtler case: casting a struct to an interface boxes it, because
an interface reference must point at something on the heap.

## The cases that no longer box

```csharp Program.cs
var count = 42;

Console.WriteLine($"interpolation: {count}");
Console.WriteLine(string.Format("format: {0}", count));
Console.WriteLine($"ToString: {count.ToString()}");
Console.WriteLine($"equality: {count.Equals(42)}");
Console.WriteLine($"generic:  {Describe(count)}");

static string Describe<T>(T value) => $"T was {typeof(T).Name}";
```

```output
interpolation: 42
format: 42
ToString: 42
equality: True
generic:  T was Int32
```

Five operations on an `int`, and only one of them boxes.

`count.ToString()` and `count.Equals(42)` call members declared on `Int32` itself, so the
value is used directly. `Describe(count)` substitutes `int` for `T` for real, which is why
it can report the type name without an object anywhere.

:::tip
`string.Format` boxes its arguments, because it takes `params object?[]`. String
*interpolation* has not boxed since C# 10 — the compiler uses an interpolated string
handler that takes each value generically. Prefer interpolation, including in logging.
:::

## What boxes and what does not

| Operation | Boxes |
| --- | --- |
| `object o = 42;` | yes |
| `IComparable c = 42;` | yes |
| `List<int>` | **no** |
| `List<object>` holding numbers | yes, each one |
| `ArrayList` holding numbers | yes, each one |
| `string.Format("{0}", 42)` | yes |
| `$"{42}"` since C# 10 | **no** |
| `42.ToString()` | no — called directly on the value |
| `42.Equals(42)` | no — the typed overload |
| A generic method with `T = int` | no |

The practical summary: **generics do not box, `object` does.** If a hot loop is
allocating and you cannot see `new`, look for a value type going into an `object` or an
interface.
