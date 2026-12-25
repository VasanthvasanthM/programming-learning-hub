---
title: Java throwing your own exceptions
description: How to reject bad input with throw, the difference between checked and unchecked exceptions, and when writing your own exception class is worth it.
kind: lesson
track: java
block: E · Errors, files, debugging
order: 31
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: throw stops the method and hands an exception to the caller. Unchecked exceptions report a programming mistake and need no declaration. Checked exceptions report an expected failure and must be caught or declared.
faq:
  - question: Which exception should I throw for bad input?
    answer: IllegalArgumentException for a bad argument, IllegalStateException when the object is in the wrong state, and NullPointerException via Objects.requireNonNull for a null that is not allowed.
  - question: What is the difference between checked and unchecked?
    answer: A checked exception extends Exception and must be caught or declared with throws. An unchecked one extends RuntimeException and needs neither.
  - question: When should I write my own exception class?
    answer: When callers need to catch that failure specifically. If nobody will ever write a catch for it, a standard exception with a good message is better.
  - question: Why wrap one exception in another?
    answer: To add context without losing the original. Pass the cause to the constructor and the trace shows both, joined by "Caused by".
  - question: Should I validate at the top of the method?
    answer: Yes. Failing immediately gives a trace that points at the caller who passed the bad value, instead of at some unrelated line later on.
---

`throw` stops the method and hands an exception to the caller.

```java Account.java
public class Account {
    static void withdraw(int balance, int amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("amount must be positive, got " + amount);
        }
        System.out.println("withdrew " + amount + ", left " + (balance - amount));
    }

    public static void main(String[] args) {
        withdraw(100, 30);

        try {
            withdraw(100, -5);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
withdrew 30, left 70
rejected: amount must be positive, got -5
```

Note the message. It says what was wrong **and** what the value was, which is the
difference between a useful error and `"invalid input"`.

:::syntax
```java
throw new IllegalArgumentException("what was wrong, and the value");
```
:::

## Which one to throw

| Situation | Exception |
| --- | --- |
| A bad argument | `IllegalArgumentException` |
| The object is in the wrong state for this call | `IllegalStateException` |
| A null that is not allowed | `Objects.requireNonNull(x, "name")` |
| A failure callers must handle, such as a file | a checked exception |
| Something that cannot happen | `AssertionError` |

`Objects.requireNonNull` is worth knowing because it is one line:

```java Guard.java
import java.util.Objects;

public class Guard {
    static void greet(String name) {
        Objects.requireNonNull(name, "name must not be null");
        System.out.println("Hello, " + name);
    }

    public static void main(String[] args) {
        greet("ana");
        greet(null);
    }
}
```

```output
Hello, ana
Exception in thread "main" java.lang.NullPointerException: name must not be null
	at java.base/java.util.Objects.requireNonNull(Objects.java:259)
	at Guard.greet(Guard.java:5)
	at Guard.main(Guard.java:11)
[exit status 1]
```

The trace names `Guard.main(Guard.java:11)` — the line that passed the null. Without
the guard, the failure would have happened later and pointed somewhere less
useful.

## Checked and unchecked

This is the split that confuses everyone, and it is a two-row table.

| | Extends | Must be caught or declared? | Use for |
| --- | --- | --- | --- |
| Unchecked | `RuntimeException` | No | a programming mistake |
| Checked | `Exception` | **Yes** | an expected failure the caller should handle |

The compiler enforces the checked half:

```java Checked.java
import java.io.IOException;

public class Checked {
    static void load() throws IOException {
        throw new IOException("disk unavailable");
    }

    public static void main(String[] args) {
        load();
    }
}
```

```output
Checked.java:9: error: unreported exception IOException; must be caught or declared to be thrown
        load();
            ^
1 error
```

`load` declares `throws IOException`, so every caller must do one of two things.

Catch it:

```java Checked.java
import java.io.IOException;

public class Checked {
    static void load() throws IOException {
        throw new IOException("disk unavailable");
    }

    public static void main(String[] args) {
        try {
            load();
        } catch (IOException e) {
            System.out.println("could not load: " + e.getMessage());
        }
    }
}
```

```output
could not load: disk unavailable
```

Or declare it and pass the problem up:

```java Checked.java
import java.io.IOException;

public class Checked {
    static void load() throws IOException {
        throw new IOException("disk unavailable");
    }

    static void start() throws IOException {
        load();
    }

    public static void main(String[] args) throws IOException {
        System.out.println("about to start");
        start();
    }
}
```

```output
about to start
Exception in thread "main" java.io.IOException: disk unavailable
	at Checked.load(Checked.java:5)
	at Checked.start(Checked.java:9)
	at Checked.main(Checked.java:14)
[exit status 1]
```

`main` declared it too, so nothing caught it and the program stopped. The trace
reads as the path it took: thrown in `load`, through `start`, out of `main`.

:::warning
Do not catch a checked exception and leave the block empty just to make the
compiler quiet. If you genuinely cannot handle it, declare it and let the caller
decide.
:::

## Your own exception class

```java Orders.java
public class Orders {
    static class OutOfStockException extends RuntimeException {
        private final String item;

        OutOfStockException(String item) {
            super("out of stock: " + item);
            this.item = item;
        }

        String item() {
            return item;
        }
    }

    static void order(String item, int available) {
        if (available == 0) {
            throw new OutOfStockException(item);
        }
        System.out.println("ordered " + item);
    }

    public static void main(String[] args) {
        order("cables", 5);

        try {
            order("adapters", 0);
        } catch (OutOfStockException e) {
            System.out.println(e.getMessage() + " (item = " + e.item() + ")");
        }
    }
}
```

```output
ordered cables
out of stock: adapters (item = adapters)
```

Two things make it worth writing. Callers can `catch` this failure specifically
rather than inspecting a message, and the exception can carry data — here the
item name, as a field with a getter.

If nobody will ever write a `catch` for it, do not create it. A standard
exception with a good message is better than a new type nobody uses.

## Adding context without losing the cause

```java Wrapping.java
public class Wrapping {
    static int parseAge(String input) {
        try {
            return Integer.parseInt(input);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("age is not a number: " + input, e);
        }
    }

    public static void main(String[] args) {
        System.out.println(parseAge("30"));
        System.out.println(parseAge("thirty"));
    }
}
```

```output
30
Exception in thread "main" java.lang.IllegalArgumentException: age is not a number: thirty
	at Wrapping.parseAge(Wrapping.java:6)
	at Wrapping.main(Wrapping.java:12)
Caused by: java.lang.NumberFormatException: For input string: "thirty"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at Wrapping.parseAge(Wrapping.java:4)
	... 1 more
[exit status 1]
```

The second argument to the constructor is the **cause**. The trace now shows your
message first and the original failure under `Caused by`.

`... 1 more` means the remaining frames are the same as above, so they are not
repeated.

Wrapping without the cause — `new IllegalArgumentException("...")` with one
argument — throws the real explanation away. That is how a debugging session
starts with nothing to go on.

## Why it works

An exception is an ordinary object. `throw` hands it to the runtime, which walks
back through the stack looking for a `catch` that matches its type.

The checked and unchecked split is not in that machinery at all. It is a
**compile-time** rule: javac looks at what a method body can throw, subtracts what
it catches, and requires the rest to appear in a `throws` clause — unless the type
extends `RuntimeException` or `Error`.

So `extends RuntimeException` versus `extends Exception` is you telling the
compiler which rule applies to your class. Nothing else about it changes.

Java is the only mainstream language with checked exceptions, and the design is
genuinely disputed: it makes failure visible in a signature, and it also produces
code that catches and ignores things to keep the compiler quiet. Use checked
exceptions where the caller has a real decision to make, and unchecked ones for
"you called this wrongly".

## Common mistakes

**A message with no values.** `"invalid input"` tells you nothing. Put the value
in.

**Wrapping without the cause.** The original trace is lost.

**Catching a checked exception and doing nothing.** The compiler is satisfied and
you are not.

**Throwing `Exception` itself.** Every caller must now catch everything. Throw
something specific.

**Validating halfway down the method.** Some work has already happened. Guard at
the top.

**A custom exception nobody catches.** A standard one with a good message would
have done.

## Practice

```java Practice.java
public class Practice {
    static void check(int age) {
        if (age < 0) {
            throw new IllegalArgumentException("negative age");
        }
        System.out.println("age " + age + " accepted");
    }

    public static void main(String[] args) {
        try {
            check(30);
            check(-1);
            check(40);
        } catch (IllegalArgumentException e) {
            System.out.println("stopped: " + e.getMessage());
        }
    }
}
```

<details><summary>Three calls inside one try. Which of them run?</summary>

```output
age 30 accepted
stopped: negative age
```

The first two. `check(40)` never ran.

A `throw` jumps out of the whole `try` block, not just the call that failed.
Everything after the failing line is skipped.

If each call should be attempted independently, each needs its own `try`, or the
loop around them needs the `try` inside it.

</details>

```java Practice.java
public class Practice {
    static class AppException extends Exception {
        AppException(String message) {
            super(message);
        }
    }

    static void run() {
        throw new AppException("something failed");
    }

    public static void main(String[] args) {
        run();
    }
}
```

<details><summary>The class extends Exception. Does this compile?</summary>

```output
Practice.java:9: error: unreported exception AppException; must be caught or declared to be thrown
        throw new AppException("something failed");
        ^
1 error
```

No. `AppException` extends `Exception`, so it is checked — and the `throw` itself
is the unreported statement, before any caller is involved.

Two fixes, depending on what you meant:

- `static void run() throws AppException` keeps it checked and pushes the
  decision to callers
- `extends RuntimeException` makes it unchecked, and nobody has to declare
  anything

</details>

:::keypoints
- `throw` stops the method and hands the exception to the caller.
- Put the offending value in the message.
- Unchecked (`RuntimeException`) means a programming mistake; checked
  (`Exception`) must be caught or declared.
- Pass the original exception as the cause when wrapping, or the trace is lost.
- Guard at the top of the method, so the trace names the caller that was wrong.
:::
