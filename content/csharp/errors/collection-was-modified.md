---
title: "C# InvalidOperationException: collection was modified"
description: Why removing an item inside a foreach throws, the four ways to do it safely, and the one collection type that allows it.
kind: error
track: csharp
slug: collection-was-modified
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You added or removed an item while a foreach was running over the collection. Iterate a copy, loop backwards by index, use RemoveAll, or build a new collection with LINQ.
related:
  - index-out-of-range-exception
  - key-not-found-exception
  - null-reference-exception
  - object-disposed-exception
faq:
  - question: Why is modifying during iteration not allowed?
    answer: Because the enumerator holds a position, and inserting or removing invalidates it. Rather than silently skipping or repeating items, the collection tracks a version number and throws when it changes.
  - question: Does changing an item's properties count?
    answer: No. The rule is about adding and removing — changing a field on an object already in the list is fine, because the structure has not changed.
  - question: Which is best, RemoveAll or a reverse loop?
    answer: RemoveAll for a List, since it is one call and does the shifting once. A reverse loop is the general answer for collections without it, and it is safe because removal only moves items you have already passed.
  - question: Is any collection safe to modify while iterating?
    answer: The concurrent collections. ConcurrentDictionary gives an enumerator that reflects a moment in time and never throws, which is a different guarantee from a snapshot.
---

```csharp Program.cs
var names = new List<string> { "Ada", "Grace", "Alan" };

foreach (var name in names)
{
    if (name.StartsWith("A"))
    {
        names.Remove(name);
    }
}

Console.WriteLine(string.Join(",", names));
```

```output
Unhandled exception. System.InvalidOperationException: Collection was modified; enumeration operation may not execute.
   at System.Collections.Generic.List`1.Enumerator.MoveNext()
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

The trace names `MoveNext` — the throw happens on the **next step** of the loop, not at
the `Remove`. The collection noticed its version had changed.

Note the line number is 3, the `foreach`, rather than 7 where the removal happened.

## Fix 1 · RemoveAll

```csharp Program.cs
var names = new List<string> { "Ada", "Grace", "Alan" };

var removed = names.RemoveAll(name => name.StartsWith("A"));

Console.WriteLine($"removed {removed}, left: {string.Join(",", names)}");
```

```output
removed 2, left: Grace
```

One call, and it returns how many went. This is the right answer for a `List<T>` — no
loop to get wrong, and the internal shifting happens once rather than per removal.

## Fix 2 · iterate a copy

```csharp Program.cs
var names = new List<string> { "Ada", "Grace", "Alan" };

foreach (var name in names.ToList())
{
    if (name.StartsWith("A"))
    {
        names.Remove(name);
    }
}

Console.WriteLine(string.Join(",", names));
```

```output
Grace
```

`ToList()` takes a snapshot. The `foreach` walks the copy while the removals happen to the
original, so no enumerator is invalidated.

It costs an allocation, and it is the clearest fix when the loop body does more than
decide whether to remove.

## Fix 3 · loop backwards

```csharp Program.cs
var names = new List<string> { "Ada", "Grace", "Alan" };

for (var i = names.Count - 1; i >= 0; i--)
{
    if (names[i].StartsWith("A"))
    {
        names.RemoveAt(i);
    }
}

Console.WriteLine(string.Join(",", names));
```

```output
Grace
```

Backwards is the direction that works. Removing at index `i` shifts everything after it
down by one — and going backwards, everything after `i` has already been visited.

Forwards, the same loop skips an item every time it removes one.

## Fix 4 · build a new collection

```csharp Program.cs
var names = new List<string> { "Ada", "Grace", "Alan" };

var kept = names.Where(name => !name.StartsWith("A")).ToList();

Console.WriteLine($"original: {string.Join(",", names)}");
Console.WriteLine($"kept:     {string.Join(",", kept)}");
```

```output
original: Ada,Grace,Alan
kept:     Grace
```

Often the best answer, because nothing is mutated at all. The original is untouched and
the result is a new list.

Prefer this when the collection is not shared, and a mutation when other code is holding a
reference to the same list and must see the change.

## A dictionary has the same rule

```csharp Program.cs
var ages = new Dictionary<string, int> { ["Ada"] = 36, ["Grace"] = 45 };

foreach (var key in ages.Keys.ToList())
{
    if (ages[key] > 40)
    {
        ages.Remove(key);
    }
}

Console.WriteLine(string.Join(",", ages.Select(kv => $"{kv.Key}={kv.Value}")));
```

```output
Ada=36
```

`ages.Keys` is a **live view**, not a copy, so iterating it directly while removing throws
in the same way. `.ToList()` on the keys is what makes this safe.

:::warning
`Keys` and `Values` look like collections you can safely iterate. They are windows onto
the dictionary, and they change when it does.
:::

## What counts as modifying

| Action during `foreach` | Throws |
| --- | --- |
| `Add` | yes |
| `Remove` / `RemoveAt` | yes |
| `Clear` | yes |
| Assigning `list[i] = value` | **no** — for a `List<T>` |
| Changing a property of an item | no |
| Reading `Count` | no |
| Anything, on a `ConcurrentDictionary` | no |

The fourth row is a genuine exception: replacing an element of a `List<T>` by index does
not change its version, so an in-progress `foreach` survives it.
