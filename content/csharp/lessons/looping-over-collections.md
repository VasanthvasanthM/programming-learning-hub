---
title: Looping over collections in C#
description: foreach over every collection type, the LINQ methods that replace most loops, and why a query does not run until you ask for its results.
kind: lesson
track: csharp
block: C · Data structures
order: 21
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: foreach walks any collection. LINQ replaces most loops that filter, transform or aggregate — and its queries are lazy, so nothing happens until you enumerate the result or call ToList.
faq:
  - question: What does deferred execution mean?
    answer: A LINQ query describes work rather than doing it. Nothing runs until you foreach the result or call ToList, ToArray or an aggregate. That is why changing the source after building a query changes what the query returns.
  - question: When should I call ToList?
    answer: When you will enumerate the result more than once, or when the source may change before you use it. Otherwise leave it lazy — ToList allocates and forces the whole sequence.
  - question: Is LINQ slower than a loop?
    answer: Slightly, from the delegate calls and the enumerator. For ordinary collection sizes the readability is worth far more than the nanoseconds, and for large data the operators often win by avoiding intermediate lists.
  - question: Why does my query run twice?
    answer: Because it is lazy and you enumerated it twice. Each foreach over the same query re-executes it from the source. Call ToList once if the work is expensive.
---

`foreach` walks every collection in C#. LINQ replaces most of the loops you would
otherwise write around it.

## foreach over each collection type

```csharp Program.cs
foreach (var item in new[] { "a", "b" })
{
    Console.Write($"{item} ");
}
Console.WriteLine();

foreach (var item in new List<int> { 1, 2 })
{
    Console.Write($"{item} ");
}
Console.WriteLine();

var ages = new Dictionary<string, int> { ["ana"] = 31, ["ravi"] = 24 };
foreach (var pair in ages.OrderBy(p => p.Key))
{
    Console.Write($"{pair.Key}={pair.Value} ");
}
Console.WriteLine();

foreach (var (name, age) in ages.OrderBy(p => p.Key))
{
    Console.Write($"{name}:{age} ");
}
Console.WriteLine();

foreach (var c in "abc")
{
    Console.Write($"{c} ");
}
Console.WriteLine();
```

```output
a b 
1 2 
ana=31 ravi=24 
ana:31 ravi:24 
a b c 
```

| Over | You get |
| --- | --- |
| array, `List<T>` | each element |
| `Dictionary` | a `KeyValuePair`, deconstructable to `(key, value)` |
| `HashSet` | each element, no order promised |
| `string` | each `char` |

Both dictionary loops sort explicitly, because the enumeration order is unspecified.

## LINQ replaces the loop

```csharp Program.cs
var numbers = new List<int> { 5, 3, 8, 1, 9, 2 };

var evensDoubled = new List<int>();
foreach (var n in numbers)
{
    if (n % 2 == 0)
    {
        evensDoubled.Add(n * 2);
    }
}
Console.WriteLine(string.Join(",", evensDoubled));

var sameThing = numbers.Where(n => n % 2 == 0).Select(n => n * 2).ToList();
Console.WriteLine(string.Join(",", sameThing));
```

```output
16,4
16,4
```

Six lines become one, and the one says what it does rather than how.

## The operators worth knowing

```csharp Program.cs
var numbers = new List<int> { 5, 3, 8, 1, 9, 2 };

Console.WriteLine($"Where:     {string.Join(",", numbers.Where(n => n > 3))}");
Console.WriteLine($"Select:    {string.Join(",", numbers.Select(n => n * 10))}");
Console.WriteLine($"OrderBy:   {string.Join(",", numbers.OrderBy(n => n))}");
Console.WriteLine($"Take:      {string.Join(",", numbers.Take(3))}");
Console.WriteLine($"Skip:      {string.Join(",", numbers.Skip(4))}");
Console.WriteLine($"Any > 8:   {numbers.Any(n => n > 8)}");
Console.WriteLine($"All > 0:   {numbers.All(n => n > 0)}");
Console.WriteLine($"Count > 4: {numbers.Count(n => n > 4)}");
Console.WriteLine($"Sum/Max:   {numbers.Sum()} {numbers.Max()}");
Console.WriteLine($"First > 4: {numbers.First(n => n > 4)}");
Console.WriteLine($"FirstOrDefault > 99: {numbers.FirstOrDefault(n => n > 99)}");
```

```output
Where:     5,8,9
Select:    50,30,80,10,90,20
OrderBy:   1,2,3,5,8,9
Take:      5,3,8
Skip:      9,2
Any > 8:   True
All > 0:   True
Count > 4: 3
Sum/Max:   28 9
First > 4: 5
FirstOrDefault > 99: 0
```

Note the last two. `First` **throws** when nothing matches; `FirstOrDefault` returns
the default — `0` for an `int`, which is indistinguishable from a real zero. For
reference types the default is `null`, which is usually easier to notice.

## Grouping and joining

```csharp Program.cs
var words = new[] { "apple", "avocado", "banana", "blueberry", "cherry" };

var byLetter = words.GroupBy(w => w[0]).OrderBy(g => g.Key);

foreach (var group in byLetter)
{
    Console.WriteLine($"{group.Key}: {string.Join(", ", group)} ({group.Count()})");
}

var lengths = words.ToDictionary(w => w, w => w.Length);
Console.WriteLine(lengths["cherry"]);
```

```output
a: apple, avocado (2)
b: banana, blueberry (2)
c: cherry (1)
6
```

`GroupBy` returns groups you can enumerate, each carrying a `Key` and its members.
`ToDictionary` turns a sequence into a lookup in one call — the `6` on the last line is
`"cherry".Length`.

## Queries are lazy

This is the part that surprises people:

```csharp Program.cs
var numbers = new List<int> { 1, 2, 3 };

var query = numbers.Where(n => n > 1);

numbers.Add(4);

Console.WriteLine(string.Join(",", query));

var snapshot = numbers.Where(n => n > 1).ToList();
numbers.Add(5);
Console.WriteLine(string.Join(",", snapshot));
Console.WriteLine(string.Join(",", query));
```

```output
2,3,4
2,3,4
2,3,4,5
```

Read it carefully.

`query` was built **before** `4` was added and still included it, because a LINQ query
describes work rather than doing it — nothing ran until `string.Join` enumerated it.

`snapshot` called `ToList()`, which ran the query **then**, so adding `5` afterwards did
not change it.

And the last line re-ran `query` against the now five-element list.

| | Lazy query | `ToList()` |
| --- | --- | --- |
| Runs | when enumerated | immediately |
| Sees later changes to the source | **yes** | no |
| Re-runs on each enumeration | **yes** | no |
| Allocates a list | no | yes |

## Counting the cost of laziness

```csharp Program.cs
int calls = 0;

var numbers = new List<int> { 1, 2, 3 };
var query = numbers.Where(n => { calls++; return n > 1; });

Console.WriteLine($"after building the query: {calls} calls");

_ = query.ToList();
Console.WriteLine($"after one enumeration: {calls} calls");

_ = query.ToList();
Console.WriteLine($"after two enumerations: {calls} calls");
```

```output
after building the query: 0 calls
after one enumeration: 3 calls
after two enumerations: 6 calls
```

Zero calls until something enumerated it, then three per pass — and **six** after
enumerating twice.

That is the practical argument for `ToList()`: if the predicate is expensive or the
source is a database, enumerating twice does the work twice.

## Why it works

`foreach` needs only a `GetEnumerator` method, which is why it works on everything.
LINQ is built on the same idea: every operator takes an `IEnumerable<T>` and returns a
new `IEnumerable<T>` that **wraps** it.

So `numbers.Where(...).Select(...)` does not produce two lists. It produces an object
that, when enumerated, pulls one item from `numbers`, tests it, transforms it, and
yields it — then does the next. Nothing is materialised in between.

That pull model explains everything about laziness:

- **Building a query does no work**, because nothing has pulled yet.
- **The query sees later changes**, because it holds the source, not a copy of it.
- **Enumerating twice does the work twice**, because each `foreach` starts a fresh
  pull.
- **`Take(3)` on a million items touches three**, because the pull stops.

The operators that cannot be lazy are the ones needing every element before they can
answer: `OrderBy`, `GroupBy`, `Count`, `Sum`, `ToList`. Those run immediately when
enumerated, and `OrderBy` in the middle of a chain is where a "lazy" query quietly
materialises everything.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a query to snapshot the source | It sees later changes | `ToList()` |
| Enumerating an expensive query twice | The work happens twice | `ToList()` once |
| `First` on a possibly-empty match | `InvalidOperationException` | `FirstOrDefault`, and check |
| `FirstOrDefault` on an `int` | `0` is indistinguishable from a match | Check with `Any` first |
| Modifying the source inside `foreach` | `InvalidOperationException` | Iterate `ToList()` |

## Practice

```csharp Program.cs
var items = new List<int> { 1, 2, 3 };
var query = items.Select(n => n * 10);

items.Clear();

Console.WriteLine(string.Join(",", query));
Console.WriteLine(query.Count());
```

<details><summary>What is printed?</summary>

An empty line, then `0`.

The query was built against `items` and never ran. By the time `string.Join` enumerated
it, `items` had been cleared — so there was nothing to transform.

This is deferred execution doing exactly what it promises and almost never what the
author intended. `ToList()` at the point the query is built would have captured the
three values.

</details>

```csharp Program.cs
var numbers = new[] { 1, 2, 3, 4, 5 };

var result = numbers.Where(n => n % 2 == 1).Select(n => n * n).Take(2);

Console.WriteLine(string.Join(",", result));
```

<details><summary>How many elements does this examine?</summary>

It prints `1,9`, and examines only the first three.

`Take(2)` stops pulling once it has two results. `1` passes the filter and becomes `1`;
`2` is filtered out; `3` passes and becomes `9` — at which point `Take` has what it
needs and `4` and `5` are never looked at.

A hand-written loop would have to `break` explicitly to match that.

</details>

:::keypoints
- `foreach` works on anything with `GetEnumerator`, including strings and dictionaries.
- LINQ replaces most filter-transform-aggregate loops, and reads as what rather than
  how.
- Queries are **lazy**: nothing runs until enumerated, and the source is held live.
- Enumerating twice does the work twice — `ToList()` once if it is expensive.
- `OrderBy`, `GroupBy` and the aggregates must see everything, so they are not lazy.
:::
