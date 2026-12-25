---
title: What C# is, and where it runs
description: What the C# compiler does with your file, why nothing runs until it all compiles, and where .NET actually goes once you have built it.
kind: lesson
track: csharp
block: A · Getting started
order: 1
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: C# compiles to an intermediate language that the .NET runtime executes, compiling it to machine code as it runs. You write a file, the compiler checks all of it, and only then does any of it run.
faq:
  - question: Is C# compiled or interpreted?
    answer: Compiled, in two stages. The C# compiler produces IL in a .dll, and the runtime's JIT compiler turns that into machine code the first time each method runs. There is no interpreter.
  - question: Do I need Windows?
    answer: No. .NET runs on Windows, macOS and Linux, and has since .NET Core in 2016. Anything telling you C# is Windows-only predates that and should be ignored.
  - question: Do I need Visual Studio?
    answer: No. The SDK is a command-line toolchain, and dotnet new, dotnet run and dotnet test are all you need. VS Code with the C# extension is the common free choice.
  - question: What is the difference between .NET and C#?
    answer: C# is the language, .NET is the runtime and library it runs on. F# and Visual Basic also compile to .NET, and all three can use the same libraries.
---

C# is a **compiled** language with an unusual middle step. The compiler does not
produce machine code — it produces **IL**, an intermediate language, and the .NET
runtime turns that into machine code as the program runs.

| Stage | Produces | When |
| --- | --- | --- |
| `dotnet build` | IL in a `.dll` | once, when you build |
| JIT compilation | machine code | the first time each method runs |

## Your first program

```csharp Program.cs
Console.WriteLine("Hello.");
Console.WriteLine(2 + 2);
```

```output
Hello.
4
```

That is a complete C# program. No `class`, no `static void Main`, no namespace.

This is called **top-level statements**, and it has been the default for a new
console project since .NET 6. Most C# material online still opens with nine lines of
scaffolding; you do not need it, and block F explains what it was for.

## Nothing runs until everything compiles

```csharp Program.cs
Console.WriteLine("this line would run");
Console.WriteLine(undefinedName);
```

```output
Program.cs(2,19): error CS0103: The name 'undefinedName' does not exist in the current context
```

Look at what is missing: `this line would run` never printed.

Python would print it, then fail — it reaches line 1, does it, and only then meets
the problem on line 2. C# never started, because the compiler reads the whole file
before producing anything to run.

Note the shape of that message: **file, line, column, error code, text**. The code
`CS0103` is the useful part for searching, and every C# diagnostic has one.

## Why it works

The two-stage model is the whole explanation for how C# feels.

The **first** stage is why a typo in a branch nobody tests still fails the build. The
compiler resolves every name in the file, regardless of which lines would run.

The **second** stage is why a C# program starts slightly slowly and then runs fast.
The first call to a method pays for its machine-code compilation; every later call
runs the compiled version. A long-running server ends up fully compiled and close to
C in speed, while a tiny command-line tool pays startup it never recoups.

That trade is adjustable. **ReadyToRun** precompiles some IL at publish time, and
**Native AOT** compiles the whole program ahead of time into a single native
executable with no JIT at all — which is how you get a C# program that starts in
milliseconds, at the cost of some reflection-based libraries no longer working.

One consequence worth knowing early: because the output is IL rather than machine
code, **a built `.dll` is portable between operating systems** but is not directly
runnable — it needs `dotnet` to host it. Publishing for a specific platform bundles
that in.

## Where C# is used

**Good at:** web APIs and services, business and line-of-business applications,
desktop software on Windows, game development through Unity, and anything where a
large typed codebase is maintained by a team for years.

**Less suited to:** short scripts, where the startup cost and the project file are
overhead Python avoids; browser code, though Blazor WebAssembly exists; and
systems programming with manual memory control, which is C, C++ and Rust territory.

C# is a **large** language, and getting larger — it gains features every year.
That is the opposite of Go's position, and it cuts both ways: there is usually a
concise way to express something, and there are usually four ways to write the same
loop.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting earlier lines to print before an error | If it does not compile, nothing runs | Fix the compile error |
| Copying the old nine-line `Main` scaffolding | Works, but is noise in a new project | Top-level statements |
| Believing C# needs Windows | Out of date since 2016 | .NET runs everywhere |
| Believing C# needs Visual Studio | The SDK is a CLI | `dotnet new`, `dotnet run` |
| Running the `.dll` directly | It is IL, not machine code | `dotnet run`, or publish for a platform |

## Practice

```csharp Program.cs
Console.WriteLine("a");
Console.WriteLine(b);
```

<details><summary>What is printed?</summary>

Nothing. `b` is undefined, so the build fails with
`Program.cs(2,19): error CS0103: The name 'b' does not exist in the current context`
and no assembly is produced. The line above never runs.

In Python the same code prints `a` first, then fails.

</details>

```csharp Program.cs
int x = 5;
Console.WriteLine($"x is {x}");
```

<details><summary>What does the dollar sign do?</summary>

It prints `x is 5`. The `$` makes it an **interpolated string**, so `{x}` is replaced
by the value rather than printed literally.

Without the `$`, the output would be the literal text `x is {x}`. Lesson 5 covers
this properly.

</details>

:::keypoints
- C# compiles to IL; the runtime JIT-compiles that to machine code as it runs.
- A compile error means nothing runs at all.
- Top-level statements mean a program can be one line — no `class`, no `Main`.
- Every diagnostic has a code such as `CS0103`, which is what to search for.
- .NET is cross-platform and needs neither Windows nor Visual Studio.
:::
