---
title: "C# error CS0165: Use of unassigned local variable"
description: Why C# refuses to read a variable it cannot prove was assigned, how definite assignment analysis works, and why a value set inside a try does not count.
kind: error
track: csharp
slug: cs0165-unassigned-local-variable
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The compiler cannot prove the variable has a value on every path that reaches your line. Give it one at declaration, or make sure every branch assigns it — including the else you did not write.
related:
  - cs0103-name-does-not-exist
  - cs0161-not-all-code-paths-return-a-value
faq:
  - question: Why does C# not just default it to zero?
    answer: Fields and array elements are zeroed, but locals are not. Reading a local you forgot to set is nearly always a bug, so the compiler makes it an error instead of silently handing you a zero.
  - question: My if assigns it and the condition is always true. Why still an error?
    answer: Because the analysis is structural, not evaluative. The compiler does not reason about what a condition will be at runtime, only about which paths exist in the code.
  - question: Why does assigning inside a try not count?
    answer: Because an exception could be thrown part-way through, before the assignment. The catch block is reachable with the variable still unset, so any code after the try sees it as unassigned.
  - question: Does this apply to out parameters?
    answer: In reverse. A method must definitely assign every out parameter before it returns, which is the same analysis applied to the other end of the call.
---

```csharp Program.cs
int count;

if (DateTime.Now.Year > 2000)
{
    count = 1;
}

Console.WriteLine(count);
```

```output
Program.cs(8,19): error CS0165: Use of unassigned local variable 'count'
```

The condition is true and will always be true. It makes no difference.

The compiler asks one question: **is there a path to line 8 on which `count` was never
assigned?** There is — the path where the `if` is false — so the read is rejected.

## Cause 1 · a branch with no else

```csharp Program.cs
int count;

if (DateTime.Now.Year > 2000)
{
    count = 1;
}
else
{
    count = 0;
}

Console.WriteLine(count);

int fromStart = 0;
Console.WriteLine(fromStart);
```

```output
1
0
```

Two fixes, both shown. Add the `else` so every path assigns, or give the variable a value
at its declaration.

Prefer the declaration initialiser when there is a sensible default. Prefer the `else`
when there is not — it forces you to decide what the missing case means rather than
papering over it with a zero.

## Cause 2 · assigned inside a try

```csharp Program.cs
int value;

try
{
    value = int.Parse("12");
}
catch (FormatException)
{
    Console.WriteLine("could not parse");
}

Console.WriteLine(value);
```

```output
Program.cs(12,19): error CS0165: Use of unassigned local variable 'value'
```

`int.Parse("12")` cannot fail, and the analysis does not care.

An exception may be thrown **anywhere** inside the `try`, including part-way through the
assignment's right-hand side. So the `catch` is reachable with `value` still unset, and
everything after the `try` inherits that possibility.

The fix is to assign in the `catch` too, or to declare with a default — and the honest
version is usually `TryParse`:

```csharp Program.cs
if (int.TryParse("12", out var parsed))
{
    Console.WriteLine($"parsed {parsed}");
}
else
{
    Console.WriteLine("could not parse");
}
```

```output
parsed 12
```

`out var` is definitely assigned by the time `TryParse` returns — guaranteed by the rule
that a method must assign every `out` parameter before returning — so there is nothing
left for the analysis to object to.

## What counts as definitely assigned

| Situation | Definitely assigned after |
| --- | --- |
| `int x = 0;` | yes, immediately |
| Assigned in `if` with no `else` | **no** |
| Assigned in both `if` and `else` | yes |
| Assigned in a `try` | **no**, after the try |
| Assigned in every `case` including `default` | yes |
| Assigned in a `while (true)` with no `break` | yes |
| An `out` parameter, after the call returns | yes |
| A field of a class | yes — fields default to zero |

The last row is the distinction that confuses people coming from other languages. A
**field** is zero-initialised by the runtime; a **local** is not, because locals live on
the stack and zeroing every one of them would cost real time for a mistake the compiler
can catch for free.

## The loop case that does work

```csharp Program.cs
int result;

while (true)
{
    result = 42;
    break;
}

Console.WriteLine(result);
```

```output
42
```

`while (true)` is the one condition the compiler **does** evaluate. It knows the body runs
at least once, so `result` is assigned on every path that leaves the loop.

Change `true` to a variable holding `true` and it becomes `CS0165` again — the special
case is for the literal, not for the value.
