---
title: "C# error CS0246: The type or namespace name could not be found"
description: The missing using directive, how to tell it apart from a missing package, and why the error names both possibilities in its own text.
kind: error
track: csharp
slug: cs0246-type-or-namespace-not-found
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The compiler met a name used as a type and could not resolve it. Nine times out of ten a using directive is missing. The rest of the time the assembly or NuGet package providing it is not referenced.
related:
  - cs0103-name-does-not-exist
  - cs1061-no-definition-for
faq:
  - question: How do I know whether I need a using or a package?
    answer: Search the type name in the documentation and read which namespace and assembly it lives in. If the assembly ships with .NET you need only the using; if it is a package you need dotnet add package first.
  - question: Why does Console work without a using and StringBuilder not?
    answer: Because implicit usings cover System and six other namespaces, and System.Text is not among them. Both types ship in the same runtime — only the import differs.
  - question: Is this the same as CS0103?
    answer: No, and the distinction is useful. CS0246 is a name used as a type; CS0103 is a name used as a value. A misspelled variable gives CS0103, a misspelled class name gives CS0246.
  - question: Why does my own class in the same project not resolve?
    answer: Usually a namespace mismatch — the class is in a namespace you have not imported. It can also be a top-level type you forgot to make public when referencing it from another project, which reports differently.
---

```csharp Program.cs
var builder = new StringBuilder();
builder.Append("hello");

Console.WriteLine(builder.ToString());
```

```output
Program.cs(1,19): error CS0246: The type or namespace name 'StringBuilder' could not be found (are you missing a using directive or an assembly reference?)
```

The error text asks the right question. It is one of those two things, and it tells you
both.

## Cause 1 · a missing using directive

```csharp Program.cs
using System.Text;

var builder = new StringBuilder();
builder.Append("hello");

Console.WriteLine(builder.ToString());
```

```output
hello
```

`StringBuilder` lives in `System.Text`, which is **not** in the implicit using set. One
line fixes it, and your editor will offer to add it.

The seven namespaces you get for free in a console project are `System`,
`System.Collections.Generic`, `System.IO`, `System.Linq`, `System.Net.Http`,
`System.Threading` and `System.Threading.Tasks`. Anything else needs importing.

:::tip
`StringBuilder` and `Console` ship in the same runtime. The difference is purely which
namespaces the project imports by default — nothing is missing from your machine.
:::

## Cause 2 · a type that needs a package

```csharp Program.cs
using System.Text.Json;

var json = JsonSerializer.Serialize(new { Name = "Ada" });

Console.WriteLine(json);
```

```output
{"Name":"Ada"}
```

This one works, and it is the case worth knowing: `System.Text.Json` **ships with .NET**,
so it needs only the import.

Had the type been `Newtonsoft.Json.JsonConvert`, no `using` would have helped — you would
need `dotnet add package Newtonsoft.Json` first, because the assembly is not there to
reference.

That is the practical test. A `using` fixes a namespace that exists; a package install
makes it exist.

## Cause 3 · your own type in another namespace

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

Writing `new Circle(2)` without either `using Shapes;` or the qualifier is `CS0246`, even
though the class is in the same file. The namespace is part of the name.

## Which error you get

| What you wrote | Error |
| --- | --- |
| A misspelled variable name | `CS0103` |
| A misspelled or unimported **type** name | `CS0246` — this one |
| A real type, wrong member | `CS1061` |
| A type in a nested namespace, parent imported | `CS0246` — import it separately |
| A package type with no package installed | `CS0246`, and a `using` will not help |

## The attribute special case

```csharp Program.cs
[Obsolete("use NewThing instead")]
static void OldThing() => Console.WriteLine("called anyway");

OldThing();
```

```output
Program.cs(4,1): warning CS0618: 'OldThing()' is obsolete: 'use NewThing instead'
called anyway
```

Attributes resolve by name **with or without** the `Attribute` suffix, so
`[Obsolete]` finds `ObsoleteAttribute`. If you see `CS0246` on an attribute, try the full
name — some are easy to half-remember.
