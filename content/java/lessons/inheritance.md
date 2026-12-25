---
title: Java inheritance and overriding
description: What extends really gives a subclass, why the object's own class decides which method runs, and the one place Java picks the method at compile time instead.
kind: lesson
track: java
block: F · Objects
order: 38
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: extends gives a subclass everything the parent has, and lets it replace any method with its own version. Which version runs is decided at run time by the object's actual class, not by the type of the variable holding it.
faq:
  - question: What does @Override actually do?
    answer: It asks the compiler to check that you really are replacing a parent method. Without it, a typo in the name quietly creates a new method instead, and the parent's version keeps running.
  - question: Can a class extend two classes?
    answer: No. Java allows one parent class, and any number of interfaces. That rule avoids the question of which parent's version of a method wins.
  - question: What is super for?
    answer: super.method() calls the parent's version from inside the override, and super(...) calls the parent's constructor. The constructor form must be the first statement.
  - question: Why do fields not behave like methods?
    answer: Because fields are not overridden, they are hidden. A field is chosen by the variable's declared type at compile time, which is why giving a subclass a field with the parent's name is a bad idea.
  - question: When should I use inheritance?
    answer: When the subclass genuinely is a kind of the parent and should be usable anywhere the parent is. If you only want to reuse code, holding an instance as a field is usually better.
---

`extends` gives a class everything its parent has, and lets it replace any method
with its own version.

```java Animals.java
public class Animals {
    static class Animal {
        String name;

        Animal(String name) {
            this.name = name;
        }

        String speak() {
            return "...";
        }

        String describe() {
            return name + " says " + speak();
        }
    }

    static class Dog extends Animal {
        Dog(String name) {
            super(name);
        }

        @Override
        String speak() {
            return "Woof";
        }
    }

    static class Cat extends Animal {
        Cat(String name) {
            super(name);
        }

        @Override
        String speak() {
            return "Meow";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Animal("Thing").describe());
        System.out.println(new Dog("Rex").describe());
        System.out.println(new Cat("Mia").describe());
    }
}
```

```output
Thing says ...
Rex says Woof
Mia says Meow
```

`Dog` never declares `name` or `describe`, and has both.

Look at what `describe()` did. It is written once, in `Animal`, and it called
`speak()` — and got the **subclass's** version each time. That is the whole point
of inheritance, and the next section is about why.

:::syntax
```java
class Child extends Parent {
    Child(...) {
        super(...);     // first statement
    }

    @Override
    ReturnType parentMethod() { ... }
}
```
:::

## The object decides, not the variable

```java Animals.java
import java.util.List;

public class Animals {
    static class Animal {
        String speak() {
            return "...";
        }
    }

    static class Dog extends Animal {
        @Override
        String speak() {
            return "Woof";
        }
    }

    public static void main(String[] args) {
        Animal asAnimal = new Dog();
        System.out.println(asAnimal.speak());

        for (Animal animal : List.of(new Animal(), new Dog())) {
            System.out.println(animal.speak());
        }
    }
}
```

```output
Woof
...
Woof
```

`asAnimal` is declared `Animal` and holds a `Dog`. Calling `speak()` on it runs
the `Dog` version.

That is **polymorphism**: one line of code, `animal.speak()`, that does the right
thing for whatever object turns up. The loop never asks what kind of animal it
has.

## super

`super.method()` calls the parent's version from inside your override.

```java Logging.java
public class Logging {
    static class Writer {
        void write(String text) {
            System.out.println("writing: " + text);
        }
    }

    static class TimestampWriter extends Writer {
        @Override
        void write(String text) {
            System.out.println("[12:00] prefix added");
            super.write(text);
        }
    }

    public static void main(String[] args) {
        new TimestampWriter().write("hello");
    }
}
```

```output
[12:00] prefix added
writing: hello
```

This is the common shape: do something extra, then let the parent do its job.
Without `super.write(text)` the parent's behaviour is simply gone.

`super(...)` is the other use — the parent's **constructor**:

```java Shapes.java
public class Shapes {
    static class Shape {
        final String name;

        Shape(String name) {
            this.name = name;
            System.out.println("Shape constructor: " + name);
        }
    }

    static class Circle extends Shape {
        final int radius;

        Circle(int radius) {
            super("circle");
            this.radius = radius;
            System.out.println("Circle constructor: radius " + radius);
        }
    }

    public static void main(String[] args) {
        Circle circle = new Circle(5);
        System.out.println(circle.name + " " + circle.radius);
    }
}
```

```output
Shape constructor: circle
Circle constructor: radius 5
circle 5
```

The parent is built first, always. If you do not write `super(...)`, the compiler
inserts a call to the parent's no-argument constructor — and if the parent has
none, the file does not compile.

## @Override earns its place

```java Typo.java
public class Typo {
    static class Animal {
        String speak() {
            return "...";
        }
    }

    static class Dog extends Animal {
        String Speak() {
            return "Woof";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Dog().speak());
    }
}
```

```output
...
```

`Speak` with a capital S is a **new method**, not an override. The program
compiles, runs, and prints the parent's answer.

That is a bug with no error message, and it is exactly what `@Override` prevents:

```java Typo.java
public class Typo {
    static class Animal {
        String speak() {
            return "...";
        }
    }

    static class Dog extends Animal {
        @Override
        String Speak() {
            return "Woof";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Dog().speak());
    }
}
```

```output
Typo.java:9: error: method does not override or implement a method from a supertype
        @Override
        ^
1 error
```

The annotation changes nothing about how the program runs. It asks the compiler
to check your intention, and here the check caught a capital letter.

:::warning
Write `@Override` on every override. It costs one line and catches a wrong name,
a wrong parameter type and a parent method that was later renamed.
:::

## Fields are hidden, not overridden

This is the exception to "the object decides".

```java Fields.java
public class Fields {
    static class Parent {
        String label = "parent";

        String readOwn() {
            return label;
        }
    }

    static class Child extends Parent {
        String label = "child";

        @Override
        String readOwn() {
            return label;
        }
    }

    public static void main(String[] args) {
        Child child = new Child();
        Parent asParent = child;

        System.out.println(child.label);
        System.out.println(asParent.label);
        System.out.println(asParent.readOwn());
    }
}
```

```output
child
parent
child
```

One object, and `label` reads differently depending on the **variable's declared
type**. The method, on the same object, follows the object.

Fields are resolved at compile time from the declared type; methods are resolved
at run time from the object. So the object really does have two `label` fields,
and which one you see depends on how you are holding it.

Do not do this. Give the subclass's field a different name.

## Why it works

Each class has a table of its methods. When a subclass overrides one, its table
points at the new version instead of the parent's.

A call like `animal.speak()` compiles to "look up `speak` in the table of
whatever object this is, and call that". The object carries its class with it, so
the right version is found at run time. This is called dynamic dispatch, and it
is why `describe()` in the first example reached the subclass.

Fields have no such table. A field access compiles to a fixed offset chosen from
the declared type, which is why the section above behaves differently.

Two more consequences:

| Member | Resolved | By |
| --- | --- | --- |
| Instance method | run time | the object's class |
| Field | compile time | the variable's declared type |
| Static method | compile time | the variable's declared type |
| Overloaded method | compile time | the argument's declared type |

The last row is lesson 24's rule, and the pair is worth holding together:
**overriding** is chosen by the object, **overloading** by the declared type.

## final stops it

```java Final.java
public class Final {
    static final class Sealed {
        String describe() {
            return "cannot be extended";
        }
    }

    static class Extending extends Sealed {
    }

    public static void main(String[] args) {
        System.out.println(new Sealed().describe());
    }
}
```

```output
Final.java:8: error: cannot inherit from final Sealed
    static class Extending extends Sealed {
                                   ^
1 error
```

`final` on a class means nothing may extend it. `final` on a method means nothing
may override that one method.

`String` is final, which is why nobody can write a subclass that breaks its
immutability.

## Common mistakes

**Leaving out `@Override`.** A typo becomes a new method and the parent's
version keeps running.

**Expecting the variable's type to pick the method.** The object picks it.

**Giving a subclass a field with the parent's name.** Now there are two, and
which you see depends on the declared type.

**Forgetting `super(...)` when the parent has no no-argument constructor.** The
file will not compile.

**Calling an overridable method from a constructor.** The subclass's version runs
before its fields are assigned.

**Using inheritance to reuse code.** If the subclass is not genuinely a kind of
the parent, hold an instance as a field instead.

## Practice

```java Practice.java
public class Practice {
    static class Base {
        Base() {
            System.out.println("Base constructor");
            describe();
        }

        void describe() {
            System.out.println("Base.describe");
        }
    }

    static class Derived extends Base {
        String value = "set";

        @Override
        void describe() {
            System.out.println("Derived.describe, value = " + value);
        }
    }

    public static void main(String[] args) {
        new Derived();
    }
}
```

<details><summary>The constructor calls an overridden method. What is value?</summary>

```output
Base constructor
Derived.describe, value = null
```

`null`, even though the field is assigned `"set"` on its declaration.

The order is the explanation. `new Derived()` runs the parent constructor first,
and the parent calls `describe()` — which dispatches to the subclass's version,
because the object already is a `Derived`. But the subclass's field initialisers
have not run yet.

This is why calling an overridable method from a constructor is a known trap: the
override sees a half-built object.

</details>

```java Practice.java
public class Practice {
    static class Parent {
        static String kind() {
            return "parent";
        }

        String name() {
            return "parent";
        }
    }

    static class Child extends Parent {
        static String kind() {
            return "child";
        }

        @Override
        String name() {
            return "child";
        }
    }

    public static void main(String[] args) {
        Parent held = new Child();

        System.out.println(held.name());
        System.out.println(Parent.kind());
        System.out.println(Child.kind());
    }
}
```

<details><summary>One method is static and one is not. Which answers differ?</summary>

```output
child
parent
child
```

`held.name()` is an instance method, so the object chooses: `child`.

The two `kind()` calls are static. They are not overridden at all — `Child.kind`
simply hides `Parent.kind` — and each call is resolved from the class you named,
at compile time.

So a static method cannot be polymorphic. If you find yourself wanting to
override one, you want an instance method.

</details>

:::keypoints
- `extends` gives a subclass the parent's fields and methods, and lets it replace
  methods.
- Which version of an instance method runs is decided by the object, at run time.
- `super.method()` calls the parent's version; `super(...)` calls its
  constructor, first statement only.
- Always write `@Override`; it catches a misspelled name that would otherwise
  compile.
- Fields and static methods are chosen by the declared type, not the object.
:::
