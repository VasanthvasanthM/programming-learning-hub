---
title: Java class and object
description: What a class really declares, what new actually does, and the difference between a class, an object and a reference to one.
kind: lesson
track: java
block: F · Objects
order: 35
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: A class is a description of a kind of thing. An object is one actual thing built from that description. new builds an object and gives you a reference to it, and each object has its own copy of the fields.
faq:
  - question: What is the difference between a class and an object?
    answer: A class is the description, written once. An object is one thing made from it, and you can make as many as you like. Each object has its own field values.
  - question: What does new do?
    answer: It reserves memory for the object, sets the fields to their defaults, runs the constructor, and gives you a reference to the result.
  - question: Can a file hold more than one class?
    answer: Yes, but only one of them may be public, and the file must be named after that one. Small helper classes are often written in the same file.
  - question: Why does printing an object give me letters and numbers?
    answer: Because the default toString prints the class name and an identity number. Override toString, or use a record, and you get something readable.
  - question: When should I use a record instead?
    answer: When the class is just data that does not change. A record gives you the constructor, equals, hashCode and toString for free in one line.
---

A class describes a kind of thing. An object is one actual thing built from that
description.

```java Book.java
public class Book {
    String title;
    int pages;

    public static void main(String[] args) {
        Book first = new Book();
        first.title = "Dune";
        first.pages = 412;

        Book second = new Book();
        second.title = "Emma";
        second.pages = 474;

        System.out.println(first.title + ", " + first.pages + " pages");
        System.out.println(second.title + ", " + second.pages + " pages");
    }
}
```

```output
Dune, 412 pages
Emma, 474 pages
```

One class, two objects. Each has its **own** `title` and `pages`, which is the
whole point: the class says what a book has, and each book has its own values.

:::syntax
```java
class Name {
    Type field;
}

Name thing = new Name();
```
:::

## What new does

Four steps, in order:

1. reserve memory for the object
2. set every field to its default — `0`, `false`, or `null`
3. run the constructor
4. hand back a reference to the object

You can see step 2:

```java Book.java
public class Book {
    String title;
    int pages;
    boolean borrowed;

    public static void main(String[] args) {
        Book book = new Book();

        System.out.println(book.title);
        System.out.println(book.pages);
        System.out.println(book.borrowed);
    }
}
```

```output
null
0
false
```

Fields get defaults; local variables do not. Lesson 26 explained why — a field
may legitimately be filled in later, a local read before assignment is always a
mistake.

:::warning
`title` is `null`, not an empty string. `book.title.length()` on a fresh object
throws a `NullPointerException`.
:::

## Class, object, reference

Three words people use interchangeably, and the difference matters.

| Word | What it is |
| --- | --- |
| Class | The description. One per `class Book`. |
| Object | One thing built from it. One per `new Book()`. |
| Reference | A variable that points at an object. Many can point at one. |

```java Book.java
public class Book {
    String title;

    public static void main(String[] args) {
        Book original = new Book();
        original.title = "Dune";

        Book alias = original;
        alias.title = "changed through alias";

        System.out.println(original.title);
        System.out.println(original == alias);

        Book separate = new Book();
        separate.title = "Dune";

        System.out.println(original == separate);
    }
}
```

```output
changed through alias
true
false
```

`alias` and `original` are two references to **one** object, so a change through
either is visible through both.

`separate` is a second object that happens to hold the same text. `==` compares
references, so it is false.

That is lesson 22's rule, now with your own class.

## Methods on an object

Fields describe a thing. Methods are what it can do.

```java Book.java
public class Book {
    String title;
    int pages;
    int pagesRead;

    void read(int count) {
        pagesRead = Math.min(pagesRead + count, pages);
    }

    boolean isFinished() {
        return pagesRead >= pages;
    }

    int percentRead() {
        return pagesRead * 100 / pages;
    }

    public static void main(String[] args) {
        Book book = new Book();
        book.title = "Dune";
        book.pages = 400;

        book.read(100);
        System.out.println(book.percentRead() + "% read, finished: " + book.isFinished());

        book.read(500);
        System.out.println(book.percentRead() + "% read, finished: " + book.isFinished());
    }
}
```

```output
25% read, finished: false
100% read, finished: true
```

Inside a method, `pages` and `pagesRead` mean *this object's* fields. There is no
need to pass them in, because the method is already attached to an object.

Note that `read(500)` did not take the count past 400. The `Math.min` inside the
method protects the object from a bad instruction — which is why the field being
public here is a problem, and lesson 39 is about fixing it.

## Why it works

An object lives on the **heap**: a region of memory where things live for as long
as something refers to them. A reference is a variable holding its address, and
references live in the method's frame on the stack.

So `Book first = new Book();` creates two things. The object is on the heap, and
`first` is a small variable on the stack pointing at it.

That explains the behaviour you have already seen:

- copying a reference copies the address, not the object
- two references can reach one object
- passing an object to a method passes the address

It also answers "who deletes it". Nothing does, explicitly. When no reference can
reach the object any more, the garbage collector reclaims it at some later point.
Java has no `delete` and no `free`.

```java Lifetime.java
public class Lifetime {
    String name;

    Lifetime(String name) {
        this.name = name;
    }

    public static void main(String[] args) {
        Lifetime thing = new Lifetime("first");
        System.out.println(thing.name);

        thing = new Lifetime("second");
        System.out.println(thing.name);
    }
}
```

```output
first
second
```

The first object became unreachable the moment `thing` was pointed at the second
one. It still existed; nothing could get to it. That is what makes it garbage.

## Printing an object

```java Book.java
public class Book {
    String title;
    int pages;

    @Override
    public String toString() {
        return "Book[" + title + ", " + pages + " pages]";
    }

    public static void main(String[] args) {
        Book book = new Book();
        book.title = "Dune";
        book.pages = 412;

        System.out.println(book);
        System.out.println("about: " + book);
    }
}
```

```output
Book[Dune, 412 pages]
about: Book[Dune, 412 pages]
```

Without that `toString`, printing a `Book` gives something like
`Book@1b6d3586` — the class name and an identity number that **changes on every
run**. That is why no page on this site prints an object that has not defined
one.

`System.out.println(book)` and `"about: " + book` both call `toString`
automatically. Lesson 40 covers it properly.

## When a record is better

If the class is only data, and that data never changes, say so in one line.

```java Books.java
public class Books {
    record Book(String title, int pages) {
        boolean isLong() {
            return pages > 400;
        }
    }

    public static void main(String[] args) {
        Book book = new Book("Dune", 412);

        System.out.println(book);
        System.out.println(book.title() + " " + book.pages());
        System.out.println(book.isLong());
        System.out.println(book.equals(new Book("Dune", 412)));
        System.out.println(book == new Book("Dune", 412));
    }
}
```

```output
Book[title=Dune, pages=412]
Dune 412
true
true
false
```

One line of declaration gives you all of that:

| What you get | From |
| --- | --- |
| A constructor taking both parts | generated |
| `title()` and `pages()` readers | generated |
| A readable `toString` | generated |
| `equals` that compares the values | generated |
| A matching `hashCode` | generated |

The last two output lines are the pair worth remembering: `equals` is `true`
because the values match, and `==` is `false` because they are still two
objects. A record changes what `equals` means, not what `==` means.

You can add methods of your own, like `isLong()`. What you cannot do is change
the fields — they are final, which is the point.

## Common mistakes

**Calling a method on a field that is still null.** A fresh object's object
fields are `null`.

**Expecting `==` to compare contents.** It compares references. Use `equals`.

**Printing an object with no `toString`.** You get an identity number.

**Making every field public.** Anyone can set `pages` to −5. Lesson 39.

**One class per file, always.** A small helper class in the same file is normal.
Only the public one must match the filename.

**Writing a full class for plain data.** Use a record.

## Practice

```java Practice.java
public class Practice {
    static class Counter {
        int count;

        void increment() {
            count++;
        }
    }

    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = new Counter();
        Counter c = a;

        a.increment();
        c.increment();
        b.increment();

        System.out.println(a.count + " " + b.count + " " + c.count);
    }
}
```

<details><summary>Three variables, two objects, three increments.</summary>

```output
2 1 2
```

`a` and `c` are the same object, so its count reached 2. `b` is a separate
object with its own count of 1.

Counting the objects rather than the variables is the habit worth building: there
are two `new` calls, so there are two counters.

</details>

```java Practice.java
public class Practice {
    static class Box {
        String label;
    }

    public static void main(String[] args) {
        Box box = new Box();

        System.out.println("label is: " + box.label);
        System.out.println(box.label.length());
    }
}
```

<details><summary>The first line prints. Does the second?</summary>

```output
label is: null
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<local1>.label" is null
	at Practice.main(Practice.java:10)
[exit status 1]
```

No. Concatenating a null reference produces the text `null`, so the first line
worked. Calling a method on it throws.

The message names the field: `<local1>.label`. It knows which field was null,
and it has no source name for the variable holding the box, so it reports the
slot's position instead.

</details>

:::keypoints
- A class is the description; an object is one thing built from it; a reference
  points at an object.
- `new` reserves memory, defaults the fields, runs the constructor, returns a
  reference.
- Fields default to `0`, `false` or `null`. Locals have no default.
- Several references can point at one object, and `==` compares references.
- Give a class a `toString`, or use a record, before you print it.
:::
