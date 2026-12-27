---
title: Interfaces in C#
description: Declaring a contract, implementing it, why C# requires you to say so where Go does not, and when to choose an interface over an abstract class.
kind: lesson
track: csharp
block: F · Classes and objects
order: 39
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: An interface declares members with no implementation, and a type must say explicitly that it implements one. A class can implement any number of interfaces but derive from only one class, which is the main reason to prefer an interface.
faq:
  - question: Interface or abstract class?
    answer: An interface when you only need a contract, or when implementers already have a base class. An abstract class when you also want shared state or a shared implementation, which an interface cannot hold.
  - question: Why must C# declare that a type implements an interface?
    answer: Because C# checks conformance at compile time against a named contract. Go checks structurally — any type with the right methods satisfies an interface without saying so — which is more flexible and less discoverable.
  - question: What is explicit implementation for?
    answer: Implementing a member so it is only reachable through the interface, not on the type itself. It resolves name clashes between two interfaces and keeps an implementation detail off the public surface.
  - question: Can an interface have a body now?
    answer: Yes, default interface methods arrived in C# 8. They are useful for adding a member to a shipped interface without breaking implementers, and are not a substitute for an abstract class.
---

An interface is a contract: member signatures with no implementation.

:::syntax
```csharp
interface IGreeter { string Greet(string name); }

class English : IGreeter            // must SAY it implements
{
    public string Greet(string name) => $"Hello, {name}";
}
```
:::

## Declaring and implementing

```csharp Program.cs
IGreeter[] greeters = { new English(), new French() };

foreach (var greeter in greeters)
{
    Console.WriteLine(greeter.Greet("Ada"));
}

Console.WriteLine(Welcome(new English(), "Grace"));

string Welcome(IGreeter greeter, string name) => $">> {greeter.Greet(name)}";

interface IGreeter
{
    string Greet(string name);
}

class English : IGreeter
{
    public string Greet(string name) => $"Hello, {name}";
}

class French : IGreeter
{
    public string Greet(string name) => $"Bonjour, {name}";
}
```

```output
Hello, Ada
Bonjour, Ada
>> Hello, Grace
```

`Welcome` takes the **interface**, so it works with anything implementing it — including
types written later, in other assemblies, that it has never heard of.

Interface members are implicitly `public` and `abstract`, so you write neither keyword
in the interface and must write `public` in the class.

## C# requires you to say so

```csharp Program.cs
Console.WriteLine(Describe(new Implements()));
Console.WriteLine(new HasTheMethod().Greet("Ada"));

string Describe(IGreeter greeter) => greeter.Greet("Ada");

interface IGreeter
{
    string Greet(string name);
}

class Implements : IGreeter
{
    public string Greet(string name) => $"declared: hello {name}";
}

class HasTheMethod
{
    public string Greet(string name) => $"undeclared: hello {name}";
}
```

```output
declared: hello Ada
undeclared: hello Ada
```

Both classes have the method. Only `Implements` can be passed to `Describe` —
`Describe(new HasTheMethod())` is `CS1503`, because it never said it implements
`IGreeter`.

:::tip
This is the biggest structural difference from Go. Go checks interfaces
**structurally**: any type with the right methods satisfies the interface, with no
declaration. That lets you satisfy an interface defined in a package you have never
seen. C# checks **nominally** — you name the contract — which is more discoverable and
less flexible.
:::

## Several interfaces at once

```csharp Program.cs
var file = new TextFile("notes.txt");

Console.WriteLine(file.Read());
Console.WriteLine(Save(file, "new content"));
Console.WriteLine(file.Read());

string Save(IWritable target, string content)
{
    target.Write(content);
    return "saved";
}

interface IReadable { string Read(); }
interface IWritable { void Write(string content); }

class TextFile : IReadable, IWritable
{
    private string contents = "original";

    public TextFile(string name) => Name = name;

    public string Name { get; }

    public string Read() => $"{Name}: {contents}";

    public void Write(string content) => contents = content;
}
```

```output
notes.txt: original
saved
notes.txt: new content
```

A class may implement **any number** of interfaces and derive from only **one** class.
That asymmetry is the main practical argument for interfaces: a type that already has a
base class can still satisfy a contract.

`Save` takes `IWritable` and so cannot read — the interface narrows what the method can
do, which is a design benefit rather than a limitation.

## Explicit implementation

```csharp Program.cs
var logger = new Logger();

Console.WriteLine(logger.Write("direct"));

IFormatter formatter = logger;
Console.WriteLine(formatter.Format("through the interface"));

interface IFormatter
{
    string Format(string input);
}

class Logger : IFormatter
{
    public string Write(string message) => $"[log] {message}";

    string IFormatter.Format(string input) => $"[formatted] {input}";
}
```

```output
[log] direct
[formatted] through the interface
```

`string IFormatter.Format(...)` is an **explicit** implementation — no `public`, and
prefixed with the interface name. It is reachable only through the interface, so
`logger.Format(...)` does not compile.

Two uses: keeping an implementation detail off the public surface, and resolving a clash
when two interfaces declare the same member.

## Default interface methods

```csharp Program.cs
IGreeter[] greeters = { new Minimal(), new Custom() };

foreach (var greeter in greeters)
{
    Console.WriteLine(greeter.Greet("Ada"));
    Console.WriteLine($"  farewell: {greeter.Farewell("Ada")}");
}

interface IGreeter
{
    string Greet(string name);

    string Farewell(string name) => $"Goodbye, {name}";
}

class Minimal : IGreeter
{
    public string Greet(string name) => $"Hi {name}";
}

class Custom : IGreeter
{
    public string Greet(string name) => $"Greetings {name}";
    public string Farewell(string name) => $"Until next time, {name}";
}
```

```output
Hi Ada
  farewell: Goodbye, Ada
Greetings Ada
  farewell: Until next time, Ada
```

`Farewell` has a **body** in the interface. `Minimal` did not implement it and got the
default; `Custom` replaced it.

That exists so a shipped interface can gain a member without breaking every implementer.
It is not a substitute for an abstract class — an interface still holds no state.

## Interface or abstract class

```csharp Program.cs
Shape[] shapes = { new Circle(2), new Square(3) };

foreach (var shape in shapes)
{
    Console.WriteLine($"{shape.Describe()} — drawn {shape.DrawCount} times");
    shape.Draw();
    shape.Draw();
    Console.WriteLine($"  now {shape.DrawCount}");
}

abstract class Shape
{
    public int DrawCount { get; private set; }

    public void Draw() => DrawCount++;

    public abstract double Area();

    public string Describe() => $"{GetType().Name} of area {Area():F1}";
}

class Circle : Shape
{
    public Circle(double r) => R = r;
    public double R { get; }
    public override double Area() => Math.PI * R * R;
}

class Square : Shape
{
    public Square(double s) => S = s;
    public double S { get; }
    public override double Area() => S * S;
}
```

```output
Circle of area 12.6 — drawn 0 times
  now 2
Square of area 9.0 — drawn 0 times
  now 2
```

`Shape` holds **state** — `DrawCount` — and a shared implementation of `Draw`. An
interface cannot do either.

| Want | Use |
| --- | --- |
| A contract only | `interface` |
| Implementers that already have a base class | `interface` |
| Several contracts on one type | `interface` |
| Shared state | `abstract class` |
| Shared implementation plus required members | `abstract class` |
| To add a member without breaking implementers | `interface` with a default |

The usual advice: **start with an interface**, and move to an abstract class when you
find yourself duplicating implementation across implementers.

## Why it works

An interface compiles to a type with no implementation and a method table layout. A class
implementing it carries a map from the interface's slots to its own methods, and a call
through the interface looks up that map at runtime.

That mapping is built at compile time from the **declaration**, which is why C# requires
you to name the interface. Go builds its equivalent dynamically by matching method
signatures, which is why a Go type can satisfy an interface it has never heard of — and
why Go cannot tell you at the declaration site that it does.

Neither approach is better in general. Nominal typing makes the contract discoverable and
the error message precise; structural typing means a package can define an interface
describing what it needs and accept anything that fits, which is why Go's `io.Reader` is
satisfied by types written years before it.

Two C# conventions worth following: interface names start with `I`, and an interface
should be **small**. `io.Reader` has one method and is the most-implemented interface in
Go; `IDisposable` has one and is the most-implemented in .NET. A ten-method interface is
usually several interfaces.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Having the methods but not declaring the interface | `CS1503` at the call | Add `: IThing` |
| `public` on an interface member | `CS0106` — they are public already | Remove it |
| Omitting `public` in the implementing class | `CS0737` — cannot implement non-publicly | Add `public` |
| An interface where shared state is needed | Interfaces hold no state | `abstract class` |
| A ten-member interface | Nothing can implement it partially | Several small ones |

## Practice

```csharp Program.cs
var items = new IPriced[] { new Book(12.50m), new Ticket(8m) };

Console.WriteLine(items.Sum(i => i.Price));

interface IPriced
{
    decimal Price { get; }
}

class Book : IPriced
{
    public Book(decimal price) => Price = price;
    public decimal Price { get; }
}

class Ticket : IPriced
{
    public Ticket(decimal price) => Price = price;
    public decimal Price { get; }
}
```

<details><summary>Can an interface declare a property?</summary>

Yes — it prints `20.50`.

An interface can declare properties, indexers and events as well as methods. What it
declares is the **accessor signature**: `decimal Price { get; }` means implementers must
provide a getter, and they may add a setter if they wish.

`items.Sum(i => i.Price)` works because every element is guaranteed to have one.

</details>

```csharp Program.cs
var worker = new Worker();

Console.WriteLine(worker.Work());

IStoppable stoppable = worker;
Console.WriteLine(stoppable.Stop());

interface IStoppable
{
    string Stop();
}

class Worker : IStoppable
{
    public string Work() => "working";

    string IStoppable.Stop() => "stopped";
}
```

<details><summary>Why can worker.Stop() not be called directly?</summary>

It prints `working` then `stopped`.

`Stop` is implemented **explicitly** — `string IStoppable.Stop()` — so it exists only on
the interface, not on `Worker`. Calling `worker.Stop()` is
`CS1061: 'Worker' does not contain a definition for 'Stop'`.

That is deliberate: it keeps `Stop` off the type's public surface while still satisfying
the contract. Cast to the interface, as the example does, to reach it.

</details>

:::keypoints
- An interface is a contract; a type must **declare** that it implements one.
- Go checks interfaces structurally, C# nominally — that is the big difference.
- Any number of interfaces, only one base class.
- Explicit implementation hides a member behind the interface.
- Start with an interface; use an abstract class when you need shared state.
:::
