---
title: Indexing and ranges in C#
description: Reading one element, the hat operator that counts from the end, and the range syntax that replaces most calls to Substring and GetRange.
kind: lesson
track: csharp
block: C · Data structures
order: 20
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Index with square brackets from zero, or with a hat to count from the end — s[^1] is the last element. A range s[1..3] takes from 1 up to but not including 3, and s[..] takes everything.
faq:
  - question: What does the hat actually mean?
    answer: ^n is "n from the end", so ^1 is the last element and ^0 is one past it. The off-by-one looks odd until you see that s[^0..] is an empty slice and s[..^0] is everything.
  - question: Is the end of a range included?
    answer: No. s[1..3] gives elements 1 and 2. That makes the length end minus start, and makes s[..i] and s[i..] fit together with nothing lost or repeated.
  - question: Does a range on an array copy?
    answer: Yes, for an array it allocates a new array and copies. That differs from Go, where slicing shares memory. Use Span or Memory when you need a view with no copy.
  - question: Can I use ranges on a List?
    answer: Not directly — List does not support the range indexer. Use GetRange, or CollectionsMarshal.AsSpan for a no-copy view.
---

Square brackets read one element. A range takes several.

:::syntax
```csharp
s[0]        // first
s[^1]       // last — "1 from the end"
s[1..3]     // from 1, excluding 3
s[..3]      // from the start
s[2..]      // to the end
s[..]       // everything
```
:::

## One element, from either end

```csharp Program.cs
var items = new[] { "a", "b", "c", "d" };

Console.WriteLine($"{items[0]} {items[3]}");
Console.WriteLine($"{items[^1]} {items[^2]}");
Console.WriteLine($"{items[items.Length - 1]}");

var text = "Hello";
Console.WriteLine($"{text[0]} {text[^1]}");
```

```output
a d
d c
d
H o
```

`items[^1]` is the last element — read it as "one from the end". It replaces
`items[items.Length - 1]`, which is the same thing with more room for an off-by-one.

The hat works on strings too, and on anything with a `Length` or `Count` and an
indexer.

## Ranges

```csharp Program.cs
var items = new[] { "a", "b", "c", "d", "e" };

Console.WriteLine(string.Join(",", items[1..3]));
Console.WriteLine(string.Join(",", items[..2]));
Console.WriteLine(string.Join(",", items[3..]));
Console.WriteLine(string.Join(",", items[..]));
Console.WriteLine(string.Join(",", items[1..^1]));
Console.WriteLine(string.Join(",", items[^2..]));
```

```output
b,c
a,b
d,e
a,b,c,d,e
b,c,d
d,e
```

The rules:

- **Start is included, end is not.** `items[1..3]` gives indexes 1 and 2.
- Leave out the start and it means 0; leave out the end and it means the length.
- `^` works inside a range, so `items[1..^1]` drops the first and last.

Two properties follow from excluding the end, and both are useful:

- `end - start` is the length, so `items[1..3]` has 2 elements.
- `items[..i]` and `items[i..]` fit together exactly, with nothing lost or repeated.

## On strings

```csharp Program.cs
var text = "Hello, world";

Console.WriteLine(text[..5]);
Console.WriteLine(text[7..]);
Console.WriteLine(text[^5..]);
Console.WriteLine(text.Substring(7, 5));
```

```output
Hello
world
world
world
```

`text[7..]` and `text.Substring(7, 5)` do the same job. The range form says **where to
stop** and `Substring` says **how many** — which is the usual source of `Substring`
off-by-one errors, since you have to compute the length yourself.

## Ranges copy

```csharp Program.cs
var original = new[] { 1, 2, 3, 4 };
var slice = original[1..3];

slice[0] = 99;

Console.WriteLine($"original: {string.Join(",", original)}");
Console.WriteLine($"slice:    {string.Join(",", slice)}");

var view = original.AsSpan(1, 2);
view[0] = 77;
Console.WriteLine($"after Span write: {string.Join(",", original)}");
```

```output
original: 1,2,3,4
slice:    99,3
after Span write: 1,77,3,4
```

:::warning
A range on an array **allocates a new array and copies**. Go's slicing shares memory
instead, so code translated from Go will behave differently — and the C# version is
the safer default.
:::

`AsSpan` is the no-copy view, and the last line shows it writing through to the
original. Use it when the copy would be expensive and you do not need the result to
outlive the call.

## Out of range

```csharp Program.cs
var items = new[] { 1, 2, 3 };

try
{
    Console.WriteLine(items[5]);
}
catch (IndexOutOfRangeException ex)
{
    Console.WriteLine($"index: {ex.Message}");
}

try
{
    Console.WriteLine(string.Join(",", items[1..9]));
}
catch (ArgumentOutOfRangeException ex)
{
    Console.WriteLine($"range: {ex.Message.Split('(')[0].Trim()}");
}
```

```output
index: Index was outside the bounds of the array.
range: Specified argument was out of the range of valid values.
```

Note the two **different** exception types: indexing throws
`IndexOutOfRangeException` and a bad range throws `ArgumentOutOfRangeException`. Code
catching only the first will miss the second.

## Why it works

`^1` is not magic syntax — it creates a `System.Index`, a small struct holding an
offset and a flag for whether it counts from the end. `1..3` creates a
`System.Range` holding two of those.

The compiler then rewrites `items[1..3]` into whatever the type supports: a
`Slice(start, length)` method, or `Array.Copy` for an array, or a `Substring` for a
string.

That rewriting is why ranges work on types that were written years before the syntax
existed, and why `List<T>` **does not** support them — it has no `Slice` method and no
range indexer. `GetRange` is its equivalent.

The `^0` edge deserves a word. `^0` is one past the last element, which sounds useless
until you notice it is what makes `items[..^0]` mean "everything" and `items[^0..]`
mean "nothing". The asymmetry with `^1` being the last element is the price of ranges
excluding their end.

On copying: Go slices share a backing array, which makes slicing free and aliasing bugs
possible. C# arrays copy, which costs memory and makes the result independent. `Span<T>`
gives you Go's behaviour when you want it, with a compiler-enforced rule that it cannot
outlive the thing it points at.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting the end to be included | `s[0..2]` gives two items | The end is excluded |
| `^0` expecting the last element | That is one past the end | `^1` |
| Using ranges on a `List` | No range indexer | `GetRange`, or `CollectionsMarshal.AsSpan` |
| Expecting a range to be a view | Arrays copy | `AsSpan` for a view |
| Catching only `IndexOutOfRangeException` | A bad range throws `ArgumentOutOfRangeException` | Catch both, or check first |

## Practice

```csharp Program.cs
var items = new[] { 10, 20, 30, 40, 50 };

Console.WriteLine(string.Join(",", items[1..4]));
Console.WriteLine(items[1..4].Length);
```

<details><summary>What is printed?</summary>

`20,30,40` then `3`.

Index 1 is included and index 4 is not, so you get indexes 1, 2 and 3 — and the length
is `4 - 1`, which is 3. That subtraction working out is the main practical benefit of
excluding the end.

</details>

```csharp Program.cs
var text = "abcdef";

Console.WriteLine(text[^2..]);
Console.WriteLine(text[..^2]);
Console.WriteLine(text[^0..]);
```

<details><summary>What does each one give?</summary>

`ef`, `abcd`, and an empty string.

`^2..` is "from two from the end" — the last two characters. `..^2` is everything up to
two from the end. And `^0..` starts one past the last character, so there is nothing
left, which is why `^0` is almost never what you want on its own.

</details>

:::keypoints
- `^1` is the last element; `^0` is one past the end.
- A range excludes its end, so the length is `end - start`.
- Ranges copy for arrays — use `AsSpan` for a view that does not.
- `List<T>` has no range indexer; use `GetRange`.
- Indexing and ranges throw **different** exception types.
:::
