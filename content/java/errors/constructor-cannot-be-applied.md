---
title: "Java error: constructor cannot be applied to given types"
description: The error that appears the moment you write your first constructor, how to read the required and found lines, and the four argument mistakes behind it.
kind: error
track: java
slug: constructor-cannot-be-applied
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You called a constructor with arguments that match none of its declarations. The message lists what it required and what you supplied — and the usual cause is that writing any constructor removes the free no-argument one.
related:
  - incompatible-types
  - cannot-find-symbol
faq:
  - question: Why did new Thing() stop working?
    answer: Because the compiler provides a no-argument constructor only while a class declares none of its own. Writing one removes it.
  - question: How do I keep both?
    answer: Declare both. Have the no-argument one call the other with this(...), so the real work stays in one place.
  - question: What do required and found mean?
    answer: Required is the parameter list of the constructor it found; found is what you passed. "No arguments" under found means you called it empty.
  - question: Why does the order of arguments matter?
    answer: Because arguments are matched by position and type, never by name. Two parameters of the same type can be swapped silently and will compile.
  - question: Is this the same error for methods?
    answer: Nearly. A method gives "method X cannot be applied to given types" with the same required and found lines, and the same causes.
---

```java App.java
public class App {
    static class Book {
        String title;

        Book(String title) {
            this.title = title;
        }
    }

    public static void main(String[] args) {
        Book book = new Book();
        System.out.println(book.title);
    }
}
```

```output
App.java:11: error: constructor Book in class Book cannot be applied to given types;
        Book book = new Book();
                    ^
  required: String
  found:    no arguments
  reason: actual and formal argument lists differ in length
1 error
```

Read the two indented lines. `required: String` is what the constructor wants;
`found: no arguments` is what you gave it.

This is the error that appears the moment you add your first constructor to a
class, and the reason catches everyone: **the free no-argument constructor
disappears.**

## Cause 1 · the vanishing default

A class with no constructor gets one for free. Declare any constructor of your
own and the free one is gone.

```java App.java
public class App {
    static class Free {
        String title;
    }

    static class NotFree {
        String title;

        NotFree(String title) {
            this.title = title;
        }
    }

    public static void main(String[] args) {
        Free free = new Free();
        System.out.println("Free: title is " + free.title);

        NotFree notFree = new NotFree("Dune");
        System.out.println("NotFree: title is " + notFree.title);
    }
}
```

```output
Free: title is null
NotFree: title is Dune
```

`Free` declares no constructor, so `new Free()` works and the field holds its
default.

`NotFree` declares one, so `new NotFree("Dune")` works and `new NotFree()` does
not compile at all.

Nothing was removed from your code — the free constructor was never in it. It
exists only while the class declares none.

## Keeping both constructors

```java App.java
public class App {
    static class Book {
        String title;
        int pages;

        Book(String title, int pages) {
            this.title = title;
            this.pages = pages;
        }

        Book(String title) {
            this(title, 0);
        }

        Book() {
            this("untitled");
        }

        @Override
        public String toString() {
            return title + " (" + pages + " pages)";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Book("Dune", 412));
        System.out.println(new Book("Emma"));
        System.out.println(new Book());
    }
}
```

```output
Dune (412 pages)
Emma (0 pages)
untitled (0 pages)
```

Three constructors, and only one of them assigns anything. `this(...)` delegates
to the fuller version, so there is a single place where the fields are set.

## Cause 2 · arguments in the wrong order

```java App.java
public class App {
    static class Book {
        String title;
        int pages;

        Book(String title, int pages) {
            this.title = title;
            this.pages = pages;
        }
    }

    public static void main(String[] args) {
        Book book = new Book(412, "Dune");
        System.out.println(book.title);
    }
}
```

```output
App.java:13: error: incompatible types: int cannot be converted to String
        Book book = new Book(412, "Dune");
                             ^
Note: Some messages have been simplified; recompile with -Xdiags:verbose to get full output
1 error
```

One error, with the caret under the offending argument, and a note that javac
has simplified the report — `-Xdiags:verbose` would spell out both positions.

You were lucky here, because the types differ. Two parameters of the **same**
type swapped — `Book(String title, String author)` — compiles perfectly and
produces a book whose author is its title.

That is the argument for a builder, or for distinct types, once a constructor has
several parameters of the same kind.

## Cause 3 · a missing argument

```java App.java
public class App {
    static class Point {
        int x;
        int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }
    }

    public static void main(String[] args) {
        Point point = new Point(3);
        System.out.println(point.x);
    }
}
```

```output
App.java:13: error: constructor Point in class Point cannot be applied to given types;
        Point point = new Point(3);
                      ^
  required: int,int
  found:    int
  reason: actual and formal argument lists differ in length
1 error
```

`required: int,int` against `found: int`. The `reason` line says the lists differ
in length, which is the clearest of the three reasons this error gives.

## Cause 4 · a subclass not calling super

```java App.java
public class App {
    static class Shape {
        final String name;

        Shape(String name) {
            this.name = name;
        }
    }

    static class Circle extends Shape {
        final int radius;

        Circle(int radius) {
            this.radius = radius;
        }
    }

    public static void main(String[] args) {
        System.out.println(new Circle(5).name);
    }
}
```

```output
App.java:13: error: constructor Shape in class Shape cannot be applied to given types;
        Circle(int radius) {
                           ^
  required: String
  found:    no arguments
  reason: actual and formal argument lists differ in length
1 error
```

The caret is inside `Circle`'s constructor, which declares no `super(...)` call —
so the compiler inserted `super()`, and `Shape` has no no-argument constructor.

The fix is to call the parent explicitly:

```java App.java
public class App {
    static class Shape {
        final String name;

        Shape(String name) {
            this.name = name;
        }
    }

    static class Circle extends Shape {
        final int radius;

        Circle(int radius) {
            super("circle");
            this.radius = radius;
        }
    }

    public static void main(String[] args) {
        Circle circle = new Circle(5);
        System.out.println(circle.name + " of radius " + circle.radius);
    }
}
```

```output
circle of radius 5
```

`super(...)` must be the first statement in the constructor.

## How to fix it, in 20 seconds

1. Compare `required` with `found`.
2. `no arguments` under found? You lost the free constructor — declare one, or
   pass the arguments.
3. Lists differ in length? Count the parameters.
4. Types in the wrong order? The caret marks each bad position.
5. Inside a subclass constructor? Add `super(...)` as the first statement.

:::keypoints
- Writing any constructor removes the free no-argument one.
- `required` is the constructor's parameter list; `found` is what you passed.
- Arguments match by position and type, never by name.
- A subclass with no `super(...)` gets `super()` inserted, which may not exist.
:::
