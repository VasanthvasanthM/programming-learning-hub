---
title: "Java error: possible lossy conversion"
description: Why the compiler refuses a wider number in a narrower variable, what a cast actually does to the value, and the three places this appears without a cast in sight.
kind: error
track: java
slug: possible-lossy-conversion
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You put a wider number where a narrower one was expected. The compiler checks the type, not your value, so it refuses even when the number would fit. A cast accepts the loss — and truncates rather than rounding.
related:
  - incompatible-types
  - numberformatexception
faq:
  - question: My value fits. Why is it still an error?
    answer: Because the check is about the type. Some double values do not fit in an int, so every double-to-int assignment needs you to say you accept that.
  - question: Does a cast round?
    answer: No, it truncates towards zero. (int) 19.99 is 19 and (int) -19.99 is -19. Math.round is the one that rounds.
  - question: Why does int + int overflow silently when this is an error?
    answer: Because both sides are int, so no conversion happens — the arithmetic simply wraps. Only a change of type triggers this check.
  - question: Why does char to int work but int to char not?
    answer: Because char is 16 bits and unsigned, so it widens to int safely. Going back can lose the high bits of a large int.
  - question: Why does compound assignment not complain?
    answer: Because += contains a hidden cast. total += 1.5 on an int compiles and truncates, which is the one case where this error is absent and should not be.
---

```java App.java
public class App {
    public static void main(String[] args) {
        int rounded = 19.99;
        System.out.println(rounded);
    }
}
```

```output
App.java:3: error: incompatible types: possible lossy conversion from double to int
        int rounded = 19.99;
                      ^
1 error
```

The word is **possible**. The compiler checks the types, not your particular
value: some `double` values will not fit in an `int`, so every such assignment
has to say that the loss is acceptable.

## Which directions are free

```java App.java
public class App {
    public static void main(String[] args) {
        byte small = 100;
        short medium = small;
        int whole = medium;
        long big = whole;
        double decimal = big;

        System.out.println(small + " " + medium + " " + whole + " " + big + " " + decimal);

        char letter = 'A';
        int code = letter;
        System.out.println(code);
    }
}
```

```output
100 100 100 100 100.0
65
```

Widening happens on its own, because nothing can be lost.

| Widening, automatic | Narrowing, needs a cast |
| --- | --- |
| `byte` → `short` → `int` → `long` | `long` → `int` → `short` → `byte` |
| `int` → `float` → `double` | `double` → `float` → `int` |
| `char` → `int` | `int` → `char` |

`char` widens to `int` because it is 16 bits and unsigned, which an `int` holds
comfortably. The reverse can lose the high bits.

## What a cast actually does

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println((int) 19.99);
        System.out.println((int) -19.99);
        System.out.println(Math.round(19.99));
        System.out.println(Math.round(-19.99));

        System.out.println((int) 3_000_000_000L);
        System.out.println((byte) 200);
        System.out.println((char) 65);
    }
}
```

```output
19
-19
20
-20
-1294967296
-56
A
```

Three things worth keeping.

A cast **truncates** towards zero. `(int) 19.99` is 19, and `(int) -19.99` is
−19, not −20. `Math.round` is the one that rounds, and it returns a `long` for a
`double`.

A value that does not fit is not clamped — the high bits are simply dropped.
`(int) 3000000000L` is a large negative number, and `(byte) 200` is −56. Nothing
warns at run time.

## Cause 1 · dividing

```java App.java
public class App {
    public static void main(String[] args) {
        int total = 7;
        int count = 2;

        int average = total / count;
        double wrong = total / count;
        double right = (double) total / count;

        System.out.println(average + " " + wrong + " " + right);
    }
}
```

```output
3 3.0 3.5
```

No error here, and the middle value is the bug this page is usually really
about. `total / count` is integer division, which produced 3 **before** the
widening to `double` — so `wrong` is 3.0.

The cast has to be on an operand, not on the result.

## Cause 2 · compound assignment

```java App.java
public class App {
    public static void main(String[] args) {
        int total = 10;

        total += 1.5;
        System.out.println(total);

        int counter = 10;
        counter = counter + 1;
        System.out.println(counter);
    }
}
```

```output
11
11
```

`total += 1.5` compiles. The language defines compound assignment to include an
implicit cast, so this is `total = (int) (total + 1.5)` — 11.5 truncated to 11.

Written out as `total = total + 1.5` it is an error. The short form hides the
cast, which is the one place this check does not protect you.

## Cause 3 · a method returning something wider

```java App.java
public class App {
    public static void main(String[] args) {
        int rounded = Math.round(19.99);
        System.out.println(rounded);
    }
}
```

```output
App.java:3: error: incompatible types: possible lossy conversion from long to int
        int rounded = Math.round(19.99);
                                ^
1 error
```

`Math.round(double)` returns a `long`, so rounding a `double` into an `int` needs
a cast after all: `(int) Math.round(19.99)`.

The overload for a `float` returns an `int`, which is why the same line sometimes
compiles and sometimes does not.

## The fixes

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println((int) Math.round(19.99));

        System.out.println(Math.toIntExact(42L));

        try {
            System.out.println(Math.toIntExact(3_000_000_000L));
        } catch (ArithmeticException e) {
            System.out.println("toIntExact refused: " + e.getMessage());
        }

        long asLong = 19;
        double asDouble = 19;
        System.out.println(asLong + " " + asDouble);
    }
}
```

```output
20
42
toIntExact refused: integer overflow
19 19.0
```

`Math.toIntExact` is the narrowing you want when the value **should** fit: it
throws rather than silently dropping the high bits. A cast would have returned a
wrong number quietly.

And the simplest fix is often to widen the variable instead. If the value is a
`long`, store a `long`.

## How to fix it, in 20 seconds

1. Read the two types: `from X to Y`.
2. Do you want the fraction gone? Cast, and remember it truncates.
3. Do you want rounding? `(int) Math.round(...)`.
4. Should it always fit? `Math.toIntExact`, which throws if it does not.
5. Should it not be narrow at all? Widen the variable.

:::keypoints
- The check is about the type, not your value.
- A cast truncates towards zero and drops high bits without warning.
- `total += 1.5` hides a cast and compiles; the long form does not.
- `Math.toIntExact` narrows safely by throwing instead of wrapping.
:::
