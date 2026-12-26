---
title: Value types vs reference types in C#
description: Why assigning a struct copies it and assigning a class does not, which types are which, and how far a shallow copy actually goes.
kind: lesson
track: csharp
block: C · Data structures
order: 22
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A value type holds its data in the variable, so assigning copies everything. A reference type holds a reference to an object elsewhere, so assigning gives two names for one object. struct and the built-in numbers are values; class, array, string and the collections are references.
faq:
  - question: Which types are value types?
    answer: All the numeric types, bool, char, every enum, every struct, and tuples. Everything else — class, interface, delegate, array, string — is a reference type.
  - question: If string is a reference type, why does it behave like a value?
    answer: Because it is immutable. You can never observe two names for one string disagreeing, since neither can change it, so the distinction stops mattering.
  - question: How do I deep-copy an object?
    answer: There is no built-in way. Copy it, then replace each reference-typed field with its own copy. A record's with expression is also shallow, which surprises people.
  - question: Should I write structs?
    answer: Rarely. Use one for a small, immutable, value-like thing — a point, a money amount, an identifier. Anything larger or mutable is clearer and usually faster as a class.
---

A **value type** holds its data in the variable. A **reference type** holds a reference
to an object somewhere else.

| Kind | Examples | Assignment |
| --- | --- | --- |
| **Value** | `int`, `double`, `bool`, `char`, `enum`, `struct`, tuples | copies the data |
| **Reference** | `class`, `record`, `array`, `List<T>`, `string`, `interface` | copies the reference |

## Value types copy

```csharp Program.cs
int a = 1;
int b = a;
b++;
Console.WriteLine($"int:    {a} {b}");

var p1 = new Point { X = 1, Y = 2 };
var p2 = p1;
p2.X = 99;
Console.WriteLine($"struct: {p1.X} {p2.X}");

var t1 = (X: 1, Y: 2);
var t2 = t1;
t2.X = 99;
Console.WriteLine($"tuple:  {t1.X} {t2.X}");

struct Point
{
    public int X;
    public int Y;
}
```

```output
int:    1 2
struct: 1 99
tuple:  1 99
```

Three independent copies. Changing one leaves the other alone, because the variable
*is* the data.

## Reference types share

```csharp Program.cs
var c1 = new Counter { Value = 1 };
var c2 = c1;
c2.Value = 99;
Console.WriteLine($"class: {c1.Value} {c2.Value}");

int[] a1 = { 1, 2 };
int[] a2 = a1;
a2[0] = 99;
Console.WriteLine($"array: {a1[0]} {a2[0]}");

var l1 = new List<int> { 1, 2 };
var l2 = l1;
l2[0] = 99;
Console.WriteLine($"list:  {l1[0]} {l2[0]}");

class Counter
{
    public int Value { get; set; }
}
```

```output
class: 99 99
array: 99 99
list:  99 99
```

Each printed twice, because there is one object with two names. The assignment copied a
reference, not the contents.

## The one that catches everyone

A **class** containing a collection, copied — or a **struct** containing one:

```csharp Program.cs
var original = new Order { Id = 1, Items = new List<string> { "pens" } };
var copy = new Order { Id = original.Id, Items = original.Items };

copy.Id = 2;
copy.Items.Add("pads");

Console.WriteLine($"original: Id={original.Id} Items={string.Join(",", original.Items)}");
Console.WriteLine($"copy:     Id={copy.Id} Items={string.Join(",", copy.Items)}");

class Order
{
    public int Id { get; set; }
    public List<string> Items { get; set; } = new();
}
```

```output
original: Id=1 Items=pens,pads
copy:     Id=2 Items=pens,pads
```

`Id` behaved — it is an `int`, copied by value. `Items` did not, because copying the
**reference** gave both orders the same list.

:::warning
This is a **shallow** copy. Every reference-typed field is still shared, however deep
in the object it sits. There is no built-in deep copy in .NET.
:::

## A record's `with` is shallow too

```csharp Program.cs
var original = new Basket(1, new List<string> { "pens" });
var updated = original with { Id = 2 };

updated.Items.Add("pads");

Console.WriteLine($"original: {original.Id} {string.Join(",", original.Items)}");
Console.WriteLine($"updated:  {updated.Id} {string.Join(",", updated.Items)}");

record Basket(int Id, List<string> Items);
```

```output
original: 1 pens,pads
updated:  2 pens,pads
```

A `record` compares by value and copies by `with`, and neither makes it deep. The
`Items` list is shared, and adding through one is visible from the other.

A record holding only value types and immutable references — `record Point(int X, int
Y)` — has no such problem. The trouble starts the moment a mutable collection is a
property.

## Copying properly

```csharp Program.cs
var original = new Basket(1, new List<string> { "pens" });

var deep = original with { Items = new List<string>(original.Items) };
deep.Items.Add("pads");

Console.WriteLine($"original: {string.Join(",", original.Items)}");
Console.WriteLine($"deep:     {string.Join(",", deep.Items)}");

record Basket(int Id, List<string> Items);
```

```output
original: pens
deep:     pens,pads
```

Replace each reference field with its own copy. There is no shortcut, and the
responsibility is yours for every level of nesting.

The alternative is to make the type genuinely immutable — `IReadOnlyList<string>` with
no way to add — so a shared reference cannot be a problem.

## string is the exception that proves the rule

```csharp Program.cs
string s1 = "hello";
string s2 = s1;

s2 += " world";

Console.WriteLine($"{s1} | {s2}");
Console.WriteLine(ReferenceEquals(s1, s2));
```

```output
hello | hello world
False
```

`string` is a **reference** type, and this looks exactly like value behaviour.

The reason is immutability: `s2 += " world"` could not modify the shared string, so it
produced a new one and pointed `s2` at it. `s1` still refers to the original. Two names
for one immutable object can never disagree, so the distinction stops being
observable.

## Why it works

The rule is one sentence: **assignment copies the value of the variable.** What varies
is what the variable holds.

```
int x        the number itself
Point p      both fields, side by side
Counter c    an address
int[] a      an address
```

Copying an `int` copies a number. Copying a `Counter` copies an address — and a copied
address still points at the same object.

That is why "value types copy and reference types share" is really one rule seen twice,
and why a struct containing a `List` is only half-copied: the struct's own fields are
duplicated, and one of them is an address.

Two consequences that reach beyond collections:

- **Passing to a method is assignment.** A method receives a copy of the variable, so
  it cannot replace your object — but it can change what a reference field points at.
- **Boxing** happens when a value type goes into an `object` or an interface. The value
  is copied onto the heap, so later changes to the original are invisible through the
  box.

On writing structs: the guidance is to keep them small, immutable and value-like. A
large struct is expensive to copy, and a **mutable** struct produces bugs that look
impossible — a method call appearing to do nothing because it operated on a copy. The
`foreach` variable being read-only, from lesson 11, exists partly to prevent that.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `b = a` on a class to copy | Two names, one object | Construct a new one |
| Copying an object with a collection field | The collection is shared | Copy each reference field |
| Expecting `with` to be deep | It is shallow | Replace reference fields explicitly |
| A mutable struct | Methods appear to do nothing | Make structs immutable |
| Expecting a method to replace your object | It got a copy of the reference | Return the new value |

## Practice

```csharp Program.cs
var a = new Box { Tags = new List<string> { "x" } };
var b = new Box { Tags = a.Tags };

b.Tags.Add("y");

Console.WriteLine($"{a.Tags.Count} {b.Tags.Count}");

class Box
{
    public List<string> Tags { get; set; } = new();
}
```

<details><summary>What is printed?</summary>

`2 2`.

Two `Box` objects were created, so the boxes themselves are independent — but both
`Tags` properties hold the **same list**, so adding through either is visible from
both.

`new List<string>(a.Tags)` would have given `1 2`.

</details>

```csharp Program.cs
var point = new Point { X = 1 };
Shift(point);
Console.WriteLine(point.X);

void Shift(Point p)
{
    p.X = 99;
}

struct Point
{
    public int X;
}
```

<details><summary>Why is the point unchanged?</summary>

It prints `1`.

`Point` is a `struct`, so `Shift` received a **copy** of the whole thing. It set `X` on
that copy, which was discarded when the method returned.

Changing `struct` to `class` makes it print `99`. Adding `ref` to the parameter does
too, and is how you modify a struct from a method deliberately.

</details>

:::keypoints
- Assignment copies the variable's value — the difference is what the variable holds.
- `struct`, numbers, `bool`, `enum` and tuples are values; `class`, arrays, `List<T>`
  and `string` are references.
- A copy of an object is **shallow**: reference-typed fields stay shared.
- A record's `with` is shallow too.
- `string` behaves like a value only because it is immutable.
:::
