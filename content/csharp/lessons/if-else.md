---
title: if, else if and else in C#
description: Writing conditions in C#, why the braces are optional and should not be, and the pattern matching that replaces much of what an if chain used to do.
kind: lesson
track: csharp
block: B · Control flow
order: 9
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Write if with the condition in brackets. The braces are optional for a single statement and you should write them anyway. A condition must be a real bool, and pattern matching with is lets one test both check a type and give you the value.
faq:
  - question: Are the braces really optional?
    answer: Yes for a single statement, and leaving them off is how the Apple goto fail bug happened. Most style guides, including the .NET runtime's own, require them always.
  - question: Why can I not write if (x) on an integer?
    answer: Because C# has no truthiness. A condition must be a bool, so compare explicitly — if (count != 0). The same applies to strings and to null references.
  - question: What is pattern matching in an if?
    answer: if (value is int n) tests the type and declares n with that type in one step, scoped to the if. It replaces a cast followed by a null check.
  - question: Should I use a switch expression instead?
    answer: Once an if chain is testing the same value three or more times, a switch expression is usually clearer. Lesson 14 covers it.
---

An `if` in C# takes its condition in brackets and its body in braces.

:::syntax
```csharp
if (condition) { }
else if (other) { }
else { }

if (value is int n) { }          // pattern: test and bind
if (text is { Length: > 3 }) { } // property pattern
```
:::

## The basic shape

```csharp Program.cs
int score = 75;

if (score >= 80)
{
    Console.WriteLine("A");
}
else if (score >= 70)
{
    Console.WriteLine("B");
}
else
{
    Console.WriteLine("C");
}
```

```output
B
```

The brackets around the condition are required. The braces are not — but write them.

## Why the braces matter

```csharp Program.cs
int count = 0;

if (count > 0)
    Console.WriteLine("first line");
    Console.WriteLine("second line, NOT guarded");

Console.WriteLine("done");
```

```output
second line, NOT guarded
done
```

Read that output. The second line printed even though the condition was false,
because only the **first** statement belongs to an `if` without braces.

The compiler is content; the indentation lies. This is the shape of Apple's
`goto fail` TLS bug, and it is why Go made braces compulsory and why every C# style
guide asks for them.

:::warning
Always write the braces, even for one line. The cost is two characters and the
benefit is that the code cannot mean something other than it looks like.
:::

## No truthiness

```csharp Program.cs
int count = 0;
string? name = null;

if (count != 0) { Console.WriteLine("non-zero"); }
if (name != null) { Console.WriteLine("named"); }
if (!string.IsNullOrEmpty(name)) { Console.WriteLine("non-empty"); }

Console.WriteLine("nothing above matched");
```

```output
nothing above matched
```

A condition must be a `bool`. `if (count)` does not compile, and neither does
`if (name)` — there is no "zero is false" and no "null is false".

`string.IsNullOrEmpty` is the idiomatic test for text, and
`string.IsNullOrWhiteSpace` for input that might be spaces.

## Pattern matching

This is the part of modern C# that changes how `if` is written:

```csharp Program.cs
object value = "hello";

if (value is string text)
{
    Console.WriteLine($"a string of length {text.Length}");
}

if (value is int number)
{
    Console.WriteLine($"an int: {number}");
}
else
{
    Console.WriteLine("not an int");
}

object? nothing = null;
if (nothing is null)
{
    Console.WriteLine("explicitly null");
}
```

```output
a string of length 5
not an int
explicitly null
```

`value is string text` does three things at once: checks the type, declares `text`
with that type, and scopes it to the branch. Before patterns this needed a type test,
a cast and a null check.

Patterns go further than types:

```csharp Program.cs
int age = 25;
string? name = "Ada";

if (age is >= 18 and < 65)
{
    Console.WriteLine("working age");
}

if (name is { Length: > 2 })
{
    Console.WriteLine($"a name of more than two characters: {name}");
}

if (age is 20 or 25 or 30)
{
    Console.WriteLine("a round number");
}
```

```output
working age
a name of more than two characters: Ada
a round number
```

| Pattern | Means |
| --- | --- |
| `is int n` | type test, binds `n` |
| `is null` / `is not null` | null test |
| `is >= 18 and < 65` | a range |
| `is 20 or 25` | one of several |
| `is { Length: > 2 }` | a property, **and not null** |

That last row is worth noticing: `name is { Length: > 2 }` also guarantees `name` is
not null, because a null cannot have properties. One test, two guarantees.

## Why it works

The compulsory brackets and optional braces are both inherited from C, and only one
of them aged well.

The brackets are harmless. The optional braces are a genuine hazard — the compiler
reads one statement where the indentation suggests two, and there is no warning
because the code is valid. Go made braces compulsory for exactly this reason; C#
could not, because millions of lines already relied on the old rule.

Pattern matching is the newer idea, and it is solving a real problem. The old shape
was:

```
if (value != null && value is string)
{
    string text = (string)value;
}
```

Three steps that must agree, with a cast that could be wrong. `is string text`
collapses them into one that cannot be inconsistent, and the compiler then knows
`text` is a non-null string inside the branch.

That knowledge is what makes patterns more than syntax sugar. The nullable analysis
tracks it, so a property pattern suppresses null warnings afterwards — not by
silencing them, but because the test genuinely proved the thing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting the braces | Only the first statement is guarded | Always write them |
| `if (count)` on a number | Does not compile — no truthiness | `if (count != 0)` |
| `if (name != "")` for empty text | Misses null | `string.IsNullOrEmpty(name)` |
| `==` for reference equality on a cast | Casts can throw | `is T x` |
| A five-branch `if` chain on one value | Hard to read, easy to misorder | A `switch` expression |

## Practice

```csharp Program.cs
string? input = null;

if (input is { Length: > 0 })
{
    Console.WriteLine($"got {input.Length} characters");
}
else
{
    Console.WriteLine("nothing usable");
}
```

<details><summary>Why does this not throw on a null input?</summary>

It prints `nothing usable`.

A property pattern first checks the value is **not null** and only then looks at the
property, so `{ Length: > 0 }` is false for null rather than throwing. Writing
`input.Length > 0` directly would throw a `NullReferenceException`.

That implicit null check is the main reason to prefer property patterns.

</details>

```csharp Program.cs
int value = 5;

if (value > 0)
    Console.WriteLine("positive");
    Console.WriteLine("also printed");
```

<details><summary>What is printed, and what would happen if value were -5?</summary>

With `5` it prints both lines, which looks correct.

With `-5` it prints `also printed` **only** — the second line was never part of the
`if`. The bug is invisible until the condition is false, which is exactly why it
survives review.

</details>

:::keypoints
- Brackets round the condition are required; braces are optional and should always
  be written.
- There is no truthiness — a condition must be a `bool`.
- `is T x` tests the type and binds the value in one step.
- A property pattern such as `{ Length: > 2 }` also proves the value is not null.
- Three or more tests on one value usually wants a `switch` expression.
:::
