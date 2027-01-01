---
title: "C# error CS0103: The name does not exist in the current context"
description: Why the compiler cannot see a name you are sure you declared, the scope rule behind it, and the static local function case that reports a different error entirely.
kind: error
track: csharp
slug: cs0103-name-does-not-exist
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The name is not in scope at the point you used it. Either it is misspelled, or it was declared inside a block that has already closed. A variable declared inside braces does not exist outside them.
related:
  - cs0165-unassigned-local-variable
  - cs0161-not-all-code-paths-return-a-value
  - cs0200-property-cannot-be-assigned
faq:
  - question: Why does the compiler say it does not exist when I can see it?
    answer: Because scope is decided by braces, not by the order of lines. A name declared inside an if or a loop body stops existing when that block closes, even though it is visibly above your line.
  - question: Is this the same as CS0246?
    answer: No. CS0103 is about a name used as a value — a variable or method. CS0246 is about a name used as a type, and usually means a missing using directive.
  - question: Why can a static local function not see my variable?
    answer: Because static is what stops it capturing anything from the enclosing scope. That is reported as CS8421 rather than CS0103, and it is deliberate — the static keeps the function from allocating a closure.
  - question: Does declaring the variable later in the file help?
    answer: No. A local must be declared before it is used, textually. This differs from members of a class, which can be used by a method declared above them.
---

```csharp Program.cs
var total = 10;

Console.WriteLine(totals);
```

```output
Program.cs(3,19): error CS0103: The name 'totals' does not exist in the current context
Program.cs(1,5): warning CS0219: The variable 'total' is assigned but its value is never used
```

Read **both** lines. The error names `totals`, and the warning points at `total` being
unused — together they are telling you it is a typo.

That pairing is the quickest diagnosis there is: a CS0103 beside a CS0219 for a
similar name is almost always one misspelling.

## Cause 1 · a misspelling

```csharp Program.cs
var total = 10;

Console.WriteLine(total);
```

```output
10
```

One character. Nothing else to do.

## Cause 2 · declared inside a block that has closed

This is the one that looks wrong:

```csharp Program.cs
if (DateTime.Now.Year > 2000)
{
    var inside = "only visible in here";
}

Console.WriteLine(inside);
```

```output
Program.cs(6,19): error CS0103: The name 'inside' does not exist in the current context
Program.cs(3,9): warning CS0219: The variable 'inside' is assigned but its value is never used
```

`inside` is declared three lines above where it is used, and it still does not exist.

Scope is decided by **braces**, not by line order. The variable came into existence at
its declaration and ceased to exist at the closing `}`.

The fix is to declare it where it needs to live:

```csharp Program.cs
string message = "not set";

if (DateTime.Now.Year > 2000)
{
    message = "set inside the block";
}

Console.WriteLine(message);
```

```output
set inside the block
```

Note it is now declared with its type rather than `var`, and given a value. `var`
needs an initialiser to infer from, and the variable needs a value for every path —
which is the neighbouring error, `CS0165`.

## Cause 3 · a static local function

```csharp Program.cs
var prefix = ">> ";

Console.WriteLine(Decorate("hello"));

static string Decorate(string text) => prefix + text;
```

```output
Program.cs(5,40): error CS8421: A static local function cannot contain a reference to 'prefix'.
```

A **different error code**, and a more helpful one. `static` on a local function is
precisely an instruction not to capture anything from the enclosing scope.

Two fixes, both shown here:

```csharp Program.cs
var prefix = ">> ";

Console.WriteLine(Decorate(prefix, "hello"));
Console.WriteLine(DecorateNonStatic("also works"));

static string Decorate(string prefix, string text) => prefix + text;

string DecorateNonStatic(string text) => prefix + text;
```

```output
>> hello
>> also works
```

Pass the value as a parameter, or drop `static` so the function may capture it.

:::tip
Prefer the parameter. A `static` local function that takes what it needs cannot
accidentally depend on surrounding state, and it allocates no closure object.
:::

## Where the name can legally come from

| Declared as | Visible |
| --- | --- |
| A local, earlier in the same block | yes |
| A local, inside a nested block that closed | **no** — this error |
| A local, textually below the use | **no** |
| A field or property of the enclosing type | yes, from anywhere in the type |
| A captured local, from a non-static local function | yes |
| A captured local, from a `static` local function | no — `CS8421` |

The third row is worth dwelling on. Locals must be declared **above** their first use,
while a method may freely call another method declared below it. Classes are order-free;
statements are not.

## The one that looks the same and is not

```csharp Program.cs
Console.WriteLine(new StringBuilder("hello").ToString());
```

```output
Program.cs(1,23): error CS0246: The type or namespace name 'StringBuilder' could not be found (are you missing a using directive or an assembly reference?)
```

Same shape of problem, different code. `CS0246` means the name was used as a **type**,
and the fix is almost always a `using` directive — here, `using System.Text;`.

Use the error code to tell them apart: `CS0103` is a value, `CS0246` is a type.
