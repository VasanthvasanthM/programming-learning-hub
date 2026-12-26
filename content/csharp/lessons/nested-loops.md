---
title: Nested loops in C#
description: A loop inside a loop, why the total is the product, and the three ways to leave both at once when C# gives you no labelled break.
kind: lesson
track: csharp
block: B · Control flow
order: 13
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: The inner loop runs completely on every pass of the outer one, so the total is the product of the two counts. break only leaves the innermost loop, and since C# has no labelled break you need a method and return, a goto, or a flag.
faq:
  - question: How do I break out of two loops at once?
    answer: Extract the loops into a method and return, which is the clearest. A goto to a label just after the loops also works and is its documented use. A flag works and reads worst.
  - question: Why does the total multiply?
    answer: Because the inner loop restarts from the beginning on every pass of the outer one. Three outer passes of four inner passes is twelve, and two loops over a thousand items is a million.
  - question: When should I avoid nesting loops?
    answer: When both loops walk large collections looking for matches. Build a Dictionary or a HashSet from one of them instead — one pass to build, one pass to look up.
  - question: Can I nest foreach inside for?
    answer: Yes, any combination nests. The usual pattern for a grid is a for over rows and a foreach over each row's items, or two fors when you need both indexes.
---

The inner loop runs in full on every pass of the outer one.

## A grid

```csharp Program.cs
for (int row = 1; row <= 3; row++)
{
    for (int col = 1; col <= 2; col++)
    {
        Console.WriteLine($"{row},{col}");
    }
}
```

```output
1,1
1,2
2,1
2,2
3,1
3,2
```

Three outer passes, two inner passes each, six lines. **The total is the product** —
worth remembering before nesting loops over anything large.

## Walking a jagged collection

```csharp Program.cs
var grid = new[]
{
    new[] { 1, 2, 3 },
    new[] { 4, 5 },
    new[] { 6 },
};

foreach (var row in grid)
{
    foreach (var value in row)
    {
        Console.Write($"{value} ");
    }
    Console.WriteLine();
}

Console.WriteLine($"total {grid.Sum(r => r.Sum())}");
```

```output
1 2 3 
4 5 
6 
total 21
```

Each row has its own length, which `foreach` handles without any index arithmetic.

## break leaves only the inner loop

```csharp Program.cs
for (int i = 1; i <= 3; i++)
{
    for (int j = 1; j <= 3; j++)
    {
        if (j == 2)
        {
            break;
        }
        Console.Write($"{i}{j} ");
    }
}
Console.WriteLine();
```

```output
11 21 31 
```

The `break` ended the inner loop each time and the outer loop carried on. That is
usually what you want — and when it is not, C# gives you no `break outer`.

## Leaving both loops

**A method and `return` — the clearest:**

```csharp Program.cs
Console.WriteLine(FindPair(6) ?? "not found");
Console.WriteLine(FindPair(99) ?? "not found");

string? FindPair(int target)
{
    for (int i = 1; i <= 4; i++)
    {
        for (int j = 1; j <= 4; j++)
        {
            if (i * j == target)
            {
                return $"{i} x {j}";
            }
        }
    }

    return null;
}
```

```output
2 x 3
not found
```

`return` leaves everything, however deep. It also names the operation and makes it
testable.

**`goto`, which is blessed for exactly this:**

```csharp Program.cs
int found = 0;

for (int i = 1; i <= 4; i++)
{
    for (int j = 1; j <= 4; j++)
    {
        if (i * j == 6)
        {
            found = i * 10 + j;
            goto finished;
        }
    }
}

finished:
Console.WriteLine(found);
```

```output
23
```

The label goes immediately after the loops. This is the one use of `goto` that modern
C# style guides accept.

**LINQ, when the loops are really a query:**

```csharp Program.cs
var pair = (from i in Enumerable.Range(1, 4)
            from j in Enumerable.Range(1, 4)
            where i * j == 6
            select $"{i} x {j}").FirstOrDefault();

Console.WriteLine(pair ?? "not found");
```

```output
2 x 3
```

Two `from` clauses are a nested loop, and `FirstOrDefault` stops at the first match —
so this does not even examine the rest. When the nesting exists only to search, this
says so.

## Why it works

Nothing special happens when loops nest. The inner `for` is a statement in the outer
body, so it runs start to finish each time — its setup re-runs, its counter restarts.

`break` and `continue` bind to the **innermost enclosing loop**, with no way to name
an outer one. Java and Go both allow a label there; C# deliberately does not, on the
view that loops wanting a combined exit are usually a method in disguise.

The cost that matters is multiplication. Two nested loops over a thousand items is a
million passes — the difference between instant and noticeable. When both loops are
searching for matches, the fix is almost always a lookup:

```csharp Program.cs
var left = new[] { "a", "b", "c" };
var right = new[] { "b", "c", "d" };

var lookup = right.ToHashSet();
var shared = left.Where(x => lookup.Contains(x)).ToList();

Console.WriteLine(string.Join(",", shared));
```

```output
b,c
```

One pass to build the set, one pass to check it — instead of one pass times another.
Lesson 20 covers `HashSet` properly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `break` to leave both loops | It leaves the inner one | A method and `return` |
| Looking for `break outer` | C# has no labelled break | `goto`, or extract a method |
| Reusing the same counter name | Shadowing error, or a logic bug | Different names, or `foreach` |
| Nesting loops over large collections | Multiplies the work | A `Dictionary` or `HashSet` |
| Modifying the outer collection inside the inner loop | `InvalidOperationException` | Iterate a copy |

## Practice

```csharp Program.cs
int count = 0;

for (int i = 0; i < 4; i++)
{
    for (int j = 0; j < 3; j++)
    {
        count++;
    }
}

Console.WriteLine(count);
```

<details><summary>What is printed?</summary>

`12`. The inner loop runs three times for each of the outer loop's four passes, and
4 times 3 is 12.

That multiplication is the whole thing to internalise: two loops over ten thousand
items each is a hundred million passes.

</details>

```csharp Program.cs
var rows = new[] { new[] { 1, 2 }, new[] { 3, 4 } };

foreach (var row in rows)
{
    foreach (var value in row)
    {
        if (value == 3)
        {
            break;
        }
        Console.Write($"{value} ");
    }
}
Console.WriteLine();
```

<details><summary>Which values are printed?</summary>

`1 2 ` — and then nothing more.

The first row prints both values. In the second row, `3` triggers the `break`, which
ends the **inner** loop only; the outer loop then has no rows left, so it finishes.
The `4` is never reached.

If the collection had a third row, its values would still print — which is the part
that catches people out.

</details>

:::keypoints
- The inner loop runs in full on every outer pass, so the total is the product.
- `break` and `continue` only affect the **innermost** loop.
- C# has no labelled break — use a method and `return`, or `goto` to a label after
  the loops.
- Two nested loops over large data is the usual cause of a slow routine.
- A `HashSet` or `Dictionary` turns a nested search into two single passes.
:::
