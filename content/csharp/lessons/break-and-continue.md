---
title: break and continue in C#
description: break leaves a loop and continue skips a pass, but break inside a switch leaves the switch — and C# has no labelled break to fix it.
kind: lesson
track: csharp
block: B · Control flow
order: 12
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: break ends the innermost loop and continue skips to the next pass. Inside a switch, break ends the switch rather than the loop around it — and because C# has no labelled break, leaving nested loops needs a flag, a goto, or extracting a method.
faq:
  - question: Does break leave every loop it is inside?
    answer: No, only the innermost one. C# has no labelled break the way Java and Go do, so leaving an outer loop needs a flag, a goto, or moving the loops into a method and returning.
  - question: Is goto really acceptable in C#?
    answer: For breaking out of nested loops, yes — it is the documented use and reads better than a flag. Anywhere else it is almost always wrong.
  - question: Why must every switch case have a break?
    answer: Because C# forbids silent fall-through. Unlike C, the compiler rejects a case that runs into the next, so the break is required rather than merely conventional.
  - question: Does continue re-run the for loop's step?
    answer: Yes. It skips the rest of the body and runs the i++ part, then tests again. In a while loop there is no step, so you must advance the variable before the continue.
---

`break` ends the loop. `continue` skips the rest of this pass.

## break and continue

```csharp Program.cs
for (int i = 1; i <= 10; i++)
{
    if (i > 3)
    {
        break;
    }
    Console.Write($"{i} ");
}
Console.WriteLine();

for (int i = 1; i <= 6; i++)
{
    if (i % 2 != 0)
    {
        continue;
    }
    Console.Write($"{i} ");
}
Console.WriteLine();
```

```output
1 2 3 
2 4 6 
```

`break` stopped the first loop at 3. `continue` skipped the odd numbers in the second
without stopping it.

`continue` runs the **step** but not the setup — so in a `for` loop, `i++` still
happens. In a `while` loop there is no step, so you must advance the variable before
the `continue` or you loop forever.

## break inside a switch

This is the trap, and it is the same one Go has:

```csharp Program.cs
for (int i = 0; i < 3; i++)
{
    switch (i)
    {
        case 1:
            break;
    }

    Console.WriteLine($"loop still running: {i}");
}
```

```output
loop still running: 0
loop still running: 1
loop still running: 2
```

The `break` did nothing useful. It ended the **switch**, not the loop, so the
`WriteLine` ran on every pass including `i == 1`.

`break` binds to the nearest enclosing `switch` or loop, and a `switch` counts.

:::warning
In C# a `switch` case **must** end with `break`, `return`, `continue`, `goto` or
`throw` — fall-through is a compile error. So the `break` you are required to write is
also the one that will not leave the loop.
:::

## C# has no labelled break

Go solves this with `break outer`. C# has no such thing, so there are three options.

**A flag:**

```csharp Program.cs
bool found = false;

for (int i = 1; i <= 3 && !found; i++)
{
    for (int j = 1; j <= 3; j++)
    {
        if (i * j == 4)
        {
            Console.WriteLine($"found at {i},{j}");
            found = true;
            break;
        }
    }
}

Console.WriteLine("done");
```

```output
found at 2,2
done
```

**`goto`, which is the documented use for exactly this:**

```csharp Program.cs
for (int i = 1; i <= 3; i++)
{
    for (int j = 1; j <= 3; j++)
    {
        if (i * j == 4)
        {
            Console.WriteLine($"found at {i},{j}");
            goto finished;
        }
    }
}

finished:
Console.WriteLine("done");
```

```output
found at 2,2
done
```

**A method, and `return` — usually the best of the three:**

```csharp Program.cs
Console.WriteLine(Find(4) ?? "not found");
Console.WriteLine(Find(99) ?? "not found");

string? Find(int target)
{
    for (int i = 1; i <= 3; i++)
    {
        for (int j = 1; j <= 3; j++)
        {
            if (i * j == target)
            {
                return $"found at {i},{j}";
            }
        }
    }

    return null;
}
```

```output
found at 2,2
not found
```

`return` leaves everything, however deeply nested. It also gives the search a name and
makes it testable, which the other two do not.

| Approach | Reads well | Testable |
| --- | --- | --- |
| Flag | poorly once there are two | no |
| `goto` | surprisingly well | no |
| Method and `return` | **well** | **yes** |

## Why it works

`break` is defined against the innermost enclosing `switch`, `for`, `foreach`, `while`
or `do` — whichever comes first. A `switch` is in that list, which is where the
confusion comes from.

C# inherited that rule from C, where `break` is how you stop one case running into the
next. C# then **removed** fall-through, making `break` mandatory at the end of a case
— so the keyword is simultaneously required by the switch and useless for the loop.
That is a genuine wart, and the reason the `goto` escape is explicitly blessed.

The absence of a labelled `break` is a deliberate omission. C#'s designers took the
view that nested loops wanting a combined exit are usually better expressed as a method
with a `return`, and the language pushes you there.

`continue` has none of this trouble — it applies only to loops, so a `continue` inside
a `switch` inside a loop continues the loop, which is what you would expect.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `break` in a switch to leave the loop | It leaves the switch | `goto`, a flag, or a method |
| Looking for `break outer` | C# has no labelled break | A method and `return` |
| `continue` in a `while` before advancing | Loops forever | Advance the variable first |
| Omitting `break` in a switch case | Compile error, not fall-through | One of `break`, `return`, `goto`, `throw` |
| Using `break` to leave a method | That is `return` | `return` |

## Practice

```csharp Program.cs
int sum = 0;

for (int i = 1; i <= 10; i++)
{
    if (i == 5)
    {
        break;
    }
    sum += i;
}

Console.WriteLine(sum);
```

<details><summary>What is printed?</summary>

`10`. The loop adds 1, 2, 3 and 4, then `i` reaches 5 and `break` fires **before** the
addition — so 5 itself is never added, and `1+2+3+4` is 10.

Moving the `break` after `sum += i` would give 15.

</details>

```csharp Program.cs
int i = 0;

while (i < 5)
{
    if (i == 2)
    {
        continue;
    }

    Console.Write($"{i} ");
    i++;
}
```

<details><summary>What is wrong here?</summary>

It hangs. When `i` is 2 the `continue` skips the `i++` at the bottom, so `i` stays 2
and the condition is true forever.

A `for` loop would have been safe, because its step runs even on a `continue`. This
bug only exists in the `while` form, where you own the increment — so advance the
variable **before** the `continue`, or use a `for`.

</details>

:::keypoints
- `break` ends the innermost loop; `continue` skips to the next pass.
- Inside a `switch`, `break` ends the **switch** — and C# requires it there.
- There is no labelled break: use a method and `return`, or `goto` for nested exits.
- `continue` in a `while` skips your increment; in a `for` the step still runs.
- Fall-through between switch cases is a compile error in C#, unlike C.
:::
