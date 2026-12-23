---
title: Java variables
description: What a Java variable really is, why its type is fixed for life, and the difference between copying a number and copying a reference — with runnable examples.
kind: lesson
track: java
block: A · Getting started
order: 3
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: A Java variable is a named box of a fixed type. The type is chosen when you declare it and never changes. A box holding a primitive holds the value itself; a box holding an object holds a reference to it, and that difference is behind most variable surprises in Java.
faq:
  - question: Do I always have to write the type?
    answer: For fields and method parameters, yes. For a local variable with an initial value you can write var instead, and the compiler infers the type from the right-hand side. The variable is still strongly typed; you simply did not spell the type out.
  - question: What is the difference between = and ==?
    answer: A single = stores a value in a variable. A double == compares. For numbers == compares values; for objects it compares references, which is why comparing strings with == is the most common beginner bug in Java and has its own page.
  - question: Why did changing one list change another?
    answer: Because both variables held a reference to the same list. Assigning copied the reference, not the list. Use new ArrayList<>(original) when you want a second list rather than a second name for the first one.
  - question: Should constants really be in capitals?
    answer: For static final constants, yes — MAX_USERS is the universal convention and tools expect it. For an ordinary final local variable inside a method, normal camelCase is usual. Neither is enforced by the compiler.
---

A Java variable is a **box with a fixed type**. You say what kind of thing it
holds when you declare it, and that never changes for as long as the variable
exists.

If you are arriving from Python or JavaScript, this is the difference that will
bite you first. There, a name is a label you can stick on anything. Here, `int
count` is a commitment: that box holds whole numbers, on every line of the file,
and the compiler will hold you to it.

## Declaring one

Type, name, value:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int count = 3;
        String name = "ana";
        double price = 19.99;
        boolean ready = true;

        System.out.println(count + " " + name + " " + price + " " + ready);
    }
}
```

```output
3 ana 19.99 true
```

You can change what is in the box as often as you like:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int value = 10;
        value = 20;
        value = value + 1;
        System.out.println(value);
    }
}
```

```output
21
```

What you cannot do is change what **kind** of thing the box holds:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int value = 10;
        value = "twenty";
        System.out.println(value);
    }
}
```

```output
Variables.java:4: error: incompatible types: String cannot be converted to int
        value = "twenty";
                ^
1 error
```

Nothing ran. The compiler knows `value` is an `int` everywhere in the file, so it
refuses the file rather than letting the mistake reach a user.

## Letting the compiler write the type

Since Java 10, a **local** variable with an initial value can be declared with
`var`:

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        var count = 3;
        var name = "ana";
        var names = new ArrayList<String>();
        names.add(name);

        System.out.println(count + " " + name + " " + names);
    }
}
```

```output
3 ana [ana]
```

`var` is not Python's `var` and not JavaScript's. It is not a dynamic type and it
is not `Object`: `count` is exactly an `int`, and `count = "ana"` on the next line
would still fail to compile. The only thing that changed is who typed the word.

Use it where the right-hand side already names the type — `var orders = new
ArrayList<Order>()` says `ArrayList<Order>` once instead of twice. Avoid it where
the type then appears nowhere at all, as in `var result = process(input)`, which
tells a reader nothing.

`var` works for local variables only. Fields, parameters and return types must
be spelled out.

## Constants

`final` means the box may be filled once:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        final int MAX_USERS = 100;
        System.out.println(MAX_USERS);

        MAX_USERS = 200;
    }
}
```

```output
Variables.java:6: error: cannot assign a value to final variable MAX_USERS
        MAX_USERS = 200;
        ^
1 error
```

Note that this is a compiler error, so the `100` on the line before it never
printed either.

## Why it works

Every variable is a small, named piece of memory, and what sits in it depends on
the type.

A **primitive** variable — `int`, `double`, `boolean`, `char` and the four others
in lesson 4 — holds the value itself. Copying one copies the value, and the two
are then unrelated:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int x = 5;
        int y = x;
        x = 9;
        System.out.println(x + " " + y);
    }
}
```

```output
9 5
```

An **object** variable holds a *reference*: the address of something that lives
elsewhere in memory. Copying it copies the address, and both variables then name
one object:

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        List<String> a = new ArrayList<>();
        a.add("first");

        List<String> b = a;
        b.add("second");

        System.out.println(a);
        System.out.println(b);
        System.out.println(a == b);
    }
}
```

```output
[first, second]
[first, second]
true
```

`a` changed because there was only ever one list. The `true` on the last line is
the proof: `==` on two object variables asks whether they hold the same reference,
and they do.

This is why assignment is cheap no matter how large the object is — a reference is
a fixed handful of bytes whether it points at an empty list or a million-element
one. It is also why a method that "changed my list when I did not ask it to" could:
you passed it the reference, so it got a way to reach your list, not a copy of it.
Lesson 22 is about nothing else.

If you want a second list, say so: `List<String> b = new ArrayList<>(a);`.

## Common mistakes

**`variable x might not have been initialized`** — you declared a local variable
without a value and then read it. Unlike a field, a local variable has no default,
and the compiler refuses to guess.

**Thinking `var` makes Java dynamic.** It infers one fixed type at the point of
declaration and nothing more.

**Comparing strings with `==`.** It compares references, so it is sometimes true
by accident, which is worse than being always wrong. Use `.equals()`; there is a
whole page on why.

**Expecting `final` to make an object unchangeable.** `final List<String> names`
means the variable cannot be pointed at a different list. The list itself can
still be added to all day.

**Declaring everything at the top of the method,** which is a habit from C. Declare
a variable on the line you first need it; the narrower its scope, the less of the
method you have to read to know its value.

## Practice

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int total;
        System.out.println(total);
    }
}
```

<details><summary>Does this print 0, print nothing, or fail?</summary>

```output
Variables.java:4: error: variable total might not have been initialized
        System.out.println(total);
                           ^
1 error
```

It fails to compile.

A **local** variable has no default value. A **field** of a class does — an `int`
field starts at 0 and an object field at `null` — and that inconsistency is
deliberate: a field may legitimately be filled in later by a constructor or a
setter, whereas a local variable read before assignment is always a mistake, so
the compiler can afford to be strict about it.

</details>

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        final List<String> names = new ArrayList<>();
        names.add("ana");
        names.add("bo");
        System.out.println(names);
    }
}
```

<details><summary>The list is final. Does adding to it compile?</summary>

```output
[ana, bo]
```

Yes.

`final` applies to the **box**, not to its contents. The variable `names` must go
on referring to that one list for the rest of the method; the list is an ordinary
mutable `ArrayList` and does not care. If you want contents that cannot change,
you need an immutable list — `List.of("ana", "bo")` — which is lesson 18.

</details>
