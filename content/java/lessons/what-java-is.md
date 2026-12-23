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
reviewed: 2026-12-23
answer: Java is a compiled language that runs on a virtual machine. The compiler turns your source file into bytecode, and the JVM executes that bytecode. A whole class of mistake is therefore caught before your program starts rather than halfway through it.
faq:
  - question: Is Java compiled or interpreted?
    answer: Both, in stages. javac compiles your source to bytecode ahead of time, then the JVM interprets that bytecode and compiles the hot parts to machine code while the program runs. You only ever invoke the first step yourself.
  - question: What is the difference between the JDK, the JRE and the JVM?
    answer: The JVM is the thing that runs bytecode. The JRE was a JVM plus the standard library, for running programs only. The JDK is the JRE plus the compiler and tools — it is what you install to write Java, and modern releases ship only the JDK.
  - question: Which version should I learn?
    answer: A current long-term support release. This track uses OpenJDK 21. Code written for Java 8 almost always still compiles, but tutorials written for Java 8 will not show you records, var, switch expressions or text blocks.
  - question: Is Java the same thing as JavaScript?
    answer: No, and they are not related. The name was a marketing decision in 1995. They share some C-like punctuation and nothing else that matters — different type systems, different runtimes, different uses.
---

Java is a **language**, and two separate programs stand between your text file
and a running program. `javac` **compiles** your source into bytecode. The `java`
launcher starts a **virtual machine** that executes that bytecode.

That two-step shape is the single most important thing to understand about Java,
because almost everything people find surprising about it follows from one half or
the other.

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

That is a complete Java program, and it is doing more work than the two printed
lines suggest. Lesson 2 takes the first two lines apart word by word. For now,
notice what had to happen before anything printed: the file was compiled, and the
compiler had to be satisfied with every line of it.

## Why it works

Run `javac Hello.java` and the compiler reads your text, checks it, and writes
`Hello.class` next to it. That file is **bytecode** — not your text, and not
machine code for your processor either. It is the instruction set of an imaginary
computer.

Run `java Hello` and the launcher starts a JVM, loads `Hello.class`, finds
`main`, and executes the bytecode. "Virtual machine" is a literal description: the
JVM is a program pretending to be a computer, so the same `.class` file runs
unchanged on Windows, Linux and macOS. Nothing about your file is specific to the
machine that compiled it.

The JVM does not stay a plain interpreter. Code that runs often is compiled again,
this time to real machine code, by a just-in-time compiler inside the JVM. This is
why a Java program is slow for its first fraction of a second and then is not, and
why benchmarking a Java loop that runs ten times tells you nothing useful.

### The compiler is a gate, not a suggestion

Here is the part that catches people arriving from Python or JavaScript. A type
mistake is not a problem for later — it stops the build, and **nothing runs at
all**:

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

Read that carefully. The first `println` did not happen. There was never a program
to run: `javac` refused the file and produced no `.class`, so `java Hello` has
nothing to load. The compiler reports the filename, the line number, the line
itself and a caret under the offending expression, and then counts what it found.
This is a build failure — in a pipeline it stops the build, which is the whole
point of it happening here rather than in front of a user.

An interpreted language would have printed the first line and then failed on line
4. Which behaviour you prefer is a genuine trade-off, and it is the trade-off at
the centre of the language: you pay for it with a compile step and a lot of typing,
and you get back a large class of mistakes that cannot reach production.

### What the compiler cannot check

The gate only catches what can be decided by reading the code. Anything that
depends on values at run time still fails at run time, and then the output appears
before the crash:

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

The first line printed, then the JVM stopped the program. Note how much the
message tells you: the index asked for, the length that existed, the method, the
file and the line number. Reading those four lines properly is a skill, and lesson
34 is about nothing else.

The last line is this site's own addition, not Java's. A program that fails leaves
a non-zero **exit status** behind, which is what a build server or a shell script
reads to decide whether the run succeeded — so the examples here report it when it
is not zero. You will not see that line in your terminal; you would see it by
asking for it, with `echo $?` on Linux or macOS and `echo %ERRORLEVEL%` on
Windows.

## What Java is good at, and what it is not

It is the default choice for **long-lived server software** — banking, payments,
logistics, large web backends, anything with a decade-long maintenance life ahead
of it — and for **Android applications**. The reasons are unglamorous and real:
the compiler catches a lot before deployment, the tooling for large codebases is
mature, the JVM is fast under sustained load, and twenty-year-old code still runs.

It is a poor choice for **short scripts** — the ceremony costs more than the task —
and for **anything that must start instantly**, because JVM startup is measured in
tens of milliseconds before your first line runs. It is not used for code inside a
web page, which is JavaScript's territory.

"Java is slow" is out of date by about twenty years. Java is typically within a
small factor of C for long-running work, and much faster than Python. What is true
is that it uses considerably more memory, and that its *startup* is slow, which is
why serverless functions and command-line tools often go elsewhere.

## Common mistakes

**Expecting the program to run after a compiler error.** It cannot: there is no
`.class` file. If your output is unchanged after an edit, check whether the build
actually succeeded.

**Running `java Hello.class`.** The launcher wants the class name, not the
filename: `java Hello`. (Since Java 11 you can also run `java Hello.java`
directly, which compiles in memory and is handy for single files.)

**Following a Java 8 tutorial.** If a tutorial never mentions `var`, `record` or
switch expressions, it predates 2018 and will teach you more ceremony than you
need.

**Assuming JavaScript knowledge transfers.** The names collide, the languages do
not.

## Practice

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("a");
        System.out.println(10 / 0);
        System.out.println("b");
    }
}
```

<details><summary>Does this fail at compile time or at run time, and what prints?</summary>

```output
a
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Hello.main(Hello.java:4)
[exit status 1]
```

At run time. `a` is printed, then the program stops, and `b` never runs.

Dividing by zero is arithmetic the compiler is happy to describe — the types are
both `int`, which is all it checks. That the right-hand value happens to be zero is
a fact about the value, not the type, so it is not the compiler's business. Note
the contrast with the string-into-int example above, where the mistake was visible
in the types alone and the build stopped.

</details>

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        int total = 5;
        total = "six";
        System.out.println(total);
    }
}
```

<details><summary>And this one?</summary>

```output
Hello.java:4: error: incompatible types: String cannot be converted to int
        total = "six";
                ^
1 error
```

At compile time. Nothing prints at all.

A Java variable has a type that is fixed when it is declared, and the compiler
knows `total` is an `int` on every line of the file. This is the opposite of
Python, where a name can point at a number on one line and a string on the next.

</details>
