---
title: Primitive types and reference types
description: Java's eight primitive types, what each one holds, and why every other type is a reference that can be null, with the overflow trap shown in full.
kind: lesson
track: java
block: A · Getting started
order: 4
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java has eight primitive types that hold a value directly. Everything else is a reference type, holding the address of an object. A primitive always has a value; a reference can be null, which is where NullPointerException comes from.
faq:
  - question: Which number type should I use?
    answer: int for whole numbers and double for decimals. Use long above about two thousand million. Use byte, short or float only for a measured reason.
  - question: Why is there both int and Integer?
    answer: int is a primitive and cannot be null or go in a collection. Integer is an object wrapping one, which can. The compiler converts between them for you.
  - question: Why does 0.1 + 0.2 not give 0.3?
    answer: Because double stores binary fractions, and a tenth has no exact binary form, just as a third has no exact decimal form. Use BigDecimal for money.
  - question: Is String a primitive?
    answer: No. String is a class, so the variable holds a reference and can be null. The compiler gives it literals and the + operator, which makes it feel primitive.
---

Java has eight **primitive** types. They hold a value directly.

Everything else is a **reference** type: the variable holds the address of an
object.

**The eight primitives**

| Type | Holds | Default | Note |
| --- | --- | --- | --- |
| `boolean` | `true`/`false` | `false` | |
| `byte`, `short` | Small whole numbers | `0` | Rarely used directly |
| `int` | Whole numbers | `0` | The default choice |
| `long` | Big whole numbers | `0L` | Needs the `L` suffix |
| `float`, `double` | Decimals | `0.0` | **Never** for money |
| `char` | One character | `'\u0000'` | Single quotes |

Everything else is a **reference** type: it holds the address of an object, and
can be `null`.

## The eight primitives

```java Types.java
public class Types {
    public static void main(String[] args) {
        byte  small  = 100;
        short medium = 30000;
        int   count  = 2_000_000;
        long  big    = 9_000_000_000L;

        float  rough   = 1.5f;
        double precise = 1.5;

        char letter = 'A';
        boolean ready = true;

        System.out.println(small + " " + medium + " " + count + " " + big);
        System.out.println(rough + " " + precise);
        System.out.println(letter + " " + ready);
    }
}
```

```output
100 30000 2000000 9000000000
1.5 1.5
A true
```

| Type | Holds | Range |
|---|---|---|
| `byte` | whole number | −128 to 127 |
| `short` | whole number | about ±32 thousand |
| `int` | whole number | about ±2.1 thousand million |
| `long` | whole number | about ±9.2 million million million |
| `float` | decimal | ~7 digits of precision |
| `double` | decimal | ~16 digits of precision |
| `char` | one character | a single UTF-16 unit |
| `boolean` | true or false | |

Use `int` and `double` unless you have a reason not to.

The underscores in `2_000_000` are only for reading. The `L` on
`9_000_000_000L` is required:

```java Types.java
public class Types {
    public static void main(String[] args) {
        long big = 9000000000;
        System.out.println(big);
    }
}
```

```output
Types.java:3: error: integer number too large
        long big = 9000000000;
                   ^
1 error
```

The number is written as an `int` literal before anything is assigned, and it
does not fit. The `L` makes it a `long` literal from the start.

## Why it works

Each primitive is a fixed number of bits. That is the whole explanation for the
two surprises below.

**A whole number wraps round when it runs out of bits.**

```java Types.java
public class Types {
    public static void main(String[] args) {
        System.out.println(Integer.MAX_VALUE);
        System.out.println(Integer.MAX_VALUE + 1);
        System.out.println(Long.MAX_VALUE);
        System.out.println(Math.addExact(1, 2));
    }
}
```

```output
2147483647
-2147483648
9223372036854775807
3
```

Adding 1 to the largest `int` gives the smallest one. No error, no warning.

`Math.addExact` is the version that throws instead of wrapping. Use it where a
wrong answer would be worse than a crash.

**A decimal is stored in binary, so some values have no exact form.**

```java Types.java
public class Types {
    public static void main(String[] args) {
        System.out.println(0.1 + 0.2);
        System.out.println(0.1f + 0.2f);
        System.out.println(1.0 / 3.0);
    }
}
```

```output
0.30000000000000004
0.3
0.3333333333333333
```

A tenth has no exact binary form, exactly as a third has no exact decimal form.

The `float` version prints `0.3` only because it has fewer digits to be wrong in —
it is less accurate, not more.

Never use `double` for money. Use `BigDecimal`, or count in whole pennies.

**A `char` is a number.**

```java Types.java
public class Types {
    public static void main(String[] args) {
        char letter = 'A';
        System.out.println(letter);
        System.out.println(letter + 1);
        System.out.println((char) (letter + 1));
        System.out.println((int) letter);
    }
}
```

```output
A
66
B
65
```

`'A'` is 65. Adding 1 gives the `int` 66, and casting it back to `char` gives
`'B'`.

Single quotes are a `char`. Double quotes are a `String`. They are not
interchangeable.

## Reference types, and null

Everything that is not one of those eight is a reference.

```java Types.java
public class Types {
    static String missing;

    public static void main(String[] args) {
        int primitive = 42;
        Integer boxed = 42;
        String text = "42";
        int[] numbers = {1, 2, 3};

        System.out.println(primitive + " " + boxed + " " + text);
        System.out.println(numbers.length);

        System.out.println(missing);
        System.out.println(missing.length());
    }
}
```

```output
42 42 42
3
null
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "Types.missing" is null
	at Types.main(Types.java:14)
[exit status 1]
```

Printing `missing` gave `null`. Calling a method on it threw.

That is the practical difference. An `int` always holds a number. A `String`
variable may hold nothing at all, and the compiler does not stop you calling a
method on it.

The message names the field — `"Types.missing" is null` — which is a Java 14
improvement worth having.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting the `L` | `long big = 9000000000;` does not compile | `9000000000L` |
| Expecting overflow to be reported | It wraps silently | `Math.addExact`, or a wider type |
| `double` for money | Rounding errors accumulate | `BigDecimal`, or whole cents in a `long` |
| Comparing decimals with `==` | Almost never exactly equal | Compare against a small tolerance |
| Mixing `'a'` and `"a"` | A `char` and a `String` are different types | Single quotes for one character |
| Expecting a reference to have a value | It may be `null` | Check, or use `Optional` |

## Practice

```java Types.java
public class Types {
    public static void main(String[] args) {
        int seconds = 60 * 60 * 24 * 365 * 100;
        System.out.println(seconds);
    }
}
```

<details><summary>Seconds in a century. What prints?</summary>

```output
-1141367296
```

A negative number of seconds.

The real answer is about 3.15 thousand million, which does not fit in an `int`.
The multiplication wrapped round, silently, and the sign flipped.

Every value in that expression is an `int`, so the arithmetic is done in `int`.
The type of the variable on the left changes nothing:

```java Types.java
public class Types {
    public static void main(String[] args) {
        int asInt = 60 * 60 * 24 * 365 * 100;
        long asLong = 60 * 60 * 24 * 365 * 100;
        long fixed = 60L * 60 * 24 * 365 * 100;

        System.out.println(asInt);
        System.out.println(asLong);
        System.out.println(fixed);
    }
}
```

```output
-1141367296
-1141367296
3153600000
```

Declaring the variable as `long` does not help. The damage is done before the
assignment.

Making one value a `long` does help, because then the whole expression is
computed as `long`.

</details>

```java Types.java
public class Types {
    public static void main(String[] args) {
        char a = 'x';
        String b = "x";
        System.out.println(a + b);
        System.out.println(b + a);
    }
}
```

<details><summary>A char and a String, added both ways round.</summary>

```output
xx
xx
```

Both print `xx`, because `+` with a `String` on either side joins them as text.

The trap is what happens without a `String` nearby. `'x' + 'x'` would print
`240`, because two `char` values are added as numbers.

So the rule is: `+` joins text when one side is already text, and adds numbers
otherwise.

</details>

:::keypoints
- Eight primitives hold values directly; everything else holds a reference.
- A primitive always has a value; a reference can be `null`.
- Integer overflow wraps silently — `Math.addExact` throws instead.
- Never use `double` for money; use `BigDecimal` or whole cents.
- Fields get default values; **locals do not**, and the compiler enforces it.
:::
