---
title: "Java: Could not find or load main class"
description: The error that means java was given the wrong name or the wrong classpath, and the six spellings that cause it — with the right command for each.
kind: error
track: java
slug: could-not-find-or-load-main-class
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: The java command takes a class name, not a file name. This error means it could not find that class on the classpath — usually because a path was passed instead of a name, or the package was left out.
related:
  - non-static-context
  - cannot-find-symbol
  - public-class-filename
faq:
  - question: Why can I not pass the file name?
    answer: Because java loads a compiled class by name, turning the name into a path itself. The only exception is single-file source mode, where java Main.java compiles and runs in one step.
  - question: Do I include the package?
    answer: Yes. The argument is the full name — com.example.Main, not Main — and the classpath points at the folder containing the com directory.
  - question: Why does it work in my IDE?
    answer: Because the IDE builds the classpath and passes the full name for you. From a terminal both are yours to get right.
  - question: What if the class exists but still is not found?
    answer: Then the classpath does not include it. Check -cp, and remember that setting -cp replaces the default of the current directory rather than adding to it.
  - question: Is a missing main method the same error?
    answer: No. That one says "Main method not found in class X", which means the class was found and had no suitable main.
---

The `java` command takes a **class name**. Nearly every case of this error is a
file name given instead.

```bash
java Main.class
java out/com/example/Main.class
java src/Main.java
```

All three are wrong. The right forms are:

```bash
java -cp out com.example.Main
java Main.java
```

The first runs a compiled class. The second is single-file source mode, which
compiles and runs in one step and is the only time `java` accepts a `.java` path.

## What the error looks like

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println("java looks for a class NAME on the classpath,");
        System.out.println("and turns that name into a path itself:");

        String name = "com.example.Main";
        System.out.println("  " + name + "  ->  " + name.replace('.', '/') + ".class");

        System.out.println("so these are the two things that can be wrong:");
        System.out.println("  1. the name (spelling, case, missing package)");
        System.out.println("  2. the classpath (where it looked)");
    }
}
```

```output
java looks for a class NAME on the classpath,
and turns that name into a path itself:
  com.example.Main  ->  com/example/Main.class
so these are the two things that can be wrong:
  1. the name (spelling, case, missing package)
  2. the classpath (where it looked)
```

That is the whole model. The name becomes a path, and the classpath says which
folders and JARs to look in.

## The six causes

| What you typed | What is wrong |
| --- | --- |
| `java Main.class` | the `.class` suffix is part of the file, not the name |
| `java out/Main` | a path, not a name — use `-cp out Main` |
| `java Main` from the wrong folder | the class is not on the classpath |
| `java Main` for `package com.example;` | the name must be `com.example.Main` |
| `java -cp lib.jar Main` | `-cp` replaced the current folder; add it back |
| `java main` | class names are case-sensitive |

The fifth is the one that catches people who have got everything else right:

```bash
java -cp out:lib/gson.jar com.example.Main
```

Setting `-cp` **replaces** the default, which was the current directory. Adding a
JAR without also listing your own output folder leaves your class unfindable.

The separator is `:` on Linux and macOS and `;` on Windows.

## Package and folder must agree

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println("package com.example.orders;");
        System.out.println("must live at:");
        System.out.println("  src/com/example/orders/Order.java");
        System.out.println("compiles to:");
        System.out.println("  out/com/example/orders/Order.class");
        System.out.println("and runs as:");
        System.out.println("  java -cp out com.example.orders.Order");
    }
}
```

```output
package com.example.orders;
must live at:
  src/com/example/orders/Order.java
compiles to:
  out/com/example/orders/Order.class
and runs as:
  java -cp out com.example.orders.Order
```

`-cp out` points at the folder **containing** `com`, never at the folder
containing the class file. That is the most common misunderstanding once packages
are involved.

## A different error with a similar look

```java App.java
public class App {
    static void main() {
        System.out.println("this is not the main method java looks for");
    }
}
```

```output
Error: Main method not found in class App, please define the main method as:
   public static void main(String[] args)
or a JavaFX application class must extend javafx.application.Application
[exit status 1]
```

This one means the class **was** found. It simply has no `main` with the right
shape — here because the parameter is missing.

The signature has to be exactly `public static void main(String[] args)`. The
parameter may be named anything and may be written `String... args`, but
`public`, `static`, `void` and the array are all required.

So the two errors divide cleanly:

| Message | Meaning |
| --- | --- |
| `Could not find or load main class` | the class was not found |
| `Main method not found in class` | the class was found; its `main` is wrong |

## How to fix it, in 20 seconds

1. Drop any `.class` or `.java` suffix and any slashes from the argument.
2. Include the package: `com.example.Main`.
3. Point `-cp` at the folder containing the first package segment.
4. If you added a JAR to `-cp`, make sure your own output folder is still listed.
5. Check the capitalisation.

:::keypoints
- `java` takes a class name and turns it into a path itself.
- Include the package in the name, and point `-cp` at the folder above it.
- `-cp` replaces the default current directory rather than adding to it.
- "Main method not found" is a different error: the class was found.
:::
