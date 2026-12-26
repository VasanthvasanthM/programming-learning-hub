---
title: Classes and objects in C#
description: Declaring a class, creating an instance, what this refers to, and the difference between an instance member and a static one.
kind: lesson
track: csharp
block: F · Classes and objects
order: 35
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A class is a type declaration; an object is an instance made with new. Instance members belong to each object and static members belong to the type itself. A class is a reference type, so two variables can name one object.
faq:
  - question: What is the difference between a class and an object?
    answer: The class is the declaration — the shape and the behaviour. An object is one instance of it, created with new. One class, any number of objects.
  - question: When should a member be static?
    answer: When it does not depend on any particular instance. Math.Max is static because there is no Math object; a Count property on a list is not, because each list has its own.
  - question: Do I need the this keyword?
    answer: Only when a parameter hides a field of the same name, which is why constructors use it. Everywhere else it is implied and most C# code leaves it out.
  - question: Class or record or struct?
    answer: A class for something with identity and behaviour, a record for a value you compare by contents, a struct for a small immutable value. Class is the right default.
---

A **class** declares a type. An **object** is one instance of it.

:::syntax
```csharp
class Counter { }                  // the declaration
var c = new Counter();             // an instance
Counter.Describe();                // a static member — on the TYPE
c.Increment();                     // an instance member — on the OBJECT
```
:::

## Declaring and creating

```csharp Program.cs
var first = new Counter();
var second = new Counter();

first.Increment();
first.Increment();
second.Increment();

Console.WriteLine($"{first.Value} {second.Value}");
Console.WriteLine($"{Counter.Created} created in total");

class Counter
{
    public static int Created { get; private set; }

    public Counter() => Created++;

    public int Value { get; private set; }

    public void Increment() => Value++;
}
```

```output
2 1
2 created in total
```

Two objects, each with its own `Value`. `Created` is **static** — it belongs to the type,
so both constructors incremented the same counter.

That is the distinction in one example: instance state is per object, static state is per
type.

## Instance versus static

```csharp Program.cs
var account = new Account("Ada");

Console.WriteLine(account.Describe());
Console.WriteLine(Account.Bank);
Console.WriteLine(Account.IsValidName("Ada"));

class Account
{
    public const string Bank = "Example Bank";

    public Account(string owner) => Owner = owner;

    public string Owner { get; }

    public string Describe() => $"{Owner} at {Bank}";

    public static bool IsValidName(string name) => !string.IsNullOrWhiteSpace(name);
}
```

```output
Ada at Example Bank
Example Bank
True
```

`account.Describe()` needs an object. `Account.Bank` and `Account.IsValidName(...)` do
not — they are reached through the **type**.

Getting that wrong is `CS0120: An object reference is required for the non-static field,
method, or property`, which is among the most common C# errors.

## this

```csharp Program.cs
var p = new Point(3, 4);
Console.WriteLine(p.Describe());
Console.WriteLine(p.MovedBy(1, 1).Describe());

class Point
{
    private readonly int x;
    private readonly int y;

    public Point(int x, int y)
    {
        this.x = x;
        this.y = y;
    }

    public string Describe() => $"({x}, {y})";

    public Point MovedBy(int dx, int dy) => new Point(this.x + dx, this.y + dy);
}
```

```output
(3, 4)
(4, 5)
```

`this.x = x` is the one place `this` is **required** — the parameter hides the field, so
without it the line would assign the parameter to itself.

In `MovedBy` the `this.` is optional and most C# would leave it out. Teams that name
private fields `_x` avoid the collision entirely and rarely write `this` at all.

## A class is a reference type

```csharp Program.cs
var a = new Box { Value = 1 };
var b = a;

b.Value = 99;

Console.WriteLine($"{a.Value} {b.Value}");
Console.WriteLine($"same object: {ReferenceEquals(a, b)}");

var c = new Box { Value = 1 };
Console.WriteLine($"equal contents, same object: {ReferenceEquals(a, c)}");
Console.WriteLine($"== compares identity: {a == c}");

class Box
{
    public int Value { get; set; }
}
```

```output
99 99
same object: True
equal contents, same object: False
== compares identity: False
```

`b = a` made a second **name** for one object, so changing one changed both.

And `a == c` is `False` despite identical contents, because `==` on a class compares
**identity**. A `record` would compare contents — lesson 40 covers why, and how to get
that behaviour on a class.

## Class, record or struct

```csharp Program.cs
var c1 = new AsClass { Value = 1 };
var c2 = new AsClass { Value = 1 };

var r1 = new AsRecord(1);
var r2 = new AsRecord(1);

var s1 = new AsStruct { Value = 1 };
var s2 = new AsStruct { Value = 1 };

Console.WriteLine($"class:  == {c1 == c2}");
Console.WriteLine($"record: == {r1 == r2}");
Console.WriteLine($"struct: Equals {s1.Equals(s2)}");

class AsClass { public int Value { get; set; } }
record AsRecord(int Value);
struct AsStruct { public int Value { get; set; } }
```

```output
class:  == False
record: == True
struct: Equals True
```

| Use | For |
| --- | --- |
| `class` | something with identity and behaviour — **the default** |
| `record` | a value compared by its contents |
| `struct` | a small immutable value copied rather than shared |

Start with `class`. Reach for `record` when equality by contents is what you mean, and
`struct` only for something genuinely small and value-like.

## Why it works

A class declaration describes a **layout** and a set of methods. `new` allocates an
object of that layout on the heap, runs the constructor, and gives you a reference to it.

That is why a class variable is a reference: the object is elsewhere, and the variable
holds its address. Copying the variable copies the address, which is lesson 22's rule
arriving in object form.

Static members live with the **type** rather than with any object. There is exactly one
`Created` field for the whole program, initialised before the type is first used, and
every instance shares it. That is useful for counters, caches and factory methods, and
dangerous for anything that should be per-object or per-request.

`this` is simply the receiver — the object the method was called on, passed invisibly as
a hidden first argument. Go makes that argument explicit and lets you name it; C# names
it `this` and hides it. The mechanism is identical.

One thing worth knowing early: because `new` allocates on the heap, a class costs an
allocation and eventual garbage collection. For a small, short-lived value — a point, a
coordinate, a money amount — a `struct` avoids both. For almost everything else the
allocation is irrelevant and a class is clearer.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Calling an instance member on the type | `CS0120` | Create an object, or make it `static` |
| Expecting `b = a` to copy | Both names share one object | Construct a new one |
| Expecting `==` to compare contents | It compares identity | A `record`, or override `Equals` |
| Static state that should be per-object | Shared across the whole program | An instance field |
| Reaching for `struct` to avoid allocation | Copies instead, often slower | Measure first |

## Practice

```csharp Program.cs
var a = new Tally();
var b = new Tally();

a.Add();
a.Add();
b.Add();

Console.WriteLine($"{a.Count} {b.Count} {Tally.Total}");

class Tally
{
    public static int Total { get; private set; }

    public int Count { get; private set; }

    public void Add()
    {
        Count++;
        Total++;
    }
}
```

<details><summary>What is printed?</summary>

`2 1 3`.

`Count` is an instance property, so each `Tally` has its own — two and one. `Total` is
static, so there is one for the whole program and it saw all three calls.

That is the entire instance-versus-static distinction in one line of output.

</details>

```csharp Program.cs
var list1 = new Holder();
var list2 = list1;

list2.Items.Add("x");

Console.WriteLine($"{list1.Items.Count} {list2.Items.Count}");

class Holder
{
    public List<string> Items { get; } = new();
}
```

<details><summary>Why does adding through list2 affect list1?</summary>

It prints `1 1`.

`list2 = list1` created a second name for the **same** `Holder` object, so there is only
one `Items` list and both names reach it.

Even with two separate `Holder` objects, assigning one's `Items` to the other would share
the list — the property is a reference too. Lesson 22 covers how far that goes.

</details>

:::keypoints
- A class is the declaration; an object is an instance made with `new`.
- Instance members are per object; `static` members are per type.
- `this` is only needed when a parameter hides a field.
- A class is a reference type — assignment shares, and `==` compares identity.
- `class` is the default; `record` for value equality, `struct` for small values.
:::
