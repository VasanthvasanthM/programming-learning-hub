---
title: "C# ObjectDisposedException: cannot access a disposed object"
description: The using block that closed something you still needed, why returning a stream from inside one fails, and where HttpClient fits.
kind: error
track: csharp
slug: object-disposed-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You used an object after its Dispose ran. Usually a using block closed earlier than you expected, or something was disposed while an async operation was still using it.
related:
  - null-reference-exception
  - collection-was-modified
  - cs4014-call-is-not-awaited
faq:
  - question: Where exactly does a using block dispose?
    answer: At the closing brace of its scope. For a using declaration without braces, that is the end of the enclosing block — which is later than people often assume.
  - question: Why does returning a stream from inside a using fail?
    answer: Because Dispose runs as the method returns, before the caller touches the result. Return the data instead, or hand the undisposed stream to the caller and let them own it.
  - question: Should I dispose HttpClient?
    answer: Not per request. It is designed to be long-lived and shared; disposing one per call exhausts sockets. Use a single static instance or IHttpClientFactory.
  - question: Does this happen with async code?
    answer: Often. Disposing something while an unawaited operation is still running is the classic case, which is why CS4014 and this exception tend to appear together.
---

```csharp Program.cs
var reader = new StringReader("hello");
reader.Dispose();

Console.WriteLine(reader.ReadToEnd());
```

```output
Unhandled exception. System.ObjectDisposedException: Cannot read from a closed TextReader.
   at System.IO.StringReader.ThrowObjectDisposedException_ReaderClosed()
   at System.IO.StringReader.ReadToEnd()
   at Program.<Main>$(String[] args) in Program.cs:line 4
```

The object is still there — the reference is perfectly valid. What is gone is the resource
behind it, and the type checks a flag and refuses.

## Cause 1 · the using block ended

```csharp Program.cs
string contents;

using (var reader = new StringReader("line one"))
{
    contents = reader.ReadToEnd();
}

Console.WriteLine($"read inside, used outside: {contents}");

try
{
    StringReader escaped;
    using (escaped = new StringReader("line two")) { }
    Console.WriteLine(escaped.ReadToEnd());
}
catch (ObjectDisposedException)
{
    Console.WriteLine("using the reader after the block threw");
}
```

```output
read inside, used outside: line one
using the reader after the block threw
```

The first pattern is the correct one: do the reading **inside** the block and keep the
**data** outside.

The second shows what the error actually means — the variable survives the block, and the
object it points at has been disposed.

## Cause 2 · returning the object itself

```csharp Program.cs
Console.WriteLine($"data: {ReadData()}");

try
{
    var reader = BadReader();
    Console.WriteLine(reader.ReadToEnd());
}
catch (ObjectDisposedException)
{
    Console.WriteLine("the returned reader was already disposed");
}

static string ReadData()
{
    using var reader = new StringReader("good: returned the data");
    return reader.ReadToEnd();
}

static StringReader BadReader()
{
    using var reader = new StringReader("bad: returned the object");
    return reader;
}
```

```output
data: good: returned the data
the returned reader was already disposed
```

`BadReader` disposes the reader **as it returns**. The caller receives a valid reference to
a dead object.

Two correct answers: return the data, as `ReadData` does, or return the undisposed object
and make the caller responsible for disposing it. What you cannot do is both.

## Cause 3 · a using declaration's scope

```csharp Program.cs
Console.WriteLine(First());
Console.WriteLine(Second());

static string First()
{
    using var reader = new StringReader("disposed at the end of First");
    return reader.ReadToEnd();
}

static string Second()
{
    string result;

    {
        using var reader = new StringReader("disposed at the inner brace");
        result = reader.ReadToEnd();
    }

    return result;
}
```

```output
disposed at the end of First
disposed at the inner brace
```

A `using` **declaration** — no parentheses, no braces of its own — disposes at the end of
the enclosing block. That is later than a `using` statement, and it is the point of the
shorter form.

Wrapping it in extra braces, as `Second` does, narrows the lifetime deliberately.

## HttpClient is the famous exception

```csharp Program.cs
Console.WriteLine($"shared client is still usable: {Shared.BaseAddress is null}");

static class Shared
{
    public static readonly HttpClient Client = new();

    public static Uri? BaseAddress => Client.BaseAddress;
}
```

```output
shared client is still usable: True
```

`HttpClient` implements `IDisposable`, and wrapping each request in a `using` is a
well-known mistake. A disposed client leaves its socket in `TIME_WAIT`, and a busy service
runs out of ports.

It is built to be **long-lived and shared**. Use one static instance, or
`IHttpClientFactory` in an application with dependency injection.

## What to dispose, and when

| Object | Pattern |
| --- | --- |
| `FileStream`, `StreamReader` | `using`, as tightly as possible |
| A database connection | `using`, per operation |
| `HttpClient` | **Long-lived and shared** — do not dispose per call |
| Something you return | The caller disposes it, not you |
| A `CancellationTokenSource` | `using`, after everything using the token has finished |
| An injected dependency | The container disposes it |

The last two cause most of the real cases. Disposing a token source while an operation
still holds its token, or disposing something the container also disposes, both produce
this exception far from the code that caused it.
