---
title: "Java error: unreported exception must be caught or declared"
description: What makes an exception checked, the two legal answers the compiler will accept, and why the third thing people do is worse than either.
kind: error
track: java
slug: unreported-exception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You called something that can throw a checked exception and did neither of the two things Java requires. Either catch it, or add throws to your own method and pass the decision to your caller.
related:
  - missing-return-statement
  - cannot-find-symbol
faq:
  - question: What makes an exception checked?
    answer: Extending Exception without extending RuntimeException. That one inheritance decision is the whole rule, and it is checked at compile time only.
  - question: Which should I choose, catch or throws?
    answer: Catch it where you can actually do something about it. Declare it when the caller is better placed to decide, which near the bottom of a call stack is usually the case.
  - question: Why not wrap everything in try-catch and move on?
    answer: Because an empty catch block hides a real failure and lets the program carry on with wrong data. If you cannot handle it, declare it.
  - question: Can I make a checked exception unchecked?
    answer: Yes, by wrapping it — throw new UncheckedIOException(e) or an IllegalStateException with the cause. Keep the cause, or the original trace is lost.
  - question: Does main let me declare them?
    answer: Yes. public static void main(String[] args) throws IOException is legal and is normal in small programs, where a stack trace is a reasonable way to fail.
---

```java App.java
import java.nio.file.Files;
import java.nio.file.Path;

public class App {
    public static void main(String[] args) {
        String text = Files.readString(Path.of("notes.txt"));
        System.out.println(text);
    }
}
```

```output
App.java:6: error: unreported exception IOException; must be caught or declared to be thrown
        String text = Files.readString(Path.of("notes.txt"));
                                      ^
1 error
```

`Files.readString` is declared `throws IOException`, and `IOException` is a
**checked** exception. Java accepts exactly two responses, and you gave neither.

## What makes an exception checked

One inheritance decision:

| Extends | Checked? | Examples |
| --- | --- | --- |
| `RuntimeException` | No | `NullPointerException`, `IllegalArgumentException`, `NumberFormatException` |
| `Exception` directly | **Yes** | `IOException`, `InterruptedException`, `ClassNotFoundException` |
| `Error` | No | `StackOverflowError`, `OutOfMemoryError` |

That is the whole rule, and it exists only at compile time. Nothing about the
exception behaves differently when it is thrown.

## Answer 1 · catch it

```java App.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class App {
    public static void main(String[] args) {
        try {
            String text = Files.readString(Path.of("missing.txt"));
            System.out.println(text);
        } catch (IOException e) {
            System.out.println("could not read the file: " + e.getMessage());
        }

        System.out.println("the program carries on");
    }
}
```

```output
could not read the file: missing.txt
the program carries on
```

Right when this method can actually do something about the failure — use a
default, try another source, or tell the user.

## Answer 2 · declare it

```java App.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class App {
    static String loadNotes() throws IOException {
        return Files.readString(Path.of("notes.txt"));
    }

    static String loadOrDefault() {
        try {
            return loadNotes();
        } catch (IOException e) {
            return "(no notes)";
        }
    }

    public static void main(String[] args) throws IOException {
        Files.writeString(Path.of("notes.txt"), "written first\n");
        System.out.print(loadNotes());

        Files.delete(Path.of("notes.txt"));
        System.out.println(loadOrDefault());
    }
}
```

```output
written first
(no notes)
```

`loadNotes` declares `throws IOException` and does not handle it. The decision
moves up to whoever calls it — which is right, because `loadNotes` has no idea
what a sensible fallback would be.

`loadOrDefault` is the method that does know, and it catches there.

`main` declares it too, so an unhandled failure ends the program with a stack
trace. In a small program that is a perfectly reasonable way to fail.

## The third thing, which is worse

```java App.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class App {
    static String load() {
        try {
            return Files.readString(Path.of("missing.txt"));
        } catch (IOException e) {
            return null;
        }
    }

    public static void main(String[] args) {
        String text = load();
        System.out.println("length: " + text.length());
    }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<local1>" is null
	at App.main(App.java:16)
[exit status 1]
```

The compiler was satisfied and the program still failed — later, further away,
and as a different exception that says nothing about a missing file.

An empty `catch` block does the same thing more quietly. If you cannot handle the
failure, declare it.

## Wrapping, when a signature cannot change

Sometimes you are implementing an interface whose method declares no exceptions —
a `Runnable`, a lambda, a `Stream` operation. Then you cannot add `throws`.

```java App.java
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class App {
    static String read(Path path) {
        try {
            return Files.readString(path);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static void main(String[] args) {
        try {
            List.of(Path.of("missing.txt")).forEach(path -> System.out.println(read(path)));
        } catch (UncheckedIOException e) {
            System.out.println("wrapped: " + e.getMessage());
            System.out.println("cause:   " + e.getCause().getClass().getSimpleName());
        }
    }
}
```

```output
wrapped: java.nio.file.NoSuchFileException: missing.txt
cause:   NoSuchFileException
```

`UncheckedIOException` exists for exactly this, and it **keeps the cause**, so
the original is still in the trace.

Wrapping without the cause — `new RuntimeException("failed")` — throws the real
explanation away, and is how a debugging session starts with nothing to go on.

## The checked exception you meet first

```java App.java
public class App {
    public static void main(String[] args) {
        try {
            Thread.sleep(1);
            System.out.println("slept");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            System.out.println("interrupted");
        }

        System.out.println("IOException extends " + java.io.IOException.class.getSuperclass().getSimpleName());
        System.out.println("InterruptedException extends " + InterruptedException.class.getSuperclass().getSimpleName());
        System.out.println("IllegalArgumentException extends " + IllegalArgumentException.class.getSuperclass().getSimpleName());
    }
}
```

```output
slept
IOException extends Exception
InterruptedException extends Exception
IllegalArgumentException extends RuntimeException
```

`Thread.sleep` throws `InterruptedException`, which is why the simplest possible
pause needs a `try`.

The three printed lines are the rule itself. The first two extend `Exception`
directly, so they are checked. The third extends `RuntimeException`, so it is
not.

One detail in that catch is worth copying: `Thread.currentThread().interrupt()`
restores the interrupt flag that catching the exception cleared. It is the
correct habit and almost nobody writes it.

## How to fix it, in 20 seconds

1. Can this method do something useful about the failure? Catch it.
2. If not, add `throws` to the signature.
3. Cannot change the signature? Wrap it, keeping the cause.
4. Never return null or leave the catch empty.

:::keypoints
- Checked means it extends `Exception` without extending `RuntimeException`.
- Catch it where you can act on it; declare it where you cannot.
- An empty catch or a null return moves the failure somewhere less useful.
- Wrap with the cause when a signature cannot change.
:::
