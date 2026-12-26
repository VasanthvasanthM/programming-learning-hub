---
title: Parameters, defaults and named arguments in C#
description: Optional parameters with default values, calling by name instead of position, and the versioning trap that makes defaults risky across a library boundary.
kind: lesson
track: csharp
block: D · Methods
order: 24
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Give a parameter a default and callers may omit it. Name arguments at the call site to pass them out of order or to skip optional ones. Both are compile-time features, which is what makes changing a default across a library boundary dangerous.
faq:
  - question: Why must defaults come last?
    answer: Because arguments are matched by position, so an optional parameter followed by a required one could never be omitted. The compiler rejects it rather than letting you write something unusable.
  - question: Can a default be any value?
    answer: No, it must be a compile-time constant, default(T), or new() for a value type. DateTime.Now cannot be a default, which is why you see null defaults with the real value computed inside.
  - question: Why is changing a default dangerous in a library?
    answer: Because the value is baked into the CALLER at compile time. A caller that is not recompiled keeps passing the old default, so your library sees a value you thought you had changed.
  - question: Named arguments or an options object?
    answer: Named arguments for two or three optional values. An options object once there are more, or once the set keeps growing — adding a property breaks nobody, and it reads better at the call site.
---

C# has optional parameters and named arguments. Go has neither, which is the main
reason its equivalent lesson is about workarounds.

## Default values

```csharp Program.cs
Console.WriteLine(Greet("Ada"));
Console.WriteLine(Greet("Ada", "Hi"));
Console.WriteLine(Connect("example.com"));
Console.WriteLine(Connect("example.com", 443));
Console.WriteLine(Connect("example.com", 443, false));

string Greet(string name, string greeting = "Hello") => $"{greeting}, {name}";

string Connect(string host, int port = 80, bool secure = true)
    => $"{host}:{port} secure={secure}";
```

```output
Hello, Ada
Hi, Ada
example.com:80 secure=True
example.com:443 secure=True
example.com:443 secure=False
```

A parameter with `= value` may be omitted. **Defaults must come last** — a required
parameter after an optional one is `CS1737`, because it could never be reached.

## Named arguments

```csharp Program.cs
Console.WriteLine(Connect("example.com", secure: false));
Console.WriteLine(Connect(port: 8080, host: "localhost"));
Console.WriteLine(Connect("example.com", 443, secure: false));

string Connect(string host, int port = 80, bool secure = true)
    => $"{host}:{port} secure={secure}";
```

```output
example.com:80 secure=False
localhost:8080 secure=True
example.com:443 secure=False
```

The first call skips `port` entirely and sets only `secure` — which positional
arguments cannot do.

The second passes both **out of order**, because naming them removes the dependence on
position.

Named arguments also make a call readable when the value alone is meaningless:

```csharp Program.cs
Console.WriteLine(Resize(100, 50, true, false));
Console.WriteLine(Resize(width: 100, height: 50, preserveAspect: true, upscale: false));

string Resize(int width, int height, bool preserveAspect, bool upscale)
    => $"{width}x{height} aspect={preserveAspect} upscale={upscale}";
```

```output
100x50 aspect=True upscale=False
100x50 aspect=True upscale=False
```

Same call, twice. The first makes a reader count arguments to work out which `bool` is
which; the second does not.

## What can be a default

```csharp Program.cs
Console.WriteLine(WithConstants());
Console.WriteLine(WithTimeout());
Console.WriteLine(WithTimeout(TimeSpan.FromSeconds(5)));

string WithConstants(int count = 3, string label = "none", bool flag = false, double ratio = 1.5)
    => $"{count} {label} {flag} {ratio}";

string WithTimeout(TimeSpan? timeout = null)
{
    var actual = timeout ?? TimeSpan.FromSeconds(30);
    return $"timeout {actual.TotalSeconds}s";
}
```

```output
3 none False 1.5
timeout 30s
timeout 5s
```

A default must be a **compile-time constant**, `default(T)`, or `new()` for a value
type. So `TimeSpan.FromSeconds(30)` cannot be one.

The pattern above is how you work round that: make the parameter nullable with a
`null` default, and compute the real default inside. `timeout ?? …` is one line and it
also lets a caller say "give me the default" explicitly.

## The versioning trap

:::warning
A default value is baked into the **caller** at compile time, not read from the method.
Change the default in a library and every caller that is not recompiled keeps passing
the old value — so your method receives a default you believe you changed.
:::

That is the single reason to be careful with optional parameters on a public API. Inside
one project, where everything recompiles together, it is a non-issue.

The safe alternative for a library is an overload:

```csharp Program.cs
Console.WriteLine(Api.Fetch("/users"));
Console.WriteLine(Api.Fetch("/users", 60));

static class Api
{
    public static string Fetch(string path) => Fetch(path, 30);

    public static string Fetch(string path, int timeoutSeconds)
        => $"GET {path} ({timeoutSeconds}s)";
}
```

```output
GET /users (30s)
GET /users (60s)
```

The default now lives **inside** the one-argument overload, so changing it changes
behaviour for every caller immediately, recompiled or not.

| Approach | Default lives in | Changing it affects old callers |
| --- | --- | --- |
| Optional parameter | the **caller** | only after recompiling |
| Overload | the **method** | immediately |
| Options object | the method | immediately |

## An options object, when there are many

```csharp Program.cs
Console.WriteLine(Start(new ServerOptions()));
Console.WriteLine(Start(new ServerOptions { Port = 9000, Verbose = true }));

string Start(ServerOptions options)
    => $"{options.Host}:{options.Port} verbose={options.Verbose} retries={options.Retries}";

class ServerOptions
{
    public string Host { get; init; } = "localhost";
    public int Port { get; init; } = 8080;
    public bool Verbose { get; init; }
    public int Retries { get; init; } = 3;
}
```

```output
localhost:8080 verbose=False retries=3
localhost:9000 verbose=True retries=3
```

Once there are more than two or three settings, this reads better and versions better.
The defaults are property initialisers, so they live in the type and apply immediately;
adding a property breaks no caller.

Note `init` rather than `set` — the properties can be set in the initialiser and not
afterwards.

## Why it works

Optional parameters and named arguments are both resolved **at compile time**. The
compiler rewrites

```
Connect("example.com", secure: false)
```

into

```
Connect("example.com", 80, false)
```

filling in the default and reordering the named argument. Nothing about either survives
into the compiled code.

That rewriting explains the versioning trap exactly: the `80` is now a literal in the
caller's assembly. The method no longer has any say in it.

It also explains two smaller rules:

- **Defaults must be constants**, because the compiler has to write the value into the
  call site. There is nowhere to run `DateTime.Now`.
- **Named arguments must still satisfy every required parameter**, because the rewrite
  has to produce a complete positional call.

Go took the opposite route and has none of this — no defaults, no named arguments, no
overloading — so its equivalent lesson is about the options-struct and functional-options
patterns instead. C# has those patterns too, and they are still the right answer once
the settings outgrow a parameter list.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A required parameter after an optional one | `CS1737` | Put optional ones last |
| A non-constant default | `CS1736` | Nullable parameter, compute inside |
| Changing a library default | Old callers keep the old value | An overload |
| Positional `bool` arguments | A reader cannot tell them apart | Name them at the call |
| Five optional parameters | A call nobody can read | An options object |

## Practice

```csharp Program.cs
Console.WriteLine(Log("hello"));
Console.WriteLine(Log("hello", prefix: ">> "));
Console.WriteLine(Log(message: "hello", upper: true));

string Log(string message, string prefix = "[info] ", bool upper = false)
    => prefix + (upper ? message.ToUpper() : message);
```

<details><summary>What does each call print?</summary>

```
[info] hello
>> hello
[info] HELLO
```

The first uses both defaults. The second names `prefix` and keeps the `upper` default.
The third **skips** `prefix` and sets only `upper` — which naming is the only way to do.

</details>

```csharp Program.cs
Console.WriteLine(Delay());

string Delay(TimeSpan? wait = null)
{
    var actual = wait ?? TimeSpan.FromMinutes(1);
    return $"waiting {actual.TotalSeconds} seconds";
}
```

<details><summary>Why is the parameter nullable rather than defaulting to one minute?</summary>

It prints `waiting 60 seconds`.

`TimeSpan.FromMinutes(1)` is a method call, not a compile-time constant, so it cannot
be a default value — that is `CS1736`. Making the parameter `TimeSpan?` with a `null`
default and resolving it inside is the standard way round.

It has a bonus: the real default now lives in the method, so it is not baked into
callers and can be changed without recompiling them.

</details>

:::keypoints
- Optional parameters must come last, and their defaults must be compile-time
  constants.
- Named arguments let you skip optional parameters and pass out of order.
- A default is baked into the **caller** — changing it in a library needs a recompile.
- Use an overload, or an options object, when the default must live in the method.
- Name `bool` arguments at the call site; positional flags are unreadable.
:::
