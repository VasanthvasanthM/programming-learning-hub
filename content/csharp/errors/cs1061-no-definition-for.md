---
title: "C# error CS1061: does not contain a definition for"
description: Why Length works on an array and Count on a list, what the extension-method half of the message means, and the null-forgiving case that hides a different bug.
kind: error
track: csharp
slug: cs1061-no-definition-for
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The type is real and the member is not on it. Usually it is the wrong name for the right idea — Length on a list instead of Count — or a missing using that would have brought an extension method into scope.
related:
  - cs0246-type-or-namespace-not-found
  - cs0103-name-does-not-exist
faq:
  - question: Why does the message mention extension methods?
    answer: Because an extension method looks like a member but is only visible when its namespace is imported. The compiler is telling you it checked both the type itself and every extension in scope.
  - question: Length or Count?
    answer: Length for arrays and strings, Count for List and most collections, Count() for an IEnumerable with no stored count. The first two are properties, the third walks the sequence.
  - question: Why can I not call a LINQ method on my collection?
    answer: Almost always a missing using System.Linq. Those methods are extensions on IEnumerable, so without the import they are invisible and you get this error rather than a missing-namespace one.
  - question: The member exists on the base class. Why can I not see it?
    answer: Check the variable's declared type rather than the object's. A variable typed as an interface exposes only that interface's members, even when the object has more.
---

```csharp Program.cs
var names = new List<string> { "Ada" };

Console.WriteLine(names.Length);
```

```output
Program.cs(3,25): error CS1061: 'List<string>' does not contain a definition for 'Length' and no accessible extension method 'Length' accepting a first argument of type 'List<string>' could be found (are you missing a using directive or an assembly reference?)
```

A long message saying two things. `List<string>` has no `Length` **and** no extension
method called `Length` is in scope.

## Cause 1 · the wrong name for the right idea

```csharp Program.cs
var names = new List<string> { "Ada", "Grace" };
var letters = new[] { 'a', 'b', 'c' };

Console.WriteLine($"list  {names.Count}");
Console.WriteLine($"array {letters.Length}");
Console.WriteLine($"text  {"hello".Length}");
```

```output
list  2
array 3
text  5
```

Three ways to ask how many, and they are not interchangeable.

| Type | Member | Why |
| --- | --- | --- |
| Array | `Length` | Fixed at creation — a length, not a count |
| `string` | `Length` | An array of characters underneath |
| `List<T>`, `Dictionary<K,V>` | `Count` | Changes as you add and remove |
| `IEnumerable<T>` | `Count()` | A **method** that walks the sequence |

The distinction is real rather than historical. `Length` describes something fixed;
`Count` describes something that changes.

:::warning
`Count()` with brackets on an `IEnumerable` iterates the whole sequence to count it. On a
list it is smart enough to shortcut, but on a database query or a generator it does the
full work — twice, if you then enumerate it again.
:::

## Cause 2 · a missing using for an extension method

This is what the second half of the message is about:

```csharp Program.cs
var numbers = new List<int> { 3, 1, 2 };

Console.WriteLine(string.Join(",", numbers.OrderBy(n => n)));
Console.WriteLine(numbers.Sum());
Console.WriteLine(numbers.Where(n => n > 1).Count());
```

```output
1,2,3
6
2
```

`OrderBy`, `Sum` and `Where` are **not members of `List<int>`**. They are extension
methods on `IEnumerable<T>`, declared in `System.Linq`.

This compiles because implicit usings include `System.Linq`. Turn implicit usings off
without adding the import and all three become `CS1061` — the type is fine, the methods
are simply invisible.

That is why the error mentions a using directive even though the type resolved.

## Cause 3 · the declared type is narrower than the object

```csharp Program.cs
IEnumerable<string> asSequence = new List<string> { "Ada", "Grace" };

Console.WriteLine(asSequence.Count());
Console.WriteLine(((List<string>)asSequence).Count);

var asList = new List<string> { "Ada" };
asList.Add("Grace");
Console.WriteLine(asList.Count);
```

```output
2
2
2
```

The first variable holds a `List<string>` and is **declared** as `IEnumerable<string>`,
so `.Count` is not available — only `.Count()`. Calling `.Add` on it is `CS1061` too,
despite the object having the method.

Member lookup uses the declared type, never the runtime type. That is the whole
explanation, and it is why a cast restores access.

## Reading the message

The message has three parts worth separating:

- **`'List<string>' does not contain a definition for 'Length'`** — the type resolved
  fine, so this is not a `using` problem for the *type*.
- **`and no accessible extension method 'Length' accepting a first argument of type...`** —
  it also checked every extension method in scope.
- **`(are you missing a using directive...)`** — the one remaining possibility, which
  applies to the extension half rather than the type.

If the member name is right and the type is right, the answer is in that third part.
