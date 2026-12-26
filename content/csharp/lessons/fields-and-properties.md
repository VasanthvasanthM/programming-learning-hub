---
title: Fields, properties and access in C#
description: Auto-properties, init-only setters, computed properties, and the five access modifiers that decide who can see what.
kind: lesson
track: csharp
block: F · Classes and objects
order: 36
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A field stores data and a property guards access to it. Use a public auto-property by default, init for something set only at construction, and a private field only when a property needs backing logic.
faq:
  - question: Field or property for public data?
    answer: A property, always. It looks identical at the call site and can later gain validation, a computed value or a change notification without breaking any caller. A public field cannot.
  - question: What does init do?
    answer: It allows the property to be set in an object initialiser or a constructor and nowhere else. It is how you make something immutable after construction without writing a constructor for every field.
  - question: What is the difference between readonly and a get-only property?
    answer: readonly applies to a field and allows assignment in the constructor. A get-only property has no setter at all and is usually backed by a readonly field the compiler generates.
  - question: Which access modifier should I default to?
    answer: private for fields, public for the properties and methods that are the type's contract, and internal for things the assembly shares but no consumer should see.
---

A **field** stores data. A **property** controls access to it — and looks identical to a
field at the call site.

## Auto-properties

```csharp Program.cs
var user = new User { Name = "Ada", Email = "ada@example.com" };

Console.WriteLine($"{user.Name} <{user.Email}>");

user.Email = "new@example.com";
Console.WriteLine(user.Email);

class User
{
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
}
```

```output
Ada <ada@example.com>
new@example.com
```

`{ get; set; }` is an **auto-property** — the compiler generates a hidden backing field
and the two accessors. It is one line and it is what you should write by default.

## The four shapes

```csharp Program.cs
var account = new Account("Ada") { Nickname = "savings" };

Console.WriteLine($"{account.Owner} / {account.Nickname}");
Console.WriteLine($"balance {account.Balance}, formatted {account.Display}");

account.Deposit(50);
Console.WriteLine($"after deposit: {account.Balance}");

class Account
{
    private decimal balance;

    public Account(string owner) => Owner = owner;

    public string Owner { get; }
    public string Nickname { get; init; } = "";
    public decimal Balance => balance;
    public string Display => $"{Balance:F2}";

    public void Deposit(decimal amount) => balance += amount;
}
```

```output
Ada / savings
balance 0, formatted 0.00
after deposit: 50
```

| Shape | Means |
| --- | --- |
| `{ get; set; }` | readable and writable |
| `{ get; }` | set in the constructor only |
| `{ get; init; }` | set in a constructor **or** an object initialiser |
| `=> expression` | computed on every read, no storage |

`Balance => balance` is a computed property reading a private field. `Display` computes
from `Balance`, so it has no storage at all.

:::warning
A computed property runs its expression on **every read**. `=> items.Where(…).Count()`
looks like a field and does real work each time it is touched — including inside a
debugger watch window.
:::

## init versus set

```csharp Program.cs
var config = new Config { Host = "example.com", Port = 443 };

Console.WriteLine($"{config.Host}:{config.Port} retries={config.Retries}");

config.Retries = 5;
Console.WriteLine($"retries now {config.Retries}");

class Config
{
    public string Host { get; init; } = "localhost";
    public int Port { get; init; } = 80;
    public int Retries { get; set; } = 3;
}
```

```output
example.com:443 retries=3
retries now 5
```

`Host` and `Port` are `init` — set in the initialiser and **frozen afterwards**. Writing
`config.Host = "other"` later is the compile error
`CS8852: Init-only property … can only be assigned in an object initializer`.

`Retries` is `set`, so it stays writable.

That is how you make a configuration object immutable without writing a constructor
parameter for every field.

## A property with logic

```csharp Program.cs
var temp = new Temperature();

temp.Celsius = 25;
Console.WriteLine($"{temp.Celsius}C = {temp.Fahrenheit}F");

try
{
    temp.Celsius = -500;
}
catch (ArgumentOutOfRangeException ex)
{
    Console.WriteLine($"rejected: {ex.ParamName}");
}

Console.WriteLine($"still {temp.Celsius}C");

class Temperature
{
    private double celsius;

    public double Celsius
    {
        get => celsius;
        set
        {
            ArgumentOutOfRangeException.ThrowIfLessThan(value, -273.15);
            celsius = value;
        }
    }

    public double Fahrenheit => celsius * 9 / 5 + 32;
}
```

```output
25C = 77F
rejected: value
still 25C
```

The setter validates before storing, so the bad assignment was rejected and the old
value kept. `value` is the implicit parameter name inside a setter.

This is the reason to use a property rather than a public field from the start: a field
cannot gain validation later without breaking every caller that assigned to it.

## Access modifiers

```csharp Program.cs
var vault = new Vault();

Console.WriteLine(vault.PublicInfo);
Console.WriteLine(vault.Reveal());

class Vault
{
    public string PublicInfo => "anyone can read this";
    internal string AssemblyOnly => "same assembly only";
    protected string SubclassesOnly => "subclasses only";
    private string Secret => "this type only";

    public string Reveal() => $"{AssemblyOnly} / {SubclassesOnly} / {Secret}";
}
```

```output
anyone can read this
same assembly only / subclasses only / this type only
```

| Modifier | Visible to |
| --- | --- |
| `public` | everyone |
| `internal` | the same assembly — **the default for a top-level type** |
| `protected` | this type and types deriving from it |
| `private protected` | derived types in the same assembly |
| `private` | this type only — **the default for a member** |

The two defaults are worth memorising: a top-level `class` with no modifier is
`internal`, and a member with no modifier is `private`.

Go has one axis instead — a capital letter exports, and the package is the only
boundary. C# has five levels and the assembly, which is more precise and more to learn.

## required, for properties that must be set

```csharp Program.cs
var order = new Order { Id = 1, Customer = "Ada" };

Console.WriteLine($"{order.Id} {order.Customer} {order.Note ?? "(none)"}");

class Order
{
    public required int Id { get; init; }
    public required string Customer { get; init; }
    public string? Note { get; init; }
}
```

```output
1 Ada (none)
```

`required` makes the compiler insist the property is set in the initialiser. Omitting
`Customer` is `CS9035`, caught at compile time rather than producing an object with an
empty string in it.

It is the answer to "this needs a constructor with five parameters" — the initialiser
names each value and the compiler checks nothing is missing.

## Why it works

An auto-property compiles to a private backing field plus a `get_X` and `set_X` method.
`user.Name` is a **method call**, which is why it can later gain logic without the call
site changing.

That is the whole argument for properties over public fields. They are
binary-compatible with each other at the source level and **not** at the assembly level —
changing a public field to a property breaks compiled callers, so a library that
started with fields can never fix it without a major version.

`init` is implemented as a setter the compiler only permits during construction. The IL
marks it with a modifier that says "callable until the object is initialised", which is
why an object initialiser can use it and later code cannot.

`required` is newer and purely a compile-time check. There is nothing in the runtime
enforcing it — the compiler simply refuses to compile a `new Order { }` that omits a
required property, which is exactly where you want the failure.

The access-modifier defaults catch people coming from Java, where a member with no
modifier is package-private. In C# a member with no modifier is **private**, and a
top-level type with no modifier is **internal** — so a class you forgot to mark `public`
is invisible to every other project.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A public field instead of a property | Cannot add validation without breaking callers | `{ get; set; }` |
| Expecting a top-level class to be public | It defaults to `internal` | Write `public` |
| An expensive computed property | Runs on every read, including in a debugger | A method, or cache it |
| `set` where `init` was meant | The object stays mutable | `init` |
| Forgetting a non-nullable property | A silently empty string | `required` |

## Practice

```csharp Program.cs
var p = new Person { First = "Ada", Last = "Lovelace" };

Console.WriteLine(p.Full);

p.First = "Augusta";
Console.WriteLine(p.Full);

class Person
{
    public string First { get; set; } = "";
    public string Last { get; set; } = "";
    public string Full => $"{First} {Last}";
}
```

<details><summary>Why does Full change without being assigned?</summary>

```
Ada Lovelace
Augusta Lovelace
```

`Full` is a **computed** property — `=>` means it evaluates its expression every time it
is read, rather than storing anything.

A field or an auto-property set in the constructor would have kept the original value.
That difference is the reason computed properties exist, and the reason an expensive one
is a trap.

</details>

```csharp Program.cs
var settings = new Settings { Mode = "fast" };

Console.WriteLine(settings.Mode);

class Settings
{
    public string Mode { get; init; } = "normal";
}
```

<details><summary>What happens if you add settings.Mode = "slow"; afterwards?</summary>

As written it prints `fast`.

Adding `settings.Mode = "slow";` after construction is
`CS8852: Init-only property or indexer 'Settings.Mode' can only be assigned in an object
initializer, or on 'this' or 'base' in an instance constructor or an 'init' accessor`.

That is the point of `init`: settable where the object is being built, frozen
afterwards — without needing a constructor parameter.

</details>

:::keypoints
- Use a property, never a public field — it can gain logic later.
- `{ get; set; }`, `{ get; }`, `{ get; init; }` and `=> expr` are the four shapes.
- A computed property runs on **every** read.
- A member defaults to `private`; a top-level type defaults to `internal`.
- `required` makes the compiler insist a property is set.
:::
