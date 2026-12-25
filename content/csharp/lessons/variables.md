---
title: Variables in C#
description: Declaring with a type or with var, what a default value is, why const differs from readonly, and when var hurts readability rather than helping.
kind: lesson
track: csharp
block: A · Getting started
order: 3
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Write the type then the name, or use var and let the compiler work it out. Either way the type is fixed for good. Use const for a compile-time constant and readonly for a value fixed once at construction.
faq:
  - question: Is var the same as dynamic typing?
    answer: No. var is inference, not dynamism — the compiler decides the type at compile time and enforces it. dynamic is the one that defers to runtime, and it is rare and best avoided.
  - question: When should I avoid var?
    answer: When the right-hand side does not make the type obvious. var result = Process(x) tells a reader nothing; int count = Process(x) does. Use var where the type is on the line already.
  - question: const or readonly?
    answer: const is baked into the call site at compile time and must be a literal. readonly is set once at construction and can be any expression, which is what you want for anything non-trivial.
  - question: Do I have to initialise a local variable?
    answer: Yes before you READ it. Unlike a field, a local has no default — using one before assignment is the compile error CS0165, which is a genuine help.
---

C# has two ways to declare a variable, and they produce exactly the same thing.

:::syntax
```csharp
int count = 42;          // explicit type
var count = 42;          // inferred — still int, still fixed
const double Pi = 3.14;  // compile-time constant
int count;               // declared, not yet assigned
```
:::

## Both forms, one result

```csharp Program.cs
int explicitly = 42;
var inferred = 42;

string name = "Ada";
var alsoName = "Ada";

Console.WriteLine($"{explicitly} {inferred} {name} {alsoName}");
Console.WriteLine($"{inferred.GetType().Name} {alsoName.GetType().Name}");
```

```output
42 42 Ada Ada
Int32 String
```

`var` is **inference, not dynamic typing**. `inferred` is an `Int32` and always will
be — assigning `"forty"` to it later is a compile error, not a surprise at runtime.

## Fields get defaults, locals do not

```csharp Program.cs
Console.WriteLine($"[{default(int)}] [{default(bool)}] [{default(double)}]");
Console.WriteLine($"[{default(string) ?? "null"}]");

int assigned = 0;
Console.WriteLine(assigned);
```

```output
[0] [False] [0]
[null]
0
```

Every type has a **default value** — `0` for numbers, `false` for `bool`, `null` for
any reference type.

But a **local variable does not get it automatically**:

```csharp Program.cs
int count;
Console.WriteLine(count);
```

```output
Program.cs(2,19): error CS0165: Use of unassigned local variable 'count'
```

The compiler tracks whether every path has assigned the variable before it is read.
A **field** on a class gets its default; a **local** must be assigned first.

That asymmetry is deliberate: a field may legitimately be set later by a method, while
reading an unassigned local is nearly always a bug.

## const and readonly

```csharp Program.cs
const int MaxRetries = 3;
const string AppName = "demo";

Console.WriteLine($"{AppName} retries {MaxRetries}");
Console.WriteLine($"{MaxRetries * 2}");
```

```output
demo retries 3
6
```

A `const` must be a value the compiler can compute, and it is **baked into every call
site** rather than read from memory.

That has a consequence worth knowing: if a `const` lives in a library and you change
it, every program that used it keeps the old value until it is recompiled. For
anything that might change, `static readonly` is safer — it is read at runtime.

| | `const` | `readonly` |
| --- | --- | --- |
| Set | compile time | at construction |
| Must be a literal | yes | no |
| Can be `DateTime.Now` | no | yes |
| Baked into callers | **yes** | no |
| Allowed on a local | yes | no |

## Several at once

```csharp Program.cs
int x = 1, y = 2, z = 3;
var (a, b) = (10, 20);

Console.WriteLine($"{x} {y} {z} {a} {b}");

(x, y) = (y, x);
Console.WriteLine($"swapped: {x} {y}");
```

```output
1 2 3 10 20
swapped: 2 1
```

The last two lines are **tuple deconstruction**, and `(x, y) = (y, x)` is the tidiest
swap in the language — no temporary variable.

## Why it works

C# is statically typed with inference. The type is decided once, at the declaration,
and enforced everywhere afterwards — so `var` saves typing and changes nothing about
what the variable is.

Where `var` genuinely helps is a type you would otherwise write twice:

```csharp
Dictionary<string, List<int>> groups = new Dictionary<string, List<int>>();
var groups = new Dictionary<string, List<int>>();
```

Both declare the same thing; the second says it once. Modern C# also allows
`Dictionary<string, List<int>> groups = new();`, which keeps the type on the left.

Where `var` hurts is when the type is **not on the line**:

```csharp
var result = Calculate(input);     // what is result?
decimal result = Calculate(input); // now the reader knows
```

The usual team convention is: `var` when the right-hand side names the type, an
explicit type when it does not.

The definite-assignment rule behind `CS0165` is worth appreciating rather than
working around. The compiler proves that every path assigns the variable before it is
read, which eliminates an entire class of bug that C leaves to you. When it complains
and you are sure the value is always set, it usually means a branch you forgot.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Reading a local before assigning it | `CS0165: Use of unassigned local variable` | Assign it, or give it a default |
| `var` with no initialiser | `CS0818: Implicitly-typed variables must be initialized` | Write the type, or assign |
| Expecting `var` to be dynamic | It is inference; the type is fixed | Use the explicit type if you want clarity |
| `const` for something that might change | Callers keep the old value until recompiled | `static readonly` |
| `var` everywhere | A reader cannot tell what anything is | `var` only where the type is visible |

## Practice

```csharp Program.cs
var x = 5;
x = 10;
Console.WriteLine(x);
```

<details><summary>Does reassigning a var variable work?</summary>

Yes, it prints `10`. `var` affects only how the type is *determined*, not whether the
variable can change. Assigning `"ten"` instead would be a compile error, because `x`
is an `int`.

To prevent reassignment you want a different keyword, not a different declaration
style.

</details>

```csharp Program.cs
int total;

if (DateTime.Now.Year > 2000)
{
    total = 1;
}

Console.WriteLine(total);
```

<details><summary>Why does this not compile?</summary>

`CS0165: Use of unassigned local variable 'total'`.

The condition is obviously true to a human, and the compiler does not evaluate it —
it sees an `if` with no `else`, so there is a path where `total` is never assigned.

Add an `else`, or initialise `total` at the declaration. This is the same
shape-not-logic analysis that produces Go's `missing return`.

</details>

:::keypoints
- `var` is inference; the type is fixed at compile time either way.
- Every type has a default, but a **local** must be assigned before it is read.
- `const` is baked into callers; `static readonly` is read at runtime.
- `(x, y) = (y, x)` swaps without a temporary.
- Use `var` only where the right-hand side already names the type.
:::
