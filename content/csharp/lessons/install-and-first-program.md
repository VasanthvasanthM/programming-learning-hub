---
title: Install .NET and run your first program
description: Install the .NET SDK on Windows, macOS or Linux, create a project with dotnet new, and learn what each generated file is actually for.
kind: lesson
track: csharp
block: A · Getting started
order: 2
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Install the .NET SDK, then run dotnet new console to create a project and dotnet run to build and run it. The SDK includes the compiler, the runtime and the package manager, so there is nothing else to install.
faq:
  - question: SDK or runtime — which do I install?
    answer: The SDK. It contains the runtime plus the compiler and the CLI. The runtime alone is for machines that only need to RUN a published application.
  - question: Why does a project need a .csproj file?
    answer: Because C# builds a project rather than a file. The .csproj names the target framework and the dependencies, and it is usually under ten lines for a console app.
  - question: Can I run a single .cs file with no project?
    answer: Not with SDK 9 — dotnet run needs a project. .NET 10 adds single-file execution; until then, dotnet new console is the one-time cost.
  - question: What is the bin and obj folder?
    answer: Build output and intermediate files. Both are generated, both can be deleted safely, and both belong in .gitignore — the standard dotnet gitignore excludes them.
---

The .NET SDK is one download with the compiler, the runtime and the package manager
in it.

## Installing

**Windows** — the installer from `dotnet.microsoft.com/download`, or:

```bash
winget install --id Microsoft.DotNet.SDK.9 --exact
```

**macOS** — the installer, or:

```bash
brew install --cask dotnet-sdk
```

**Linux** — your distribution's package, or Microsoft's install script. The
distribution package is usually fine for .NET, unlike for Go.

Then open a **new** terminal and check it:

```bash
dotnet --version
dotnet --list-sdks
```

The first prints the SDK version. The second prints every SDK you have and where it
lives, which is the command to reach for when something cannot find the compiler.

## Your first project

```bash
dotnet new console -o hello
cd hello
dotnet run
```

That is three commands and you have a running program. `dotnet new console` creates
two files:

| File | What it is |
| --- | --- |
| `Program.cs` | your code |
| `hello.csproj` | the project: framework, dependencies, settings |

The generated `Program.cs` is one line:

```csharp Program.cs
Console.WriteLine("Hello, World!");
```

```output
Hello, World!
```

And the `.csproj` is about six:

```text
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net9.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
```

Those last two settings matter and are worth knowing from day one:

- **`ImplicitUsings`** adds `using System;` and six more to every file for you, which
  is why `Console.WriteLine` works with no `using` line.
- **`Nullable`** turns on the null-safety warnings. Lesson 30's neighbours depend on
  it, and switching it off to silence warnings is the wrong move.

## The commands worth knowing

| Command | Does |
| --- | --- |
| `dotnet new console -o name` | create a project |
| `dotnet run` | build and run |
| `dotnet build` | build only |
| `dotnet test` | run tests |
| `dotnet format` | format the code |
| `dotnet add package X` | add a dependency |
| `dotnet publish -c Release` | produce something shippable |

## Why it works

C# builds a **project**, not a file. The `.csproj` is the input to MSBuild, which
works out what to compile, what to reference and what to produce.

That is more ceremony than `go run main.go` or `python script.py`, and it buys two
things. The target framework is written down, so the same source builds the same way
on any machine with that SDK. And dependencies are declared in the project rather
than installed into the language, so two projects can use different versions of the
same package with no conflict.

What it costs is that **SDK 9 cannot run a lone `.cs` file**. There is no
`dotnet run Program.cs`. .NET 10 adds exactly that, and until then the project is a
one-time three-second cost per program you write.

Two generated folders appear on the first build:

- **`obj/`** — intermediate files, including the generated `ImplicitUsings` file and
  the restored package list.
- **`bin/`** — the built output, including your `.dll` and its `runtimeconfig.json`.

Both are generated, both are safe to delete, and both belong in `.gitignore`.
`dotnet new gitignore` writes a correct one.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Installing the runtime instead of the SDK | No compiler, no `dotnet new` | Install the SDK |
| Running `dotnet run` outside a project | It cannot find a `.csproj` | `cd` into the project folder |
| Committing `bin/` and `obj/` | Large, generated, and conflict constantly | `dotnet new gitignore` |
| Turning off `Nullable` to clear warnings | Loses the checks that prevent real bugs | Fix the warnings |
| Keeping an old terminal open after installing | The path is only set for new processes | Open a new one |

## Practice

```csharp Program.cs
Console.WriteLine("one");
Console.WriteLine("two");
```

<details><summary>What is the difference between dotnet run and dotnet build?</summary>

None in the output — both compile this. `dotnet build` stops after producing
`bin/Debug/net9.0/hello.dll`; `dotnet run` builds and then executes it.

`dotnet run` also rebuilds if the source changed, so it is the one to use while
working.

</details>

```csharp Program.cs
int unused = 5;
Console.WriteLine("still runs");
```

<details><summary>Does an unused variable stop the build, as it does in Go?</summary>

No. It prints `still runs`, with at most a warning. C# is far more forgiving here
than Go, which refuses to build at all.

That difference is worth knowing if you move between the two: C# warnings are easy
to accumulate and ignore, so many teams set `TreatWarningsAsErrors` in the `.csproj`
to get Go's behaviour back.

</details>

:::keypoints
- Install the **SDK**, not the runtime.
- `dotnet new console` then `dotnet run` is the whole workflow.
- The `.csproj` names the framework and dependencies, and is tiny.
- `ImplicitUsings` is why `Console` needs no `using`; `Nullable` is why you get
  null warnings.
- `bin/` and `obj/` are generated and belong in `.gitignore`.
:::
