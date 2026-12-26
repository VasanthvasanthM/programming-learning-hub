---
title: using and IDisposable in C#
description: Releasing a file handle or a connection reliably, the difference between the statement and declaration forms, and why the scope you choose matters.
kind: lesson
track: csharp
block: E · Errors and files
order: 33
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: using guarantees Dispose is called when the scope ends, even if an exception is thrown. The braced form ends at its closing brace; the declaration form ends at the enclosing block, which is usually what you want and occasionally a bug.
faq:
  - question: What is the difference between using (x = …) and using var x = …?
    answer: Scope. The braced form disposes at its own closing brace; the declaration form disposes at the end of the enclosing block. Use the braced form when you need the resource released before later code runs.
  - question: Does using call Dispose even on an exception?
    answer: Yes. It compiles to a try/finally, so Dispose runs whether the block completes, returns early, or throws. That is the whole reason it exists.
  - question: What needs disposing?
    answer: Anything holding an unmanaged resource — files, network connections, database connections, locks, cancellation registrations. The compiler tells you: if a type implements IDisposable, dispose it.
  - question: What is await using for?
    answer: Types implementing IAsyncDisposable, whose cleanup is itself asynchronous — flushing a stream over a network, for instance. It is the same guarantee with an awaited DisposeAsync.
---

`using` guarantees that `Dispose` is called when the scope ends — including when an
exception is thrown.

:::syntax
```csharp
using (var x = new Thing()) { }   // disposed at THIS closing brace
using var y = new Thing();        // disposed at the ENCLOSING block's end
await using var z = new Thing();  // for IAsyncDisposable
```
:::

## The guarantee

```csharp Program.cs
Console.WriteLine(Run(false));
Console.WriteLine(Run(true));

string Run(bool fail)
{
    using (var resource = new Tracked("worker"))
    {
        if (fail)
        {
            return "returned early";
        }
        return "completed";
    }
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"  opened {name}");
    }

    public void Dispose() => Console.WriteLine($"  disposed {name}");
}
```

```output
  opened worker
  disposed worker
completed
  opened worker
  disposed worker
returned early
```

`Dispose` ran on both paths, including the early `return`. It also runs when an
exception passes through:

```csharp Program.cs
try
{
    using (var resource = new Tracked("worker"))
    {
        throw new InvalidOperationException("something broke");
    }
}
catch (InvalidOperationException ex)
{
    Console.WriteLine($"caught: {ex.Message}");
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

```output
opened worker
disposed worker
caught: something broke
```

Note the order: **disposed before caught**. The resource is released as the stack
unwinds, before the handler runs.

## The two forms, and why the scope matters

```csharp Program.cs
using (var first = new Tracked("braced"))
{
    Console.WriteLine("  inside the braced using");
}
Console.WriteLine("after the braced using — already disposed");

Scope();

void Scope()
{
    using var second = new Tracked("declared");
    Console.WriteLine("  inside the method");
    Console.WriteLine("  still alive here");
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

```output
opened braced
  inside the braced using
disposed braced
after the braced using — already disposed
opened declared
  inside the method
  still alive here
disposed declared
```

The **braced** form disposed at its own closing brace, before the next line ran. The
**declaration** form stayed alive to the end of the method.

:::warning
That difference bites with files. `using var writer = new StreamWriter(path);` keeps the
file open until the end of the enclosing block, so reading it back in the same scope
fails with `IOException: The process cannot access the file because it is being used by
another process` — even after `Flush()`. The **handle** is what blocks, not the buffer.
Use the braced form when you need the resource released before later code runs.
:::

## Several at once

```csharp Program.cs
using (var outer = new Tracked("outer"))
using (var inner = new Tracked("inner"))
{
    Console.WriteLine("  both open");
}

Console.WriteLine("both closed");

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

```output
opened outer
opened inner
  both open
disposed inner
disposed outer
both closed
```

Stacked `using` statements need braces only on the last. They dispose in **reverse**
order — inner first — which is what you want when the second resource depends on the
first.

## Writing a disposable type

```csharp Program.cs
using (var connection = new FakeConnection("db"))
{
    Console.WriteLine(connection.Query("SELECT 1"));
}

try
{
    var leaked = new FakeConnection("leaky");
    leaked.Dispose();
    Console.WriteLine(leaked.Query("SELECT 1"));
}
catch (ObjectDisposedException ex)
{
    Console.WriteLine($"caught: {ex.GetType().Name}");
}

class FakeConnection : IDisposable
{
    private readonly string name;
    private bool disposed;

    public FakeConnection(string name) => this.name = name;

    public string Query(string sql)
    {
        ObjectDisposedException.ThrowIf(disposed, this);
        return $"{name}: {sql} -> 1 row";
    }

    public void Dispose()
    {
        if (!disposed)
        {
            disposed = true;
        }
    }
}
```

```output
db: SELECT 1 -> 1 row
caught: ObjectDisposedException
```

Two conventions in that type. `Dispose` must be **safe to call twice**, which the
`disposed` flag handles. And methods on a disposed object should throw
`ObjectDisposedException` rather than behaving unpredictably —
`ObjectDisposedException.ThrowIf` is the one-line helper for that.

## using versus finally

```csharp Program.cs
Console.WriteLine(WithUsing());
Console.WriteLine(WithFinally());

string WithUsing()
{
    using var resource = new Tracked("using");
    return "done";
}

string WithFinally()
{
    var resource = new Tracked("finally");
    try
    {
        return "done";
    }
    finally
    {
        resource.Dispose();
    }
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

```output
opened using
disposed using
done
opened finally
disposed finally
done
```

Identical behaviour — because `using` **compiles to** the second form. It is shorter and
cannot forget the `Dispose`, which is the whole point.

Go's `defer` solves the same problem, with one notable difference: `defer` fires at the
end of the **function** regardless of blocks, so Go's equivalent of the braced form needs
a separate function. C#'s two forms let you choose the scope in place.

## Why it works

`using (var x = new T()) { body }` compiles to:

```csharp
var x = new T();
try { body }
finally { if (x != null) ((IDisposable)x).Dispose(); }
```

That is the entire feature. Everything on this page follows from it:

- **Dispose runs on every path**, because `finally` does.
- **It runs before an outer `catch`**, because the unwinding passes through the `finally`
  first.
- **Stacked usings dispose in reverse**, because they nest as nested `try` blocks.
- **The declaration form lives longer**, because the compiler puts the `finally` at the
  end of the enclosing block rather than at a brace of its own.

What `Dispose` is actually for is **unmanaged** resources — file handles, sockets,
database connections, OS locks. The garbage collector reclaims managed memory on its own
schedule, which is fine for objects and far too late for a file handle somebody else is
waiting on. `Dispose` is how you say "release it now".

A finaliser exists as a backstop for types that wrap unmanaged memory directly, but it
runs whenever the collector gets round to it, which may be never. That is why the rule is
simply: **if a type implements `IDisposable`, dispose it** — the compiler and the
analysers will tell you which ones do.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not disposing at all | Handles leak; on Windows files stay locked | `using` |
| `using var` where you need early release | The file is still open on the next line | The braced form |
| `Dispose` that is not safe to call twice | Unpredictable second call | A `disposed` flag |
| No `ObjectDisposedException` on a used-after-dispose | Odd behaviour instead of a clear failure | `ObjectDisposedException.ThrowIf` |
| Relying on a finaliser | It may never run | Dispose explicitly |

## Practice

```csharp Program.cs
Demo();

void Demo()
{
    using var a = new Tracked("a");

    using (var b = new Tracked("b"))
    {
        Console.WriteLine("  both open");
    }

    Console.WriteLine("  only a open");
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

<details><summary>In what order is everything disposed?</summary>

```
opened a
opened b
  both open
disposed b
  only a open
disposed a
```

`b` used the braced form and was disposed at its closing brace. `a` used the declaration
form and survived until the method returned.

That is the practical reason to know both: the scope is the choice you are making.

</details>

```csharp Program.cs
try
{
    Work();
}
catch (Exception ex)
{
    Console.WriteLine($"handler: {ex.Message}");
}

void Work()
{
    using var resource = new Tracked("job");
    throw new InvalidOperationException("failed mid-job");
}

class Tracked : IDisposable
{
    private readonly string name;

    public Tracked(string name)
    {
        this.name = name;
        Console.WriteLine($"opened {name}");
    }

    public void Dispose() => Console.WriteLine($"disposed {name}");
}
```

<details><summary>Does the resource get disposed when the method throws?</summary>

Yes — and **before** the handler runs:

```
opened job
disposed job
handler: failed mid-job
```

`using` compiles to a `try`/`finally`, and the `finally` executes as the exception
unwinds past it. That reliability is the entire reason to prefer it over calling
`Dispose` yourself at the end of a method, which an exception would skip.

</details>

:::keypoints
- `using` compiles to `try`/`finally`, so `Dispose` runs on every path.
- The braced form disposes at its own brace; `using var` at the enclosing block's end.
- Stacked `using` statements dispose in reverse order.
- `Dispose` must be safe to call twice; throw `ObjectDisposedException` after it.
- If a type implements `IDisposable`, dispose it — do not rely on a finaliser.
:::
