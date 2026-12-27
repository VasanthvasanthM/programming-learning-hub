---
title: Why string? is not a type in C#
description: Nullable reference types are compile-time annotations the runtime never sees, while nullable value types are genuinely different types. Why that asymmetry matters.
kind: concept
track: csharp
slug: nullable-reference-types
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: string? and string are the same type at runtime — the question mark is an annotation the compiler uses for warnings and then discards. int? is different: Nullable<int> is a real struct with its own layout.
related:
  - data-types
  - type-conversion
  - variables
faq:
  - question: So nullable reference types do nothing at runtime?
    answer: Nothing at all. Every check happens during compilation, and the compiled assembly behaves exactly as it would have without the annotations. The safety is real but it is entirely a compile-time safety.
  - question: Why can a non-nullable reference still be null then?
    answer: Because nothing enforces it at runtime. Deserialisation, reflection, an older library, or the null-forgiving operator can all put a null into a string, and no exception is raised until you use it.
  - question: Why is int? different?
    answer: Because a struct has no spare value to mean null. Nullable<int> wraps the value with a HasValue flag, which makes it a real distinct type that takes more memory than an int.
  - question: Is it worth enabling on an existing project?
    answer: Yes, with the per-file escape hatch. Turn it on project-wide and add #nullable disable to the files you have not fixed, then remove those lines one file at a time.
---

The `?` on a reference type is an **annotation**. The `?` on a value type is a **type**.

## Proving it

```csharp Program.cs
string? maybe = "Ada";
string definitely = "Grace";

Console.WriteLine($"same type:   {maybe.GetType() == definitely.GetType()}");
Console.WriteLine($"type name:   {maybe.GetType().Name}");
Console.WriteLine($"int? differs: {typeof(int?) == typeof(int)}");
Console.WriteLine($"int? name:   {typeof(int?).Name}");
```

```output
same type:   True
type name:   String
int? differs: False
int? name:   Nullable`1
```

`string?` and `string` are the **same type**. The runtime cannot tell them apart, because
there is nothing to tell apart — the annotation was consumed by the compiler.

`int?` is a **different type**, called `Nullable`1`. It genuinely exists.

## Which is why this compiles and runs

```csharp Program.cs
string notNull = GetFromSomewhereOld();

Console.WriteLine($"declared non-nullable, actually null: {notNull is null}");

Console.WriteLine("no exception was raised by the assignment");

static string GetFromSomewhereOld() => null!;
```

```output
declared non-nullable, actually null: True
no exception was raised by the assignment
```

A variable declared `string` — not `string?` — is holding `null`, and nothing complained.

Nothing checks at runtime. The declaration is a statement of intent that the compiler
verifies where it can, and `null!` is how you tell it to stop verifying.

:::warning
This is why nullable reference types reduce bugs rather than removing them. Anything the
compiler cannot see — deserialisation, reflection, a library compiled without
annotations — can still deliver a null into a non-nullable reference.
:::

## The value type really is different

```csharp Program.cs
int? maybe = null;
int definitely = 5;

Console.WriteLine($"HasValue:       {maybe.HasValue}");
Console.WriteLine($"GetValueOrDefault: {maybe.GetValueOrDefault()}");
Console.WriteLine($"definitely:     {definitely}");

maybe = 7;
Console.WriteLine($"now HasValue:   {maybe.HasValue}, Value: {maybe.Value}");

int? fromInt = definitely;
Console.WriteLine($"int to int?:    {fromInt}");

Console.WriteLine($"underlying:     {Nullable.GetUnderlyingType(typeof(int?))?.Name}");
```

```output
HasValue:       False
GetValueOrDefault: 0
definitely:     5
now HasValue:   True, Value: 7
int to int?:    5
underlying:     Int32
```

`int?` has **members** — `HasValue`, `Value`, `GetValueOrDefault`. A `string?` has none of
those, because it is just a `string`.

`Nullable<T>` is a struct holding a `T` and a `bool`. That is the whole implementation, and
it is why an `int?` takes more memory than an `int`.

## Accessing the missing value

```csharp Program.cs
int? missing = null;

Console.WriteLine($"or default: {missing ?? -1}");
Console.WriteLine($"or default: {missing.GetValueOrDefault(-1)}");

try
{
    Console.WriteLine(missing.Value);
}
catch (InvalidOperationException ex)
{
    Console.WriteLine($"Value threw: {ex.Message}");
}
```

```output
Program.cs(8,23): warning CS8629: Nullable value type may be null.
or default: -1
or default: -1
Value threw: Nullable object must have a value.
```

`.Value` on an empty nullable throws `InvalidOperationException`, **not**
`NullReferenceException` — because there is no reference involved. The struct exists; it
simply has no value in it.

That distinction shows up in bug reports: an `InvalidOperationException` reading
"Nullable object must have a value" is always this.

## What the compiler tracks

```csharp Program.cs
string? name = MaybeName();

Console.WriteLine(name.Length);

if (name is not null)
{
    Console.WriteLine($"inside the check: {name.Length}");
}

Console.WriteLine($"after the check:  {name?.Length.ToString() ?? "(none)"}");

static string? MaybeName() => "Ada";
```

```output
Program.cs(3,19): warning CS8602: Dereference of a possibly null reference.
3
inside the check: 3
after the check:  3
```

One warning, on line 3 only. Inside the `if`, the compiler has **narrowed** `name` to
non-null and stops warning.

That narrowing is flow analysis. It follows `is not null`, `!= null`, pattern matches,
`ArgumentNullException.ThrowIfNull`, and assignments — and it resets when it loses track,
such as after an `await` in some cases or a call to a method that might change a field.

## The two worlds side by side

| | `string?` | `int?` |
| --- | --- | --- |
| A distinct type at runtime | **no** | yes — `Nullable<int>` |
| Extra memory | none | yes, a `bool` plus padding |
| `HasValue` / `Value` | no | yes |
| Checked at runtime | **no** | yes |
| Accessing when empty | `NullReferenceException` | `InvalidOperationException` |
| Introduced in | C# 8, 2019 | C# 2, 2005 |
| Can be defeated by `!` | yes | no |

The last row is the practical summary. `int?` is a guarantee; `string?` is a warning
system you can overrule.

## Why it was done this way

Adding real nullable references would have meant changing the type system and breaking
every existing assembly. Billions of lines of C# already treated every reference as
possibly null, and a runtime-enforced non-nullable reference would have made all of it
illegal.

So the design is deliberately a **migration tool**. The annotations are recorded in
metadata so other projects can read them, the compiler warns rather than errors by default,
and `#nullable disable` lets a file opt out while the rest of the project opts in.

That makes it adoptable. It also means the safety is only as good as the code you can
recompile — which is the honest trade, and the reason to treat `CS8602` as an error in
projects you control.
