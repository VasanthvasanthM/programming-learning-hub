---
title: "Java: interface vs abstract class"
description: What each one can hold, why a class may implement many interfaces and extend only one class, and how default methods narrowed the gap.
kind: concept
track: java
slug: interface-vs-abstract-class
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: An interface says what a type can do; an abstract class is a partly built class that others extend. A class may implement many interfaces and extend only one class, which is usually what decides it.
related:
  - arraylist-vs-linkedlist
  - the-three-maps
faq:
  - question: Which should I default to?
    answer: An interface. It leaves the implementing class free to extend something else, and most of what abstract classes were used for is now a default method.
  - question: Can an interface have fields?
    answer: Only constants. Every field in an interface is implicitly public static final, so it cannot hold per-object state. That is the main thing abstract classes still do.
  - question: What is a default method?
    answer: A method with a body in an interface, added in Java 8. It let the library add methods such as forEach and removeIf to existing interfaces without breaking every implementation.
  - question: Why can a class extend only one class?
    answer: To avoid the question of which parent's state and constructor win. Interfaces carry no state, so implementing several raises no such problem.
  - question: What if two interfaces have the same default method?
    answer: The class must override it and choose, usually with Interface.super.method(). The compiler refuses to pick for you.
---

An **interface** says what a type can do. An **abstract class** is a partly built
class that others extend.

```java Shapes.java
public class Shapes {
    interface Drawable {
        String draw();

        default String describe() {
            return "a shape that draws as " + draw();
        }
    }

    abstract static class Shape {
        protected final String name;

        Shape(String name) {
            this.name = name;
        }

        abstract double area();

        String summary() {
            return name + " with area " + area();
        }
    }

    static class Square extends Shape implements Drawable {
        private final double side;

        Square(double side) {
            super("square");
            this.side = side;
        }

        @Override
        double area() {
            return side * side;
        }

        @Override
        public String draw() {
            return "[]";
        }
    }

    public static void main(String[] args) {
        Square square = new Square(3);

        System.out.println(square.summary());
        System.out.println(square.describe());
        System.out.println(square instanceof Shape);
        System.out.println(square instanceof Drawable);
    }
}
```

```output
square with area 9.0
a shape that draws as []
true
true
```

One class, extending an abstract class **and** implementing an interface. That
combination is the usual arrangement, and it is the clue to the whole question.

## The comparison

| | Interface | Abstract class |
| --- | --- | --- |
| How many per class | any number | **one** |
| Instance fields | no | yes |
| Constructor | no | yes |
| Method bodies | `default` and `static` | any |
| `private` methods | yes, since Java 9 | yes |
| Constants | yes, implicitly `public static final` | yes |
| State shared with subclasses | no | yes |

The first row decides most cases. A class can implement `Comparable`, `Runnable`
and three of your own interfaces; it can extend exactly one class, and if a
library already took that slot, an abstract class is not available to you.

## Why only one parent class

```java Diamond.java
public class Diamond {
    interface Walks {
        default String move() {
            return "walking";
        }
    }

    interface Swims {
        default String move() {
            return "swimming";
        }
    }

    static class Duck implements Walks, Swims {
        @Override
        public String move() {
            return Walks.super.move() + " and " + Swims.super.move();
        }
    }

    public static void main(String[] args) {
        System.out.println(new Duck().move());
    }
}
```

```output
walking and swimming
```

Two interfaces with the same default method. The class **must** override it — the
compiler refuses to choose — and `Walks.super.move()` reaches a specific one.

That is as far as the ambiguity goes, because interfaces carry no state and no
constructor. With two parent classes there would also be two sets of fields and
two constructors to run, in an order nobody can define sensibly. Java avoids the
question by allowing one.

## What an interface cannot hold

```java Fields.java
public class Fields {
    interface Config {
        int MAX = 100;
        String NAME = "config";

        int limit();
    }

    static class Simple implements Config {
        private int limit = 5;

        @Override
        public int limit() {
            return limit;
        }
    }

    public static void main(String[] args) throws NoSuchFieldException {
        System.out.println(Config.MAX + " " + Config.NAME);
        System.out.println(new Simple().limit());

        System.out.println(java.lang.reflect.Modifier.toString(
                Config.class.getField("MAX").getModifiers()));
    }
}
```

```output
100 config
5
public static final
```

`int MAX = 100` in an interface is a **constant**, not a field. The last line
proves it: the modifiers are `public static final` even though none were written.

So an interface cannot hold per-object state. A class that needs shared state for
its subclasses — a name, a connection, a counter — needs an abstract class, and
that is the clearest remaining reason to use one.

## What default methods changed

```java Defaults.java
import java.util.ArrayList;
import java.util.List;

public class Defaults {
    interface Greeter {
        String name();

        default String greet() {
            return "Hello, " + name();
        }

        static Greeter of(String name) {
            return () -> name;
        }
    }

    public static void main(String[] args) {
        Greeter ana = () -> "ana";
        System.out.println(ana.greet());
        System.out.println(Greeter.of("bo").greet());

        List<String> names = new ArrayList<>(List.of("ana", "bo"));
        names.removeIf(name -> name.length() == 2);
        System.out.println(names);
    }
}
```

```output
Hello, ana
Hello, bo
[ana]
```

`greet()` has a body in an interface, so implementations get it free. That is a
`default` method, added in Java 8.

The reason it exists is the third line. `removeIf` was added to `Collection`
long after thousands of classes had implemented it — as an abstract method it
would have broken every one of them. As a default it broke nothing.

Note also that `Greeter` has one abstract method, so a lambda can implement it.
That stops being true the moment a second abstract method is added, which is what
`@FunctionalInterface` checks.

## Which to choose

Use an **interface** when:

- you are describing a capability — comparable, closeable, serialisable
- several unrelated classes should satisfy it
- a lambda should be able to implement it
- you want to leave the single `extends` slot free

Use an **abstract class** when:

- subclasses must share **state** — fields, not constants
- there is real constructor work common to all of them
- the subclasses are genuinely a family, not just similar

In modern Java the interface is the default, and the abstract class is for shared
state.

```java Both.java
public class Both {
    interface Repository<T> {
        T findById(int id);

        default boolean exists(int id) {
            return findById(id) != null;
        }
    }

    abstract static class CachingRepository<T> implements Repository<T> {
        private final java.util.Map<Integer, T> cache = new java.util.HashMap<>();

        @Override
        public T findById(int id) {
            return cache.computeIfAbsent(id, this::load);
        }

        protected abstract T load(int id);

        int cached() {
            return cache.size();
        }
    }

    static class Names extends CachingRepository<String> {
        @Override
        protected String load(int id) {
            System.out.println("loading " + id);
            return "name-" + id;
        }
    }

    public static void main(String[] args) {
        Names names = new Names();

        System.out.println(names.findById(1));
        System.out.println(names.findById(1));
        System.out.println(names.exists(2));
        System.out.println(names.cached() + " cached");
    }
}
```

```output
loading 1
name-1
name-1
loading 2
true
2 cached
```

The interface says what a repository does. The abstract class holds the cache —
state the subclasses share — and leaves one method for them to fill in.

`loading 1` printed once for two calls, because the second found the cache. That
is the shared state doing its job, and it is exactly what an interface could not
have held.

:::keypoints
- An interface describes a capability; an abstract class is a partly built class.
- A class implements many interfaces and extends one class.
- Interface fields are constants — `public static final` whether you write it or
  not.
- Default methods let interfaces grow without breaking implementations.
- Default to an interface; use an abstract class for shared state.
:::
