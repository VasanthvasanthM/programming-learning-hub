---
title: "Java: ClassCastException"
description: Why a cast that compiles can still fail, how to read the long message, and the pattern-matching instanceof that replaces casting altogether.
kind: error
track: java
slug: classcastexception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You cast an object to a type it is not. A cast is a promise to the compiler rather than a conversion, so an untrue promise fails at run time. The message names both classes and the module each came from.
related:
  - incompatible-types
  - nullpointerexception
faq:
  - question: Why did the cast compile?
    answer: Because the compiler only checks that the cast is possible, not that it is true. Casting an Object to a String is possible, so it waits until run time to find out.
  - question: What is all the "module java.base of loader" text?
    answer: The module and class loader each class came from. It matters when two copies of the same class exist, and is noise otherwise — read the two class names and ignore the rest.
  - question: How do I avoid casting?
    answer: Use instanceof with a pattern — if (x instanceof String s) — which tests and declares in one step. With generics you rarely need a cast at all.
  - question: Why does casting a null not throw?
    answer: Because there is no object to be the wrong type. A null cast succeeds and the failure moves to the first method call on it.
---

```java App.java
public class App {
    public static void main(String[] args) {
        Object value = 42;

        String text = (String) value;
        System.out.println(text);
    }
}
```

```output
Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at App.main(App.java:5)
[exit status 1]
```

Read the first clause and stop: *class java.lang.Integer cannot be cast to class
java.lang.String*.

Everything in brackets is module and class-loader detail. It matters only when
two copies of the same class exist on the classpath — and then it is the thing
that proves it.

## Why it compiled

A cast is a **promise**, not a conversion. The compiler checks only that the cast
could be true: an `Object` might be a `String`, so `(String) value` is allowed.

Casting between types that can never be related is rejected at compile time:

```java App.java
public class App {
    public static void main(String[] args) {
        String text = "ana";

        Integer number = (Integer) text;
        System.out.println(number);
    }
}
```

```output
App.java:5: error: incompatible types: String cannot be converted to Integer
        Integer number = (Integer) text;
                                   ^
1 error
```

So the compiler helps when it can prove the cast is impossible, and steps aside
when it cannot.

## Cause 1 · a collection holding mixed types

```java App.java
import java.util.ArrayList;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<Object> values = new ArrayList<>();
        values.add("ana");
        values.add(42);

        for (Object value : values) {
            String text = (String) value;
            System.out.println(text.toUpperCase());
        }
    }
}
```

```output
ANA
Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at App.main(App.java:11)
[exit status 1]
```

The first element cast fine and the second did not. A `List<Object>` or a raw
`List` accepts anything, so the mistake surfaces at the cast rather than at the
`add`.

`List<String>` would have rejected `values.add(42)` at compile time.

## Cause 2 · a parent-typed variable

```java App.java
public class App {
    static class Animal {}
    static class Dog extends Animal {}
    static class Cat extends Animal {}

    public static void main(String[] args) {
        Animal animal = new Cat();

        Dog dog = (Dog) animal;
        System.out.println(dog);
    }
}
```

```output
Exception in thread "main" java.lang.ClassCastException: class App$Cat cannot be cast to class App$Dog (App$Cat and App$Dog are in unnamed module of loader 'app')
	at App.main(App.java:9)
[exit status 1]
```

Both are `Animal`s, so the cast compiles. Neither is the other, so it fails.

Note the class names here: `App$Cat` with a dollar sign is how a nested class is
named. The outer class comes first.

## The fix · pattern matching

```java App.java
import java.util.List;

public class App {
    static String describe(Object value) {
        if (value instanceof String text) {
            return "a string of " + text.length() + " characters";
        }
        if (value instanceof Integer number) {
            return "the number " + (number + 1) + " minus one";
        }
        return "something else: " + value.getClass().getSimpleName();
    }

    public static void main(String[] args) {
        for (Object value : List.of("ana", 42, 1.5)) {
            System.out.println(describe(value));
        }
    }
}
```

```output
a string of 3 characters
the number 43 minus one
something else: Double
```

`value instanceof String text` tests the type **and** declares the variable, so
there is no cast to get wrong. This arrived in Java 16 and replaces the old
test-then-cast pair.

A switch can do the same since Java 21:

```java App.java
import java.util.List;

public class App {
    static String describe(Object value) {
        return switch (value) {
            case String text -> "a string of " + text.length() + " characters";
            case Integer number -> "the number " + number;
            case null -> "nothing at all";
            default -> "something else: " + value.getClass().getSimpleName();
        };
    }

    public static void main(String[] args) {
        for (Object value : java.util.Arrays.asList("ana", 42, 1.5, null)) {
            System.out.println(describe(value));
        }
    }
}
```

```output
a string of 3 characters
the number 42
something else: Double
nothing at all
```

`case null` is allowed in a pattern switch, which is the one place a switch does
not throw on null.

`Arrays.asList` is used here rather than `List.of`, because `List.of` rejects
nulls.

## Casting null

```java App.java
public class App {
    public static void main(String[] args) {
        Object nothing = null;

        String text = (String) nothing;
        System.out.println("the cast itself was fine: " + text);

        System.out.println(text.length());
    }
}
```

```output
the cast itself was fine: null
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<local2>" is null
	at App.main(App.java:8)
[exit status 1]
```

Casting a null never throws a `ClassCastException` — there is no object to be the
wrong type. The failure moves to the first method call, as a
`NullPointerException`.

## How to fix it, in 20 seconds

1. Read the two class names in the first clause.
2. Find the cast on the line the trace names.
3. Replace it with `instanceof` and a pattern variable.
4. If the value came from a collection, type the collection properly instead.

:::keypoints
- A cast is a promise to the compiler; an untrue one fails at run time.
- The module and loader text matters only when duplicate classes exist.
- `instanceof` with a pattern tests and declares in one step — prefer it to a
  cast.
- Casting null succeeds; the failure arrives at the first method call.
:::
