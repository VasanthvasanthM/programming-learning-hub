---
title: Comments and style in C#
description: Line and XML doc comments, the naming conventions the whole ecosystem follows, and why dotnet format and an .editorconfig settle the rest.
kind: lesson
track: csharp
block: A · Getting started
order: 7
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Use double slashes for comments and triple slashes for documentation the tooling reads. C# names types and methods in PascalCase, locals and parameters in camelCase, and interfaces with a leading I — conventions the whole ecosystem follows.
faq:
  - question: What do triple-slash comments do?
    answer: They are XML documentation. Your editor shows them on hover, and the compiler can emit them as an XML file for documentation generators. On a public API they are what callers read.
  - question: Is there a gofmt equivalent?
    answer: dotnet format, which applies the rules in your .editorconfig. It is configurable, unlike gofmt, so a team has to agree once and write it down.
  - question: Why do interfaces start with I?
    answer: Convention from the .NET framework's earliest days, and now universal — IDisposable, IEnumerable, IComparable. It is the one Hungarian-style prefix that survived.
  - question: Should private fields have an underscore?
    answer: The .NET runtime's own convention is _camelCase for private fields, and most teams follow it. It is a convention, not a rule, and your .editorconfig is where you settle it.
---

C# leaves more style decisions to you than Go does, and the ecosystem has settled
most of them by convention.

## Comments

```csharp Program.cs
// A line comment.

/* A block comment,
   across lines. */

/// <summary>Adds two numbers.</summary>
/// <param name="a">The first number.</param>
/// <param name="b">The second number.</param>
/// <returns>The sum.</returns>
int Add(int a, int b) => a + b; // a trailing comment

Console.WriteLine(Add(2, 3));
```

```output
5
```

Three forms:

- `//` to the end of the line — what you will use almost always.
- `/* */` across lines, rare in practice.
- `///` **XML documentation**, which the tooling reads.

## XML documentation

The triple slash is not just a comment. Your editor shows it on hover, and
`<GenerateDocumentationFile>` in the `.csproj` emits it as XML for documentation
generators.

The tags worth knowing:

| Tag | For |
| --- | --- |
| `<summary>` | one sentence, what it does |
| `<param name="x">` | each parameter |
| `<returns>` | what comes back |
| `<exception cref="T">` | what it can throw |
| `<remarks>` | the longer explanation |

On a public API these earn their keep. On a private helper they are usually noise —
a good name beats a `<summary>` repeating it.

## Naming conventions

This is where C# is strict by convention rather than by compiler.

| Thing | Convention | Example |
| --- | --- | --- |
| Class, struct, record, enum | PascalCase | `OrderService` |
| Method, property, event | PascalCase | `GetTotal`, `IsReady` |
| Interface | `I` + PascalCase | `IDisposable` |
| Local variable, parameter | camelCase | `orderCount` |
| Private field | `_` + camelCase | `_connection` |
| Constant | PascalCase | `MaxRetries` |
| Type parameter | `T` + PascalCase | `TKey`, `TValue` |

Two of those surprise people coming from other languages:

**Methods are PascalCase.** `GetTotal()`, not `getTotal()`. This is the opposite of
Java and JavaScript, and it is universal in .NET.

**Constants are PascalCase, not SCREAMING_CASE.** `MaxRetries`, not `MAX_RETRIES` —
unlike C, Java and Python.

```csharp Program.cs
const int MaxRetries = 3;

int orderCount = 5;
string customerName = "Ada";

int CalculateTotal(int quantity, int unitPrice) => quantity * unitPrice;

Console.WriteLine($"{MaxRetries} {orderCount} {customerName} {CalculateTotal(2, 50)}");
```

```output
3 5 Ada 100
```

## Formatting

```bash
dotnet format
```

That applies the rules in your `.editorconfig`. Unlike `gofmt`, it **is**
configurable — which means a team has to agree once rather than never.

A minimal `.editorconfig` that settles the arguments:

```text
[*.cs]
indent_style = space
indent_size = 4
csharp_new_line_before_open_brace = all
dotnet_sort_system_directives_first = true
dotnet_style_require_accessibility_modifiers = always
csharp_style_var_for_built_in_types = false:suggestion
```

The brace line is the one people argue about. C# convention puts the opening brace on
its **own line**, unlike Go, Java and JavaScript:

```csharp Program.cs
int Classify(int n)
{
    if (n > 0)
    {
        return 1;
    }

    return 0;
}

Console.WriteLine($"{Classify(5)} {Classify(-5)}");
```

```output
1 0
```

## Why it works

Go removed style decisions by shipping one formatter with no options. C# could not —
it predates that idea by a decade and had millions of lines written before anyone
suggested it.

What it has instead is `.editorconfig`, which is a file the whole toolchain respects:
`dotnet format`, Visual Studio, VS Code and Rider all read the same rules. The
decisions are still yours, and they are written down and applied automatically, which
is most of the benefit.

The naming conventions are stronger than the formatting ones, and worth following
exactly. They are not enforced by the compiler, but every library you call follows
them, so code that does not immediately looks foreign — and a method named
`getTotal` in a codebase of `GetTotal` reads as a mistake even when it works.

One convention with a real mechanical reason: the `I` prefix on interfaces. C# allows
a class and an interface to have otherwise identical names, and `Stream` versus
`IStream` tells you at the call site whether you are holding an implementation or a
contract.

Worth adding to any project where warnings pile up:

```text
<TreatWarningsAsErrors>true</TreatWarningsAsErrors>
```

That gets you Go's behaviour back — a warning becomes something you must deal with
rather than scroll past.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `getTotal()` instead of `GetTotal()` | Compiles, reads as foreign | PascalCase for methods |
| `MAX_RETRIES` | Compiles, reads as C | PascalCase for constants |
| XML docs on every private helper | Noise that goes stale | Docs on public APIs only |
| No `.editorconfig` | Every editor formats differently | Commit one |
| Letting warnings accumulate | The real one is lost among forty | `TreatWarningsAsErrors` |

## Practice

```csharp Program.cs
int ComputeTotal(int quantity, int price)
{
    int subtotal = quantity * price;
    return subtotal;
}

Console.WriteLine(ComputeTotal(3, 10));
```

<details><summary>Which names here follow convention, and which would not?</summary>

It prints `30`, and all three names are correct: `ComputeTotal` is a method so it is
PascalCase, while `quantity`, `price` and `subtotal` are a parameter and a local so
they are camelCase.

`computeTotal` would be wrong for the method, and `Subtotal` would be wrong for the
local. Neither affects compilation.

</details>

```csharp Program.cs
int unused = 42;
Console.WriteLine("done");
```

<details><summary>Does C# complain about the unused variable?</summary>

It prints `done`. C# emits `CS0219: The variable 'unused' is assigned but its value
is never used` as a **warning**, and builds anyway.

Go refuses to build at all. If you prefer Go's strictness, set
`TreatWarningsAsErrors` in the `.csproj` — that one setting closes most of the gap.

</details>

:::keypoints
- `//` for comments, `///` for XML documentation the tooling reads.
- Methods and constants are **PascalCase**, unlike Java, JavaScript or C.
- Interfaces start with `I`; private fields conventionally with `_`.
- `dotnet format` plus a committed `.editorconfig` settles formatting.
- `TreatWarningsAsErrors` turns C#'s warnings into Go-style hard failures.
:::
