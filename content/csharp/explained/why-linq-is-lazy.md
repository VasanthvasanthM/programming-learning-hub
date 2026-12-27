---
title: Why LINQ is lazy in C#
description: A LINQ query does nothing until you enumerate it, and it runs again every time you do. The double-enumeration bug that causes, and where ToList belongs.
kind: concept
track: csharp
slug: why-linq-is-lazy
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: Defining a query builds a description of the work, not the result. The work happens when you enumerate it, and it happens again on every later enumeration unless you materialise it with ToList or ToArray.
related:
  - lambdas
  - looping-over-collections
  - arrays-and-lists
faq:
  - question: Which LINQ methods run immediately?
    answer: The ones that must produce a single answer or a new collection — ToList, ToArray, Count, Sum, First, Any. Everything returning IEnumerable is deferred, including Where, Select and OrderBy.
  - question: Why would running twice be a problem?
    answer: Because the second run repeats all the work, and if the source is a database query or a file read it does the I/O again. If the source has side effects or cannot be read twice, it is a correctness bug rather than a slow one.
  - question: Where should I put ToList?
    answer: At the point you finish composing and start consuming, especially before you enumerate more than once. Not in the middle of a chain, where it forces work you were about to filter away.
  - question: Does OrderBy stay lazy?
    answer: It is deferred, but it is not streaming — it must read every element before it can yield the first. So it defers starting and then does all the work at once.
---

A LINQ query is a **description of work**, not a result. Nothing runs until you enumerate
it.

## Nothing happens when you define it

```csharp Program.cs
var numbers = new[] { 1, 2, 3 };

Console.WriteLine("query defined");

var query = numbers.Select(n =>
{
    Console.WriteLine($"  evaluating {n}");
    return n * 2;
});

Console.WriteLine("nothing has run yet");

Console.WriteLine($"first: {query.First()}");
Console.WriteLine("-- now all of it --");
Console.WriteLine($"sum: {query.Sum()}");
```

```output
query defined
nothing has run yet
  evaluating 1
first: 2
-- now all of it --
  evaluating 1
  evaluating 2
  evaluating 3
sum: 12
```

Three things in that output, and all of them matter.

**The lambda did not run when the query was defined.** `nothing has run yet` printed
before any `evaluating` line.

**`First()` evaluated exactly one element.** It stopped as soon as it had an answer.

**`Sum()` evaluated all three — starting again from 1.** The query ran a *second* time.
Element 1 was processed twice.

## That is the bug

```csharp Program.cs
var calls = 0;

var numbers = new[] { 1, 2, 3, 4 };

var query = numbers.Where(n =>
{
    calls++;
    return n % 2 == 0;
});

Console.WriteLine($"defined, calls so far: {calls}");
Console.WriteLine($"count: {query.Count()}, calls: {calls}");
Console.WriteLine($"first: {query.First()}, calls: {calls}");
Console.WriteLine($"list:  {string.Join(",", query.ToList())}, calls: {calls}");
```

```output
defined, calls so far: 0
count: 2, calls: 4
first: 2, calls: 6
list:  2,4, calls: 10
```

Count the predicate calls: **0, then 4, then 6, then 10.** Three enumerations of a
four-element array ran the filter ten times.

The arithmetic is worth following. Defining the query costs nothing. `Count()` walks all
four. `First()` adds two, because it stopped at the first even number. `ToList()` adds
another four, walking the whole thing again.

:::warning
A re-enumerated query over an array is merely wasteful. Over a database it issues the
query again; over a network stream or a `yield return` that reads a file, it may fail
outright or return different data the second time.
:::

## ToList is the fix, in the right place

```csharp Program.cs
var numbers = new[] { 1, 2, 3, 4, 5, 6 };

var evens = numbers.Where(n => n % 2 == 0).ToList();

Console.WriteLine($"count: {evens.Count}");
Console.WriteLine($"first: {evens[0]}");
Console.WriteLine($"sum:   {evens.Sum()}");
Console.WriteLine($"all:   {string.Join(",", evens)}");
```

```output
count: 3
first: 2
sum:   12
all:   2,4,6
```

One enumeration, four uses. `ToList()` turns the description into a result.

Put it where you stop composing and start consuming. Putting it in the middle of a chain
forces work you were about to filter away.

## Deferred is usually what you want

```csharp Program.cs
var numbers = Enumerable.Range(1, 1_000_000);

var firstThree = numbers
    .Where(n => n % 7 == 0)
    .Select(n => n * 2)
    .Take(3)
    .ToList();

Console.WriteLine(string.Join(",", firstThree));
Console.WriteLine($"source was a million long: {numbers.Count() == 1_000_000}");
```

```output
14,28,42
source was a million long: True
```

A million candidates, and the chain stopped after finding three. Laziness is what makes
that possible — the elements flow through one at a time, and `Take(3)` stops asking.

With eager evaluation, each step would build a whole intermediate collection and the
filter would have run a million times.

## Which methods are deferred

| Deferred — returns `IEnumerable<T>` | Immediate — returns a value or collection |
| --- | --- |
| `Where`, `Select`, `SelectMany` | `ToList`, `ToArray`, `ToDictionary` |
| `Take`, `Skip`, `Distinct` | `Count`, `Sum`, `Average`, `Min`, `Max` |
| `OrderBy`, `ThenBy` | `First`, `Single`, `Last`, `ElementAt` |
| `GroupBy`, `Concat`, `Zip` | `Any`, `All`, `Contains` |
| `Cast`, `OfType` | `foreach` over the query |

The rule of thumb: if it **returns a sequence** it is deferred, and if it returns **one
answer or a real collection** it runs now.

`OrderBy` is the interesting case. It is deferred — nothing happens when you call it — but
it cannot stream, because it must see every element before it knows which comes first. So
it defers starting and then does all the work at once.

## Why it works

Each deferred operator returns a small object holding the source and your lambda. Chaining
builds a chain of those objects, and none of them does anything until something calls
`GetEnumerator`.

`foreach`, and every immediate method, calls `GetEnumerator` — which is why each one
starts the pipeline from the beginning. There is no cache. The chain has no memory of
having run before, which is exactly why it runs again.

The compiler does the same transformation for your own iterators. A method with
`yield return` compiles to a state machine whose `MoveNext` produces one element at a
time, and calling it produces the state machine object without running a line of the body.
That is why a `yield return` method's argument validation does not run until the first
`MoveNext` — a known trap, solved by splitting the method into an eager wrapper that
validates and a private iterator that yields.
