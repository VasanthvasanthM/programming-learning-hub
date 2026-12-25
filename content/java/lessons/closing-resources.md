---
title: Java try-with-resources
description: Why a file left open is a real bug, how try-with-resources closes things for you in the right order, and what a suppressed exception is.
kind: lesson
track: java
block: E · Errors, files, debugging
order: 33
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: Anything you open must be closed, even when the code in between throws. try-with-resources declares the resource in brackets after try and closes it automatically, in reverse order, however the block ends.
faq:
  - question: What can go inside try-with-resources?
    answer: Anything that implements AutoCloseable, which includes every stream, reader, writer, socket and database connection in the standard library, and any class of your own that implements it.
  - question: In what order are several resources closed?
    answer: Reverse order of opening, like unstacking. That matters when the second resource wraps the first, which is the usual arrangement.
  - question: Do I still need finally?
    answer: Not for closing. Use finally for other cleanup that is not a resource, such as restoring a flag or stopping a timer.
  - question: What is a suppressed exception?
    answer: If the body throws and then close also throws, the body's exception wins and close's is attached to it. The trace shows it under "Suppressed", so neither is lost.
  - question: Can I use a variable declared earlier?
    answer: Since Java 9, yes, if it is final or effectively final — write try (existingReader). Before that you had to declare it inside the brackets.
---

Anything you open has to be closed. A file left open holds an operating-system
handle, and a program that leaks them eventually cannot open anything at all.

`try`-with-resources does the closing for you.

```java Reading.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class Reading {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("data.txt");
        Files.writeString(file, "4\n8\n15\n");

        try (Stream<String> lines = Files.lines(file)) {
            System.out.println(lines.count() + " lines");
        }

        System.out.println("file is closed by now");
    }
}
```

```output
3 lines
file is closed by now
```

The resource is declared in brackets after `try`. When the block ends — normally,
by `return`, or by throwing — `close()` is called.

:::syntax
```java
try (Resource r = open()) {
    // use r
}
// r.close() has already run
```
:::

## What it replaces

Before Java 7 this was the correct way to close one resource:

```java Old.java
import java.io.IOException;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;

public class Old {
    public static void main(String[] args) throws IOException {
        Writer writer = null;
        try {
            writer = Files.newBufferedWriter(Path.of("old.txt"));
            writer.write("written the old way\n");
        } finally {
            if (writer != null) {
                writer.close();
            }
        }

        System.out.print(Files.readString(Path.of("old.txt")));
    }
}
```

```output
written the old way
```

Four extra lines, a null check, and a `finally` that can itself throw. With two
resources it nests, and with three it is unreadable.

The same thing today:

```java New.java
import java.io.IOException;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;

public class New {
    public static void main(String[] args) throws IOException {
        try (Writer writer = Files.newBufferedWriter(Path.of("new.txt"))) {
            writer.write("written the new way\n");
        }

        System.out.print(Files.readString(Path.of("new.txt")));
    }
}
```

```output
written the new way
```

## Watching it close

`AutoCloseable` is a one-method interface, so you can write a resource and see
exactly when it closes.

```java Tracing.java
public class Tracing {
    static class Resource implements AutoCloseable {
        private final String name;

        Resource(String name) {
            this.name = name;
            System.out.println("opened " + name);
        }

        void use() {
            System.out.println("using " + name);
        }

        @Override
        public void close() {
            System.out.println("closed " + name);
        }
    }

    public static void main(String[] args) {
        try (Resource first = new Resource("first");
             Resource second = new Resource("second")) {
            first.use();
            second.use();
        }

        System.out.println("done");
    }
}
```

```output
opened first
opened second
using first
using second
closed second
closed first
done
```

Two things to take from that output.

They close in **reverse order**: `second` first, then `first`. That is what you
want when the second wraps the first — a writer wrapping a file has to flush
before the file goes.

And `close` ran before `done`, without being called anywhere in the code.

## Closing happens even when the body throws

```java Failing.java
public class Failing {
    static class Resource implements AutoCloseable {
        void use() {
            throw new IllegalStateException("something went wrong");
        }

        @Override
        public void close() {
            System.out.println("closed anyway");
        }
    }

    public static void main(String[] args) {
        try (Resource resource = new Resource()) {
            resource.use();
        } catch (IllegalStateException e) {
            System.out.println("caught: " + e.getMessage());
        }
    }
}
```

```output
closed anyway
caught: something went wrong
```

Note the order: the resource closed **before** the catch block ran. Closing
happens as the try block is left, which is earlier than you might assume.

## Why it works

The compiler rewrites the block into the old nested `try`/`finally` shape, with
one addition it is important to know about.

If the body throws, and then `close()` also throws, there are two exceptions and
only one can travel up. The body's exception wins, and the one from `close` is
**suppressed** — attached to the first rather than discarded.

```java Suppressed.java
public class Suppressed {
    static class Resource implements AutoCloseable {
        void use() {
            throw new IllegalStateException("failed while in use");
        }

        @Override
        public void close() {
            throw new IllegalStateException("failed while closing");
        }
    }

    public static void main(String[] args) {
        try (Resource resource = new Resource()) {
            resource.use();
        } catch (IllegalStateException e) {
            System.out.println("main: " + e.getMessage());
            for (Throwable other : e.getSuppressed()) {
                System.out.println("suppressed: " + other.getMessage());
            }
        }
    }
}
```

```output
main: failed while in use
suppressed: failed while closing
```

The hand-written `finally` version loses this. There, the exception from
`close()` replaces the real one, and you are left debugging the cleanup instead
of the failure.

:::warning
That is the strongest argument for try-with-resources: not the shorter code, but
that it cannot lose the original exception the way a hand-written `finally` can.
:::

## Common mistakes

**Opening outside the brackets.** `Writer w = ...;` on the line above and then
`try (w)` only works if `w` is effectively final — and nothing closes it if the
constructor itself throws.

**Calling `close()` yourself inside the block.** It will be closed again. Most
classes tolerate it, but there is no reason to.

**Using `finally` to close.** It works and it can lose the original exception.

**Wrapping the whole program in one giant try.** Resources stay open for the
whole run. Open as late and close as early as you can.

**Forgetting that `Files.lines` is a resource.** It looks like a plain method
call and holds the file open.

**An empty `close()` on your own class.** If there is nothing to release, it does
not need to be `AutoCloseable`.

## Practice

```java Practice.java
public class Practice {
    static class Resource implements AutoCloseable {
        @Override
        public void close() {
            System.out.println("closed");
        }
    }

    static String read() {
        try (Resource resource = new Resource()) {
            System.out.println("returning");
            return "value";
        }
    }

    public static void main(String[] args) {
        System.out.println(read());
    }
}
```

<details><summary>The method returns from inside the try. Does close still run?</summary>

```output
returning
closed
value
```

Yes, and the order shows when: the return value was prepared, the resource was
closed, and only then did the method actually return.

So a resource is always closed before the caller sees the result — which is why
you must not return something that depends on the resource still being open. A
`Stream` from `Files.lines` returned out of such a block is already closed by the
time the caller reads it.

</details>

```java Practice.java
public class Practice {
    static class Resource implements AutoCloseable {
        private final String name;

        Resource(String name) {
            this.name = name;
            System.out.println("opened " + name);
            if (name.equals("second")) {
                throw new IllegalStateException("cannot open second");
            }
        }

        @Override
        public void close() {
            System.out.println("closed " + name);
        }
    }

    public static void main(String[] args) {
        try (Resource first = new Resource("first");
             Resource second = new Resource("second")) {
            System.out.println("body");
        } catch (IllegalStateException e) {
            System.out.println("caught: " + e.getMessage());
        }
    }
}
```

<details><summary>The second resource fails to open. What happens to the first?</summary>

```output
opened first
opened second
closed first
caught: cannot open second
```

`first` was closed, and the body never ran.

This is the case the hand-written version gets wrong most often. With one
`try`/`finally` around both, a failure in the second constructor usually leaves
the first resource open, because the `finally` that would close it has not been
entered yet.

Each resource in the brackets is protected from the moment it is assigned.

</details>

:::keypoints
- Declare resources in brackets after `try`; they close automatically however the
  block ends.
- Several resources close in reverse order of opening.
- Closing happens as the try block is left — before any `catch` or `return`
  completes.
- If both the body and `close` throw, the body's exception wins and the other is
  attached as suppressed.
- A hand-written `finally` can lose the original exception. This cannot.
:::
