---
title: Java fields and methods — static vs instance
description: The difference between something each object has and something the class has once, and why a shared static field is the easiest bug to create.
kind: lesson
track: java
block: F · Objects
order: 36
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: An instance field belongs to each object, so every object has its own value. A static field belongs to the class, so there is exactly one of it no matter how many objects exist.
faq:
  - question: When should a method be static?
    answer: When it works only on its arguments and needs nothing from an object. Math.max is static; book.read() is not.
  - question: Why can a static method not use a field?
    answer: Because there is no object for the field to belong to. A static method is called on the class, so it can only see other static members.
  - question: What is static final for?
    answer: Constants. One value, shared by every object, that cannot be reassigned — written in capitals by convention, as in MAX_USERS.
  - question: Is a static field shared between threads?
    answer: Yes, and that is the danger. One value, reachable from everywhere, changed from anywhere. Keep static state immutable unless you have a reason not to.
  - question: Can I call a static method on an object?
    answer: It compiles, and tools will warn you. book.staticMethod() reads as if the object matters when it does not. Write Book.staticMethod().
---

An **instance** field belongs to each object. A **static** field belongs to the
class.

```java Book.java
public class Book {
    static int totalBooks;
    String title;

    Book(String title) {
        this.title = title;
        totalBooks++;
    }

    public static void main(String[] args) {
        Book first = new Book("Dune");
        Book second = new Book("Emma");
        Book third = new Book("Ulysses");

        System.out.println(first.title);
        System.out.println(second.title);
        System.out.println(Book.totalBooks);
    }
}
```

```output
Dune
Emma
3
```

Three objects, three different titles, and **one** `totalBooks`. The constructor
incremented the same counter every time, because there is only one of it.

:::syntax
```java
class Thing {
    static int sharedByAll;   // one, on the class
    int ownedByEach;          // one per object
}
```
:::

## The table

| | Instance | Static |
| --- | --- | --- |
| How many | One per object | One per class |
| Called on | An object: `book.read()` | The class: `Book.count()` |
| Can see instance fields | Yes | **No** |
| Can see static fields | Yes | Yes |
| Exists before any object | No | Yes |

The third row is the one the compiler enforces, and it is where a first Java
program usually stops:

```java Counter.java
public class Counter {
    int count;

    static void show() {
        System.out.println(count);
    }

    public static void main(String[] args) {
        show();
    }
}
```

```output
Counter.java:5: error: non-static variable count cannot be referenced from a static context
        System.out.println(count);
                           ^
1 error
```

`show` is static, so it has no object. `count` belongs to an object. There is
nothing for the name to refer to.

The fix is to decide which you meant. Either the method belongs to an object:

```java Counter.java
public class Counter {
    int count;

    void show() {
        System.out.println(count);
    }

    public static void main(String[] args) {
        Counter counter = new Counter();
        counter.count = 7;
        counter.show();
    }
}
```

```output
7
```

Or the data belongs to the class:

```java Counter.java
public class Counter {
    static int count;

    static void show() {
        System.out.println(count);
    }

    public static void main(String[] args) {
        count = 7;
        show();
    }
}
```

```output
7
```

Both compile. They mean entirely different things, and the question to ask is
whether two of these objects should be able to disagree about the value.

## Constants

`static final` is a value that is shared and cannot be reassigned.

```java Limits.java
public class Limits {
    static final int MAX_USERS = 100;
    static final String VERSION = "2.1";

    public static void main(String[] args) {
        System.out.println(MAX_USERS + " " + VERSION);
        System.out.println(Integer.MAX_VALUE);
        System.out.println(Math.PI);
    }
}
```

```output
100 2.1
2147483647
3.141592653589793
```

Capitals with underscores is the universal convention for these, and tools expect
it.

`Integer.MAX_VALUE` and `Math.PI` are the same idea in the standard library — one
value, on the class, that nobody can change.

## Static methods

A method should be static when it needs nothing from an object.

```java Temperature.java
public class Temperature {
    double celsius;

    Temperature(double celsius) {
        this.celsius = celsius;
    }

    double toFahrenheit() {
        return celsius * 9 / 5 + 32;
    }

    static double celsiusToFahrenheit(double celsius) {
        return celsius * 9 / 5 + 32;
    }

    public static void main(String[] args) {
        Temperature reading = new Temperature(21.5);
        System.out.println(reading.toFahrenheit());

        System.out.println(Temperature.celsiusToFahrenheit(21.5));
    }
}
```

```output
70.7
70.7
```

Same answer, two different shapes.

`toFahrenheit()` converts **this reading**. `celsiusToFahrenheit(21.5)` converts
whatever you pass it and has no opinion about objects.

The second is the right shape for a calculation, a parser or a formatter — which
is why `Math`, `Integer.parseInt` and `String.join` are all static.

## Why it works

Static members are attached to the class, and the class is loaded once, before
any object exists. So a static field has exactly one piece of memory for the
lifetime of the program.

Instance fields live inside each object on the heap. Ten objects means ten copies
of every instance field, and none of them can see each other's.

That is the whole rule, and it explains the compile error above: a static method
is reached without an object, so there is no instance to read a field from.

It also explains why static state is risky.

```java Shared.java
import java.util.ArrayList;
import java.util.List;

public class Shared {
    static List<String> log = new ArrayList<>();
    List<String> ownLog = new ArrayList<>();

    void record(String message) {
        log.add(message);
        ownLog.add(message);
    }

    public static void main(String[] args) {
        Shared first = new Shared();
        Shared second = new Shared();

        first.record("from first");
        second.record("from second");

        System.out.println("shared: " + log);
        System.out.println("first's own: " + first.ownLog);
        System.out.println("second's own: " + second.ownLog);
    }
}
```

```output
shared: [from first, from second]
first's own: [from first]
second's own: [from second]
```

The shared list collected both messages. Nothing in `first` knows about
`second`, and yet they wrote to the same place.

:::warning
A mutable `static` field is global state. Every object can change it, every
thread can change it at once, and a test that runs second sees what the first one
left behind. Keep static state immutable unless you have a specific reason not
to.
:::

## Calling a static method on an object

```java Odd.java
public class Odd {
    static String describe() {
        return "a static method";
    }

    public static void main(String[] args) {
        Odd thing = new Odd();

        System.out.println(thing.describe());
        System.out.println(Odd.describe());

        Odd nothing = null;
        System.out.println(nothing.describe());
    }
}
```

```output
a static method
a static method
a static method
```

All three work, including the one called through a **null** reference.

That last line is not a trick. The compiler resolved `nothing.describe()` to
`Odd.describe()`, because the method is static and the object was never needed.
No reference is read at run time, so there is nothing to be null.

It is legal, it is confusing, and it is why every linter flags it. Call a static
method on the class.

## Common mistakes

**Using an instance field from a static method.** Decide which one you meant.

**Making everything static to silence that error.** It works, and you no longer
have objects — just a file of global variables.

**A mutable static collection.** Global state, shared by everything.

**Calling a static method through an object.** Legal and misleading.

**Expecting `static final` on a list to freeze the contents.** It fixes the
reference only.

**A static counter in a class used by several threads.** `count++` is not one
step; use `AtomicInteger`.

## Practice

```java Practice.java
public class Practice {
    static int created;
    int id;

    Practice() {
        created++;
        id = created;
    }

    public static void main(String[] args) {
        Practice a = new Practice();
        Practice b = new Practice();
        Practice c = new Practice();

        System.out.println(a.id + " " + b.id + " " + c.id);
        System.out.println(created + " " + a.created + " " + Practice.created);
    }
}
```

<details><summary>Each object takes an id from the shared counter.</summary>

```output
1 2 3
3 3 3
```

`id` is an instance field, so each object kept the number it was given.

`created` is static, so all three ways of reading it give 3 — including
`a.created`, which is the misleading spelling from the section above.

This is the standard way to give objects sequential ids. In a multi-threaded
program it is also a bug: two threads can run `created++` at the same moment and
both get the same id.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    static final List<String> NAMES = new ArrayList<>(List.of("ana"));

    public static void main(String[] args) {
        NAMES.add("bo");
        System.out.println(NAMES);

        NAMES.clear();
        System.out.println(NAMES);
    }
}
```

<details><summary>The field is static final. Does adding to it compile?</summary>

```output
[ana, bo]
[]
```

Yes. `final` fixes the **reference**, not the contents.

`NAMES = new ArrayList<>()` would not compile. Adding, clearing and replacing
elements all work — and because the field is static, every part of the program
shares the damage.

For a constant list, use `List.of("ana")`, which cannot be changed either way.

</details>

:::keypoints
- An instance field is one per object; a static field is one per class.
- A static method cannot see instance fields, because there is no object.
- `static final` in capitals is the convention for constants.
- A mutable static field is global state, shared by every object and thread.
- `final` on a collection fixes the reference, not the contents.
:::
