---
title: "C# error CS0128: A local variable is already defined"
description: Redeclaring a name in the same block, the shadowing error that looks identical but is CS0136, and why local functions cannot be overloaded.
kind: error
track: csharp
slug: cs0128-variable-already-defined
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The name is declared twice in the same block. Drop the second var to assign instead of declare. A nested block reusing an outer name is a different error, CS0136, and it is rejected too.
related:
  - cs0103-name-does-not-exist
  - cs0165-unassigned-local-variable
  - cs8803-top-level-statements-must-precede
faq:
  - question: Why can a nested block not reuse an outer name?
    answer: Because C# forbids shadowing a local. It is CS0136 rather than CS0128, and the reason is readability — two different variables with one name in overlapping scopes is a reliable source of bugs.
  - question: Can I overload a local function?
    answer: No. Two local functions with the same name are CS0128 regardless of their parameters. Overloading works for methods on a type, not for local functions.
  - question: Why does the error point at the second declaration?
    answer: Because the first one is legal. The compiler accepts the declaration it meets first and reports the one that conflicts with it.
  - question: Does this apply across if and else branches?
    answer: No. Those are separate blocks that do not overlap, so each may declare the same name. The restriction is about one name being visible twice at the same point.
---

```csharp Program.cs
var name = "Ada";
var name = "Grace";

Console.WriteLine(name);
```

```output
Program.cs(2,5): error CS0128: A local variable or function named 'name' is already defined in this scope
Program.cs(2,5): warning CS0219: The variable 'name' is assigned but its value is never used
```

The second `var` is the problem. `var` **declares**; assignment does not need it.

## Cause 1 · declaring where you meant to assign

```csharp Program.cs
var name = "Ada";
name = "Grace";

Console.WriteLine(name);
```

```output
Grace
```

One word removed. This is the commonest form, and it usually appears when a line is
copied.

## Cause 2 · shadowing an outer name

A different code for a problem that reads the same:

```csharp Program.cs
var total = 1;

if (DateTime.Now.Year > 2000)
{
    var total = 2;
    Console.WriteLine(total);
}
```

```output
Program.cs(5,9): error CS0136: A local or parameter named 'total' cannot be declared in this scope because that name is used in an enclosing local scope to define a local or parameter
Program.cs(1,5): warning CS0219: The variable 'total' is assigned but its value is never used
```

`CS0136`, not `CS0128`. The inner `total` is in a different block, and C# still refuses.

Many languages allow this and call it shadowing. C# does not allow it for locals, because
two variables with one name in overlapping scopes is a dependable way to write a bug that
reads correctly.

Rename one of them:

```csharp Program.cs
var total = 1;

if (DateTime.Now.Year > 2000)
{
    var adjusted = total + 1;
    Console.WriteLine(adjusted);
}

Console.WriteLine(total);
```

```output
2
1
```

## Cause 3 · two local functions with one name

```csharp Program.cs
Console.WriteLine(Describe(1));

static string Describe(int n) => $"int {n}";
static string Describe(string s) => $"string {s}";
```

```output
Program.cs(4,15): error CS0128: A local variable or function named 'Describe' is already defined in this scope
Program.cs(4,15): warning CS8321: The local function 'Describe' is declared but never used
```

Different parameter types, and it is still an error. **Local functions cannot be
overloaded.**

Methods on a type can. Local functions share the namespace of local variables, where a
name means exactly one thing.

Two ways round it — distinct names, or real methods on a type:

```csharp Program.cs
Console.WriteLine(DescribeInt(1));
Console.WriteLine(DescribeText("Ada"));
Console.WriteLine(Describer.Describe(2));
Console.WriteLine(Describer.Describe("Grace"));

static string DescribeInt(int n) => $"int {n}";
static string DescribeText(string s) => $"string {s}";

static class Describer
{
    public static string Describe(int n) => $"method int {n}";
    public static string Describe(string s) => $"method string {s}";
}
```

```output
int 1
string Ada
method int 2
method string Grace
```

## Where a name may be reused

| Situation | Allowed |
| --- | --- |
| Twice in the same block | **no** — `CS0128` |
| Inner block, name from an enclosing block | **no** — `CS0136` |
| Separate `if` and `else` blocks | yes |
| Two sibling loop bodies | yes |
| A local shadowing a **field** of the type | yes — `this.x` reaches the field |
| Two local functions, different parameters | **no** — `CS0128` |
| Two methods on a type, different parameters | yes — overloading |

The field row is the exception worth remembering. A local may hide a field, which is why
constructors are full of `this.name = name;`.

## Sibling blocks are fine

```csharp Program.cs
foreach (var i in new[] { 1, 2 })
{
    var doubled = i * 2;
    Console.Write($"{doubled} ");
}

Console.WriteLine();

foreach (var i in new[] { 3, 4 })
{
    var doubled = i * 2;
    Console.Write($"{doubled} ");
}

Console.WriteLine();
```

```output
2 4 
6 8 
```

Both loops declare `i` and `doubled`, and neither is an error. The blocks do not overlap,
so at no point are two variables of the same name visible together.
