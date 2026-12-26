---
title: for and foreach loops in C#
description: The counted for loop, the foreach that walks any collection, and why you cannot modify a collection while you are iterating it.
kind: lesson
track: csharp
block: B · Control flow
order: 11
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Use for when you need the index and foreach when you need the items. foreach works on anything enumerable, gives you a read-only loop variable, and throws if the collection changes while you are walking it.
faq:
  - question: Can I change the foreach variable?
    answer: No. It is read-only by design, and assigning to it is a compile error. Use a for loop with an index when you need to replace elements.
  - question: Why does modifying a list inside foreach throw?
    answer: Because the enumerator records a version number and checks it on every step. Adding or removing invalidates it, and you get InvalidOperationException rather than silently skipping an item.
  - question: Is foreach slower than for?
    answer: On an array or a List, effectively no — the compiler and JIT optimise both to the same thing. On an interface such as IEnumerable there is a small cost from the enumerator object.
  - question: What does foreach actually require?
    answer: Not an interface. Any type with a public GetEnumerator method returning something with Current and MoveNext works, which is why foreach can be used on types that do not implement IEnumerable at all.
---

Two loops, and the choice is simply whether you need the index.

:::syntax
```csharp
for (int i = 0; i < n; i++) { }          // setup; test; step
foreach (var item in collection) { }     // each item, no index
for (int i = n - 1; i >= 0; i--) { }     // backwards
```
:::

## The counted loop

```csharp Program.cs
for (int i = 0; i < 3; i++)
{
    Console.WriteLine($"i = {i}");
}

for (int i = 3; i > 0; i--)
{
    Console.Write($"{i} ");
}
Console.WriteLine();

for (int i = 0; i < 10; i += 3)
{
    Console.Write($"{i} ");
}
Console.WriteLine();
```

```output
i = 0
i = 1
i = 2
3 2 1
0 3 6 9
```

Three parts separated by semicolons: set up, test before each pass, step after each
pass. `i` belongs to the loop and does not exist after it.

## foreach

```csharp Program.cs
var items = new[] { "pens", "pads", "ink" };

foreach (var item in items)
{
    Console.WriteLine(item);
}

var numbers = new List<int> { 1, 2, 3 };
int total = 0;

foreach (int n in numbers)
{
    total += n;
}

Console.WriteLine($"total {total}");
```

```output
pens
pads
ink
total 6
```

`foreach` gives you the items with no index and no bounds arithmetic, which makes the
off-by-one error impossible.

When you need the index as well:

```csharp Program.cs
var items = new[] { "pens", "pads" };

for (int i = 0; i < items.Length; i++)
{
    Console.WriteLine($"{i}: {items[i]}");
}

foreach (var (item, index) in items.Select((value, i) => (value, i)))
{
    Console.WriteLine($"{index} -> {item}");
}
```

```output
0: pens
1: pads
0 -> pens
1 -> pads
```

The `for` loop is the plain answer. The `Select` form exists and is worth knowing,
though a plain `for` is usually clearer for this.

## The foreach variable is read-only

```csharp Program.cs
var numbers = new List<int> { 1, 2, 3 };

foreach (int n in numbers)
{
    Console.Write($"{n * 10} ");
}
Console.WriteLine();

Console.WriteLine($"unchanged: {string.Join(",", numbers)}");

for (int i = 0; i < numbers.Count; i++)
{
    numbers[i] *= 10;
}

Console.WriteLine($"changed: {string.Join(",", numbers)}");
```

```output
10 20 30 
unchanged: 1,2,3
changed: 10,20,30
```

Assigning to `n` inside the `foreach` would be the compile error
`CS1656: Cannot assign to 'n' because it is a 'foreach iteration variable'`.

That is stricter than Go, where assigning to the range variable compiles and silently
does nothing. C# refuses rather than letting the mistake through.

To change elements, index into the collection with a `for` loop.

## Changing a collection while iterating it

```csharp Program.cs
var numbers = new List<int> { 1, 2, 3, 4 };

try
{
    foreach (int n in numbers)
    {
        if (n == 2)
        {
            numbers.Remove(n);
        }
    }
}
catch (InvalidOperationException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}

Console.WriteLine(string.Join(",", numbers));
```

```output
caught: Collection was modified; enumeration operation may not execute.
1,3,4
```

This throws rather than quietly skipping an item. The enumerator records a version
number when it starts and checks it on every step.

Note the collection was **already modified** before the throw — the `2` is gone. The
exception stopped the iteration, not the removal, so a failure mid-loop can leave your
data half-changed. That is why the fix is to not do it at all:

```csharp Program.cs
var numbers = new List<int> { 1, 2, 3, 4 };

numbers.RemoveAll(n => n % 2 == 0);
Console.WriteLine(string.Join(",", numbers));

var source = new List<int> { 1, 2, 3, 4 };
var kept = source.Where(n => n % 2 != 0).ToList();
Console.WriteLine(string.Join(",", kept));

var toRemove = new List<int> { 1, 2, 3, 4 };
foreach (int n in toRemove.ToList())
{
    if (n == 2) { toRemove.Remove(n); }
}
Console.WriteLine(string.Join(",", toRemove));
```

```output
1,3
1,3
1,3,4
```

Three approaches: `RemoveAll` with a condition, build a new filtered list, or iterate
a **copy** with `ToList()` while modifying the original.

## Why it works

`foreach` is not a language feature bolted onto collections — it is a **pattern the
compiler looks for**. Any type with a public `GetEnumerator()` returning something
with `Current` and `MoveNext()` can be used in a `foreach`, whether or not it
implements `IEnumerable`.

The compiler rewrites

```
foreach (var x in items) { … }
```

into roughly

```
var e = items.GetEnumerator();
while (e.MoveNext()) { var x = e.Current; … }
```

Everything about `foreach` follows from that rewrite:

- **The variable is read-only** because it is re-declared from `e.Current` each pass;
  assigning to it would be meaningless.
- **Modifying the collection throws** because `MoveNext` checks the version the
  enumerator captured. That check is a deliberate choice to fail loudly rather than
  skip an element silently, which is what a naive index loop does when you remove
  while iterating.
- **Performance is good on arrays and `List<T>`** because the compiler picks a struct
  enumerator with no allocation. Iterating through `IEnumerable<T>` does allocate one.

On `for` versus `foreach`: use `for` when you need the index or need to assign to
elements, and `foreach` otherwise. The off-by-one errors live in the first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assigning to the `foreach` variable | `CS1656`, a compile error | A `for` loop with an index |
| Removing from a collection inside `foreach` | `InvalidOperationException`, data half-modified | `RemoveAll`, or iterate `ToList()` |
| `i <= items.Length` | `IndexOutOfRangeException` | `i < items.Length` |
| Using `for` where `foreach` would do | Needless index arithmetic | `foreach` |
| Expecting `foreach` to give an index | It gives items only | `for`, or `Select((v, i) => …)` |

## Practice

```csharp Program.cs
var words = new List<string> { "a", "b", "c" };

for (int i = 0; i <= words.Count; i++)
{
    Console.WriteLine(words[i]);
}
```

<details><summary>What goes wrong?</summary>

It prints `a`, `b`, `c` and then throws
`ArgumentOutOfRangeException` on `words[3]`, because `i <= words.Count` runs one pass
too many — valid indexes are 0 to `Count - 1`.

The condition should be `i < words.Count`. A `foreach` avoids the question entirely.

</details>

```csharp Program.cs
var numbers = new List<int> { 1, 2, 3 };

foreach (int n in numbers)
{
    numbers.Add(n * 10);
}

Console.WriteLine(numbers.Count);
```

<details><summary>What happens?</summary>

It throws `InvalidOperationException: Collection was modified; enumeration operation
may not execute.` on the second pass.

Note that it is **adding**, not removing, and it still throws — any structural change
invalidates the enumerator. Without that check this would be an infinite loop, since
each pass would add another item to walk.

</details>

:::keypoints
- `for` when you need the index, `foreach` when you need the items.
- The `foreach` variable is read-only; assigning to it is a compile error.
- Changing a collection during `foreach` throws, and may leave it half-modified.
- `foreach` is a compiler pattern, not an interface — anything with `GetEnumerator`
  works.
- Iterate `ToList()` when you must modify the original.
:::
