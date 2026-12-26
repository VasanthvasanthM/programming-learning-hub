---
title: Inheritance and virtual methods in C#
description: Deriving one class from another, overriding a method, why virtual dispatch means the base class calls your override, and the new keyword that silently does not.
kind: lesson
track: csharp
block: F · Classes and objects
order: 38
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A derived class gets the base class's members and may override anything marked virtual or abstract. Virtual dispatch means the base class's own code calls your override — which is precisely what Go's embedding cannot do.
faq:
  - question: What is the difference between virtual and abstract?
    answer: virtual has an implementation a derived class may replace; abstract has none and a derived class must supply one. A class containing an abstract member must itself be abstract.
  - question: What does the new keyword on a method do?
    answer: It hides the base method instead of overriding it, so which one runs depends on the variable's declared type rather than the object's. It is almost always a mistake.
  - question: Can I inherit from more than one class?
    answer: No — single inheritance only. A class may implement any number of interfaces, which is how C# covers the cases multiple inheritance is used for.
  - question: Should I use inheritance or composition?
    answer: Composition, usually. Inheritance couples a derived class to its base's internals, and a change in the base can break every derived class. Use it when there is a genuine is-a relationship.
---

A derived class inherits the base class's members and may replace anything marked
`virtual` or `abstract`.

:::syntax
```csharp
class Base { public virtual string Speak() => "..."; }
class Derived : Base { public override string Speak() => "..."; }

abstract class Shape { public abstract double Area(); }
sealed class Circle : Shape { public override double Area() => 0; }
```
:::

## Overriding

```csharp Program.cs
Animal[] animals = { new Dog("Rex"), new Cat("Mia"), new Animal("Thing") };

foreach (var animal in animals)
{
    Console.WriteLine(animal.Speak());
}

class Animal
{
    public Animal(string name) => Name = name;

    public string Name { get; }

    public virtual string Speak() => $"{Name} makes a sound";
}

class Dog : Animal
{
    public Dog(string name) : base(name) { }

    public override string Speak() => $"{Name} barks";
}

class Cat : Animal
{
    public Cat(string name) : base(name) { }

    public override string Speak() => $"{Name} meows";
}
```

```output
Rex barks
Mia meows
Thing makes a sound
```

The array is of `Animal`, and each element ran **its own** `Speak`. That is virtual
dispatch: the method chosen depends on the object's real type, not the variable's.

## The base class calls your override

This is the part Go cannot do, and it is worth seeing directly:

```csharp Program.cs
Animal asBase = new Dog("Rex");

Console.WriteLine(asBase.Speak());
Console.WriteLine(asBase.Describe());

class Animal
{
    public Animal(string name) => Name = name;

    public string Name { get; }

    public virtual string Speak() => $"{Name} makes a sound";

    public string Describe() => $"I am {Name} and: {Speak()}";
}

class Dog : Animal
{
    public Dog(string name) : base(name) { }

    public override string Speak() => $"{Name} barks";
}
```

```output
Rex barks
I am Rex and: Rex barks
```

Read the second line. `Describe` is **`Animal`'s** method, it calls `Speak()`, and it got
**`Dog`'s** override.

:::tip
This is the exact mirror of Go's embedding lesson. In Go, an embedded type's method calls
its **own** version — the equivalent program prints "Rex makes a sound", because Go has no
virtual dispatch and `Animal` has no idea `Dog` exists. C# resolves the call through the
object's type at runtime, so the base class genuinely runs your code.
:::

That difference is the whole of why Go needs interfaces where C# can use a base class.

## Calling the base implementation

```csharp Program.cs
Console.WriteLine(new Dog("Rex").Speak());

class Animal
{
    public Animal(string name) => Name = name;

    public string Name { get; }

    public virtual string Speak() => $"{Name} makes a sound";
}

class Dog : Animal
{
    public Dog(string name) : base(name) { }

    public override string Speak() => $"{base.Speak()}, specifically a bark";
}
```

```output
Rex makes a sound, specifically a bark
```

`base.Speak()` calls the version you overrode. Go has no equivalent — you name the
embedded field instead, `d.Animal.Speak()`, which works but is not the same thing.

## abstract: no implementation at all

```csharp Program.cs
Shape[] shapes = { new Circle(2), new Rectangle(3, 4) };

foreach (var shape in shapes)
{
    Console.WriteLine($"{shape.Name}: {shape.Area():F2}");
}

abstract class Shape
{
    public abstract double Area();
    public abstract string Name { get; }

    public string Summary => $"{Name} of area {Area():F2}";
}

class Circle : Shape
{
    public Circle(double radius) => Radius = radius;

    public double Radius { get; }

    public override double Area() => Math.PI * Radius * Radius;
    public override string Name => "circle";
}

class Rectangle : Shape
{
    public Rectangle(double width, double height)
    {
        Width = width;
        Height = height;
    }

    public double Width { get; }
    public double Height { get; }

    public override double Area() => Width * Height;
    public override string Name => "rectangle";
}
```

```output
circle: 12.57
rectangle: 12.00
```

`abstract` declares a member with **no body** that derived classes must supply. A class
with any abstract member must itself be `abstract`, and cannot be instantiated —
`new Shape()` is `CS0144`.

Note `Summary` on the base class: it uses `Name` and `Area()` without knowing how either
is implemented. That is the pattern — the base defines the algorithm, the derived classes
fill in the steps.

## new hides instead of overriding

```csharp Program.cs
var dog = new Dog();
Animal asAnimal = dog;

Console.WriteLine($"through Dog:    {dog.Speak()}");
Console.WriteLine($"through Animal: {asAnimal.Speak()}");

Console.WriteLine($"overridden, through Animal: {((Animal)new Wolf()).Speak()}");

class Animal
{
    public virtual string Speak() => "generic sound";
}

class Dog : Animal
{
    public new string Speak() => "bark";
}

class Wolf : Animal
{
    public override string Speak() => "howl";
}
```

```output
through Dog:    bark
through Animal: generic sound
overridden, through Animal: howl
```

Read the first two lines. The **same object** gave two different answers depending on the
variable's declared type, because `new` **hides** the base method rather than overriding
it.

`Wolf` used `override` and behaves correctly through either type.

:::warning
`new` on a method is almost always a mistake. Omitting it where you meant `override`
produces warning `CS0108` — "hides inherited member; use the new keyword if hiding was
intended" — and taking that advice literally is how this bug gets written.
:::

## sealed

```csharp Program.cs
Console.WriteLine(new FinalDog("Rex").Speak());

class Animal
{
    public Animal(string name) => Name = name;
    public string Name { get; }
    public virtual string Speak() => $"{Name} makes a sound";
}

sealed class FinalDog : Animal
{
    public FinalDog(string name) : base(name) { }
    public override string Speak() => $"{Name} barks";
}
```

```output
Rex barks
```

`sealed` on a class forbids deriving from it. `sealed override` on a method stops further
overriding while allowing the class itself to be extended.

`string` is sealed, which is why you cannot derive from it. Sealing by default is a
defensible design choice — it is what Kotlin and Rust effectively do, and what Go achieves
by having no inheritance at all.

## Why it works

Every object carries a pointer to its type, and a `virtual` method is called through a
**table** on that type rather than by a fixed address. `Speak()` compiles to "look up slot
3 in this object's method table and call it" — so the object decides, not the variable.

That is the entire explanation for the base-calls-your-override behaviour. `Describe` was
compiled against slot 3 of `Animal`, and a `Dog` object has its own entry in that slot.

`new` works differently: it creates a **separate** method that does not participate in the
table at all. The compiler resolves which one to call from the variable's declared type at
compile time, which is why the same object answered twice.

The practical guidance is the one the .NET guidelines give: **prefer composition to
inheritance**. A derived class depends on its base's internals, so a change in the base
can break every derived class — the fragile base class problem. Inheritance earns its
place when there is a genuine is-a relationship and the base was designed to be extended.

C# also allows only **single** inheritance of classes, with any number of interfaces. That
is deliberate: multiple inheritance of implementation creates ambiguity about which
version of a shared member runs, and interfaces side-step it by carrying no state.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `virtual` on the base method | `override` will not compile | Mark it `virtual` or `abstract` |
| Using `new` where `override` was meant | Behaviour depends on the variable's type | `override` |
| Taking `CS0108`'s advice literally | You silence a warning and create the bug | Use `override` |
| Deep inheritance hierarchies | A base change breaks everything below | Composition, or an interface |
| Calling a virtual method from a constructor | The override sees uninitialised fields | Lesson 37 |

## Practice

```csharp Program.cs
Base b = new Derived();

Console.WriteLine(b.Virtual());
Console.WriteLine(b.Hidden());

class Base
{
    public virtual string Virtual() => "base virtual";
    public string Hidden() => "base hidden";
}

class Derived : Base
{
    public override string Virtual() => "derived virtual";
    public new string Hidden() => "derived hidden";
}
```

<details><summary>What is printed, and why do the two differ?</summary>

```
derived virtual
base hidden
```

`Virtual()` is dispatched through the object's type, so `Derived`'s override runs even
though the variable is declared as `Base`.

`Hidden()` is resolved from the **declared type** at compile time, so the `Base` version
runs. The object is a `Derived` in both cases — only the mechanism differs.

That is why `new` on a method is a trap: the behaviour depends on how a caller happens to
have declared their variable.

</details>

```csharp Program.cs
var shapes = new Shape[] { new Square(3) };

foreach (var s in shapes)
{
    Console.WriteLine(s.Summary);
}

abstract class Shape
{
    public abstract double Area();
    public string Summary => $"area {Area():F1}";
}

class Square : Shape
{
    public Square(double side) => Side = side;
    public double Side { get; }
    public override double Area() => Side * Side;
}
```

<details><summary>How does Shape.Summary call a method that has no implementation?</summary>

It prints `area 9.0`.

`Summary` lives on `Shape` and calls `Area()`, which `Shape` only **declares**. At runtime
the call goes through the object's method table and finds `Square`'s implementation.

That is the template-method pattern: the base class owns the algorithm and the derived
classes supply the pieces. Go cannot express this with embedding at all — it needs an
interface.

</details>

:::keypoints
- A derived class may `override` anything marked `virtual` or `abstract`.
- Virtual dispatch means the **base class's own code** calls your override.
- `base.Method()` calls the version you replaced.
- `new` hides rather than overrides, so behaviour depends on the declared type.
- Single class inheritance, any number of interfaces — and prefer composition.
:::
