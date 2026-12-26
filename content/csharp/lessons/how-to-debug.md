---
title: How to debug C#, and how to read a stack trace
description: Read a trace from the top, find your own code in it, and use the four tools worth knowing — the debugger, printing, analysers and tests.
kind: lesson
track: csharp
block: E · Errors and files
order: 34
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Read a stack trace from the top — the first line names the exception and message, and the first frame in a file you wrote is usually where to look. Then reach for the debugger, printing, the analysers and a focused test.
faq:
  - question: Which end of a stack trace do I read first?
    answer: The top. The exception type and message come first, then frames with the most recent call at the top. Scan down to the first frame in your own code.
  - question: Why does my trace stop at a lambda or MoveNext?
    answer: Because async methods and iterators are compiled into state machines, so the frames show generated names. The line numbers are still yours, and the file and line are what matter.
  - question: Do I need a debugger, or is printing enough?
    answer: Both have their place. Printing is faster for "what is this value"; the debugger wins when you need to inspect a whole object graph or step through a condition you cannot predict.
  - question: What makes a trace have no line numbers?
    answer: A missing PDB file. Release builds still produce one by default in .NET, so if line numbers are absent the symbols were not deployed alongside the assembly.
---

A stack trace puts the useful information in two places, and everything else is noise.

## Reading a trace

```csharp Program.cs
try
{
    Outer();
}
catch (Exception ex)
{
    Console.WriteLine($"type:    {ex.GetType().Name}");
    Console.WriteLine($"message: {ex.Message}");

    foreach (var line in (ex.StackTrace ?? "").Split('\n').Take(3))
    {
        Console.WriteLine($"frame:   {line.Trim()}");
    }
}

void Outer() => Middle();
void Middle() => Inner();
void Inner() => throw new InvalidOperationException("something broke in Inner");
```

```output
type:    InvalidOperationException
message: something broke in Inner
frame:   at Program.<<Main>$>g__Inner|0_2() in Program.cs:line 18
frame:   at Program.<<Main>$>g__Middle|0_1() in Program.cs:line 17
frame:   at Program.<<Main>$>g__Outer|0_0() in Program.cs:line 16
```

Read it top down:

- **The type and message** say what went wrong.
- **The frames** are the call chain, most recent **first** — `Inner` threw, `Middle`
  called it, `Outer` called that.
- **The file and line** at the end of each frame is the part you act on.

The mangled names — `<<Main>$>g__Inner|0_2` — are what the compiler calls local
functions. Ignore them; `Program.cs:line 18` is the useful half.

:::tip
Scan down to the **first frame in a file you wrote**. When an exception comes out of a
library, the frames above yours are its internals and are rarely the cause.
:::

## Printing, and the verbs that help

```csharp Program.cs
var order = new Order(7, new[] { "pens", "pads" }, null);

Console.WriteLine(order);
Console.WriteLine($"{order.Items.Length} items");
Console.WriteLine($"Note is null: {order.Note is null}");
Console.WriteLine($"type: {order.GetType().Name}");
Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(order));

record Order(int Id, string[] Items, string? Note);
```

```output
Order { Id = 7, Items = System.String[], Note =  }
2 items
Note is null: True
type: Order
{"Id":7,"Items":["pens","pads"],"Note":null}
```

Three things worth noticing.

A **record** prints its properties, which is most of why records are pleasant to debug.
A plain class would have printed only `Order`.

But `Items` shows as `System.String[]` — arrays do **not** print their contents. That is
the single most common "why is my log useless" moment in C#.

`JsonSerializer.Serialize` is the fix: it walks the whole object including arrays, and
is the quickest way to dump a value properly.

## Getting arrays to print

```csharp Program.cs
var items = new[] { "pens", "pads" };
var numbers = new List<int> { 1, 2, 3 };
var map = new Dictionary<string, int> { ["a"] = 1 };

Console.WriteLine(items);
Console.WriteLine(string.Join(", ", items));
Console.WriteLine($"[{string.Join(", ", numbers)}]");
Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(map));
```

```output
System.String[]
pens, pads
[1, 2, 3]
{"a":1}
```

`Console.WriteLine(items)` prints the **type name**. `string.Join` or
`JsonSerializer.Serialize` print the contents.

Go prints slices and maps directly with `%v`, which is one small place it is friendlier.

## The four tools

**The debugger.** Set a breakpoint, run with F5, inspect locals. Conditional
breakpoints — break only when `id == 42` — are the feature most people never discover
and should.

```bash
dotnet run                 # then attach, or use your editor's Debug command
```

**Analysers**, which catch what compiles and is wrong. They are on by default in .NET 9;
raise them to errors and you get Go's strictness:

```text
<TreatWarningsAsErrors>true</TreatWarningsAsErrors>
<AnalysisLevel>latest-recommended</AnalysisLevel>
```

**A focused test**, which beats stepping through a whole program:

```bash
dotnet test --filter "FullyQualifiedName~ParsesEmptyInput"
```

**Conditional logging**, for problems that only appear in a real run:

```bash
dotnet run --configuration Release
```

## Exception details worth printing

```csharp Program.cs
try
{
    Load();
}
catch (Exception ex)
{
    Console.WriteLine($"message:   {ex.Message}");
    Console.WriteLine($"type:      {ex.GetType().FullName}");
    Console.WriteLine($"inner:     {ex.InnerException?.GetType().Name ?? "(none)"}");
    Console.WriteLine($"where:     {ex.TargetSite?.Name}");
    Console.WriteLine($"has trace: {!string.IsNullOrEmpty(ex.StackTrace)}");
}

void Load()
{
    try
    {
        int.Parse("nope");
    }
    catch (FormatException ex)
    {
        throw new InvalidOperationException("loading failed", ex);
    }
}
```

```output
message:   loading failed
type:      System.InvalidOperationException
inner:     FormatException
where:     <<Main>$>g__Load|0_0
has trace: True
```

`ex.ToString()` prints all of this plus the full trace and every inner exception, which
is what you want in a log. `ex.Message` alone throws away the cause — the
`inner: FormatException` line above is the part that says what actually broke.

## Three failures worth recognising

```csharp Program.cs
Show(() => { string? s = null; return s!.Length; });
Show(() => { var d = new Dictionary<string, int>(); return d["missing"]; });
Show(() => { object o = "text"; return (int)o; });

void Show(Func<int> action)
{
    try
    {
        action();
    }
    catch (Exception ex)
    {
        Console.WriteLine($"{ex.GetType().Name}: {ex.Message}");
    }
}
```

```output
NullReferenceException: Object reference not set to an instance of an object.
KeyNotFoundException: The given key 'missing' was not present in the dictionary.
InvalidCastException: Unable to cast object of type 'System.String' to type 'System.Int32'.
```

All three are catchable with a readable message and a precise type — which is better than
Go's equivalents, where a nil dereference prints a platform-specific signal line.

Note the first: the `!` suppressed the compiler's warning and the crash happened anyway.
The null-forgiving operator changes nothing at runtime.

## Why it works

The runtime builds a trace by walking the frames of the thread that threw, so the order
is mechanical: most recent call first, down to the entry point.

That is why reading top down works. The failure is at the top because the top is where
execution was, and your own code appears as soon as the library frames above it run out.

Line numbers come from the **PDB**, a separate symbol file produced alongside the
assembly. .NET produces one for Release builds too, so a trace with no line numbers
usually means the PDB was not deployed — not that it is an optimised build.

Async methods and iterators complicate the picture. Both are compiled into state
machines, so the frames carry generated names such as `MoveNext` and the logical call
chain is reconstructed rather than literal. The **file and line** remain accurate, which
is why they are the part to read.

One distinction decides which tool to reach for:

| Kind of failure | What you get | Covered in |
| --- | --- | --- |
| Expected — bad input, missing file | a specific exception you can catch | lessons 30–32 |
| Programmer mistake — null, bad cast | an exception with a clear type | this lesson |
| Unrecoverable — stack overflow | process terminated, **no** trace you can catch | lesson 29 |

Only the middle one is something you debug after the fact. The first should be handled,
and the third has to be prevented.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading the trace from the bottom | You start at the entry point, far from the fault | Read top down |
| Logging `ex.Message` only | The inner exception and trace are lost | `ex.ToString()` |
| `Console.WriteLine(array)` | Prints `System.String[]` | `string.Join` or `JsonSerializer` |
| Ignoring analyser warnings | The real one is lost among forty | `TreatWarningsAsErrors` |
| Trusting `!` to make something safe | It silences the compiler only | Check for null |

## Practice

```csharp Program.cs
var data = new Dictionary<string, int[]> { ["a"] = new[] { 1, 2 } };

try
{
    Console.WriteLine(data["b"][0]);
}
catch (Exception ex)
{
    Console.WriteLine($"{ex.GetType().Name}: {ex.Message}");
}
```

<details><summary>Which operation fails, and what would Go have done?</summary>

`KeyNotFoundException: The given key 'b' was not present in the dictionary.`

The **dictionary lookup** fails, before the indexing is ever attempted.

Go would differ: a missing map key returns the zero value — a `nil` slice — and the
program would then panic on `[0]` with `index out of range [0] with length 0`. Same bug,
a line later, and with a message pointing at the wrong thing.

C# failing at the lookup is the more useful behaviour here.

</details>

```csharp Program.cs
var order = new Order(1, new[] { "pens" });

Console.WriteLine(order);
Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(order));

record Order(int Id, string[] Items);
```

<details><summary>Why does the record's own output not show the items?</summary>

```
Order { Id = 1, Items = System.String[] }
{"Id":1,"Items":["pens"]}
```

A record's generated `ToString` calls `ToString()` on each property, and an array's
`ToString` returns its **type name** — arrays do not know how to print themselves.

`JsonSerializer.Serialize` walks the structure properly, which is why it is the better
default for dumping a value while debugging.

</details>

:::keypoints
- Read a trace from the top: type and message, then the first frame of your own code.
- The file and line are the useful part; generated names are noise.
- Arrays print as `System.String[]` — use `string.Join` or `JsonSerializer`.
- Log `ex.ToString()`, not `ex.Message`, or you lose the cause.
- `TreatWarningsAsErrors` turns C#'s warnings into Go-style hard failures.
:::
