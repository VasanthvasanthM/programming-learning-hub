---
title: C# operators
description: Arithmetic, comparison and logical operators, plus the four null operators that make up much of what modern C# looks like.
kind: lesson
track: csharp
block: A · Getting started
order: 6
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: C# has the usual arithmetic, comparison and logical operators, a ternary conditional, and four operators dedicated to null — ?? for a fallback, ?. for a safe call, ??= to assign only if null, and ! to assert not-null.
faq:
  - question: What is the difference between ?? and ?.
    answer: ?? supplies a value when the left side is null. ?. stops a member access when the left side is null and yields null instead of throwing. They are usually used together.
  - question: Is the null-forgiving operator safe?
    answer: The ! operator silences the compiler and changes nothing at runtime, so if you are wrong you get a NullReferenceException. Use it only when you can prove the value is not null and the compiler cannot.
  - question: Does && evaluate both sides?
    answer: No, it short-circuits — if the left settles the answer, the right is never evaluated. & and | are the non-short-circuiting versions, and are rarely what you want.
  - question: Does C# have a power operator?
    answer: No. Use Math.Pow, which takes and returns double. For small whole-number powers, multiplying is clearer and faster.
---

Most of these will look familiar. The null operators are the part that makes modern
C# look like C#.

## Arithmetic

```csharp Program.cs
int a = 17, b = 5;

Console.WriteLine($"{a + b} {a - b} {a * b} {a / b} {a % b}");
Console.WriteLine($"{a / (double)b}");
Console.WriteLine($"{Math.Pow(2, 10)} {Math.Sqrt(144)} {Math.Abs(-3)}");

int counter = 0;
counter++;
counter += 5;
Console.WriteLine(counter);
```

```output
22 12 85 3 2
3.4
1024 12 3
6
```

`a / b` is `3` because both are integers — lesson 4 covers that. There is no `**`
operator; `Math.Pow` returns a `double`.

Unlike Go, `++` **is** an expression in C#, so `int x = counter++;` compiles. It is
still better style to put it on its own line.

## Comparison and logic

```csharp Program.cs
int a = 17, b = 5;

Console.WriteLine($"{a > b} {a == b} {a != b} {a >= 17}");
Console.WriteLine($"{true && false} {true || false} {!true}");

string? name = null;
bool safe = name != null && name.Length > 0;
Console.WriteLine($"short-circuit kept it safe: {safe}");
```

```output
True False True True
False True False
short-circuit kept it safe: False
```

`&&` and `||` **short-circuit**: if the left side settles the answer, the right is
never evaluated. That is what makes `name != null && name.Length > 0` safe — the
second test never runs when `name` is null.

`&` and `|` are the non-short-circuiting versions. They exist, and you almost never
want them on booleans.

## The ternary conditional

```csharp Program.cs
int score = 75;

string grade = score >= 80 ? "A" : score >= 70 ? "B" : "C";
Console.WriteLine(grade);

Console.WriteLine(score > 50 ? "pass" : "fail");
```

```output
B
pass
```

C# has a ternary, unlike Go. Chaining it as in the first line is legal and gets hard
to read quickly — two levels is usually the limit before a `switch` expression reads
better.

## The four null operators

This is the section worth memorising.

```csharp Program.cs
string? maybe = null;
string? present = "value";

Console.WriteLine(maybe ?? "fallback");
Console.WriteLine(present ?? "fallback");

Console.WriteLine(maybe?.Length.ToString() ?? "no length");
Console.WriteLine(present?.Length.ToString() ?? "no length");

string? assigned = null;
assigned ??= "set because it was null";
assigned ??= "ignored because it is not";
Console.WriteLine(assigned);
```

```output
fallback
value
no length
5
set because it was null
```

| Operator | Name | Does |
| --- | --- | --- |
| `??` | null-coalescing | use the right side if the left is null |
| `?.` | null-conditional | stop and yield null instead of throwing |
| `??=` | null-coalescing assignment | assign only if currently null |
| `!` | null-forgiving | tell the compiler "trust me", change nothing |

`?.` is the one that changes how code looks. `a?.b?.c` yields `null` if anything
along the chain is null, instead of throwing — so a deep access becomes one
expression rather than three nested `if` statements.

:::warning
The null-forgiving `!` silences the **compiler** and does nothing at runtime. If you
are wrong, you get a `NullReferenceException` at exactly the line you promised was
safe. Use it only when you can prove what the compiler cannot.
:::

## Bitwise

```csharp Program.cs
Console.WriteLine($"{6 & 3} {6 | 3} {6 ^ 3} {6 << 1} {6 >> 1} {~6}");

var mine = Access.Read | Access.Write;
Console.WriteLine(mine);
Console.WriteLine(mine.HasFlag(Access.Write));
Console.WriteLine(mine & ~Access.Write);

[Flags]
enum Access { None = 0, Read = 1, Write = 2, Execute = 4 }
```

```output
2 7 5 12 3 -7
Read, Write
True
Read
```

`~` is bitwise NOT in C#, where Go uses `^` in that position — one of the few places
the two languages disagree on a symbol.

The `[Flags]` enum is the common real use: combine with `|`, test with `HasFlag`,
clear with `& ~`.

:::warning
Note where the `enum` sits — **after** the statements. In a file using top-level
statements, every type declaration must come last, or you get
`CS8803: Top-level statements must precede namespace and type declarations`.
:::

## Why it works

The null operators exist because C#'s type system did not originally distinguish a
reference that can be null from one that cannot. Every reference could be null, and
`NullReferenceException` became the most common crash in .NET — its inventor called
null his "billion-dollar mistake".

Nullable reference types, enabled by default in new projects, are the fix. The
compiler now tracks which references it believes can be null and warns when you
dereference one unchecked. The four operators are how you respond:

- `??` — supply a value.
- `?.` — skip the access.
- `??=` — fill it in once.
- `!` — overrule the compiler, on your own head.

Worth knowing: these are **compile-time** features. The warnings do not exist at
runtime, and nothing stops a library compiled without them handing you a null anyway.
They catch mistakes in your own code; they are not a guarantee.

On precedence, C# has far more levels than Go, and the one that actually catches
people is that `??` binds **loosely** — looser than `+`. So
`a ?? b + c` is `a ?? (b + c)`. When mixing `??` with arithmetic, bracket it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using `!` to silence a warning you have not checked | `NullReferenceException` at that line | Check the value instead |
| `&` where you meant `&&` | Both sides evaluated; the null check does not protect | `&&` |
| Expecting `~` to be XOR | In C# `~` is NOT and `^` is XOR | `^` for XOR |
| Chaining three ternaries | Technically fine, unreadable | A `switch` expression |
| Mixing `??` with arithmetic unbracketed | `??` binds looser than `+` | Add brackets |

## Practice

```csharp Program.cs
string? input = null;
int length = input?.Length ?? -1;
Console.WriteLine(length);
```

<details><summary>What is printed, and which operator did what?</summary>

`-1`.

`input?.Length` would be an `int`, but because `input` is null the `?.` stops and
yields `null` — making the expression an `int?`. The `??` then supplies `-1`.

Without the `?.` this would throw. Without the `??` it would not compile, because an
`int?` cannot be assigned to an `int`.

</details>

```csharp Program.cs
int a = 5;
int b = 0;

if (b != 0 && a / b > 1)
{
    Console.WriteLine("ratio is big");
}
else
{
    Console.WriteLine("guarded");
}
```

<details><summary>Why does this not divide by zero?</summary>

It prints `guarded`. `&&` short-circuits: `b != 0` is false, so `a / b` is never
evaluated.

Change the `&&` to `&` and it crashes with a `DivideByZeroException`, because `&`
evaluates both sides. That is the entire practical difference between them.

</details>

:::keypoints
- Integer division truncates; there is no power operator.
- `&&` and `||` short-circuit, which is what makes guard conditions safe.
- `??`, `?.`, `??=` and `!` are the four null operators, and the first three are
  everywhere in modern C#.
- `!` silences the compiler and changes nothing at runtime.
- `~` is NOT and `^` is XOR — the opposite of Go's spelling.
:::
