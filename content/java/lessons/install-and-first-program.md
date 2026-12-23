---
title: Install Java and run your first program
description: Installing a JDK, compiling with javac and running with java, and every word of public static void main explained — including the filename rule.
kind: lesson
track: java
block: A · Getting started
order: 2
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: Install a JDK, save your code in a file named after its public class, compile it with javac Hello.java, and run it with java Hello. The launcher takes the class name, not the filename, and the file must be named after the class or the compiler refuses it.
faq:
  - question: Which JDK should I download?
    answer: Any build of OpenJDK 21 or later. Eclipse Temurin, Microsoft Build of OpenJDK, Amazon Corretto and Oracle's own build are the same OpenJDK underneath. Temurin is the usual no-questions choice; this track was run against OpenJDK 21.
  - question: Do I need an IDE?
    answer: Not to start. A text editor and the two commands are enough, and doing it this way once teaches you what the IDE is doing for you. Install IntelliJ IDEA Community or VS Code with the Java extension once your programs span several files.
  - question: Why do I have to write so much just to print a line?
    answer: Because every Java method lives in a class and the launcher needs a fixed starting point. It is ceremony, it is real, and it buys you nothing on a one-line program. From about thirty lines on you stop noticing it.
  - question: What is the .class file for, and should I commit it?
    answer: It is the compiled bytecode, which is what actually runs. It is generated output: delete it freely, and keep it out of version control the way you would any build artefact.
---

You need a **JDK** — a Java Development Kit. Not a "JRE", not "Java" from a
browser plugin page: those are either obsolete or for running other people's
programs rather than writing your own.

Download a build of **OpenJDK 21 or later** from Adoptium, Microsoft, Amazon or
Oracle. They are all the same OpenJDK source compiled by different organisations,
and for learning there is no difference between them. Install it, then check that
both tools are on your path:

```bash
javac --version
java --version
```

If the first command is not found and the second one is, you have a runtime
without a compiler — install a JDK rather than a JRE.

## The two commands

Save this as `Hello.java`:

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello.");
    }
}
```

```output
Hello.
```

Then, in the folder containing it:

```bash
javac Hello.java      # writes Hello.class
java Hello            # runs it
```

Two commands, and each takes a different kind of name. `javac` takes a
**filename**, with the extension. `java` takes a **class name**, with no
extension and no `.class`. Getting these the wrong way round is the first thing
everybody does.

Since Java 11 there is a shortcut for a single file:

```bash
java Hello.java       # compiles in memory and runs, writing no .class file
```

This is genuinely useful while learning, and it is exactly what the two commands
above do together. Nothing in this track depends on which of the two you use.

## Every word of the first two lines

```java Hello.java
public class Hello {
    public static void main(String[] args) {
```

**`public`** — visible from anywhere. The launcher has to be able to reach
`main`, so `main` must be public; lesson 39 covers what the alternatives mean.

**`class Hello`** — all Java code lives inside a class. This one is a container
and nothing more, which is normal for a program's entry point.

**`static`** — belongs to the class itself rather than to an object of it. This
matters: when your program starts, no objects exist yet, so the starting method
cannot need one. Lesson 36 returns to it.

**`void`** — returns nothing.

**`main`** — the name the launcher looks for. Not `Main`, not `start`, not
`run`.

**`String[] args`** — an array of the words typed after the class name on the
command line. It is always present, and empty when you give none:

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("arguments given: " + args.length);
        for (String argument : args) {
            System.out.println("  " + argument);
        }
    }
}
```

```output
arguments given: 0
```

Run it as `java Hello one two` and the count becomes 2 with both words listed.
The examples on this site are run with no arguments, which is why the output
above shows none.

## Why it works

The launcher's job is to find **one** method with an exact signature:
`public static void main(String[] args)`. It is matched by signature, not by
intent, and the match is case-sensitive. A capital `M` compiles perfectly well —
it is simply a method nobody calls:

```java Hello.java
public class Hello {
    public static void Main(String[] args) {
        System.out.println("Hello.");
    }
}
```

```output
Error: Main method not found in class Hello, please define the main method as:
   public static void main(String[] args)
or a JavaFX application class must extend javafx.application.Application
[exit status 1]
```

Notice where that failure happened. There is no `.java:3: error:` prefix and no
line number, because `javac` was perfectly happy — this message comes from the
`java` launcher, after a successful compile. A message with a filename and a line
number is from the compiler; a message beginning `Error:` or
`Exception in thread "main"` is from the JVM, and your code did compile.

### The filename rule

A public class must live in a file with the same name. This is a compiler rule,
not a convention:

```java App.java
// file: App.java
public class Greeter {
    public static void main(String[] args) {
        System.out.println("Hello.");
    }
}
```

```output
App.java:2: error: class Greeter is public, should be declared in a file named Greeter.java
public class Greeter {
       ^
1 error
```

The first line of that example records what the file was called, because the
filename is the entire point of it. Rename the file to `Greeter.java`, or rename
the class to `App`, and it compiles.

The rule exists so that the compiler can find a class it has not been handed. When
one file refers to `Greeter`, the compiler knows to look for `Greeter.java`
without searching every file in the project. It only applies to `public` classes,
which is why several non-public classes may share one file — something the
inheritance lessons rely on.

## Common mistakes

**`javac Hello` or `java Hello.class`.** The compiler wants `Hello.java`; the
launcher wants `Hello`.

**Running `java Hello` from the wrong folder.** The launcher looks in the current
directory by default, and reports `Could not find or load main class Hello` when
it is not there. Compile and run from the folder containing the file.

**A capital `Main`, or `String args[]` with a typo, or a missing `static`.** All
compile; none is found by the launcher. Compare the signature character by
character.

**Saving the file as `Hello.java.txt`.** Windows hides known extensions by
default, so a file that looks like `Hello.java` in Explorer may not be. Turn
extensions on.

**Installing a JRE.** `java` works, `javac` does not exist, and no tutorial
mentions it because the JRE has not been shipped separately since Java 11.

## Practice

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello.")
    }
}
```

<details><summary>What does the compiler say, and which character is it pointing at?</summary>

```output
Hello.java:3: error: ';' expected
        System.out.println("Hello.")
                                    ^
1 error
```

The caret sits **after** the closing bracket, not on it. That is the compiler
telling you where the missing thing should have gone rather than where something
wrong is — which is why an error reported at the end of a line, or on the line
*after* the real mistake, is so common in Java. Every statement ends in a
semicolon.

</details>

<details><summary>You have HelloWorld.java containing public class Hello. What happens?</summary>

`javac HelloWorld.java` fails with
`class Hello is public, should be declared in a file named Hello.java`.

Two fixes, and they are not equivalent. Renaming the file to `Hello.java` keeps
the class name your other code refers to. Renaming the class to `HelloWorld`
changes what `java` must be given, and anything referring to `Hello` breaks.
Prefer renaming the file.

</details>
