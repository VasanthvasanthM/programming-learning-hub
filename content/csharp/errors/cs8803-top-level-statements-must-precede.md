---
title: "C# error CS8803: Top-level statements must come first"
description: Why a class in the middle of your file breaks the build, where declarations have to go, and the related error a file-scoped namespace produces.
kind: error
track: csharp
slug: cs8803-top-level-statements-must-precede
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: Every statement must come before every type declaration in a file using top-level statements. Move your classes, records and enums to the bottom of the file and the statements above them.
related:
  - cs0128-variable-already-defined
  - cs0103-name-does-not-exist
faq:
  - question: Why does the order matter at all?
    answer: Because the compiler collects the statements into a generated Main method. A type declaration ends that collection, so anything after it has no method to belong to.
  - question: Can I have more than one file with top-level statements?
    answer: No, exactly one per project. A second one is a different error, because the compiler would not know which to turn into the entry point.
  - question: Where do local functions go?
    answer: Anywhere among the statements, including after the code that calls them. They are part of the generated method rather than type declarations, so the rule does not apply to them.
  - question: Why can I not use a file-scoped namespace here?
    answer: Because top-level statements must live in the global namespace. Declaring one puts your statements inside a namespace, which reports CS0116 and a parser cascade rather than CS8803.
---

```csharp Program.cs
Console.WriteLine("first");

class Helper { }

Console.WriteLine("second");
```

```output
Program.cs(5,1): error CS8803: Top-level statements must precede namespace and type declarations.
```

The error points at the **statement**, not at the class. Line 5 is the one in the wrong
place.

## The fix

```csharp Program.cs
Console.WriteLine("first");
Console.WriteLine("second");

Console.WriteLine(Helper.Greet());

class Helper
{
    public static string Greet() => "from the class";
}
```

```output
first
second
from the class
```

Statements first, declarations after. The class may be used by statements above it —
order of **use** does not matter, only order of **declaration**.

:::tip
Keep one blank line and all your types at the bottom of the file. Every example on this
track is written that way, and it is why `record Expense(...)` always appears last.
:::

## Local functions are exempt

```csharp Program.cs
Console.WriteLine(Describe(3));

static string Describe(int n) => $"n is {n}";

Console.WriteLine(Describe(4));

record Thing(string Name);
```

```output
n is 3
n is 4
```

A `static` local function sits **among** the statements, including between them, and
statements may follow it.

That is because it is not a type declaration. It becomes part of the same generated
method, so it never ends the statement section. Only `class`, `record`, `struct`,
`interface`, `enum`, `delegate` and `namespace` do.

## What ends the statement section

| Declaration | Ends it |
| --- | --- |
| `class`, `record`, `struct` | yes |
| `interface`, `enum`, `delegate` | yes |
| `namespace` | yes |
| A local function | **no** |
| A local variable | no |
| A top-level `using` directive | no — but it must be at the very top |

## The namespace case is a different error

```csharp Program.cs
namespace Shapes;

Console.WriteLine("does this compile?");

class Circle { }
```

```output
Program.cs(3,9): error CS0116: A namespace cannot directly contain members such as fields, methods or statements
Program.cs(3,19): error CS1026: ) expected
Program.cs(3,19): error CS1022: Type or namespace definition, or end-of-file expected
```

Three errors, and none of them mentions top-level statements.

The rule being broken is that **top-level statements live in the global namespace**. Once
a file-scoped namespace is declared, the statement is directly inside a namespace, which
is a different rule and produces a parser cascade rather than one clear message.

If you need a namespace in the file with your statements, use the block form and put the
statements outside it:

```csharp Program.cs
Console.WriteLine(new Shapes.Circle(2).Area().ToString("F2"));

namespace Shapes
{
    class Circle
    {
        public Circle(double radius) => Radius = radius;

        public double Radius { get; }

        public double Area() => Math.PI * Radius * Radius;
    }
}
```

```output
12.57
```
