---
title: "Java error: incompatible types"
description: What the compiler means by required and found, and the five conversions it refuses — including the one that needs only a cast and the one that never works.
kind: error
track: java
slug: incompatible-types
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You gave the compiler a value whose type does not match where it is going. The message names both: "required" is what was expected and "found" is what you supplied. Some pairs need a cast, some need a conversion method, and some are simply wrong.
related:
  - possible-lossy-conversion
  - cannot-find-symbol
  - semicolon-expected
faq:
  - question: What do required and found mean?
    answer: Required is the type the position expects, and found is the type of the value you gave. Read them in that order and the fix is usually obvious.
  - question: Why can I not assign a String to an int?
    answer: Because text is not a number. Convert explicitly with Integer.parseInt, which can fail at run time and therefore cannot be implicit.
  - question: When does a cast help?
    answer: When the value really is of the target type — a narrower number, or an Object you know is a String. A cast does not convert between unrelated types; it only tells the compiler what you already know.
  - question: Why does int to boolean not work?
    answer: Because Java conditions must be boolean, by design. There is no "zero is false" rule, which removes a whole family of C bugs.
---

```java App.java
public class App {
    public static void main(String[] args) {
        int count = "12";
        System.out.println(count);
    }
}
```

```output
App.java:3: error: incompatible types: String cannot be converted to int
        int count = "12";
                    ^
1 error
```

The message names both halves: a `String` where an `int` is required.

Longer forms of this error print them on separate lines as `required:` and
`found:`. Read those two lines and nothing else.

## Cause 1 · text where a number belongs

Converting needs a method, because it can fail:

```java App.java
public class App {
    public static void main(String[] args) {
        int count = Integer.parseInt("12");
        double price = Double.parseDouble("19.99");

        System.out.println(count + 1);
        System.out.println(price);
        System.out.println(String.valueOf(count) + 1);
    }
}
```

```output
13
19.99
121
```

The last line is the reverse direction, and the trap that goes with it:
`String.valueOf(12) + 1` is `"121"`, because `+` with a string on the left joins
rather than adds.

## Cause 2 · a wider number into a narrower one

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

A different wording — `possible lossy conversion` — for the case where the value
is a number but will not fit. That one has its own page, because a cast silences
it and truncates.

## Cause 3 · a parent type where a child is required

```java App.java
public class App {
    public static void main(String[] args) {
        Object held = "ana";
        String text = held;
        System.out.println(text);
    }
}
```

```output
App.java:4: error: incompatible types: Object cannot be converted to String
        String text = held;
                      ^
1 error
```

Every `String` is an `Object`, so the assignment the other way round is fine.
This direction is not, because not every `Object` is a `String` — the compiler
cannot know that this one is.

A cast is you saying you do know:

```java App.java
public class App {
    public static void main(String[] args) {
        Object held = "ana";
        String text = (String) held;
        System.out.println(text.toUpperCase());

        Object number = 42;
        try {
            String wrong = (String) number;
            System.out.println(wrong);
        } catch (ClassCastException e) {
            System.out.println("ClassCastException: " + e.getMessage());
        }
    }
}
```

```output
ANA
ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
```

The cast compiles either way. When you are wrong, the compile error becomes a
run-time `ClassCastException` — which is why a cast is a promise rather than a
conversion.

## Cause 4 · a number where a boolean belongs

```java App.java
public class App {
    public static void main(String[] args) {
        int count = 3;

        if (count) {
            System.out.println("C would accept this");
        }
    }
}
```

```output
App.java:5: error: incompatible types: int cannot be converted to boolean
        if (count) {
            ^
1 error
```

Java has no "zero is false" rule. Write the comparison you mean: `if (count > 0)`.

## Cause 5 · a generic type that is not the same

```java App.java
import java.util.List;

public class App {
    static double total(List<Number> values) {
        return values.size();
    }

    public static void main(String[] args) {
        List<Integer> integers = List.of(1, 2, 3);
        System.out.println(total(integers));
    }
}
```

```output
App.java:10: error: incompatible types: List<Integer> cannot be converted to List<Number>
        System.out.println(total(integers));
                                 ^
Note: Some messages have been simplified; recompile with -Xdiags:verbose to get full output
1 error
```

`List<Integer>` is not a `List<Number>`, even though `Integer` is a `Number`. If
it were, the method could add a `Double` to your list of integers.

`List<? extends Number>` is the parameter type that accepts both.

## What converts to what

| From → to | How |
| --- | --- |
| `int` → `long`, `double` | automatic |
| `double` → `int` | cast, and it truncates |
| `String` → `int` | `Integer.parseInt` |
| anything → `String` | `String.valueOf`, or `+ ""` |
| `Object` → `String` | cast, and it can throw |
| `int` → `boolean` | not possible; write a comparison |
| `List<Integer>` → `List<Number>` | not possible; use `? extends` |

## How to fix it, in 20 seconds

1. Read `required` and `found`, in that order.
2. Both numbers? A cast will do, and will truncate.
3. Text and a number? Use `parseInt` or `valueOf`.
4. Parent and child? A cast, if you are sure — otherwise `instanceof` first.
5. Anything with a boolean? Write the comparison out.

:::keypoints
- `required` is what the position expects; `found` is what you gave it.
- A cast is a promise, not a conversion, and an untrue one throws at run time.
- Text and numbers convert only through an explicit method.
- There is no automatic number-to-boolean conversion in Java.
:::
