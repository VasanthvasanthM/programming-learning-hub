---
title: HashSet in C#
description: A collection of unique values with fast membership testing, the set operations built into it, and why Add returns a boolean.
kind: lesson
track: csharp
block: C · Data structures
order: 19
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A HashSet holds unique values and tests membership in roughly constant time. Add returns false when the value was already there, and the type has real set operations — union, intersection and difference — built in.
faq:
  - question: Why does Add return a bool?
    answer: So you can tell whether the value was new without a separate Contains call. It returns true if it was added and false if it was already present, which makes deduplicating a one-liner.
  - question: HashSet or List for Contains?
    answer: HashSet, by a wide margin, once there are more than a handful of items. A List.Contains scans every element; a HashSet hashes once. On ten thousand items that is thousands of times faster.
  - question: Does a HashSet keep its order?
    answer: No, and unlike Dictionary it does not even usually look like insertion order. Use SortedSet for sorted order, or keep a separate List when first-seen order matters.
  - question: Can I use my own type in a HashSet?
    answer: Yes, if it has value-based Equals and GetHashCode — a record or a value tuple does. A plain class compares by identity, so two equal-looking objects both get stored.
---

A `HashSet<T>` holds **unique** values and answers "is this in here" quickly.

## Unique by construction

```csharp Program.cs
var set = new HashSet<string> { "a", "b", "a" };

Console.WriteLine(set.Count);
Console.WriteLine(set.Contains("a"));
Console.WriteLine(set.Add("c"));
Console.WriteLine(set.Add("a"));
Console.WriteLine(set.Count);

set.Remove("b");
Console.WriteLine(string.Join(",", set.OrderBy(x => x)));
```

```output
2
True
True
False
3
a,c
```

The initialiser had three values and the set has **two** — the duplicate `"a"` was
dropped silently.

`Add` returns a `bool`: `True` when the value was new, `False` when it was already
there. That return value is the whole trick behind deduplicating in one pass.

## Deduplicating while keeping order

```csharp Program.cs
var words = new[] { "b", "a", "b", "c", "a" };

var seen = new HashSet<string>();
var unique = new List<string>();

foreach (var word in words)
{
    if (seen.Add(word))
    {
        unique.Add(word);
    }
}

Console.WriteLine(string.Join(",", unique));
Console.WriteLine(string.Join(",", words.Distinct()));
```

```output
b,a,c
b,a,c
```

`seen.Add(word)` does the test and the record in one call — `True` the first time a
word appears, `False` afterwards. The **list** preserves first-seen order, because the
set is only used for the membership test.

`Distinct()` does the same thing in one call and is what you would normally write. The
manual form is worth knowing because it generalises — you can do more than just collect
on the first sighting.

## Set operations

```csharp Program.cs
var a = new HashSet<int> { 1, 2, 3 };
var b = new HashSet<int> { 3, 4, 5 };

var union = new HashSet<int>(a);
union.UnionWith(b);

var intersection = new HashSet<int>(a);
intersection.IntersectWith(b);

var difference = new HashSet<int>(a);
difference.ExceptWith(b);

var symmetric = new HashSet<int>(a);
symmetric.SymmetricExceptWith(b);

Console.WriteLine($"union:        {string.Join(",", union.OrderBy(x => x))}");
Console.WriteLine($"intersection: {string.Join(",", intersection.OrderBy(x => x))}");
Console.WriteLine($"a except b:   {string.Join(",", difference.OrderBy(x => x))}");
Console.WriteLine($"symmetric:    {string.Join(",", symmetric.OrderBy(x => x))}");
Console.WriteLine($"a subset of union: {a.IsSubsetOf(union)}");
```

```output
union:        1,2,3,4,5
intersection: 3
a except b:   1,2
symmetric:    1,2,4,5
a subset of union: True
```

| Method | Gives |
| --- | --- |
| `UnionWith` | everything in either |
| `IntersectWith` | only what is in both |
| `ExceptWith` | what is in this and not the other |
| `SymmetricExceptWith` | what is in exactly one |
| `IsSubsetOf` / `IsSupersetOf` | containment tests |
| `Overlaps` | do they share anything |

:::warning
These methods **modify the set they are called on** and return nothing. That is why
each example copies first with `new HashSet<int>(a)`. Calling `a.UnionWith(b)` changes
`a`, which is easy to do by accident.
:::

Go has none of these and needs a loop for each. This is one place C#'s larger standard
library genuinely saves work.

## Why Contains is worth it

```csharp Program.cs
var list = Enumerable.Range(0, 10_000).ToList();
var set = list.ToHashSet();

Console.WriteLine($"{list.Contains(9999)} {set.Contains(9999)}");
Console.WriteLine($"{list.Count} {set.Count}");
```

```output
True True
10000 10000
```

Both answer the same question. `list.Contains` walks up to ten thousand elements;
`set.Contains` hashes once and looks in one bucket.

This page does not claim a timing, because a measured figure here would be a fact about
this machine. The structural difference is the point: a scan grows with the collection
and a hash lookup does not.

## Order is not kept

```csharp Program.cs
var set = new HashSet<string> { "zebra", "apple", "mango" };

Console.WriteLine(string.Join(",", set.OrderBy(x => x)));

var sorted = new SortedSet<string> { "zebra", "apple", "mango" };
Console.WriteLine(string.Join(",", sorted));
```

```output
apple,mango,zebra
apple,mango,zebra
```

Both lines are sorted deliberately — the first by `OrderBy`, the second because
`SortedSet` keeps its contents in order.

A `HashSet` does not promise any order, and unlike `Dictionary` it does not usually
even look like insertion order. When order matters, use `SortedSet` or keep a
parallel `List` as the deduplication example does.

## Why it works

A `HashSet<T>` is a `Dictionary<T, _>` with the value thrown away — the same hashing
and the same bucket scan, storing only keys.

That is why everything transfers:

- **Membership is roughly constant time**, because it is one hash and a short scan.
- **Elements need value-based `Equals` and `GetHashCode`**, for the same reason
  dictionary keys do. A plain class compares by identity, so two equal-looking objects
  are two entries.
- **There is no order**, because buckets are filled by hash.

`Add` returning a `bool` is the one piece of design worth appreciating. The alternative
API would be `if (!set.Contains(x)) set.Add(x);` — two lookups and a race if anything
else touches the set between them. One call that both tests and inserts is cheaper and
correct.

The set operations modifying in place rather than returning a new set is a deliberate
choice for allocation, and a frequent source of surprise. LINQ's `Union`, `Intersect`
and `Except` are the non-destructive versions, and they return sequences rather than
sets.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `UnionWith` to return a new set | It modifies the receiver | Copy first, or use LINQ's `Union` |
| Ignoring what `Add` returns | A wasted `Contains` call | `if (set.Add(x))` |
| Relying on the order | There is none | `SortedSet`, or a parallel `List` |
| A plain class as an element | Compares by identity; duplicates stored | A `record` or a tuple |
| `List.Contains` in a loop | A scan per call | `ToHashSet()` once |

## Practice

```csharp Program.cs
var set = new HashSet<int> { 1, 2, 3 };

Console.WriteLine(set.Add(4));
Console.WriteLine(set.Add(4));
Console.WriteLine(set.Count);
```

<details><summary>What is printed?</summary>

`True`, `False`, `4`.

The first `Add` inserted `4` and returned `True`. The second found it already there,
changed nothing and returned `False`. The count is four because only one `4` exists.

Adding a duplicate is not an error — it is simply a no-op that tells you so.

</details>

```csharp Program.cs
var a = new HashSet<int> { 1, 2, 3 };
var b = new HashSet<int> { 3, 4 };

a.UnionWith(b);

Console.WriteLine(string.Join(",", a.OrderBy(x => x)));
Console.WriteLine(string.Join(",", b.OrderBy(x => x)));
```

<details><summary>Which set changed?</summary>

`a` became `1,2,3,4` and `b` is still `3,4`.

`UnionWith` modifies the set it is called on and leaves the argument alone. If you
wanted a third set with the union, copy first:
`var union = new HashSet<int>(a); union.UnionWith(b);`

LINQ's `a.Union(b)` returns a new sequence instead and leaves both untouched.

</details>

:::keypoints
- A `HashSet` holds unique values; duplicates are dropped silently.
- `Add` returns `False` when the value was already present — use it to deduplicate.
- `UnionWith` and friends **modify the receiver**; LINQ's `Union` does not.
- No order is promised; use `SortedSet` or a parallel `List`.
- Elements need value-based equality — a `record` or a tuple, not a plain class.
:::
