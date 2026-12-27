---
title: "C# IndexOutOfRangeException: index was outside the bounds"
description: The off-by-one in a loop, why a list throws a different exception from an array, and the index-from-end syntax that removes the arithmetic.
kind: error
track: csharp
slug: index-out-of-range-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You used an index that does not exist. Valid indexes run from 0 to Length minus 1, so the last item of a three-item array is at index 2. Use the ^1 index-from-end syntax rather than Length minus 1.
related:
  - key-not-found-exception
  - null-reference-exception
  - cs1061-no-definition-for
faq:
  - question: Why does a List throw ArgumentOutOfRangeException instead?
    answer: Because the indexer is an ordinary method that validates its argument, so it reports a bad argument. An array index is a runtime operation, which reports IndexOutOfRangeException. Catch both by catching their base, or avoid both.
  - question: What does ^1 mean?
    answer: One from the end. items[^1] is the last element and items[^2] the one before, which removes the Length minus 1 arithmetic where most off-by-one errors are written.
  - question: Why is the last valid index Length minus 1?
    answer: Because indexes count from zero. Three items are at 0, 1 and 2 — so Length is 3 and the last index is 2. The count and the last index are never the same number.
  - question: Does foreach avoid this entirely?
    answer: Yes. A foreach has no index to get wrong, which is why it should be the default and an indexed for loop the exception, used when you genuinely need the position.
---

```csharp Program.cs
var items = new[] { "a", "b", "c" };

Console.WriteLine(items[3]);
```

```output
Unhandled exception. System.IndexOutOfRangeException: Index was outside the bounds of the array.
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

Three items, and index 3 does not exist. The valid indexes are **0, 1 and 2**.

`Length` is 3 and the last index is 2. Those are never the same number, and that is the
whole of this error.

## Cause 1 · the loop boundary

```csharp Program.cs
var items = new[] { "a", "b", "c" };

for (var i = 0; i < items.Length; i++)
{
    Console.Write($"{items[i]} ");
}

Console.WriteLine();

foreach (var item in items)
{
    Console.Write($"{item} ");
}

Console.WriteLine();
```

```output
a b c 
a b c 
```

`i < items.Length` is correct. `i <= items.Length` is the bug, and it is one character.

The `foreach` version cannot have the problem at all. Prefer it, and reach for the
indexed loop only when you actually need `i`.

## Cause 2 · Length minus 1 arithmetic

```csharp Program.cs
var items = new[] { "a", "b", "c" };

Console.WriteLine($"old way:  {items[items.Length - 1]}");
Console.WriteLine($"from end: {items[^1]}");
Console.WriteLine($"second:   {items[^2]}");
Console.WriteLine($"a slice:  {string.Join(",", items[1..])}");
Console.WriteLine($"no last:  {string.Join(",", items[..^1])}");
```

```output
old way:  c
from end: c
second:   b
a slice:  b,c
no last:  a,b
```

`^1` means **one from the end**. It reads better than `Length - 1` and there is no
arithmetic to get wrong.

Ranges compose with it: `items[1..]` skips the first, `items[..^1]` drops the last.

:::tip
`^0` is **not** the last element — it is one past the end, and throws. The symmetry is
that `items[^0]` equals `items[Length]`. Start counting from `^1`.
:::

## A list throws something different

```csharp Program.cs
var list = new List<string> { "a", "b", "c" };

try
{
    Console.WriteLine(list[3]);
}
catch (ArgumentOutOfRangeException ex)
{
    Console.WriteLine($"list threw: {ex.GetType().Name}");
}

var array = new[] { "a", "b", "c" };

try
{
    Console.WriteLine(array[3]);
}
catch (IndexOutOfRangeException ex)
{
    Console.WriteLine($"array threw: {ex.GetType().Name}");
}
```

```output
list threw: ArgumentOutOfRangeException
array threw: IndexOutOfRangeException
```

Same mistake, two exception types.

A `List<T>` indexer is an ordinary method that validates its argument, so it reports a bad
**argument**. An array index is a runtime instruction, so it reports a bad **index**.

Neither derives from the other in a useful way — both derive from `SystemException` — so
code that must handle either should catch `Exception` and check, or better, check the
bounds first.

## Checking before indexing

```csharp Program.cs
var items = new[] { "a", "b", "c" };

Console.WriteLine(At(items, 1) ?? "(none)");
Console.WriteLine(At(items, 9) ?? "(none)");

var empty = Array.Empty<string>();
Console.WriteLine(empty.FirstOrDefault() ?? "(empty)");
Console.WriteLine(items.ElementAtOrDefault(9) ?? "(no element)");

static string? At(string[] source, int index)
    => index >= 0 && index < source.Length ? source[index] : null;
```

```output
b
(none)
(empty)
(no element)
```

Three ways to ask safely. An explicit bounds check, `FirstOrDefault` for the first, and
`ElementAtOrDefault` for an arbitrary position.

All three return `null` rather than throwing, which means you must then handle the
`null` — see the `NullReferenceException` page for what happens if you do not.

## The valid range

| Collection of 3 items | Valid | Invalid |
| --- | --- | --- |
| Index | 0, 1, 2 | 3, and anything negative |
| From the end | `^1`, `^2`, `^3` | `^0`, `^4` |
| `Length` / `Count` | 3 | — |
| Last index | `Length - 1` = 2, or `^1` | — |
