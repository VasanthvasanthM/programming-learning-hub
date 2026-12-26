---
title: Tuples and records in C#
description: Tuples for a quick group of values, records for a named immutable type, and why both compare by value where a class compares by identity.
kind: lesson
track: csharp
block: C · Data structures
order: 17
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A tuple groups a few values with no type declaration and is best kept local. A record is a named type that compares by value, prints its contents, and copies with changes using the with keyword.
faq:
  - question: Tuple or record?
    answer: A tuple for something local and short-lived — a method returning two values. A record the moment the shape has a name worth saying, crosses a public API, or appears in more than one place.
  - question: Why does a record compare by value?
    answer: Because the compiler generates Equals and GetHashCode from its properties. A class does not, so two classes with identical contents are unequal unless you write those methods yourself.
  - question: Is a record immutable?
    answer: A positional record's properties are init-only, so they cannot change after construction. You can declare mutable properties in a record, but the point of the type is that you usually do not.
  - question: What does the with keyword do?
    answer: It copies a record and changes the named properties — a non-destructive mutation. The original is untouched, which is what makes immutable types pleasant to work with.
---

Two ways to group values, and the difference is whether the shape deserves a name.

## Tuples

```csharp Program.cs
var point = (3, 4);
Console.WriteLine($"{point.Item1} {point.Item2}");

var person = (Name: "Ada", Age: 36);
Console.WriteLine($"{person.Name} is {person.Age}");
Console.WriteLine(person);

var (name, age) = person;
Console.WriteLine($"deconstructed: {name} {age}");
```

```output
3 4
Ada is 36
(Ada, 36)
deconstructed: Ada 36
```

Without names you get `Item1` and `Item2`, which tell a reader nothing. **Name the
elements.**

Note `Console.WriteLine(person)` prints `(Ada, 36)` — a tuple's `ToString` shows its
contents, unlike a plain class.

## Returning two values

This is what tuples are genuinely good at:

```csharp Program.cs
Console.WriteLine(Divide(10, 3));

var (quotient, remainder) = Divide(10, 3);
Console.WriteLine($"{quotient} remainder {remainder}");

(int Quotient, int Remainder) Divide(int a, int b) => (a / b, a % b);
```

```output
(3, 1)
3 remainder 1
```

A method returning a named tuple avoids inventing a one-use type, and the caller can
deconstruct it on the spot. Compare that with an `out` parameter, which cannot be
deconstructed and reads worse.

## Tuples compare by value

```csharp Program.cs
var a = (1, "x");
var b = (1, "x");
var c = (2, "x");

Console.WriteLine($"{a == b} {a == c}");
Console.WriteLine(a.Equals(b));

var named = (Count: 1, Label: "x");
Console.WriteLine(a == named);
```

```output
True False
True
True
```

`==` on tuples compares element by element. The last line is worth noticing: a named
tuple equals an unnamed one with the same values, because **the names are not part of
the type** — they are compiler conveniences, erased at runtime.

## Records

```csharp Program.cs
var ada = new Person("Ada", 36);
var alsoAda = new Person("Ada", 36);
var grace = new Person("Grace", 45);

Console.WriteLine(ada);
Console.WriteLine($"{ada == alsoAda} {ada == grace}");
Console.WriteLine(ada.Name);

record Person(string Name, int Age);
```

```output
Person { Name = Ada, Age = 36 }
True False
Ada
```

One line declares the type. What you get for it:

- **A constructor** taking `Name` and `Age`.
- **Read-only properties** for both.
- **`Equals` and `GetHashCode`** generated from the properties, so `==` compares
  contents.
- **A readable `ToString`** — `Person { Name = Ada, Age = 36 }`.
- **Deconstruction**, so `var (n, a) = ada;` works.

A class gives you none of those.

## Copying with changes

```csharp Program.cs
var original = new Person("Ada", 36);
var older = original with { Age = 37 };
var renamed = original with { Name = "Ada Lovelace" };

Console.WriteLine(original);
Console.WriteLine(older);
Console.WriteLine(renamed);
Console.WriteLine($"original unchanged: {original.Age}");

record Person(string Name, int Age);
```

```output
Person { Name = Ada, Age = 36 }
Person { Name = Ada, Age = 37 }
Person { Name = Ada Lovelace, Age = 36 }
original unchanged: 36
```

`with` copies the record and changes only the properties you name. The original is
never modified, which is what makes an immutable type comfortable rather than annoying.

## Record versus class

```csharp Program.cs
var r1 = new PersonRecord("Ada", 36);
var r2 = new PersonRecord("Ada", 36);

var c1 = new PersonClass { Name = "Ada", Age = 36 };
var c2 = new PersonClass { Name = "Ada", Age = 36 };

Console.WriteLine($"records equal:  {r1 == r2}");
Console.WriteLine($"classes equal:  {c1 == c2}");
Console.WriteLine($"record prints:  {r1}");
Console.WriteLine($"class prints:   {c1}");

record PersonRecord(string Name, int Age);

class PersonClass
{
    public string Name { get; set; } = "";
    public int Age { get; set; }
}
```

```output
records equal:  True
classes equal:  False
record prints:  PersonRecord { Name = Ada, Age = 36 }
class prints:   PersonClass
```

Two identical pairs, two different answers. The classes are unequal because `==` on a
class compares **identity** — are these the same object — and these are two objects.
And a class's `ToString` prints its type name, which is almost never what you wanted in
a log.

| | `record` | `class` |
| --- | --- | --- |
| `==` compares | contents | identity |
| `ToString` | the properties | the type name |
| `with` | yes | no |
| Properties | init-only by default | as you declare them |
| Deconstruction | generated | write it yourself |

## Why it works

A `record` is a class. The keyword tells the compiler to **generate** the members you
would otherwise write by hand — `Equals`, `GetHashCode`, `ToString`, a copy
constructor, `Deconstruct`, and the `with` support.

That is the whole feature. There is no new runtime concept; there is a lot less typing
and nothing to get subtly wrong. Hand-written `Equals` and `GetHashCode` that disagree
with each other is a classic bug, and a record cannot have it.

Tuples are a different trade. `(int, string)` is `ValueTuple<int, string>`, a real type
that already exists, so a tuple needs no declaration at all. The **names** you give the
elements are compiler metadata rather than part of the type — which is why a named
tuple equals an unnamed one, and why the names do not survive into a serialised form.

That erasure is the reason to keep tuples local. Inside a method, or returned from one,
the names are right there in the signature. Crossing a public API or a serialisation
boundary, they vanish and a reader is left with `Item1`.

The practical rule: **a tuple when the shape is obvious from one line of context; a
record once it has a name worth saying.**

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Unnamed tuple elements | `Item1`, `Item2` tell a reader nothing | Name them |
| Tuples in a public API | Names are erased; callers see `Item1` | A `record` |
| Expecting a class to compare by value | `==` compares identity | A `record` |
| Expecting `with` on a class | Records only | Make it a record |
| Trying to change a record property | Init-only; it is a compile error | `with` |

## Practice

```csharp Program.cs
var a = (Name: "Ada", Age: 36);
var b = (First: "Ada", Years: 36);

Console.WriteLine(a == b);

record Dummy();
```

<details><summary>Do two tuples with different element names compare equal?</summary>

`True`.

The names are compiler metadata, not part of the type — both are
`ValueTuple<string, int>` at runtime, with the same values. The names exist to make
your code readable and have no effect on equality.

That is the clearest demonstration of why tuple names should not be relied on across a
boundary.

</details>

```csharp Program.cs
var original = new Config("dev", 3);
var updated = original with { Retries = 5 };

Console.WriteLine($"{original.Retries} {updated.Retries}");
Console.WriteLine(original == updated);

record Config(string Environment, int Retries);
```

<details><summary>What is printed?</summary>

`3 5` then `False`.

`with` produced a new record and left `original` alone, which is why the first value is
still 3. They compare unequal because one property differs — a record's `==` checks
every property.

Changing `Retries` back with another `with` would produce a record that compares
**equal** to the original, despite being a different object.

</details>

:::keypoints
- Name tuple elements, or callers read `Item1`.
- Tuple names are erased at runtime — keep tuples local.
- A `record` generates `Equals`, `GetHashCode`, `ToString` and `with`.
- A record compares by **contents**; a class compares by **identity**.
- `with` copies and changes, leaving the original untouched.
:::
