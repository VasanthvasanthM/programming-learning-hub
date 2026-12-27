---
title: Namespaces and using in C#
description: How namespaces group types, what a using directive actually does, the ones the SDK writes for you, and the alias that resolves a name clash.
kind: lesson
track: csharp
block: G · Real code
order: 41
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A namespace is a prefix on a type's full name, and a using directive lets you write the short name instead. Modern projects add a set of global usings automatically, which is why Console and List need no using line.
faq:
  - question: Does a using directive make my program bigger?
    answer: No. It is purely a compile-time instruction about names. Unused usings cost nothing at runtime, and the compiler does not reference an assembly just because you imported a namespace from it.
  - question: Why does Console work with no using System line?
    answer: Because the SDK generates a file of global using directives for new projects, and System is in it. Turn implicit usings off and you must write it yourself again.
  - question: What is the difference between using at the top and a using statement?
    answer: They are unrelated despite the keyword. At the top of a file it imports names; in front of a variable or a block it disposes something at the end of the scope, as in lesson 32.
  - question: Should a namespace match the folder structure?
    answer: It is the strong convention and tooling assumes it. Nothing enforces it, but a namespace that disagrees with its folder will surprise every reader and some analysers.
---

A namespace is a prefix on a type's full name. `Console` is really
`System.Console`, and a `using` directive is what lets you write the short version.

:::syntax
```csharp
using System.Text;                   // import a namespace
using static System.Math;            // import a type's static members
using Grid = System.Collections.Generic.Dictionary<string, int>;   // an alias

namespace MyApp.Shapes { }           // declare one (block form)
namespace MyApp.Shapes;              // declare one (file-scoped, preferred)
```
:::

## Declaring and importing

```csharp Program.cs
using Shapes;

Console.WriteLine($"{new Circle(2).Area():F2}");
Console.WriteLine($"{new Shapes.Circle(1).Area():F2}");
Console.WriteLine($"{new Shapes.Flat.Square(3).Area()}");

namespace Shapes
{
    class Circle
    {
        public Circle(double radius) => Radius = radius;

        public double Radius { get; }

        public double Area() => Math.PI * Radius * Radius;
    }

    namespace Flat
    {
        class Square
        {
            public Square(double side) => Side = side;

            public double Side { get; }

            public double Area() => Side * Side;
        }
    }
}
```

```output
12.57
3.14
9
```

Three ways to name the same kind of thing. `using Shapes;` lets line 3 say `Circle`;
line 4 spells the full name instead; line 5 reaches into a nested namespace, whose full
name is `Shapes.Flat`.

Nesting is just a dot in the name. `using Shapes;` does **not** import `Shapes.Flat` —
each namespace is imported separately.

## The usings you never wrote

```csharp Program.cs
var numbers = new List<int> { 3, 1, 2 };

Console.WriteLine(string.Join(",", numbers.OrderBy(n => n)));
Console.WriteLine(Path.GetExtension("notes.txt"));
Console.WriteLine(numbers.Sum());
```

```output
1,2,3
.txt
6
```

Not one `using` line, and four namespaces are in play: `System` for `Console`,
`System.Collections.Generic` for `List`, `System.Linq` for `OrderBy` and `Sum`, and
`System.IO` for `Path`.

That is **implicit usings**. A console project generates a hidden file containing:

```csharp
global using global::System;
global using global::System.Collections.Generic;
global using global::System.IO;
global using global::System.Linq;
global using global::System.Net.Http;
global using global::System.Threading;
global using global::System.Threading.Tasks;
```

`global using` applies to **every** file in the project. That is why no page in this
track has needed a `using` line so far.

## And the one that is not

```csharp Program.cs
Console.WriteLine(new System.Text.StringBuilder("needs a qualifier").ToString());
Console.WriteLine(new StringBuilder("does not").ToString());
```

```output
Program.cs(2,23): error CS0246: The type or namespace name 'StringBuilder' could not be found (are you missing a using directive or an assembly reference?)
```

`System.Text` is not in the implicit list, so the short name does not resolve. Line 1
would have been fine on its own.

:::tip
`CS0246` asks the right question in its own text — "are you missing a using directive".
Nine times out of ten the answer is yes, and your editor will offer to add it.
:::

## When two namespaces agree on a name

```csharp Program.cs
using Audio;
using Logging;

var logger = new Logger();
Console.WriteLine(logger.Describe());

namespace Audio
{
    class Logger { public string Describe() => "audio logger"; }
}

namespace Logging
{
    class Logger { public string Describe() => "logging logger"; }
}
```

```output
Program.cs(4,18): error CS0104: 'Logger' is an ambiguous reference between 'Audio.Logger' and 'Logging.Logger'
```

Two imported namespaces, one name each, and the compiler will not guess.

Note what it did **not** do: it did not pick the first import, or the last. An ambiguous
name is an error, every time.

## Two ways out

```csharp Program.cs
using Audio;
using Logging;
using RealLogger = Logging.Logger;

Console.WriteLine(new RealLogger().Describe());
Console.WriteLine(new Audio.Logger().Describe());

namespace Audio
{
    class Logger { public string Describe() => "audio logger"; }
}

namespace Logging
{
    class Logger { public string Describe() => "logging logger"; }
}
```

```output
logging logger
audio logger
```

An **alias** names one of them for the rest of the file. Qualifying with
`Audio.Logger` reaches the other.

Aliases are also how you shorten a long generic: `using Grid =
System.Collections.Generic.Dictionary<string, int>;` and then `new Grid()`.

## using static

```csharp Program.cs
using static System.Math;
using Grid = System.Collections.Generic.Dictionary<string, int>;

Console.WriteLine(Sqrt(16));
Console.WriteLine(Max(3, 7));
Console.WriteLine(PI.ToString("F4"));

var grid = new Grid { ["pens"] = 2 };
Console.WriteLine(grid["pens"]);
```

```output
4
7
3.1416
2
```

`using static` imports a type's **static members**, so `Math.Sqrt` becomes `Sqrt`.

Use it sparingly. `Sqrt(16)` reads well; a file with six `using static` lines has
function calls whose origin you cannot see.

## File-scoped namespaces

Real project files use the one-line form, and it has a quirk worth knowing:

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

Three errors from one mistake, and none of them says what is actually wrong.

The rule: **top-level statements must live in the global namespace**. Once
`namespace Shapes;` is declared, `Console.WriteLine(...)` is a statement sitting
directly inside a namespace, which is not allowed.

So this track's examples use the block form, because they all use top-level statements.
A normal project file has no top-level statements and should use:

```csharp
namespace MyApp.Shapes;

class Circle { }
```

One line, no indentation for the whole file. It arrived in C# 10 and is the default in
new project templates.

## Why it works

A namespace is **not** a container. It is part of the type's name, and nothing more.
`Shapes.Circle` is a single identifier with a dot in it as far as the runtime is
concerned, and the two halves of a namespace split across files are the same namespace.

That explains several things at once. A `using` directive generates no code, because
there is nothing to generate — it tells the compiler which prefixes to try when it meets
a bare name. An unused one costs nothing. And importing a namespace does not reference
an assembly: the reference comes from the project, which is why `CS0246` mentions both
possibilities.

Name resolution tries each candidate prefix and collects **every** match. One match
wins, none is `CS0246`, and more than one is `CS0104` — the compiler refuses rather than
applying a tie-break rule, because a tie-break would mean adding a `using` line could
silently change which type an existing line refers to.

Go takes the opposite approach on nearly every point. A Go import is of a **package**,
which is a real compilation unit, so an unused import is an error rather than noise. The
package name is the only prefix, there is no nesting, and the file's own package is
declared once at the top — Go's `package shapes` and C#'s file-scoped `namespace
Shapes;` look alike precisely because C# adopted the idea late.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a parent import to cover a nested namespace | `CS0246` on the nested type | Import it separately |
| Two imports defining the same name | `CS0104`, ambiguous | An alias, or qualify it |
| `namespace X;` with top-level statements | `CS0116` and two more | Block form, or move the code |
| Reaching for `StringBuilder` with no using | `CS0246` | `using System.Text;` |
| A namespace that disagrees with its folder | Tooling and readers both get it wrong | Match the folder |

## Practice

```csharp Program.cs
using Outer;

Console.WriteLine(new Thing().Name);
Console.WriteLine(new Inner.Nested().Name);

namespace Outer
{
    class Thing { public string Name => "outer thing"; }

    namespace Inner
    {
        class Nested { public string Name => "nested thing"; }
    }
}
```

<details><summary>Why does this not compile, and what are the two fixes?</summary>

```
Program.cs(4,23): error CS0246: The type or namespace name 'Inner' could not be found (are you missing a using directive or an assembly reference?)
```

`using Outer;` imports the **types** directly inside `Outer`, which is why `Thing` works.
It does not make the nested namespace reachable by the relative name `Inner`.

Two fixes, and both print `outer thing` then `nested thing`:

- Qualify it fully — `new Outer.Inner.Nested()`.
- Import it as well — add `using Outer.Inner;` and then `new Nested()` works bare.

A nested namespace is a separate namespace that happens to have a dot in its name.
Importing the parent does nothing for it.

</details>

```csharp Program.cs
using static System.Console;

WriteLine("no Console prefix");
Write("and ");
WriteLine("no newline on that one");
```

<details><summary>What does using static System.Console do here?</summary>

```
no Console prefix
and no newline on that one
```

It imports `Console`'s static members, so `WriteLine` and `Write` can be called with no
type name in front.

It works, and it is a good example of when **not** to do this. A reader now has to find
the `using` line to learn where `WriteLine` comes from, and `Write` is a common enough
word to collide with something of your own.

</details>

:::keypoints
- A namespace is a prefix on a type's name, not a container.
- `using` affects name resolution only — it generates no code.
- Implicit `global using` directives are why `Console` and `List` need no import.
- An ambiguous name is `CS0104`; fix it with an alias or a qualifier.
- `namespace X;` cannot coexist with top-level statements.
:::
