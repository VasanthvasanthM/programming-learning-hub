---
title: Java classpath, JAR files and build tools
description: Where the JVM looks for your classes and a library's, what a JAR actually is, and why Maven and Gradle exist at all.
kind: lesson
track: java
block: G · Real code
order: 42
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: The classpath is the list of places the JVM searches for classes. A JAR is a zip of class files. Maven and Gradle exist because working out that list by hand stops being possible once libraries depend on other libraries.
faq:
  - question: What is the difference between the classpath and an import?
    answer: An import shortens a name at compile time. The classpath is where the class is actually found. A class can be imported and missing, which is what NoClassDefFoundError means.
  - question: Why does my program work in the IDE and not from the terminal?
    answer: Because the IDE builds the classpath for you. From the terminal you must pass it yourself with -cp, including every library and your own compiled output.
  - question: What is in a JAR file?
    answer: Compiled .class files in folders matching their packages, and usually a META-INF/MANIFEST.MF. It is an ordinary zip archive, so any zip tool can list it.
  - question: Do I need Maven or Gradle for a small project?
    answer: Not for one file. You need one as soon as you depend on a library that depends on other libraries, because resolving that tree by hand is the problem these tools exist to solve.
  - question: What is the difference between ClassNotFoundException and NoClassDefFoundError?
    answer: The exception comes from asking for a class by name at run time. The error means the class was there when you compiled and is not there now, which is nearly always a classpath problem.
---

The classpath is the list of places the JVM looks for classes.

```java Where.java
public class Where {
    public static void main(String[] args) {
        System.out.println(System.getProperty("java.class.path"));
        System.out.println(Where.class.getClassLoader().getName());
        System.out.println(String.class.getClassLoader());
    }
}
```

```output
.
app
null
```

Three answers worth reading.

The classpath here is `.` — the current folder, which is what this site's runner
passes with `-cp .`.

`Where` was loaded by the **application** class loader, which is the one that
reads the classpath.

`String` reports `null`, which is not a bug. The core library is loaded before
any class loader object exists, so there is nothing to report.

## Compiling and running by hand

For a single file, the JDK needs no build tool at all:

```bash
javac -d out src/com/example/Main.java
java -cp out com.example.Main
```

`-d out` says where to put the class files. `-cp out` says where to find them
again.

The two commands are separate on purpose: one produces class files, the other
runs them. An IDE does both and hides the arguments, which is exactly why the
first terminal build is confusing.

Since Java 11 a single file can skip the compile step:

```bash
java Main.java
```

That compiles in memory and runs. It is for scripts and examples, not for a
project.

:::warning
`java -cp out com.example.Main` takes the **class name**, not a file path. Not
`out/com/example/Main.class`, and not `Main.java`. Getting this wrong is the most
common first error.
:::

## Adding a library

A library is a JAR — a zip of class files.

```bash
javac -cp lib/gson-2.11.0.jar -d out src/com/example/Main.java
java -cp out:lib/gson-2.11.0.jar com.example.Main
```

Two details catch everyone out.

The separator differs by system: `:` on Linux and macOS, `;` on Windows. A
script that hard-codes one is broken on the other.

And the classpath must include **your own output as well**. `-cp
lib/gson.jar` alone leaves your classes unfindable.

## What a JAR contains

```java Jars.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;
import java.util.zip.ZipFile;

public class Jars {
    public static void main(String[] args) throws IOException {
        Path jar = Path.of("example.jar");

        try (JarOutputStream out = new JarOutputStream(Files.newOutputStream(jar))) {
            out.putNextEntry(new JarEntry("com/example/Greeter.class"));
            out.write(new byte[]{1, 2, 3});
            out.closeEntry();
            out.putNextEntry(new JarEntry("com/example/Order.class"));
            out.write(new byte[]{4, 5});
            out.closeEntry();
        }

        try (ZipFile zip = new ZipFile(jar.toFile())) {
            zip.stream().forEach(entry ->
                System.out.println(entry.getName() + " (" + entry.getSize() + " bytes)"));
        }

        System.out.println("a jar is a zip: " + Files.exists(jar));
    }
}
```

```output
com/example/Greeter.class (3 bytes)
com/example/Order.class (2 bytes)
a jar is a zip: true
```

That program built a JAR and then opened it with `ZipFile`, which worked —
because a JAR **is** a zip. The folder names inside it match the packages.

Note what is missing: there is no `META-INF/MANIFEST.MF` in that listing.
`JarOutputStream` writes one only if you hand it a `Manifest`, and this example
did not. A real build tool always does, because the manifest is where
`Main-Class` goes — the entry that makes `java -jar app.jar` work without naming
a class.

## Why build tools exist

The classpath above has one library on it. Real projects do not.

A single dependency usually brings others: a web framework pulls in a JSON
library, which pulls in a logging facade, which pulls in a compatibility shim.
Each of those has a version, and two of them can want different versions of the
same third library.

That is the problem Maven and Gradle solve, and it is the only one worth
understanding at this stage:

| What a build tool does | Why it is hard by hand |
| --- | --- |
| Downloads a library | You would fetch each JAR yourself |
| Downloads what the library needs | A tree, not a list |
| Picks a version when two disagree | Nothing tells you they disagree |
| Builds the classpath | Dozens of entries, in order |
| Compiles, tests, packages | Several commands, same arguments |

A Maven project declares dependencies in `pom.xml`:

```xml
<dependency>
  <groupId>com.google.code.gson</groupId>
  <artifactId>gson</artifactId>
  <version>2.11.0</version>
</dependency>
```

Gradle says the same thing in `build.gradle`:

```text
dependencies {
    implementation 'com.google.code.gson:gson:2.11.0'
}
```

Both resolve the tree, download the JARs, and assemble the classpath for every
command they run. Neither changes the language — the JVM still gets a `-cp`
argument, and it is simply one somebody else worked out.

## When a class is missing

```java Missing.java
public class Missing {
    public static void main(String[] args) {
        try {
            Class.forName("com.example.NotHere");
        } catch (ClassNotFoundException e) {
            System.out.println("ClassNotFoundException: " + e.getMessage());
        }

        try {
            Class.forName("java.util.List");
            System.out.println("java.util.List was found");
        } catch (ClassNotFoundException e) {
            System.out.println("not found");
        }
    }
}
```

```output
ClassNotFoundException: com.example.NotHere
java.util.List was found
```

Two failures look similar and mean different things:

| Thrown | Means |
| --- | --- |
| `ClassNotFoundException` | something asked for a class **by name** at run time, and it is not on the classpath |
| `NoClassDefFoundError` | the class was present when you compiled and is **not present now** |

The second is the one that appears after a deployment, and it almost always
means the classpath differs between the machine that built the code and the
machine running it.

## Why it works

A class loader turns a name into bytes. Asked for `com.example.Order`, the
application loader walks the classpath in order, looking for
`com/example/Order.class` inside each folder or JAR, and stops at the first
match.

Two consequences are worth knowing before they bite:

**First match wins.** If two JARs contain the same class, the earlier entry is
used and the later one is silently ignored. When a library seems to be the wrong
version, a duplicate on the classpath is the usual cause.

**Loading is lazy.** A class is read the first time it is needed, not at startup.
A program can run for an hour and then fail with `NoClassDefFoundError` the first
time it reaches a code path that touches the missing class.

That laziness is also why a missing library is not a compile error. Compiling
checks that the class exists *then*; running checks that it exists *now*, and
nothing guarantees they are the same.

## Common mistakes

**`java Main.class` or `java out/Main.class`.** `java` takes a class name.

**Leaving your own output off the classpath** when adding a JAR.

**Hard-coding `:` or `;`** as the separator in a script.

**Expecting an import to fetch a library.** It only shortens a name.

**Two versions of the same library on the classpath.** The first wins, silently.

**Reaching for Maven for a one-file example.** `java Main.java` is enough.

## Practice

```java Practice.java
package com.example.app;

public class Practice {
    public static void main(String[] args) {
        String name = Practice.class.getName();
        String path = name.replace('.', '/') + ".class";

        System.out.println(name);
        System.out.println(path);
        System.out.println(Practice.class.getResource("Practice.class") != null);
    }
}
```

<details><summary>How does a class name become a file name?</summary>

```output
com.example.app.Practice
com/example/app/Practice.class
true
```

Every dot in the package becomes a folder separator, and `.class` is appended
afterwards. That is exactly what a class loader does with a name you ask for.

The order matters: `replace` runs on the name alone, before `+ ".class"`. Append
the extension first and the dot in `.class` would be replaced too.

The last line confirms the class was loaded from a location that can be found
again, which is what being "on the classpath" means.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        System.out.println(System.getProperty("java.class.path"));
        System.out.println(System.getProperty("java.version"));
        System.out.println(System.getProperty("path.separator"));
        System.out.println(System.getProperty("file.separator"));
    }
}
```

<details><summary>Four system properties. Which two differ by operating system?</summary>

```output
.
21.0.12.1
;
\
```

`path.separator` is `;` and `file.separator` is `\`, which is Windows. On Linux
and macOS they are `:` and `/`.

Those two properties are the right way to build a classpath or a path in code
that has to run anywhere — though `Path.of("a", "b")` is better still, because it
does the joining for you.

`java.version` is also worth knowing: it is how a program reports which JDK it is
actually running on, which settles a surprising number of arguments.

</details>

:::keypoints
- The classpath is where the JVM searches for classes; an import only shortens a
  name.
- `java` takes a class name, not a file path.
- A JAR is a zip of class files plus a manifest.
- Build tools exist because dependencies form a tree with conflicting versions.
- First match on the classpath wins, and loading is lazy — which is why a
  missing class can surface an hour in.
:::
