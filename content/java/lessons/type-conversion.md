---
title: Type conversion and casting
description: Which conversions Java does for you, which need a cast, why a cast truncates instead of rounding, and how to convert between text and numbers safely.
kind: lesson
track: java
block: A · Getting started
order: 8
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java converts a narrower type to a wider one on its own, because nothing can be lost. Going the other way needs a cast, and the cast truncates rather than rounds. Text to number is not casting at all — it needs parseInt.
faq:
  - question: Why does (int) 19.99 give 19 and not 20?
    answer: Because a cast to a whole-number type throws the fraction away. Use Math.round for the nearest whole number.
  - question: Why can I not cast a String to an int?
    answer: Because a cast reinterprets a value the compiler already understands. A String has no numeric value to reinterpret, so parsing is real work and can fail.
  - question: What does "possible lossy conversion" mean?
    answer: That the value is of a wider type than the variable, so some values would not fit. The compiler checks types, not your particular value.
  - question: How should I convert a number to text?
    answer: String.valueOf(x), or "" + x when you are already building text. Avoid x.toString() on anything that might be null.
---

Java converts a **narrower** type to a **wider** one on its own, because nothing
can be lost.

Going the other way needs a cast, and the cast **truncates**.

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        int whole = 7;
        double fractional = whole;
        long big = whole;
        System.out.println(fractional + " " + big);

        double price = 19.99;
        int rounded = (int) price;
        System.out.println(rounded);
        System.out.println((int) -19.99);
        System.out.println(Math.round(19.99));
        System.out.println(Math.round(-19.99));
    }
}
```

```output
7.0 7
19
-19
20
-20
```

`(int) 19.99` is **19**, not 20. A cast throws the fraction away rather than
rounding it. And `(int) -19.99` is −19, because truncating moves towards zero.

`Math.round` is the one that rounds. It returns a `long` for a `double`, so you
may need a cast afterwards anyway.

Without the cast, the compiler refuses:

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        double price = 19.99;
        int rounded = price;
        System.out.println(rounded);
    }
}
```

```output
Conversion.java:4: error: incompatible types: possible lossy conversion from double to int
        int rounded = price;
                      ^
1 error
```

"Possible lossy conversion" is the compiler saying that **some** `double` values
would not fit in an `int`. It checks the type, not your particular value.

The cast is you saying you accept the loss.

| Direction | Needs | Behaviour |
| --- | --- | --- |
| Narrower → wider (`int` → `long`) | Nothing — automatic | Nothing can be lost |
| Wider → narrower (`double` → `int`) | An explicit **cast** | **Truncates**, and wraps if it does not fit |
| Text → number | `Integer.parseInt`, `Double.parseDouble` | Throws on bad input |
| Number → text | `String.valueOf`, or `+ ""` | Always works |
| `int` ↔ `Integer` | Autoboxing | A null `Integer` throws when unboxed |

## Why it works

A cast between number types reinterprets the bits. If the value does not fit, the
extra bits are simply dropped:

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        int big = 300;
        byte small = (byte) big;
        System.out.println(small);

        long huge = 3_000_000_000L;
        int truncated = (int) huge;
        System.out.println(truncated);
    }
}
```

```output
44
-1294967296
```

300 cast to a `byte` is 44. Three thousand million cast to an `int` is negative.

No error, no warning. A cast is a promise you made, and Java takes you at your
word.

So only cast when you know the value fits.

A `char` and an `int` convert both ways, because a `char` is a number:

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        char letter = 'A';
        int code = letter;
        char back = (char) 66;
        System.out.println(code + " " + back);

        int digit = Character.getNumericValue('7');
        int wrong = '7';
        System.out.println(digit + " " + wrong);
    }
}
```

```output
65 B
7 55
```

The last pair is the trap. `'7'` as an `int` is **55**, its character code — not
the digit 7. Use `Character.getNumericValue` for the digit.

## Text and numbers

This is not casting. It is parsing, and it is a method call because it can fail.

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        String text = "42";
        int number = Integer.parseInt(text);
        double fractional = Double.parseDouble("3.5");
        System.out.println(number + 1);
        System.out.println(fractional * 2);

        String back = String.valueOf(number);
        String quick = "" + number;
        System.out.println(back + " " + quick + " " + back.equals(quick));
    }
}
```

```output
43
7.0
42 42 true
```

Going the other way, `String.valueOf(x)` and `"" + x` give the same answer.

Parsing throws when the text is not a number — including on a stray space:

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        System.out.println(Integer.parseInt("42 "));
    }
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "42 "
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at Conversion.main(Conversion.java:3)
[exit status 1]
```

The message quotes the text it was given, spaces and all — `"42 "`. Call
`.strip()` on anything that came from a person.

## Boxing

`int` and `Integer` convert automatically, which is convenient until the value is
null:

```java Conversion.java
public class Conversion {
    static Integer missing;

    public static void main(String[] args) {
        Integer boxed = 42;
        int unboxed = boxed;
        System.out.println(boxed + unboxed);

        int broken = missing;
        System.out.println(broken);
    }
}
```

```output
84
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because "Conversion.missing" is null
	at Conversion.main(Conversion.java:9)
[exit status 1]
```

An `Integer` can be null and an `int` cannot, so unwrapping a null throws. The
message names the hidden `intValue()` call the compiler inserted.

## Money

```java Conversion.java
import java.math.BigDecimal;

public class Conversion {
    public static void main(String[] args) {
        System.out.println(0.1 + 0.2);
        System.out.println(new BigDecimal("0.1").add(new BigDecimal("0.2")));
        System.out.println(new BigDecimal(0.1));
    }
}
```

```output
0.30000000000000004
0.3
0.1000000000000000055511151231257827021181583404541015625
```

`BigDecimal` gets it right — but only when built from a **string**.

The last line shows why. `new BigDecimal(0.1)` is handed a `double` that was
already inexact, and faithfully records every one of its digits.

So always `new BigDecimal("0.1")`, with the quotes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a cast to round | It truncates towards zero | `Math.round` |
| Casting a value that does not fit | It wraps silently | Check the range first |
| `(int) '7'` for the digit | Gives 55, the character code | `Character.getNumericValue` |
| Casting a `String` to a number | Does not compile | `Integer.parseInt` |
| Parsing text with spaces | `NumberFormatException` | `strip()` first |
| Unwrapping a null `Integer` | `NullPointerException` | Check for null |
| `new BigDecimal(0.1)` | Carries the float error in | Pass the **string**: `new BigDecimal("0.1")` |

## Practice

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        int totalPence = 1250;
        int people = 4;
        System.out.println(totalPence / people);
        System.out.println((double) totalPence / people);
        System.out.println((double) (totalPence / people));
    }
}
```

<details><summary>Three divisions. Why do the last two differ?</summary>

```output
312
312.5
312.0
```

Position of the cast.

The second casts `totalPence` **before** dividing, so the division is done in
decimal and keeps the half.

The third divides first — whole-number division, giving 312 — and then converts
that to `312.0`. The half was already gone.

Cast an operand, not the result.

</details>

```java Conversion.java
public class Conversion {
    public static void main(String[] args) {
        System.out.println((int) 'a');
        System.out.println((char) ('a' + 2));
        System.out.println('a' + 2);
        System.out.println("a" + 2);
    }
}
```

<details><summary>Four lines, four different answers.</summary>

```output
97
c
99
a2
```

- `(int) 'a'` is the character code, 97
- `(char) ('a' + 2)` adds 2 to that and converts back, giving `c`
- `'a' + 2` without the cast stays an `int`, so it prints 99
- `"a" + 2` has a `String` on the left, so it joins as text

The rule: `+` joins text when one side is text, and adds numbers otherwise. A
`char` counts as a number.

</details>

:::keypoints
- Widening is automatic; narrowing needs a cast and can lose data.
- A cast truncates — it never rounds.
- `Integer.parseInt` throws `NumberFormatException`; strip the text first.
- Autoboxing makes a null `Integer` throw the moment it is unboxed.
- Build a `BigDecimal` from a **string**, never from a `double`.
:::
