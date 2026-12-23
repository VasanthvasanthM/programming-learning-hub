---
title: Type conversion and casting
description: Which conversions Java performs for you, which need a cast, why a cast truncates instead of rounding, and how to convert between text and numbers safely.
kind: lesson
track: java
block: A · Getting started
order: 8
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: Java converts a narrower type to a wider one on its own, because nothing can be lost. Going the other way needs an explicit cast, and the cast truncates rather than rounds. Converting between text and numbers is not casting at all — it needs parseInt or valueOf.
faq:
  - question: Why does (int) 19.99 give 19 and not 20?
    answer: Because a cast to an integer type discards the fractional part rather than rounding it. Use Math.round when you want the nearest whole number; it returns a long for a double, so you may still need a cast afterwards.
  - question: Why can I not cast a String to an int?
    answer: Because a cast reinterprets a value the compiler already knows the shape of, and a String is an object with no numeric value to reinterpret. Parsing text into a number is real work, which is why it is a method call — Integer.parseInt — and can fail.
  - question: What does "possible lossy conversion" mean?
    answer: That the value you are assigning has a wider type than the variable, so some values of that type would not fit. The compiler refuses even when the particular value would fit, because it checks types rather than values. Add an explicit cast if the loss is intended.
  - question: How should I convert a number to a String?
    answer: String.valueOf(x) for clarity, or "" + x when you are already building text. Both produce the same result. Avoid new String() and avoid x.toString() on anything that might be null, since that throws while String.valueOf(null) does not.
---

Java will convert a value to a **wider** type on its own, because nothing can be
lost. Going the other way is your decision, and you make it with a cast.

## Widening happens for you; narrowing needs a cast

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

The widening order is `byte` → `short` → `int` → `long` → `float` → `double`,
with `char` → `int` alongside. Note that `7` became `7.0`: the value is the same,
the type is not.

**A cast truncates towards zero.** `(int) 19.99` is 19 and `(int) -19.99` is −19 —
it chops the fraction off, it does not round. `Math.round` rounds properly, in both
directions, and returns a `long` for a `double` argument.

Leave the cast out and the compiler stops you:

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

Read "possible" literally. The compiler is not claiming that *this* value loses
something; it is saying that some `double` values would not fit in an `int`, and
it reasons about types rather than values. Adding the cast is you saying you know.

## Why it works

A cast between number types does not convert in any clever sense — it reinterprets
the bits, keeping as many of the low ones as the target can hold:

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

300 does not fit in eight bits, so the top bits are dropped and 44 is left. Three
thousand million does not fit in 32 bits, and what is left is negative. Neither
produces a warning: by writing the cast you took responsibility for the result.

This is why a cast is a statement of intent and not a conversion tool. If you
cannot be sure the value fits, check first — or use `Math.toIntExact(long)`, which
throws an `ArithmeticException` rather than quietly producing nonsense.

### `char` is where it gets confusing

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

The last two numbers are the trap. The digit character `'7'` has the code 55, so
assigning it to an `int` gives you 55, not 7. `Character.getNumericValue` is the
method that means what you wanted. (The old trick `'7' - '0'` also gives 7, and
you will see it in other people's code.)

### Text and numbers are not casts at all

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

`(int) "42"` does not compile, and that is correct rather than an inconvenience: a
`String` is an object containing characters, and there is nothing in it to
reinterpret as a number. Turning `"42"` into 42 means reading the characters and
working out what they mean, which is real work that can fail. So it is a method,
and it throws:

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

A trailing space is enough. `parseInt` accepts an optional sign and digits, and
nothing else — no spaces, no commas, no currency symbols. Call `.trim()` on
anything a person typed.

This is also the first stack trace on this track with more than one frame. Read it
**top-down**: the first line is where the exception was created, deep inside the
JDK, and each line below is the caller of the one above. The last line,
`at Conversion.main(Conversion.java:3)`, is the first one in *your* code, and it is
almost always the line you want. The `java.base/` frames are the JDK's own source,
and the line numbers in them belong to this exact build of OpenJDK 21.

### Boxing, and the null that hides in it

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

`Integer boxed = 42` wraps the primitive into an object, and `int unboxed = boxed`
unwraps it. The compiler inserts both conversions for you, which is why they are
easy to forget about.

The cost is on the last line. An `Integer` can be `null`; an `int` cannot. So
unboxing a null is a `NullPointerException` on a line containing nothing but an
assignment — note that the message names `intValue()`, a method you never wrote.
Any time an NPE points at arithmetic, a boxed number is the first thing to suspect.

### Money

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

`BigDecimal` stores decimal digits rather than binary fractions, so it adds
tenths exactly. Note the third line: constructing one from a `double` copies the
error in, digit for digit. **Always build a `BigDecimal` from a `String`**, never
from a `double`.

## Common mistakes

**Expecting a cast to round.** `(int) 2.99` is 2. Use `Math.round`.

**`int average = total / count;` with whole numbers.** The division happens before
any widening, so the fraction is gone before the assignment.

**Trusting `parseInt` with user text.** Spaces, commas, empty strings and `null`
all throw. Trim, and catch `NumberFormatException`.

**Unboxing a value that may be null,** typically a `Map.get` result or a nullable
database column.

**`new BigDecimal(0.1)`.** Use `new BigDecimal("0.1")`.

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

<details><summary>Two of these involve a cast. Why do they differ?</summary>

```output
312
312.5
312.0
```

The cast binds tighter than the division, so `(double) totalPence / people`
converts the numerator **first** and then divides two fractional numbers — the
right answer.

The third line brackets the division, so whole-number division happens first,
throws the remainder away, and the cast then widens the already-wrong 312 to
`312.0`. A cast cannot recover information that has already been discarded, and a
misplaced bracket is how most such bugs are written.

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

<details><summary>Four lines, four different kinds of answer.</summary>

```output
97
c
99
a2
```

The first is the character's code. The second does the arithmetic and casts back,
giving the letter two places on. The third does the same arithmetic without the
cast, so the result stays an `int`. The fourth is not arithmetic at all — one side
is a `String`, so the `2` is converted to text and joined.

Those four lines are the whole of Java's conversion rules in miniature: widening is
automatic, narrowing needs a cast, and anything involving a `String` is
concatenation rather than conversion.

</details>
