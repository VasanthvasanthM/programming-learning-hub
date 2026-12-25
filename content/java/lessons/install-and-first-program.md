---
title: Install Java and run your first program
description: Installing a JDK, compiling with javac and running with java, and every word of public static void main explained, including the filename rule.
kind: lesson
track: java
block: A · Getting started
order: 2
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Install a JDK, save your code in a file named after its public class, compile it with javac Hello.java, then run it with java Hello. The launcher takes the class name, not the filename.
faq:
  - question: Which JDK should I download?
    answer: Any build of OpenJDK 21 or later. Temurin, Microsoft, Corretto and Oracle's build are the same OpenJDK underneath. This track was run against OpenJDK 21.
  - question: Do I need an IDE?
    answer: Not to start. A text editor and two commands are enough, and doing it once shows you what an IDE does for you later.
  - question: Why so much code just to print a line?
    answer: Because every Java method lives in a class, and the launcher needs a fixed starting point. It buys you nothing on a one-line program, and you stop noticing it at about thirty lines.
  - question: What is the .class file for?
    answer: It is the compiled bytecode, which is what actually runs. It is generated output, so delete it freely and keep it out of version control.
  - question: Can I run a file without compiling it first?
    answer: Yes. java Hello.java compiles in memory and runs, which is handy for one file. Use javac for anything larger.
---

Install a **JDK** — the Java Development Kit. Not a JRE, which has no compiler.

Any build of OpenJDK 21 or later will do. Then check both tools are on your path:

```bash
javac --version
java --version
```

If both print a version, you are ready.

**The two commands**

| Command | Takes | Produces |
| --- | --- | --- |
| `javac Hello.java` | A **filename**, with the extension | `Hello.class` |
| `java Hello` | A **class name**, with no extension | Your program running |

:::warning
The filename must match the `public class` inside it, exactly — including the
capital letter.
:::

## Your first file

Save this as `Hello.java`. The filename must match the public class name.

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

## The two commands

```bash
javac Hello.java      # writes Hello.class
java Hello            # runs it
```

Note the difference. `javac` takes the **filename**, with the `.java` on the end.
`java` takes the **class name**, with nothing on the end.

Writing `java Hello.class` is the most common first mistake.

Since Java 11 you can also skip the compile step for a single file:

```bash
java Hello.java       # compiles in memory and runs, writing no .class file
```

That is convenient for learning. Use `javac` once you have more than one file.

## Every word of the first two lines

```java Hello.java
public class Hello {
    public static void main(String[] args) {
```

| Word | Meaning |
|---|---|
| `public` | visible from outside this file |
| `class Hello` | a class called `Hello`, which must be in `Hello.java` |
| `static` | belongs to the class, so no object is needed to call it |
| `void` | returns nothing |
| `main` | the name the launcher looks for |
| `String[] args` | the command-line arguments |

`args` is an empty array when you pass nothing, never null:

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

## Why it works

`java Hello` does not look for a file called `Hello`. It looks for a **class**
called `Hello` on the classpath, then for a method in it with exactly this shape:

`public static void main(String[] args)`

Every word is part of the match. Change one and the class loads but nothing
starts:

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

A capital `M`. The file compiled perfectly well — there is nothing wrong with a
method called `Main` — and the launcher simply found no starting point.

Note that this is a run-time error, not a compile error. `javac` has no opinion
about which of your methods is the entry point.

`static` is in there because when the program starts, no objects exist yet. There
would be nothing to call an instance method on.

## The filename rule

A public class must be in a file of the same name.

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

The `// file:` comment on the first line tells this site's runner what to call the
file, so the example can show the real error.

The rule exists so the compiler can find a class by its name without reading
every file in the project.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| `java Hello.class` | Could not find or load main class | Drop the extension: `java Hello` |
| Filename not matching the public class | A compile error naming both | Rename one of them |
| A capital `Main` | No main method found | The launcher looks for `main`, lower case |
| Installing a JRE | `javac` is not recognised | Install the JDK |
| `javac Hello` with no `.java` | File not found | The compiler takes a filename |
| Committing `.class` files | Build output in version control | `.gitignore` them |

## Practice

```java Hello.java
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello.")
    }
}
```

<details><summary>One character is missing. What does the compiler say?</summary>

```output
Hello.java:3: error: ';' expected
        System.out.println("Hello.")
                                    ^
1 error
```

A missing semicolon.

Read the caret: it points just past the end of the line, because that is where
the semicolon should have been. The compiler reports the position it expected
something, not the position of a wrong character.

Every statement in Java ends with a semicolon. This will be your most common
error for about a week, and then never again.

</details>

:::keypoints
- `javac` takes a filename; `java` takes a class name.
- The file must be named after its `public class`, with the same capitalisation.
- `main` must be `public static void main(String[] args)` — lower-case `main`.
- The JDK contains the compiler; a JRE does not.
- `.class` files are build output and belong in `.gitignore`.
:::
