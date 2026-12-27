---
title: "C# NullReferenceException: object reference not set"
description: Why the message never names the variable, how to read the stack trace to find it, and the nullable warnings that would have caught it at compile time.
kind: error
track: csharp
slug: null-reference-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You called a member on a reference that was null. The message does not say which one, so read the line number in the stack trace and look at every dot on that line. Nullable reference types warn about it before it runs.
related:
  - cs0165-unassigned-local-variable
  - key-not-found-exception
  - index-out-of-range-exception
faq:
  - question: Why does the message not tell me which variable was null?
    answer: Because the runtime only knows a null reference was dereferenced, not the source name. Since .NET 6 some cases include the expression, but the line number plus a look at each dot is still the reliable method.
  - question: How do I stop these at compile time?
    answer: Enable nullable reference types. The compiler then tracks which references can be null and warns at every unguarded dereference, which turns this runtime crash into a build warning.
  - question: What is the difference between ?. and !?
    answer: ?. checks for null and short-circuits to null. ! tells the compiler you know better and suppresses the warning without checking anything — it changes no behaviour at runtime.
  - question: Can a struct cause this?
    answer: Not directly, since a struct is never null. But a Nullable<T> whose HasValue is false throws InvalidOperationException from .Value, which is the equivalent mistake with a different exception.
---

```csharp Program.cs
string? name = null;

Console.WriteLine(name.Length);
```

```output
Program.cs(3,19): warning CS8602: Dereference of a possibly null reference.
Unhandled exception. System.NullReferenceException: Object reference not set to an instance of an object.
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

Two things happened. The compiler **warned** at line 3, and the program crashed at line 3
anyway.

That warning is the whole story. With nullable reference types enabled, this bug is
visible before you run anything.

## Reading the trace

The message never names the variable. What you get is the line:

```text
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

Go to that line and look at **every dot**. One of the things to the left of a dot was
null. With a chain like `order.Customer.Address.City`, any of the three could be the
culprit, which is the argument for not writing chains that long.

:::tip
Since .NET 6 the message sometimes names the expression, as in
`Object reference not set to an instance of an object` followed by details. When it does,
read it — it saves the hunt.
:::

## Fix 1 · check before using

```csharp Program.cs
string? name = GetName();

if (name is not null)
{
    Console.WriteLine($"length {name.Length}");
}
else
{
    Console.WriteLine("no name");
}

static string? GetName() => null;
```

```output
no name
```

No warning and no crash. Once the `if` has established `name is not null`, the compiler
knows it is safe inside the block — that is flow analysis, and it is why the warning
disappears.

## Fix 2 · the null-conditional operator

```csharp Program.cs
string? name = null;
string? found = "Ada";

Console.WriteLine(name?.Length.ToString() ?? "(null)");
Console.WriteLine(found?.Length.ToString() ?? "(null)");
Console.WriteLine($"with a default: {name?.Length ?? 0}");
```

```output
(null)
3
with a default: 0
```

`?.` evaluates to `null` instead of throwing. Combined with `??` to supply a default, it
turns three lines of checking into one.

Note that `?.` **short-circuits the whole chain**: in `a?.B.C`, if `a` is null then `.C`
is never evaluated either.

## Fix 3 · fail loudly at the boundary

```csharp Program.cs
try
{
    Register(null!);
}
catch (ArgumentNullException ex)
{
    Console.WriteLine($"rejected, parameter: {ex.ParamName}");
}

static void Register(string name)
{
    ArgumentNullException.ThrowIfNull(name);
    Console.WriteLine($"registered {name}");
}
```

```output
rejected, parameter: name
```

`ArgumentNullException.ThrowIfNull` throws at the **entry** to the method, naming the
parameter. Far better than a `NullReferenceException` twenty frames deeper with no name
attached.

Validate at public boundaries; trust your own internals.

## The operator that only looks like a fix

```csharp Program.cs
string? name = null;

Console.WriteLine("before");

try
{
    Console.WriteLine(name!.Length);
}
catch (NullReferenceException)
{
    Console.WriteLine("still threw, despite the !");
}
```

```output
before
still threw, despite the !
```

`!` is the **null-forgiving** operator. It silences the compiler and changes nothing at
runtime.

It is a promise you are making, and here the promise was false. Use it only where you can
see why the value cannot be null and the compiler cannot — never to clear a warning you
have not understood.

## Where nulls come from

| Source | Guard |
| --- | --- |
| An uninitialised field or property | A constructor, or `required` |
| `FirstOrDefault` on an empty sequence | Check the result, or use `First` to throw |
| `as` with the wrong type | Pattern matching: `is T value` |
| A dictionary `TryGetValue` that returned false | Check the `bool` |
| JSON deserialisation of `null` | A nullable type, and check |
| A method documented to return null | Read the signature — `string?` says so |

The modern answer to all of these is the same: turn nullable reference types on, and treat
`CS8602` as an error rather than a suggestion.
