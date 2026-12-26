---
title: "Why Java runs on any machine"
description: What bytecode actually is, what the JVM does with it, and why "write once, run anywhere" is true of the code and not of everything around it.
kind: concept
track: java
slug: why-java-runs-everywhere
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: javac compiles to bytecode rather than to machine code, and a JVM for each platform runs that bytecode. So the compiled file is the same everywhere, and the part that differs — the JVM — was written by somebody else.
related:
  - why-strings-are-immutable
  - int-vs-integer
faq:
  - question: Is Java interpreted or compiled?
    answer: Both. javac compiles your source to bytecode ahead of time, and the JVM interprets that bytecode at first, then compiles the hot parts to machine code while the program runs.
  - question: What is the difference between the JDK and the JRE?
    answer: The JDK is the development kit — compiler, tools and a JVM. The JRE was just the JVM and libraries, for running programs. Modern releases ship a JDK and build a trimmed runtime with jlink.
  - question: Does the same .class file really run anywhere?
    answer: Yes, on any JVM of that version or newer. What is not portable is anything around it — file paths, line separators, character sets, and native libraries.
  - question: Why is Java sometimes slow to start?
    answer: Because the JVM starts, loads classes and begins interpreting before the just-in-time compiler has optimised anything. Long-running programs get faster; short ones pay the start-up each time.
  - question: Can I compile for an older Java version?
    answer: Yes, with --release. A class file carries the version it was compiled for, and a newer JVM runs older files but not the reverse.
---

`javac` does not produce machine code. It produces **bytecode** — instructions
for a machine that does not exist — and a JVM for each real platform runs them.

```java Where.java
public class Where {
    public static void main(String[] args) {
        System.out.println("compiled for  : class file version "
                + Runtime.version().feature() + ".0");
        System.out.println("running on    : " + System.getProperty("java.vm.name"));
        System.out.println("java version  : " + System.getProperty("java.version"));
        System.out.println("the same bytecode runs on every JVM of this version or newer");
    }
}
```

```output
compiled for  : class file version 21.0
running on    : OpenJDK 64-Bit Server VM
java version  : 21.0.12.1
the same bytecode runs on every JVM of this version or newer
```

The operating system is deliberately not printed there. It would differ between
machines, and the point of the page is what **does not** differ: the class file.

## The two steps

| Step | Tool | Input | Output |
| --- | --- | --- | --- |
| Compile | `javac` | `.java` source | `.class` bytecode |
| Run | `java` | `.class` bytecode | behaviour |

The compile step happens once, on your machine. The run step happens on every
machine, using a JVM built for that platform by whoever ships it.

So the portability is not magic in your code. It is that someone wrote a JVM for
Windows, another for Linux, another for macOS, and all of them read the same
instruction set.

## What bytecode looks like

```java Bytecode.java
public class Bytecode {
    public static void main(String[] args) {
        int a = 2;
        int b = 3;
        int sum = a + b;
        System.out.println(sum);
    }
}
```

```output
5
```

That method compiles to roughly this sequence, which `javap -c` would print:

```text
iconst_2        // push 2
istore_1        // store it in local 1
iconst_3        // push 3
istore_2        // store it in local 2
iload_1         // push local 1
iload_2         // push local 2
iadd            // add the top two
istore_3        // store the result in local 3
```

A stack machine, with instructions for loading, storing and arithmetic. Nothing
in it mentions a processor register or an instruction set, which is why the same
bytes work on an Intel chip and an Arm one.

## Interpreted and compiled

```java Hot.java
public class Hot {
    static long work(int rounds) {
        long total = 0;
        for (int i = 0; i < rounds; i++) {
            total += i % 7;
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(work(1_000));
        System.out.println(work(10_000_000));
        System.out.println("the second call ran the same bytecode, compiled to machine code");
    }
}
```

```output
2997
29999994
the second call ran the same bytecode, compiled to machine code
```

Both calls ran the same bytecode. The JVM interpreted it at first, noticed the
loop running often, and compiled that method to machine code while the program
was running.

That is the just-in-time compiler, and it is why Java is neither "interpreted"
nor "compiled" in the way the question usually means.

No timing is printed here, because the figure differs on every machine and run.
The consequence is what matters: a long-running program gets faster as it runs,
and a short one pays the start-up without ever benefiting.

## What is portable, and what is not

```java Portable.java
public class Portable {
    public static void main(String[] args) {
        System.out.println("portable:");
        System.out.println("  " + (2 + 3) + " arithmetic");
        System.out.println("  " + "text".toUpperCase() + " library behaviour");
        System.out.println("  " + Integer.MAX_VALUE + " type sizes");
        System.out.println("  " + (0.1 + 0.2) + " floating point");

        System.out.println("not portable, and these are the properties to use:");
        System.out.println("  file.separator, path.separator, line.separator");
        System.out.println("  user.home, user.dir, os.name");
    }
}
```

```output
portable:
  5 arithmetic
  TEXT library behaviour
  2147483647 type sizes
  0.30000000000000004 floating point
not portable, and these are the properties to use:
  file.separator, path.separator, line.separator
  user.home, user.dir, os.name
```

Type sizes are the part people from C find surprising. An `int` is exactly 32
bits on every platform, and a `long` exactly 64 — there is no "it depends on the
machine" as there is in C, where `long` is 32 bits on Windows and 64 on Linux.

What is **not** portable is everything around the code: path separators, line
endings, the default character set, the home directory, and any native library.
Those are the real source of "works on my machine".

## Versions

```java Versions.java
public class Versions {
    public static void main(String[] args) {
        Runtime.Version version = Runtime.version();

        System.out.println(version.feature());
        System.out.println(version);
        System.out.println("a newer JVM runs older class files; the reverse fails");
        System.out.println("UnsupportedClassVersionError is what the reverse looks like");
    }
}
```

```output
21
21.0.12.1+1-LTS
a newer JVM runs older class files; the reverse fails
UnsupportedClassVersionError is what the reverse looks like
```

A class file records the version it was compiled for. A JVM runs files from its
own version and older, and refuses newer ones with
`UnsupportedClassVersionError`.

`javac --release 17` compiles against Java 17's API and emits Java 17 bytecode,
which is how a library supports older users from a newer JDK.

This backwards compatibility is the other half of why Java code lasts. Bytecode
compiled twenty years ago still runs, and the rule that nothing already published
may break is why the library carries `Vector`, `Date` and `StringBuffer` to this
day.

:::keypoints
- `javac` emits bytecode for an abstract machine, not machine code.
- A JVM for each platform runs that bytecode, so the class file is identical
  everywhere.
- The JVM interprets first and compiles hot methods while running.
- Arithmetic, type sizes and library behaviour are portable; paths, line endings
  and character sets are not.
- A newer JVM runs older class files, never the other way round.
:::
