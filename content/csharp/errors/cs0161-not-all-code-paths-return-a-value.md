---
title: "C# error CS0161: Not all code paths return a value"
description: Why a method with a return in every branch you can see still fails to compile, and the three shapes that satisfy the compiler instead.
kind: error
track: csharp
slug: cs0161-not-all-code-paths-return-a-value
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: There is a path through the method that reaches the closing brace without returning. Usually it is an if with no else. Add a final return, or use a switch expression, which cannot have the problem.
related:
  - cs0165-unassigned-local-variable
  - cs0103-name-does-not-exist
faq:
  - question: My if and else if cover every case. Why is it still an error?
    answer: Because a chain of if and else if with no final else has an implicit empty path — the one where none of the conditions matched. The compiler sees that path even when your values cannot reach it.
  - question: Does throwing count as returning?
    answer: Yes. A path that always throws never reaches the closing brace, so it satisfies the rule. That is why throw new NotImplementedException() compiles as a method body.
  - question: Why does a switch expression avoid this?
    answer: Because it must be exhaustive by construction. If no arm matches at runtime it throws, so there is no path that falls through — the compiler warns you instead at CS8509 if arms are missing.
  - question: What about an infinite loop?
    answer: A while (true) with no break never reaches the end of the method, so it is accepted. The compiler treats the literal true as genuinely always true.
---

```csharp Program.cs
Console.WriteLine(Classify(5));

static string Classify(int n)
{
    if (n > 0)
    {
        return "positive";
    }
}
```

```output
Program.cs(3,15): error CS0161: 'Classify(int)': not all code paths return a value
```

The error points at the method's **name**, not at a line inside it, because the problem
is the method as a whole: there is a route from its opening brace to its closing brace
that returns nothing.

Here that route is "`n` was not greater than zero".

## Cause 1 · an if with no else

```csharp Program.cs
Console.WriteLine(Classify(5));
Console.WriteLine(Classify(-5));
Console.WriteLine(ClassifySwitch(0));

static string Classify(int n)
{
    if (n > 0)
    {
        return "positive";
    }

    return "zero or negative";
}

static string ClassifySwitch(int n) => n switch
{
    > 0 => "positive",
    < 0 => "negative",
    _ => "zero",
};
```

```output
positive
zero or negative
zero
```

Two shapes that work. A final `return` outside the `if`, or a **switch expression**.

The switch expression is the better answer when you are mapping an input to an output. It
cannot have this error, because every arm produces a value and a missing case throws
rather than falling through.

:::tip
The `_` arm is what makes it exhaustive. Leave it out and the compiler warns with
`CS8509` that the expression does not handle all possible values — a warning worth
treating as an error.
:::

## Cause 2 · if / else if with no final else

```csharp Program.cs
Console.WriteLine(Grade(95));

static string Grade(int score)
{
    if (score >= 90)
    {
        return "A";
    }
    else if (score >= 80)
    {
        return "B";
    }
    else if (score >= 0)
    {
        return "C";
    }
}
```

```output
Program.cs(3,15): error CS0161: 'Grade(int)': not all code paths return a value
```

Three branches covering every score a caller would sensibly pass, and it still fails.

`else if` is not a separate construct — it is an `else` containing another `if`. So the
chain ends with an `if` that has no `else`, and that empty path is the one being reported.

Make the last branch a plain `else`:

```csharp Program.cs
Console.WriteLine(Grade(95));
Console.WriteLine(Grade(85));
Console.WriteLine(Grade(10));

static string Grade(int score)
{
    if (score >= 90)
    {
        return "A";
    }
    else if (score >= 80)
    {
        return "B";
    }
    else
    {
        return "C";
    }
}
```

```output
A
B
C
```

## What satisfies the compiler

| Ending | Accepted |
| --- | --- |
| `return value;` on every branch plus a final `else` | yes |
| `if` with no `else` | **no** — this error |
| `if` / `else if` chain with no final `else` | **no** |
| A `switch` expression with a `_` arm | yes |
| `throw` on the remaining path | yes |
| `while (true)` with no `break` | yes |
| A `switch` statement where every case returns, including `default` | yes |

## Throwing counts

```csharp Program.cs
Console.WriteLine(Describe(1));

try
{
    Console.WriteLine(Describe(-1));
}
catch (ArgumentOutOfRangeException ex)
{
    Console.WriteLine($"threw: {ex.ParamName}");
}

static string Describe(int n)
{
    if (n > 0)
    {
        return "positive";
    }

    throw new ArgumentOutOfRangeException(nameof(n), "expected a positive number");
}
```

```output
positive
threw: n
```

A path that always throws never reaches the closing brace, so the rule is satisfied.

This is the honest shape when a value genuinely has no sensible result — better than
returning `null` or an empty string and leaving the caller to discover the problem later.
