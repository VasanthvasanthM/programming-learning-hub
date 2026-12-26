---
title: Constructors and object initialisers in C#
description: Writing a constructor, chaining to another with this, calling the base class, and the primary-constructor shorthand that replaces most of it.
kind: lesson
track: csharp
block: F · Classes and objects
order: 37
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A constructor has the class's name and no return type. Chain to another with this(...), to a base class with base(...), and use a primary constructor for the common case where parameters simply become state.
faq:
  - question: What is a primary constructor?
    answer: Parameters written after the class name, available throughout the body. It removes the boilerplate of a constructor that only assigns its parameters to fields, and arrived for classes in C# 12.
  - question: Do I get a constructor for free?
    answer: Only if you write none at all — then you get a parameterless one. Declare any constructor and the free one disappears, which is why adding one can break code that used new T().
  - question: Constructor or object initialiser?
    answer: A constructor for values the object cannot exist without, and init-only properties for optional ones. required makes the compiler check the initialiser covers everything.
  - question: Why should a constructor not call a virtual method?
    answer: Because the derived class's constructor has not run yet, so the override will see uninitialised fields. It compiles and produces a bug that looks impossible.
---

A constructor has the class's name, no return type, and runs when the object is created.

## The basic shape

```csharp Program.cs
var account = new Account("Ada", 100);

Console.WriteLine(account.Describe());

class Account
{
    private readonly string owner;
    private decimal balance;

    public Account(string owner, decimal balance)
    {
        this.owner = owner;
        this.balance = balance;
    }

    public string Describe() => $"{owner}: {balance}";
}
```

```output
Ada: 100
```

The `this.` is required here because each parameter hides the field of the same name.

## Primary constructors

Most constructors only assign their parameters to state. C# 12 made that a one-liner:

```csharp Program.cs
var account = new Account("Ada", 100);
Console.WriteLine(account.Describe());

var point = new Point(3, 4);
Console.WriteLine(point.Describe());

class Account(string owner, decimal balance)
{
    public string Describe() => $"{owner}: {balance}";
}

class Point(int x, int y)
{
    public int X { get; } = x;
    public int Y { get; } = y;

    public string Describe() => $"({X}, {Y})";
}
```

```output
Ada: 100
(3, 4)
```

The parameters after the class name are in scope throughout the body. `Account` uses
them directly; `Point` promotes them to public properties with `= x`.

:::warning
A primary constructor parameter is **not** automatically a property. `account.owner` does
not exist — only code inside the class can see it. Assign it to a property, as `Point`
does, when callers need to read it.
:::

A `record` does promote them automatically, which is the main difference between
`record Point(int X, int Y)` and `class Point(int x, int y)`.

## Chaining with this

```csharp Program.cs
Console.WriteLine(new Server().Describe());
Console.WriteLine(new Server("example.com").Describe());
Console.WriteLine(new Server("example.com", 443).Describe());

class Server
{
    private readonly string host;
    private readonly int port;

    public Server() : this("localhost", 80) { }

    public Server(string host) : this(host, 80) { }

    public Server(string host, int port)
    {
        this.host = host;
        this.port = port;
        Console.WriteLine("  (the real constructor ran)");
    }

    public string Describe() => $"{host}:{port}";
}
```

```output
  (the real constructor ran)
localhost:80
  (the real constructor ran)
example.com:80
  (the real constructor ran)
example.com:443
```

`: this(...)` delegates to another constructor, which runs **first**. One constructor
does the real work and the others supply defaults — so validation lives in exactly one
place.

This is the alternative to optional parameters that lesson 24 recommended for a library,
because the defaults live in the method rather than being baked into callers.

## Calling the base class

```csharp Program.cs
var dog = new Dog("Rex", "corgi");
Console.WriteLine(dog.Describe());

class Animal
{
    protected Animal(string name)
    {
        Name = name;
        Console.WriteLine($"  Animal constructor: {name}");
    }

    public string Name { get; }
}

class Dog : Animal
{
    public Dog(string name, string breed) : base(name)
    {
        Breed = breed;
        Console.WriteLine($"  Dog constructor: {breed}");
    }

    public string Breed { get; }

    public string Describe() => $"{Name} the {Breed}";
}
```

```output
  Animal constructor: Rex
  Dog constructor: corgi
Rex the corgi
```

The base constructor runs **before** the derived one, always. `base(name)` passes what
`Animal` needs, and `Dog` sets its own state afterwards.

## The free constructor disappears

```csharp Program.cs
var free = new NoConstructor();
Console.WriteLine(free.Value);

var explicitly = new HasConstructor(5);
Console.WriteLine(explicitly.Value);

class NoConstructor
{
    public int Value { get; set; } = 1;
}

class HasConstructor
{
    public HasConstructor(int value) => Value = value;

    public int Value { get; }
}
```

```output
1
5
```

`NoConstructor` has a parameterless constructor you did not write — the compiler
supplies one when you declare none.

Declare **any** constructor and that free one is gone. `new HasConstructor()` does not
compile, which is why adding a constructor to an existing class can break callers that
used `new T()`.

## Object initialisers

```csharp Program.cs
var order = new Order
{
    Id = 1,
    Customer = "Ada",
    Items = { "pens", "pads" },
};

Console.WriteLine($"{order.Id} {order.Customer} [{string.Join(",", order.Items)}]");

class Order
{
    public required int Id { get; init; }
    public required string Customer { get; init; }
    public List<string> Items { get; } = new();
}
```

```output
1 Ada [pens,pads]
```

The initialiser runs **after** the constructor, setting properties by name. `required`
makes the compiler check that `Id` and `Customer` are both present.

Note `Items = { ... }` with no `new` — that is a **collection initialiser**, which adds
to the existing list rather than replacing it. It works because `Items` is get-only.

## Why it works

A constructor is a method named `.ctor` that the runtime calls after allocating the
object. `new T(args)` is two steps: allocate, then invoke the constructor.

The base-before-derived order is forced by the runtime. A derived constructor's first
action is always a call to a base constructor — `base()` if you write nothing — so the
chain runs from the root down. Fields initialised with `= value` run at the point their
class's constructor begins, which is why a derived field is still unset while the base
constructor is running.

That last fact is the reason a constructor must not call a **virtual** method. The call
dispatches to the override, which runs before the derived constructor has initialised
anything it needs — producing null fields in a method that cannot possibly see a null.
It compiles, it looks correct, and it is a genuine trap.

The disappearing parameterless constructor is a source-compatibility hazard worth
knowing. A library that ships `class Options { }` with no constructor has promised
`new Options()`; adding `Options(string name)` silently breaks every caller. Adding
`Options() { }` back alongside it restores the promise.

Primary constructors are compile-time sugar: the parameters become hidden fields if they
are used outside the initialisers, and nothing at all if they are only used to set
properties. That is why a primary-constructor parameter is in scope but not visible to
callers.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding a constructor to an existing class | `new T()` stops compiling for callers | Add a parameterless one too |
| Expecting a primary parameter to be a property | `obj.param` does not exist | Assign it: `public int X { get; } = x;` |
| Calling a virtual method from a constructor | The override sees uninitialised fields | Call it after construction |
| Duplicating validation in each constructor | Drifts apart | Chain with `: this(...)` |
| `Items = new() { ... }` on a get-only property | Will not compile | `Items = { ... }` |

## Practice

```csharp Program.cs
var a = new Thing();
Console.WriteLine($"{a.First} {a.Second}");

class Thing
{
    public Thing() : this("default") { }

    public Thing(string first)
    {
        First = first;
        Second = first.ToUpper();
    }

    public string First { get; }
    public string Second { get; }
}
```

<details><summary>What is printed?</summary>

`default DEFAULT`.

`new Thing()` ran the parameterless constructor, whose `: this("default")` delegated to
the one-argument version — and that did the real work before the (empty) body of the
first ran.

Constructor chaining runs the delegated-to constructor **first**, which is what lets one
of them own all the logic.

</details>

```csharp Program.cs
var dog = new Dog();
Console.WriteLine(dog.Report);

class Animal
{
    public Animal() => Report = Describe();

    public string Report { get; private set; } = "";

    public virtual string Describe() => "an animal";
}

class Dog : Animal
{
    public string Breed { get; } = "corgi";

    public override string Describe() => $"a {Breed}";
}
```

<details><summary>What does Report contain, and why?</summary>

`a ` — with the breed missing.

`Animal`'s constructor called the **virtual** `Describe()`, which dispatched to `Dog`'s
override. But `Dog`'s field initialiser for `Breed` had not run yet, so `Breed` was still
`null` and interpolated as nothing.

This is the virtual-call-in-constructor trap. It compiles, it looks right, and the
resulting null is in a property that visibly has a default value.

</details>

:::keypoints
- A constructor has the class's name and no return type.
- `: this(...)` chains to another constructor; `: base(...)` to the base class.
- Base constructors always run **before** derived ones.
- Declaring any constructor removes the free parameterless one.
- Never call a virtual method from a constructor.
:::
