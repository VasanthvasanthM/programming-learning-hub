---
title: Java try, catch and finally
description: How to handle an error without stopping the program, why the order of your catch blocks matters, and the one thing finally does that return cannot undo.
kind: lesson
track: java
block: E · Errors, files, debugging
order: 30
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: A try block runs code that might fail. A catch block handles the failure and the program carries on. A finally block runs either way, which is where cleanup goes.
faq:
  - question: What happens if I do not catch an exception?
    answer: It travels up through the calling methods. If nothing catches it, the program prints a stack trace and stops with a non-zero exit code.
  - question: Should I just catch Exception?
    answer: No. It also catches the bugs you did not plan for, such as a NullPointerException, and hides them. Catch the specific type you can actually handle.
  - question: Does finally always run?
    answer: Yes, including when the try block returns or throws. The only things that skip it are System.exit and the JVM being killed.
  - question: Can I catch two types in one block?
    answer: Yes — catch (NumberFormatException | ArithmeticException e). Use it when both get the same treatment. The variable is effectively final inside.
  - question: What is the difference between getMessage and toString?
    answer: getMessage gives only the text, which can be null. toString adds the class name, so it is the safer one to print in a log.
---

A `try` block runs code that might fail. A `catch` block handles the failure.

```java Parsing.java
public class Parsing {
    public static void main(String[] args) {
        String input = "12x";

        try {
            int value = Integer.parseInt(input);
            System.out.println("parsed " + value);
        } catch (NumberFormatException e) {
            System.out.println("not a number: " + e.getMessage());
        }

        System.out.println("the program carries on");
    }
}
```

```output
not a number: For input string: "12x"
the program carries on
```

The last line is the point. Without the `try`, the program would have stopped
there.

:::syntax
```java
try {
    // code that might fail
} catch (SomeException e) {
    // what to do about it
} finally {
    // runs either way (optional)
}
```
:::

## Without a catch

```java Parsing.java
public class Parsing {
    public static void main(String[] args) {
        String input = "12x";

        int value = Integer.parseInt(input);
        System.out.println("parsed " + value);

        System.out.println("never reached");
    }
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "12x"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at Parsing.main(Parsing.java:5)
[exit status 1]
```

The exception travelled up until nothing caught it. Java printed the trace and
stopped the program.

Note what did **not** happen: neither `println` ran. An uncaught exception
abandons the rest of the method.

## Catch the specific type

```java Specific.java
public class Specific {
    static void divide(int a, int b) {
        try {
            System.out.println(a / b);
        } catch (ArithmeticException e) {
            System.out.println("cannot divide: " + e.getMessage());
        }
    }

    public static void main(String[] args) {
        divide(10, 2);
        divide(10, 0);
    }
}
```

```output
5
cannot divide: / by zero
```

`catch (Exception e)` would also have worked here, and that is the problem with
it. It catches everything — including a `NullPointerException` from a bug you did
not know about — and turns it into a message that says the wrong thing.

:::warning
`catch (Exception e)` with an empty body is the worst line in Java. The failure
happened, nothing recorded it, and the program carries on with wrong data.
:::

## Order matters

A `catch` for a parent type must come **after** its children.

```java Ordering.java
public class Ordering {
    public static void main(String[] args) {
        try {
            Integer.parseInt("x");
        } catch (Exception e) {
            System.out.println("general");
        } catch (NumberFormatException e) {
            System.out.println("specific");
        }
    }
}
```

```output
Ordering.java:7: error: exception NumberFormatException has already been caught
        } catch (NumberFormatException e) {
          ^
1 error
```

`NumberFormatException` is a kind of `Exception`, so the first block would catch
it and the second could never run. Java rejects unreachable code here, as it does
after a `return`.

Put the specific one first.

## Catching two types

```java Multi.java
public class Multi {
    static void risky(String input, int divisor) {
        try {
            System.out.println(Integer.parseInt(input) / divisor);
        } catch (NumberFormatException | ArithmeticException e) {
            System.out.println(e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    public static void main(String[] args) {
        risky("10", 2);
        risky("x", 2);
        risky("10", 0);
    }
}
```

```output
5
NumberFormatException: For input string: "x"
ArithmeticException: / by zero
```

Use `|` when both failures get the same treatment. It beats two identical catch
blocks.

## finally

`finally` runs whether or not the try block failed.

```java Cleanup.java
public class Cleanup {
    static void attempt(int divisor) {
        try {
            System.out.println("result " + (10 / divisor));
        } catch (ArithmeticException e) {
            System.out.println("failed");
        } finally {
            System.out.println("finally ran");
        }
    }

    public static void main(String[] args) {
        attempt(2);
        attempt(0);
    }
}
```

```output
result 5
finally ran
failed
finally ran
```

That is where cleanup goes: close the file, release the lock, stop the timer.

It also runs when the method returns from inside the try:

```java Cleanup.java
public class Cleanup {
    static String describe() {
        try {
            return "from try";
        } finally {
            System.out.println("finally still ran");
        }
    }

    public static void main(String[] args) {
        System.out.println(describe());
    }
}
```

```output
finally still ran
from try
```

The return value was computed, then `finally` ran, then the method actually
returned. The printing order shows it.

## Why it works

When something throws, Java stops the current method and looks for a matching
`catch` in it. If there is none, it drops the method's frame and looks in the
caller. Then that caller's caller, and so on.

That is why the stack trace lists frames: it is the path the exception took on the
way out.

If no frame catches it, the default handler prints the trace and the program
exits with status 1.

`finally` is the exception to the dropping. Before a frame is discarded — for any
reason — its `finally` block runs.

Which leads to the one thing never to do in a `finally`:

```java Trap.java
public class Trap {
    static int count() {
        try {
            return 1;
        } finally {
            return 2;
        }
    }

    public static void main(String[] args) {
        System.out.println(count());
    }
}
```

```output
2
```

The `return 2` discarded the `return 1` entirely. Had the try block thrown, the
`return 2` would have swallowed the exception as well — silently.

:::warning
Never `return` or `throw` from a `finally` block. It replaces whatever the try
block was doing, including an exception that was on its way out.
:::

## Which exceptions you will meet

| Exception | Thrown by |
| --- | --- |
| `NumberFormatException` | `Integer.parseInt` on text that is not a number |
| `ArithmeticException` | integer division by zero |
| `NullPointerException` | calling a method on `null` |
| `ArrayIndexOutOfBoundsException` | an index past the end of an array |
| `IndexOutOfBoundsException` | the same, on a `List` |
| `IOException` | reading or writing a file |

The first five are **unchecked**: the compiler does not make you handle them.
`IOException` is **checked**, and must be caught or declared. Lesson 31 covers
that split.

## Common mistakes

**`catch (Exception e)` everywhere.** It hides bugs. Catch what you can handle.

**An empty catch block.** The failure vanishes.

**A parent type caught before its child.** The file does not compile.

**`return` inside `finally`.** It discards the real result or the real
exception.

**Printing `e.getMessage()` alone.** It can be null. `e.toString()` always names
the class.

**Using exceptions for ordinary control flow.** A missing key is not an
exceptional event; use `containsKey` or `getOrDefault`.

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        try {
            String text = null;
            System.out.println(text.length());
        } catch (NumberFormatException e) {
            System.out.println("caught it");
        }

        System.out.println("after");
    }
}
```

<details><summary>The catch names the wrong type. What happens?</summary>

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<local1>" is null
	at Practice.main(Practice.java:5)
[exit status 1]
```

The `catch` does not match, so the exception passed straight through it as if the
`try` were not there. `after` never printed.

A `try` only protects you from the types you named.

</details>

```java Practice.java
public class Practice {
    static int value() {
        int n = 1;
        try {
            n = 2;
            return n;
        } finally {
            n = 3;
            System.out.println("finally set n to " + n);
        }
    }

    public static void main(String[] args) {
        System.out.println(value());
    }
}
```

<details><summary>finally changes n after the return. Which value comes out?</summary>

```output
finally set n to 3
2
```

`2`. The return value was fixed at the moment `return n` ran — a copy of `n` as it
was then. `finally` changing the variable afterwards changes the variable, not
the value already on its way out.

This is why `return` inside `finally` is different: that does not change a
variable, it replaces the return itself.

</details>

:::keypoints
- `try` runs risky code, `catch` handles one named failure, `finally` runs either
  way.
- An uncaught exception abandons the rest of the method and travels up the
  callers.
- Catch the specific type. `catch (Exception e)` hides bugs you did not plan for.
- A parent type must be caught after its children, or the file will not compile.
- Never `return` or `throw` from `finally` — it discards the real result.
:::
