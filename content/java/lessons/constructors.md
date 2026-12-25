---
title: Java constructors
description: How an object is set up before anyone can use it, why adding one constructor removes the free one, and what this(...) does between them.
kind: lesson
track: java
block: F · Objects
order: 37
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: A constructor runs once, when the object is created, and its job is to leave the object usable. It has the class's name and no return type. Write one and the free no-argument constructor disappears.
faq:
  - question: Why does new Thing() stop compiling when I add a constructor?
    answer: Because the no-argument constructor you were using was supplied by the compiler only while the class had none of its own. Add it back explicitly if you still want it.
  - question: Can a class have several constructors?
    answer: Yes, with different parameter lists, exactly like overloaded methods. Have the short ones call the full one with this(...).
  - question: What is the difference between this(...) and super(...)?
    answer: this(...) calls another constructor of the same class; super(...) calls the parent's. Either must be the first statement, so you cannot use both.
  - question: Should a constructor do real work?
    answer: No. Its job is to set the fields and validate them. Work that can fail or take time belongs in a method the caller chooses to call.
  - question: Why validate in the constructor?
    answer: So an invalid object cannot exist at all. Checking later means every method has to re-check, and one that forgets ships the bad value onward.
---

A constructor runs once, when the object is created. Its job is to leave the
object ready to use.

```java Book.java
public class Book {
    String title;
    int pages;

    Book(String title, int pages) {
        this.title = title;
        this.pages = pages;
    }

    public static void main(String[] args) {
        Book book = new Book("Dune", 412);

        System.out.println(book.title + ", " + book.pages);
    }
}
```

```output
Dune, 412
```

Two rules of shape: it has the **same name as the class**, and it has **no return
type**. Not even `void`.

`this.title = title` is the standard line. The parameter and the field share a
name, so `this.` says which is which — lesson 26 covered what happens without it.

:::syntax
```java
class Thing {
    Thing(Type parameter) {
        this.field = parameter;
    }
}
```
:::

## The free constructor disappears

A class with no constructor gets one for free. Write your own, and the free one
is gone.

```java Book.java
public class Book {
    String title;

    Book(String title) {
        this.title = title;
    }

    public static void main(String[] args) {
        Book book = new Book();
        System.out.println(book.title);
    }
}
```

```output
Book.java:9: error: constructor Book in class Book cannot be applied to given types;
        Book book = new Book();
                    ^
  required: String
  found:    no arguments
  reason: actual and formal argument lists differ in length
1 error
```

The error is clear once you know the rule, and baffling before: `new Book()`
worked yesterday and the only change was adding a constructor.

The compiler supplies a no-argument constructor **only** while the class declares
none. If you want both, write both.

## Several constructors

Same name, different parameter lists — overloading, exactly as in lesson 24.

```java Book.java
public class Book {
    String title;
    int pages;
    boolean borrowed;

    Book(String title, int pages, boolean borrowed) {
        this.title = title;
        this.pages = pages;
        this.borrowed = borrowed;
    }

    Book(String title, int pages) {
        this(title, pages, false);
    }

    Book(String title) {
        this(title, 0);
    }

    @Override
    public String toString() {
        return title + " (" + pages + " pages, borrowed=" + borrowed + ")";
    }

    public static void main(String[] args) {
        System.out.println(new Book("Dune", 412, true));
        System.out.println(new Book("Emma", 474));
        System.out.println(new Book("Unknown"));
    }
}
```

```output
Dune (412 pages, borrowed=true)
Emma (474 pages, borrowed=false)
Unknown (0 pages, borrowed=false)
```

`this(...)` calls another constructor of the same class. The chain means the
fields are assigned in exactly one place, so a later change cannot be applied to
two of the three.

`this(...)` must be the **first statement**. That is why the shortest constructor
cannot do a check before delegating.

## Validating

The strongest reason to have a constructor at all: an invalid object never
exists.

```java Book.java
public class Book {
    String title;
    int pages;

    Book(String title, int pages) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title must not be blank");
        }
        if (pages < 1) {
            throw new IllegalArgumentException("pages must be positive, got " + pages);
        }
        this.title = title;
        this.pages = pages;
    }

    public static void main(String[] args) {
        System.out.println(new Book("Dune", 412).title);

        try {
            new Book("Emma", -5);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        try {
            new Book("  ", 100);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
Dune
rejected: pages must be positive, got -5
rejected: title must not be blank
```

No `Book` with −5 pages was ever created. Every method on the class can now
assume `pages` is positive, without checking again.

Validate here and nowhere else, and the rest of the class gets shorter.

## Why it works

`new Book("Dune", 412)` is four steps (lesson 35): reserve memory, default the
fields, run the constructor, return the reference.

The constructor is step three, which means the fields already hold `0`, `false`
or `null` when it starts. You can watch the order:

```java Order.java
public class Order {
    int fromInitialiser = 1;
    int fromConstructor;

    Order() {
        System.out.println("constructor starts, fromInitialiser = " + fromInitialiser);
        fromConstructor = 2;
        System.out.println("constructor ends");
    }

    public static void main(String[] args) {
        Order order = new Order();
        System.out.println(order.fromInitialiser + " " + order.fromConstructor);
    }
}
```

```output
constructor starts, fromInitialiser = 1
constructor ends
1 2
```

Field initialisers run **before** the constructor body. So `fromInitialiser` was
already 1 by the time the first line printed.

That ordering is why a constructor can safely rely on initialisers, and why a
field initialised in both places ends up with the constructor's value.

## Copy constructors

A constructor that takes the same type makes a copy, which is how you stop
handing out your own state.

```java Basket.java
import java.util.ArrayList;
import java.util.List;

public class Basket {
    private final List<String> items;

    Basket(List<String> items) {
        this.items = new ArrayList<>(items);
    }

    Basket(Basket other) {
        this(other.items);
    }

    void add(String item) {
        items.add(item);
    }

    @Override
    public String toString() {
        return items.toString();
    }

    public static void main(String[] args) {
        List<String> caller = new ArrayList<>(List.of("apples"));

        Basket basket = new Basket(caller);
        caller.add("sneaked in");

        System.out.println("basket: " + basket);
        System.out.println("caller: " + caller);

        Basket copy = new Basket(basket);
        copy.add("only in the copy");

        System.out.println("basket: " + basket);
        System.out.println("copy:   " + copy);
    }
}
```

```output
basket: [apples]
caller: [apples, sneaked in]
basket: [apples]
copy:   [apples, only in the copy]
```

The constructor copied the list rather than storing the caller's, so adding to
`caller` afterwards did nothing to the basket.

Storing it directly — `this.items = items` — would have left two owners of one
list. That is lesson 22's warning, in the place it matters most.

## Common mistakes

**Giving the constructor a return type.** `void Book(...)` is an ordinary method
that happens to share the class's name, and `new Book(...)` will not find it.

**Expecting `new Thing()` to keep working** after adding a constructor. Write the
no-argument one too if you need it.

**Writing `title = title` instead of `this.title = title`.** It assigns the
parameter to itself and leaves the field null.

**Doing real work in a constructor.** Reading a file or opening a connection
there makes the class hard to test and the failure hard to place.

**Calling an overridable method from a constructor.** The subclass's version runs
before the subclass's fields are set.

**Storing a collection the caller still holds.** Copy it.

## Practice

```java Practice.java
public class Practice {
    static class Point {
        int x;
        int y;

        Point(int x, int y) {
            x = x;
            y = y;
        }
    }

    public static void main(String[] args) {
        Point p = new Point(3, 4);
        System.out.println(p.x + "," + p.y);
    }
}
```

<details><summary>The constructor assigns both fields. Does it?</summary>

```output
0,0
```

No. `x = x` assigned the parameter to itself, and the fields kept the defaults
they were given in step two.

It compiles without a word from javac. Most linters flag a self-assignment, but
the compiler does not.

`this.x = x; this.y = y;` is the fix, and writing `this.` always — even where
there is no clash — makes this mistake impossible.

</details>

```java Practice.java
public class Practice {
    static class Config {
        String host;
        int port;

        Config() {
            this("localhost");
            System.out.println("no-arg constructor finished");
        }

        Config(String host) {
            this(host, 8080);
            System.out.println("one-arg constructor finished");
        }

        Config(String host, int port) {
            this.host = host;
            this.port = port;
            System.out.println("two-arg constructor finished");
        }
    }

    public static void main(String[] args) {
        Config config = new Config();
        System.out.println(config.host + ":" + config.port);
    }
}
```

<details><summary>Three constructors chained. In what order do they finish?</summary>

```output
two-arg constructor finished
one-arg constructor finished
no-arg constructor finished
localhost:8080
```

Innermost first. `this(...)` runs before anything else in the constructor, so
each one waits for the one it delegated to.

It is the same shape as the recursion trace in lesson 29: calls go in, and they
come back out in reverse order.

</details>

:::keypoints
- A constructor has the class's name, no return type, and runs once at creation.
- Writing any constructor removes the free no-argument one.
- `this(...)` delegates to another constructor and must be the first statement.
- Validate in the constructor, so an invalid object cannot exist.
- Copy a collection you are given instead of storing the caller's reference.
:::
