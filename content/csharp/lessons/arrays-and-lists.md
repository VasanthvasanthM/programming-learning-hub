---
title: Arrays and List in C#
description: The fixed-size array, the growable List, which to use when, and why both share their data when you assign one to another variable.
kind: lesson
track: csharp
block: C · Data structures
order: 16
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: An array has a fixed length set when you create it. A List grows as you add to it and is what you want almost always. Both are reference types, so assigning one to another variable gives two names for the same data.
faq:
  - question: Array or List?
    answer: List, unless the size is genuinely fixed or an API demands an array. List does everything an array does plus growing, and the performance difference is negligible for ordinary code.
  - question: Why can I not resize an array?
    answer: Because its length is part of the allocation — the memory for exactly that many elements was reserved at once. Array.Resize actually allocates a new array and copies, which is what List does internally.
  - question: Does assigning a List copy it?
    answer: No. Both are reference types, so b = a gives two names for one object and changes through either are visible from both. Use new List<T>(a) or a.ToList() for a copy.
  - question: What does Capacity mean on a List?
    answer: How many items it can hold before it has to allocate a bigger internal array. Count is how many it holds. Setting Capacity up front avoids repeated regrowth.
---

Two collections, and the choice is whether the size is fixed.

| | `int[]` | `List<int>` |
| --- | --- | --- |
| Size | fixed at creation | grows |
| Add items | no | `Add`, `Insert` |
| Length | `Length` | `Count` |
| Create | `new int[3]` | `new List<int>()` |
| Use it | when the size is genuinely fixed | **almost always** |

## Arrays

```csharp Program.cs
int[] fixedSize = new int[3];
int[] withValues = { 1, 2, 3 };
var inferred = new[] { 4, 5, 6 };

Console.WriteLine($"{fixedSize.Length}: {string.Join(",", fixedSize)}");
Console.WriteLine($"{withValues.Length}: {string.Join(",", withValues)}");
Console.WriteLine($"{inferred[0]} {inferred[^1]}");

withValues[0] = 99;
Console.WriteLine(string.Join(",", withValues));
```

```output
3: 0,0,0
3: 1,2,3
4 6
99,2,3
```

`new int[3]` gives three elements already set to the default — `0` for `int`, `null`
for a reference type. There is no "empty array of length 3".

`inferred[^1]` is the last element. That index-from-end syntax is lesson 20.

## List

```csharp Program.cs
var items = new List<string> { "pens", "pads" };

items.Add("ink");
items.Insert(0, "paper");
items.Remove("pads");

Console.WriteLine($"{items.Count}: {string.Join(",", items)}");
Console.WriteLine($"{items.Contains("ink")} {items.IndexOf("ink")}");

items.RemoveAt(0);
Console.WriteLine(string.Join(",", items));

items.Clear();
Console.WriteLine($"after Clear: {items.Count}");
```

```output
3: paper,pens,ink
True 2
pens,ink
after Clear: 0
```

| Method | Does |
| --- | --- |
| `Add` | append |
| `Insert(i, x)` | insert at a position |
| `Remove(x)` | remove the first matching **value** |
| `RemoveAt(i)` | remove at an **index** |
| `RemoveAll(predicate)` | remove everything matching |
| `Contains` / `IndexOf` | search |
| `Clear` | empty it |
| `Count` | how many |

Note `Remove` takes a value and `RemoveAt` takes an index. Confusing the two on a
`List<int>` compiles and removes the wrong thing.

## Both share their data

```csharp Program.cs
int[] a = { 1, 2, 3 };
int[] b = a;
b[0] = 99;
Console.WriteLine($"array: a[0] is {a[0]}");

var list1 = new List<int> { 1, 2, 3 };
var list2 = list1;
list2[0] = 99;
Console.WriteLine($"list: list1[0] is {list1[0]}");

var copy = new List<int>(list1);
copy[1] = -1;
Console.WriteLine($"after copying: list1 is {string.Join(",", list1)}, copy is {string.Join(",", copy)}");
```

```output
array: a[0] is 99
list: list1[0] is 99
after copying: list1 is 99,2,3, copy is 99,-1,3
```

Both are **reference types**. `b = a` copies the reference, not the elements, so both
names reach one object.

For a real copy use `new List<T>(original)` or `original.ToList()`. For an array,
`(int[])a.Clone()` or `a.ToArray()`.

:::warning
That copy is **shallow**. A `List<Order>` copied this way has its own list and the same
`Order` objects inside it. Lesson 22 covers how far that goes.
:::

## Count and Capacity

```csharp Program.cs
var list = new List<int>();
Console.WriteLine($"empty: Count={list.Count} Capacity={list.Capacity}");

for (int i = 0; i < 5; i++)
{
    list.Add(i);
}
Console.WriteLine($"after 5 adds: Count={list.Count}");

var sized = new List<int>(100);
Console.WriteLine($"pre-sized: Count={sized.Count} Capacity={sized.Capacity}");
```

```output
empty: Count=0 Capacity=0
after 5 adds: Count=5
pre-sized: Count=0 Capacity=100
```

`Count` is how many items are in the list. `Capacity` is how many it can hold before
it must allocate a bigger internal array.

`new List<int>(100)` reserves room for 100 and still contains **nothing** — `Count` is
0. That is the opposite of `new int[100]`, which contains 100 zeroes.

The exact growth sequence is an implementation detail that has changed between .NET
versions, so this page does not claim it — only that pre-sizing avoids the regrowth.

## Useful array and list operations

```csharp Program.cs
var numbers = new List<int> { 5, 3, 1, 4 };

numbers.Sort();
Console.WriteLine(string.Join(",", numbers));

numbers.Reverse();
Console.WriteLine(string.Join(",", numbers));

Console.WriteLine($"{numbers.Max()} {numbers.Min()} {numbers.Sum()} {numbers.Average()}");
Console.WriteLine(string.Join(",", numbers.Where(n => n > 2)));
Console.WriteLine(string.Join(",", numbers.Select(n => n * 10)));

int[] array = { 3, 1, 2 };
Array.Sort(array);
Console.WriteLine(string.Join(",", array));
```

```output
1,3,4,5
5,4,3,1
5 1 13 3.25
5,4,3
50,40,30,10
1,2,3
```

`Sort` and `Reverse` modify the list **in place** and return nothing. `Where` and
`Select` return a new sequence and leave the original alone — a distinction worth
holding on to, because mixing them up is a common source of "why did nothing change".

For an array, the sort lives on the `Array` class: `Array.Sort(array)`.

## Why it works

An array is a single block of memory holding its elements. The length is fixed because
the block is — there is nothing after it to grow into.

`List<T>` wraps an array and manages it for you. `Add` writes into the next free slot,
and when there is none it allocates a bigger array, copies everything across and
carries on. `Capacity` is that array's size and `Count` is how much of it is used.

So a `List` **is** an array, with the regrowth handled. That is why the performance
difference is negligible for ordinary code, and why pre-sizing helps when you know the
final size.

Both being reference types is the part that surprises people coming from C++. The
variable holds a reference to an object elsewhere, so copying the variable copies the
reference. Lesson 22 is about the consequences, and they reach further than
collections.

One asymmetry worth noting: `new int[3]` gives you three default values, while
`new List<int>(3)` gives you an empty list with room for three. The number means
"contents" in one and "capacity" in the other.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `b = a` to copy | Both names share one object | `a.ToList()` or `new List<T>(a)` |
| `Remove(2)` on a `List<int>` meaning index 2 | Removes the **value** 2 | `RemoveAt(2)` |
| `new List<int>(3)` expecting three items | It is empty; 3 is the capacity | `new List<int> { 0, 0, 0 }` |
| Using `Length` on a `List` | It is `Count` | `Count` for lists, `Length` for arrays |
| Expecting `Where` to modify the list | It returns a new sequence | `RemoveAll` to modify |

## Practice

```csharp Program.cs
var list = new List<int> { 10, 20, 30 };
list.Remove(1);
Console.WriteLine(string.Join(",", list));
```

<details><summary>What is removed?</summary>

Nothing — it prints `10,20,30`.

`Remove(1)` looks for the **value** `1`, which is not in the list, and returns `false`.
To remove the item at index 1 you want `RemoveAt(1)`, which would give `10,30`.

On a `List<int>` both calls compile, which is exactly why this is worth knowing.

</details>

```csharp Program.cs
int[] original = { 1, 2, 3 };
int[] copy = original;

copy[0] = 99;

Console.WriteLine($"{original[0]} {copy[0]}");
```

<details><summary>What is printed?</summary>

`99 99`.

Arrays are reference types, so `copy = original` made a second name for the same array
rather than a copy. Writing through either name is visible from both.

`int[] copy = original.ToArray();` would have given `1 99`.

</details>

:::keypoints
- An array's length is fixed; a `List` grows — use `List` unless the size is fixed.
- `Length` for arrays, `Count` for lists.
- `Remove` takes a value and `RemoveAt` takes an index.
- Both are reference types: assignment shares, `ToList()` copies.
- `new List<T>(n)` reserves capacity and is still empty.
:::
