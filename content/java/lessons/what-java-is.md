---
title: What Java is, and where it runs
description: What javac and the JVM actually do with your file, why a mistake stops the build instead of the program, and what Java is genuinely good at.
kind: lesson
track: java
block: A · Getting started
order: 1
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java is a compiled language that runs on a virtual machine. The compiler turns your file into bytecode, and the JVM runs that bytecode. So a whole class of mistake is caught before your program starts.
faq:
  - question: Is Java compiled or interpreted?
    answer: Both, in stages. javac compiles your source to bytecode. The JVM then runs that bytecode and compiles the busy parts to machine code as it goes.
  - question: What is the difference between the JDK, the JRE and the JVM?
    answer: The JVM runs bytecode. The JRE was a JVM plus the library, for running programs only. The JDK adds the compiler and tools, and is what you install to write Java.
  - question: Which version should I learn?
    answer: A current long-term support release. This track uses OpenJDK 21. Tutorials written for Java 8 still compile, but they will not show you records, var or switch expressions.
  - question: Is Java the same thing as JavaScript?
    answer: No, and they are not related. The name was a marketing decision in 1995. They share some punctuation and nothing else that matters.
---

Java is a **compiled** language that runs on a **virtual machine**.

Two steps, and both matter:

1. `javac` turns your source file into **bytecode** — instructions for a machine
   that does not exist in hardware.
2. The JVM reads that bytecode and runs it.

The same bytecode runs on Windows, macOS and Linux. The JVM is the part that
differs.

Java is **compiled**, and it runs on a **virtual machine**.

| Step | What happens | What goes wrong here |
| --- | --- | --- |
| 1. `javac` | Your file becomes bytecode, and types are checked | A compile error — **nothing** runs |
| 2. `java` | The JVM runs the bytecode | Every runtime error |

That first step is the whole difference from Python or JavaScript: a class of
mistake is caught before your program starts.

## Your first program

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello.");
        System.out.println(2 + 2);
    }
}
```

```output
Hello.
4
```

Lesson 2 explains every word of that. For now, notice the shape: code lives
inside a class, and the program starts at `main`.

## Why it works

Because compiling happens first, the compiler can check your whole file before
anything runs.

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("this line would run");
        int count = "not a number";
        System.out.println("this line would also run");
    }
}
```

```output
Hello.java:4: error: incompatible types: String cannot be converted to int
        int count = "not a number";
                    ^
1 error
```

Nothing ran at all. Not even the first `println`.

In Python or JavaScript, that program prints its first line and then fails
part-way through. In Java there is nothing to run, because the file was never
accepted.

This is the main practical difference between Java and a scripting language. You
pay for it up front: more typing, and a build step. You get back a large category
of mistakes found at your desk rather than by a user.

## What the compiler cannot catch

Only mistakes about **types**. Everything else still happens at run time:

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("this line runs");
        int[] scores = new int[3];
        System.out.println(scores[5]);
        System.out.println("this line never runs");
    }
}
```

```output
this line runs
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 3
	at Hello.main(Hello.java:5)
[exit status 1]
```

Here the first line did print. The index 5 is a perfectly good `int`, so the
compiler had no reason to object — the array only has three slots at run time.

Division is the same:

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("a");
        System.out.println(10 / 0);
        System.out.println("b");
    }
}
```

```output
a
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Hello.main(Hello.java:4)
[exit status 1]
```

So the rule is: **the compiler checks shapes, not values.**

The `[exit status 1]` line is this site's runner reporting how the program ended.
Java did not print it.

## What Java is good at

- **Long-lived server software.** The JVM gets faster as it runs, because it
  compiles the busy parts of your program to machine code while running.
- **Large codebases.** Types are checked across the whole program, so a rename
  that breaks something fails the build rather than a user's request.
- **Android apps**, where it was the original language and still runs everything
  Kotlin compiles to.
- **Interview practice.** It is the most common language in data-structure
  questions outside the United States.

What it is not good at: short scripts. A ten-line job is quicker in Python, and
nothing on this page will make that untrue.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting output when the file does not compile | **Nothing** runs, not even line 1 | Fix the compile error first |
| Confusing Java with JavaScript | Nothing transfers | Unrelated languages |
| Installing a JRE | No `javac` | Install the **JDK** |
| Reading a Java 8 tutorial | Still valid, but misses ten years of the language | Prefer current material |
| Expecting the compiler to catch every bug | It checks types, not values | Tests for the rest |

## Practice

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        int total = 5;
        total = "six";
        System.out.println(total);
    }
}
```

<details><summary>Does this print 5, print six, or fail?</summary>

```output
Hello.java:4: error: incompatible types: String cannot be converted to int
        total = "six";
                ^
1 error
```

It fails to compile, so it prints nothing.

`total` was declared as `int`, and that is fixed for the life of the variable. In
Python the same code would run and `total` would simply become a string.

That is the trade in one example: Java will not let the variable change kind, and
in exchange it tells you now instead of later.

</details>

:::keypoints
- `javac` compiles to bytecode and checks types; `java` runs that bytecode on the JVM.
- A compile error means nothing runs at all — unlike an interpreted language.
- The same bytecode runs on any machine with a JVM.
- The compiler checks types, never values: nulls and bad data are still yours to handle.
- You need the JDK, not just a JRE.
:::
