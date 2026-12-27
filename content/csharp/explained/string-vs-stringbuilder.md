---
title: string vs StringBuilder in C#
description: Why every string operation returns a new string, what that costs in a loop, and the point at which StringBuilder starts being worth it.
kind: concept
track: csharp
slug: string-vs-stringbuilder
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A string cannot be changed, so every operation allocates a new one. Concatenating in a loop allocates once per iteration; StringBuilder keeps one growable buffer and allocates the string at the end.
related:
  - strings
  - class-vs-struct
  - arrays-and-lists
faq:
  - question: When is StringBuilder actually worth it?
    answer: When the number of pieces is unknown or large, which in practice means a loop. For a fixed handful of parts, interpolation is clearer and the compiler already turns it into one Concat call.
  - question: Does + in a single expression allocate each time?
    answer: No. The compiler turns a + b + c + d into one string.Concat call, so it allocates once. The problem is a + inside a loop, where each iteration is a separate statement.
  - question: Why are two identical literals the same object?
    answer: Interning. The compiler puts each distinct literal in a pool and reuses it, so identical literals in the same program share one object. Strings built at runtime are not interned unless you ask.
  - question: Does immutability cost anything else?
    answer: It buys a lot — a string can be shared across threads with no locking and used as a dictionary key safely, precisely because nobody can change it underneath you.
---

A `string` cannot be changed. Every operation that appears to modify one returns a
**new** string.

## Nothing modifies a string

```csharp Program.cs
var text = "hello";
var upper = text.ToUpper();

Console.WriteLine($"original: {text}, upper: {upper}");
Console.WriteLine($"same ref: {ReferenceEquals(text, text.ToUpper().ToLower())}");

var interned = "hello";
Console.WriteLine($"literals interned: {ReferenceEquals(text, interned)}");

var built = new System.Text.StringBuilder();
foreach (var part in new[] { "a", "b", "c" })
{
    built.Append(part);
}
Console.WriteLine($"built: {built}");
```

```output
original: hello, upper: HELLO
same ref: False
literals interned: True
built: abc
```

`text` is unchanged after `ToUpper()`. And `text.ToUpper().ToLower()` produces something
equal to `"hello"` that is **not the same object** — the round trip allocated two strings
and ended up where it started.

The third line is interning: two identical **literals** in the same program are one
object, because the compiler pools them. A string built at runtime is not.

## What it costs in a loop

```csharp Program.cs
using System.Text;

var concatenated = "";

foreach (var n in Enumerable.Range(1, 5))
{
    concatenated += n;
}

var builder = new StringBuilder();

foreach (var n in Enumerable.Range(1, 5))
{
    builder.Append(n);
}

Console.WriteLine($"concatenated: {concatenated}");
Console.WriteLine($"builder:      {builder}");
Console.WriteLine($"equal:        {concatenated == builder.ToString()}");
Console.WriteLine($"joined:       {string.Join("", Enumerable.Range(1, 5))}");
```

```output
concatenated: 12345
builder:      12345
equal:        True
joined:       12345
```

Three ways to the same answer, and they do very different amounts of work.

The `+=` version allocated a **new string on every iteration** — `"1"`, then `"12"`, then
`"123"`, and so on. Each one copies everything built so far, so five iterations copy
1+2+3+4 characters needlessly. At a thousand iterations that is half a million character
copies for a thousand-character result.

`StringBuilder` keeps one growable buffer and copies once, at `ToString()`.

`string.Join` is the best of the three here, because the pieces are already a sequence.

:::tip
The rule is about the **loop**, not the `+`. `a + b + c + d` in one expression compiles to
a single `string.Concat` call and allocates once. It is `+=` inside a loop that multiplies.
:::

## Where interpolation fits

```csharp Program.cs
var name = "Ada";
var count = 3;

var interpolated = $"{name} has {count} items";
var concatenated = name + " has " + count + " items";

Console.WriteLine(interpolated);
Console.WriteLine(concatenated);
Console.WriteLine($"equal: {interpolated == concatenated}");
Console.WriteLine($"same object: {ReferenceEquals(interpolated, concatenated)}");
```

```output
Ada has 3 items
Ada has 3 items
equal: True
same object: False
```

Equal contents, different objects — `==` on strings compares **characters**, not
references, which is the one place C# makes an exception for a reference type.

For a fixed number of pieces, interpolation is the clearest option and costs the same as
concatenation. Reach for `StringBuilder` when you do not know how many pieces there will
be.

## Choosing

| Situation | Use |
| --- | --- |
| A fixed handful of pieces | `$"interpolation"` |
| Joining a sequence you already have | `string.Join` |
| Building in a loop of unknown length | `StringBuilder` |
| A few hundred small appends | `StringBuilder` |
| Two or three pieces in one expression | `+` or interpolation |
| Building a long report line by line | `StringBuilder.AppendLine` |

## Why it works

A `string` is an object holding a length and the characters, allocated as one block. There
is no mechanism to change its length, so there is no mechanism to change it at all — the
API offers only operations that return a new one.

That immutability pays for itself. A string can be passed to any method, shared across
threads and used as a dictionary key with no copying and no locking, because nobody can
modify it behind your back. A mutable string would need defensive copies everywhere, which
is the cost most languages with mutable strings end up paying somewhere else.

`StringBuilder` is a `char[]` plus a length, and `Append` writes into the spare capacity.
When the buffer fills it allocates a larger one — doubling, so the total copying stays
proportional to the final length rather than its square.

That is the whole difference in one sentence: **string concatenation in a loop is
quadratic, and a `StringBuilder` is linear.**

Interning explains the literal result. Each distinct literal goes into a pool at compile
time, and every use of `"hello"` in the program refers to that one object. Runtime-built
strings are not pooled unless you call `string.Intern`, which is rarely worth it — the pool
lives for the life of the process and never releases anything.
