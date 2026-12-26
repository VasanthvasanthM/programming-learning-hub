---
title: Dictionary in C#
description: Storing values by key, the four ways to read one safely, and why the enumeration order is not something the contract promises.
kind: lesson
track: csharp
block: C · Data structures
order: 18
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A Dictionary stores values under keys and finds them in roughly constant time. Reading a missing key throws, unlike a map in Go or Python, so use TryGetValue or ContainsKey — and never rely on the enumeration order.
faq:
  - question: What happens when I read a key that is not there?
    answer: It throws KeyNotFoundException. That is different from Go and Python, where a missing key gives a zero value or raises a specific error you can catch more cheaply. Use TryGetValue.
  - question: Is the enumeration order guaranteed?
    answer: No. The documentation explicitly says the order is unspecified and must not be relied on. In practice insertion order often holds until you remove something, which is exactly what makes depending on it dangerous.
  - question: What can be a key?
    answer: Anything with sensible Equals and GetHashCode — string, int, enum, a record, or a value tuple. A plain class works but compares by identity, so two equal-looking keys will be different entries.
  - question: Dictionary or ConcurrentDictionary?
    answer: Dictionary unless several threads touch it. A Dictionary written from two threads at once can corrupt internally rather than throwing, which is worse than a loud failure.
---

A `Dictionary<TKey, TValue>` stores values under keys and finds them in roughly
constant time, whatever its size.

## Making and using one

```csharp Program.cs
var ages = new Dictionary<string, int>
{
    ["ana"] = 31,
    ["ravi"] = 24,
};

ages["mei"] = 29;
ages["ana"] = 32;

Console.WriteLine($"{ages["ravi"]} {ages.Count}");
Console.WriteLine($"{ages.ContainsKey("ana")} {ages.ContainsKey("zzz")}");

ages.Remove("ravi");
Console.WriteLine(ages.Count);
```

```output
24 3
True False
2
```

Three entries, not four — assigning to `"ana"` replaced the existing value. A key
appears once or not at all.

## Reading a missing key throws

```csharp Program.cs
var ages = new Dictionary<string, int> { ["ana"] = 31 };

try
{
    Console.WriteLine(ages["nobody"]);
}
catch (KeyNotFoundException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}
```

```output
caught: The given key 'nobody' was not present in the dictionary.
```

:::warning
This is the big difference from Go and Python. A Go map returns the zero value and a
Python dict raises `KeyError`; a C# `Dictionary` throws `KeyNotFoundException`. Never
index a dictionary with a key you have not checked.
:::

## The four ways to read safely

```csharp Program.cs
var ages = new Dictionary<string, int> { ["ana"] = 31, ["zero"] = 0 };

if (ages.TryGetValue("ana", out int found))
{
    Console.WriteLine($"TryGetValue: {found}");
}

Console.WriteLine($"TryGetValue missing: {ages.TryGetValue("zzz", out int missing)} {missing}");

if (ages.ContainsKey("ana"))
{
    Console.WriteLine($"ContainsKey then index: {ages["ana"]}");
}

Console.WriteLine($"GetValueOrDefault: {ages.GetValueOrDefault("zzz")}");
Console.WriteLine($"GetValueOrDefault with fallback: {ages.GetValueOrDefault("zzz", -1)}");

Console.WriteLine($"zero exists and is zero: {ages.TryGetValue("zero", out int z)} {z}");
```

```output
TryGetValue: 31
TryGetValue missing: False 0
ContainsKey then index: 31
GetValueOrDefault: 0
GetValueOrDefault with fallback: -1
zero exists and is zero: True 0
```

| Approach | Use when |
| --- | --- |
| `TryGetValue` | **the default** — one lookup, tells you both things |
| `ContainsKey` then index | you need the check far from the read; costs two lookups |
| `GetValueOrDefault(k)` | a missing key genuinely means the default |
| `GetValueOrDefault(k, x)` | a missing key means your own fallback |

Read the last line. `GetValueOrDefault("zero")` would return `0` — and so does a
missing key. Only `TryGetValue` distinguishes "absent" from "present and zero", which
is exactly the problem Go's maps have all the time.

## Counting, the common pattern

```csharp Program.cs
var words = new[] { "a", "b", "a", "c", "a" };
var counts = new Dictionary<string, int>();

foreach (var word in words)
{
    counts[word] = counts.GetValueOrDefault(word) + 1;
}

foreach (var pair in counts.OrderBy(p => p.Key))
{
    Console.WriteLine($"{pair.Key}: {pair.Value}");
}

var viaLinq = words.GroupBy(w => w).ToDictionary(g => g.Key, g => g.Count());
Console.WriteLine(string.Join(", ", viaLinq.OrderBy(p => p.Key).Select(p => $"{p.Key}={p.Value}")));
```

```output
a: 3
b: 1
c: 1
a=3, b=1, c=1
```

`counts[word] = counts.GetValueOrDefault(word) + 1` is the idiom — `GetValueOrDefault`
supplies the zero that the first sighting needs.

`CollectionsMarshal.GetValueRefOrAddDefault` is the fast version for hot code, and
`GroupBy().ToDictionary()` is the declarative one.

## The order is not promised

```csharp Program.cs
var d = new Dictionary<string, int>();
d["zebra"] = 1;
d["apple"] = 2;
d["mango"] = 3;

foreach (var pair in d.OrderBy(p => p.Key))
{
    Console.Write($"{pair.Key} ");
}
Console.WriteLine();

var sorted = new SortedDictionary<string, int>(d);
Console.WriteLine(string.Join(" ", sorted.Keys));
```

```output
apple mango zebra 
apple mango zebra
```

Both lines sort explicitly, and that is the point of the example.

The documentation for `Dictionary<TKey, TValue>` says the order of enumeration is
**unspecified**. In practice it is usually insertion order — until you remove an entry,
at which point a later insertion can reuse the freed slot and appear in the middle.

:::warning
"Usually insertion order" is worse than random, because code comes to depend on it in
development and breaks after the first `Remove` in production. Go randomises its map
order deliberately to prevent exactly this; C# does not, so the discipline is yours.
:::

Use `SortedDictionary` when you want order by key, or `OrderBy` at the point of output.

## Keys need Equals and GetHashCode

```csharp Program.cs
var byRecord = new Dictionary<PersonKey, string>();
byRecord[new PersonKey("Ada", 36)] = "first";
byRecord[new PersonKey("Ada", 36)] = "second";

var byClass = new Dictionary<ClassKey, string>();
byClass[new ClassKey("Ada")] = "first";
byClass[new ClassKey("Ada")] = "second";

Console.WriteLine($"record key entries: {byRecord.Count}");
Console.WriteLine($"class key entries:  {byClass.Count}");

record PersonKey(string Name, int Age);

class ClassKey
{
    public ClassKey(string name) => Name = name;
    public string Name { get; }
}
```

```output
record key entries: 1
class key entries:  2
```

The record key replaced its entry, because a record compares by contents. The class key
created **two** entries from two identical-looking objects, because a class compares by
identity.

That is a silent bug: the dictionary grows, lookups miss, and nothing throws. Use a
`record`, a value tuple, or a class with proper `Equals` and `GetHashCode`.

## Why it works

A dictionary hashes the key to pick a bucket, then compares keys within that bucket.
Finding a value is arithmetic plus a short scan rather than a search, which is why size
barely matters.

Two consequences follow directly.

**Keys must hash and compare consistently.** `GetHashCode` picks the bucket and
`Equals` finds the entry in it — so a key whose hash changes after insertion is lost,
and a key that compares by identity will never match a different-but-equal object. That
is the class-key bug above.

**There is no natural order.** Buckets are filled by hash, which bears no relation to
insertion or sort order. The order you observe is an artefact of the current internal
layout, and removing an entry changes it.

Go took the view that an unspecified order should be made obviously unspecified, and
randomises iteration. C# leaves it stable-looking, which is more convenient and more
dangerous — the bug surfaces later and further from its cause.

On threading: a `Dictionary` written from two threads at once can corrupt its internal
structure rather than throwing, producing an infinite loop on a later read.
`ConcurrentDictionary` exists for that, and a lock around a plain `Dictionary` is fine
too.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Indexing a key that may be absent | `KeyNotFoundException` | `TryGetValue` |
| `GetValueOrDefault` to test presence | Cannot tell absent from a default value | `TryGetValue` |
| `ContainsKey` then index | Two lookups for one answer | `TryGetValue` |
| Relying on enumeration order | Works until the first `Remove` | `OrderBy` or `SortedDictionary` |
| A plain class as a key | Compares by identity; duplicate entries | A `record` or a tuple |

## Practice

```csharp Program.cs
var scores = new Dictionary<string, int> { ["ana"] = 0 };

Console.WriteLine(scores.GetValueOrDefault("ana"));
Console.WriteLine(scores.GetValueOrDefault("ravi"));
```

<details><summary>Can you tell these two cases apart?</summary>

Both print `0`, and no — you cannot.

`"ana"` is present with the value zero; `"ravi"` is absent and returns the default,
which is also zero. `GetValueOrDefault` collapses the two.

`TryGetValue` returns `True` for the first and `False` for the second, which is the
only way to distinguish them.

</details>

```csharp Program.cs
var d = new Dictionary<(int Row, int Col), string>();

d[(1, 2)] = "a";
d[(1, 2)] = "b";
d[(2, 1)] = "c";

Console.WriteLine($"{d.Count} {d[(1, 2)]}");
```

<details><summary>Why does a tuple work as a key?</summary>

`2 b`.

A value tuple compares by its elements and hashes from them, so `(1, 2)` twice is the
same key and the second assignment replaced the first. `(2, 1)` is a different key,
because order matters.

This is a tidy alternative to building a string key like `"1-2"` — no formatting, no
parsing back, and the compiler checks the parts.

</details>

:::keypoints
- Indexing a missing key **throws** — unlike Go and Python.
- `TryGetValue` is the default way to read; it distinguishes absent from default.
- Enumeration order is unspecified and only looks stable until a `Remove`.
- Keys need value-based `Equals` and `GetHashCode` — use a `record` or a tuple.
- A `Dictionary` is not thread-safe, and corrupts rather than throwing.
:::
