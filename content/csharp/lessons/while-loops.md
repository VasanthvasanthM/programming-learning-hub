---
title: while and do-while loops in C#
description: Looping until a condition fails, the do-while that always runs once, and how to write a loop that reads until there is nothing left.
kind: lesson
track: csharp
block: B · Control flow
order: 10
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: while tests before each pass, so a loop whose condition starts false never runs. do-while tests after, so the body always runs at least once. Both need you to make progress towards the condition yourself.
faq:
  - question: When is do-while the right choice?
    answer: When the body must run before you can know whether to continue — prompting for input, or reading the first record to see if there are more. That is a narrow set of cases, which is why you see it rarely.
  - question: Does C# have a loop that runs forever?
    answer: Yes, while (true), and it is ordinary in a service or a message pump. for (;;) also works and is less readable. Something inside must break or return.
  - question: Why does my while loop never end?
    answer: Almost always because nothing inside changes the condition's variable. The compiler does not check that you make progress, so an unchanged counter loops forever with no warning.
  - question: Can I use a while loop to read lines?
    answer: Yes, and the idiom is while ((line = reader.ReadLine()) != null) — assigning inside the condition. It is one of the few places assignment in a condition is good style.
---

`while` tests the condition **before** each pass. `do-while` tests it **after**.

:::syntax
```csharp
while (condition) { }        // may run zero times
do { } while (condition);    // always runs at least once
while (true) { break; }      // forever, until something breaks
```
:::

## while

```csharp Program.cs
int n = 3;

while (n > 0)
{
    Console.Write($"{n} ");
    n--;
}

Console.WriteLine();
Console.WriteLine($"finished with n = {n}");
```

```output
3 2 1
finished with n = 0
```

The test runs before each pass, so a condition that is false at the start means the
body never runs:

```csharp Program.cs
int n = 0;

while (n > 0)
{
    Console.WriteLine("never printed");
    n--;
}

Console.WriteLine($"done, n is still {n}");
```

```output
done, n is still 0
```

## do-while

```csharp Program.cs
int attempts = 0;

do
{
    attempts++;
    Console.WriteLine($"attempt {attempts}");
}
while (attempts < 3);

Console.WriteLine($"stopped after {attempts}");
```

```output
attempt 1
attempt 2
attempt 3
stopped after 3
```

The condition is at the **bottom**, so the body always runs at least once. Note the
semicolon after `while (...)` — it is required, and leaving it off is a syntax error.

Where this genuinely matters:

```csharp Program.cs
int value = 0;

do
{
    Console.WriteLine($"this runs even though the condition is false from the start");
    value = 99;
}
while (value < 0);

Console.WriteLine(value);
```

```output
this runs even though the condition is false from the start
99
```

A `while` with the same condition would have printed nothing. That "at least once" is
the whole reason the form exists — and C# has it where Go deliberately does not.

## Looping forever

```csharp Program.cs
int count = 0;

while (true)
{
    count++;
    if (count == 3)
    {
        break;
    }
}

Console.WriteLine($"stopped at {count}");
```

```output
stopped at 3
```

`while (true)` is ordinary C#, not a mistake. A service accepting connections and a
loop pumping messages are both written this way. What matters is that something
inside can end it — a `break`, a `return`, or a cancellation check.

## Reading until there is nothing left

```csharp Program.cs
using var reader = new StringReader("first\nsecond\nthird");

string? line;
int lineNumber = 0;

while ((line = reader.ReadLine()) != null)
{
    lineNumber++;
    Console.WriteLine($"{lineNumber}: {line}");
}

Console.WriteLine($"read {lineNumber} lines");
```

```output
1: first
2: second
3: third
read 3 lines
```

`while ((line = reader.ReadLine()) != null)` assigns **and** tests in one expression.
Assignment inside a condition is usually poor style; this is the accepted exception,
because the alternative duplicates the read call before the loop and at the bottom.

The brackets round the assignment are required — without them the precedence is wrong
and it does not compile.

## Why it works

Both forms are the same machinery with the test in a different place. The compiler
emits a conditional jump; `while` puts it at the top of the body and `do-while` at the
bottom.

That is the entire difference, and it decides exactly one thing: whether the body can
run zero times.

| | `while` | `do-while` |
| --- | --- | --- |
| Test position | before | after |
| Minimum passes | **0** | **1** |
| Common | very | rare |

The reason `do-while` is rare is that most loops genuinely should be able to run zero
times — an empty collection, an empty file, a queue with nothing in it. Forcing one
pass is usually a bug waiting for an empty input.

The part the compiler does **not** do is check that you make progress. Nothing warns
you that the condition's variable is never modified, so an omitted `n--` is an
infinite loop that compiles cleanly. Go has the same gap, and both languages leave it
to you.

One modern alternative worth knowing: the read-until-null loop above is increasingly
written as `await foreach` over an `IAsyncEnumerable`, which block G covers. The
`while` form is still what you will meet in existing code.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting to change the condition's variable | Loops forever, no warning | Modify it in the body |
| Omitting the semicolon after `do { } while (...)` | Syntax error | Add it |
| `do-while` where zero passes is valid | Processes an empty input once | Use `while` |
| Assignment in a condition without brackets | Does not compile | `while ((line = ...) != null)` |
| `while (true)` with no exit | Hangs | A `break`, `return`, or cancellation check |

## Practice

```csharp Program.cs
int i = 5;

while (i > 0)
{
    i -= 2;
}

Console.WriteLine(i);
```

<details><summary>What is printed?</summary>

`-1`. The values go 5, 3, 1, then `-1`.

The test runs before each pass, so when `i` is 1 the condition is still true and the
loop runs once more — taking it past zero. Loops that step by more than one often
overshoot like this.

</details>

```csharp Program.cs
int count = 0;

do
{
    count++;
}
while (false);

Console.WriteLine(count);
```

<details><summary>What is printed, given the condition is always false?</summary>

`1`.

The condition is evaluated **after** the body, so the body ran once before the loop
discovered it should not continue. The equivalent `while (false) { count++; }` prints
`0`.

That one-pass difference is the only thing separating the two forms.

</details>

:::keypoints
- `while` tests before the body, so it may run zero times.
- `do-while` tests after, so it always runs once — and needs a trailing semicolon.
- `while (true)` is normal C#, as long as something can break out.
- `while ((line = reader.ReadLine()) != null)` is the accepted assignment-in-condition
  idiom.
- Nothing checks that you make progress; an unchanged variable loops forever.
:::
