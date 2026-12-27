---
title: class vs struct in C#
description: A class is a reference and a struct is a value, which changes what assignment means, where the data lives and what equality compares. When each one is right.
kind: concept
track: csharp
slug: class-vs-struct
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: Assigning a struct copies the data; assigning a class copies the reference and both names point at one object. That single difference drives everything else, including equality, null and where the memory lives.
related:
  - copy-vs-reference
  - classes-and-objects
  - tuples-and-records
faq:
  - question: When should I write a struct?
    answer: When it is small, logically a single value, and immutable — a point, a money amount, a date. The guidance is roughly 16 bytes or fewer, because beyond that the copying costs more than the indirection saves.
  - question: Can a struct be null?
    answer: Not unless you write it as a nullable value type. A struct always has a value, which is why there is no such thing as a null int and why Nullable<T> exists.
  - question: Why is a mutable struct a problem?
    answer: Because every assignment and every method call copies it, so changing a copy is easy to do by accident. You change something that looks like the original and is not.
  - question: Does a record have to be a class?
    answer: No. record is a class by default and record struct gives you the same value-equality generation with value semantics, which is often exactly what you want.
---

A `class` is a **reference**. A `struct` is a **value**. Everything else follows from that.

## Assignment is the whole difference

```csharp Program.cs
var sp = new StructPoint { X = 1 };
var sp2 = sp;
sp2.X = 99;

var cp = new ClassPoint { X = 1 };
var cp2 = cp;
cp2.X = 99;

Console.WriteLine($"struct original: {sp.X}, copy: {sp2.X}");
Console.WriteLine($"class  original: {cp.X}, copy: {cp2.X}");
Console.WriteLine($"struct equal:    {sp.Equals(sp2)}");
Console.WriteLine($"class  same ref: {ReferenceEquals(cp, cp2)}");

struct StructPoint { public int X; }
class ClassPoint { public int X; }
```

```output
struct original: 1, copy: 99
class  original: 99, copy: 99
struct equal:    False
class  same ref: True
```

Read the first two lines together. The same code, written twice, with one keyword
changed — and the class version **modified the original**.

`sp2 = sp` copied the data. `cp2 = cp` copied the reference, and `cp` and `cp2` are two
names for one object.

## It applies to method arguments too

```csharp Program.cs
var point = new StructPoint { X = 1 };
var box = new ClassBox { X = 1 };

MutateStruct(point);
MutateClass(box);

Console.WriteLine($"struct after the call: {point.X}");
Console.WriteLine($"class after the call:  {box.X}");

MutateByRef(ref point);
Console.WriteLine($"struct with ref:       {point.X}");

static void MutateStruct(StructPoint p) => p.X = 99;
static void MutateClass(ClassBox b) => b.X = 99;
static void MutateByRef(ref StructPoint p) => p.X = 99;

struct StructPoint { public int X; }
class ClassBox { public int X; }
```

```output
struct after the call: 1
class after the call:  99
struct with ref:       99
```

Passing a struct passes a **copy**, so the method cannot affect the caller's value — until
you add `ref`, which passes the location instead.

Passing a class passes a copy of the **reference**, so the method shares the object. Note
that reassigning the parameter itself (`b = new ClassBox()`) would not affect the caller;
only mutating what it points at does.

## Where the memory lives, and why it is not the point

A struct's data lives where it is declared — inline in a local, inside the object that
holds it, or inside the array that contains it. A class's data always lives on the heap,
with the variable holding its address.

That is the mechanism, and it is **less important than the semantics**. The reason to pick
one is how assignment should behave, not where the bytes are.

The performance consequence that does matter is an array:

```csharp Program.cs
var structs = new StructPoint[3];
var classes = new ClassBox[3];

Console.WriteLine($"struct array element is ready: {structs[0].X}");
Console.WriteLine($"class array element is null:   {classes[0] is null}");

for (var i = 0; i < classes.Length; i++)
{
    classes[i] = new ClassBox();
}

Console.WriteLine($"after filling: {classes[0]!.X}");

struct StructPoint { public int X; }
class ClassBox { public int X; }
```

```output
Program.cs(15,29): warning CS0649: Field 'ClassBox.X' is never assigned to, and will always have its default value 0
Program.cs(14,33): warning CS0649: Field 'StructPoint.X' is never assigned to, and will always have its default value 0
struct array element is ready: 0
class array element is null:   True
after filling: 0
```

`new StructPoint[3]` is **one** allocation holding three points laid out end to end.
`new ClassBox[3]` is one allocation holding three **null references**, and you must create
each object separately.

That is why a million small structs in an array beat a million small objects: one
allocation instead of a million and one, and the data sits contiguously in memory.

## Null and default

```csharp Program.cs
StructPoint point = default;
ClassBox? box = default;

Console.WriteLine($"struct default:  X = {point.X}");
Console.WriteLine($"class default:   {box is null}");

StructPoint? nullable = null;
Console.WriteLine($"nullable struct: {nullable.HasValue}");
Console.WriteLine($"its value:       {nullable?.X.ToString() ?? "(none)"}");

struct StructPoint { public int X; }
class ClassBox { public int X; }
```

```output
Program.cs(12,29): warning CS0649: Field 'ClassBox.X' is never assigned to, and will always have its default value 0
Program.cs(11,33): warning CS0649: Field 'StructPoint.X' is never assigned to, and will always have its default value 0
struct default:  X = 0
class default:   True
nullable struct: False
its value:       (none)
```

`default` for a struct is a real value with every field zeroed. `default` for a class is
`null`.

A struct cannot be null, which is why `Nullable<T>` — spelled `StructPoint?` — exists at
all. For a reference type the `?` is only a compiler annotation; for a value type it is a
genuinely different type.

## Equality

```csharp Program.cs
var a = new StructPoint { X = 1 };
var b = new StructPoint { X = 1 };

var c = new ClassBox { X = 1 };
var d = new ClassBox { X = 1 };

var e = new RecordStruct(1);
var f = new RecordStruct(1);

Console.WriteLine($"struct Equals:  {a.Equals(b)}");
Console.WriteLine($"class Equals:   {c.Equals(d)}");
Console.WriteLine($"record struct:  {e == f}");

struct StructPoint { public int X; }
class ClassBox { public int X; }
record struct RecordStruct(int X);
```

```output
struct Equals:  True
class Equals:   False
record struct:  True
```

A struct's default `Equals` compares **fields**; a class's compares **identity**.

Note the struct has no `==` at all — writing `a == b` would be `CS0019`. A
`record struct` generates both, which is usually what you actually wanted.

:::warning
The default struct `Equals` works but is slow — it uses reflection unless every field is
itself cheaply comparable. For a struct you compare often, implement `IEquatable<T>`, or
use a `record struct` and let the compiler write it.
:::

## Choosing

| Want | Use |
| --- | --- |
| Identity — two customers with one name are different | `class` |
| A single small value — a point, an amount | `struct` |
| Value equality with no boilerplate | `record` or `record struct` |
| Something that can be `null` | `class`, or a nullable value type |
| Inheritance | `class` — a struct cannot be derived from |
| Millions of small items in an array | `struct` |
| Anything over about 16 bytes | `class` |

**Default to `class`**, or to `record` when you want value equality. Reach for `struct`
when the thing really is one small immutable value and you can say why.

And if you do write a struct, make it `readonly struct` — that forbids mutation, which
removes the entire category of bug where you change a copy and expect the original to
follow.
