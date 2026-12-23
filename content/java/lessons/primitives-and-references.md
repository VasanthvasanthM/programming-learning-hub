---
title: Primitive types and reference types
description: Java's eight primitive types, what each one costs and holds, and why every other type is a reference that can be null — with the overflow trap shown.
kind: lesson
track: java
block: A · Getting started
order: 4
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: Java has eight primitive types that hold a value directly, and everything else is a reference type holding the address of an object. A primitive always has a value; a reference can be null, which is where NullPointerException comes from.
faq:
  - question: Which number type should I use by default?
    answer: int for whole numbers and double for fractional ones. Use long when the value can exceed about two thousand million, and reach for byte, short or float only when you have a measured reason such as a large array or a binary format.
  - question: Why is there both int and Integer?
    answer: int is a primitive and cannot be null or go in a collection. Integer is an object wrapping one, which can. The compiler converts between them automatically, and that convenience has its own trap — see the page on int versus Integer.
  - question: Why does 0.1 + 0.2 not give 0.3?
    answer: Because double stores binary fractions, and a tenth has no exact binary form, exactly as a third has no exact decimal form. The result is correct to about seventeen digits and wrong at the last one. Use BigDecimal for money.
  - question: Is String a primitive?
    answer: No. String is a class, so a String variable holds a reference and can be null. It gets special treatment from the compiler — literals and the + operator — which makes it feel primitive, but it is an ordinary object.
---

Java divides every type in the language into two groups, and you need to know
which group you are holding at all times.

A **primitive** holds its value directly. There are exactly eight, they are
spelled in lower case, and no more will ever be added.

A **reference type** holds the address of an object that lives elsewhere. Every
class, every array, every interface, and anything you declare yourself is one.
There are unlimited numbers of these, they are spelled in `UpperCamelCase` by
convention, and a reference can hold `null` — nothing at all.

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

| Type | Size | Holds | Range |
|---|---|---|---|
| `byte` | 8 bits | whole number | −128 to 127 |
| `short` | 16 bits | whole number | −32,768 to 32,767 |
| `int` | 32 bits | whole number | about ±2.1 thousand million |
| `long` | 64 bits | whole number | about ±9.2 million million million |
| `float` | 32 bits | fractional | about 7 significant digits |
| `double` | 64 bits | fractional | about 16 significant digits |
| `char` | 16 bits | one UTF-16 code unit | `U+0000` to `U+FFFF` |
| `boolean` | 1 bit, in practice more | `true` or `false` | — |

Two spellings in that example are not decoration. A whole-number literal is an
`int` unless you write `L` after it, and a fractional literal is a `double` unless
you write `f`. Leaving the `L` off is a compile error rather than a silent
truncation, which is the compiler being helpful:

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

The underscores in `2_000_000` are allowed anywhere inside a numeric literal and
are ignored. Use them; a nine-digit constant is unreadable without them.

## Why it works

A primitive is a fixed number of bits, and that is the whole of it. `int count`
is 32 bits of memory with no header, no identity and no methods, which is why it
is fast and why an `int[]` of a million entries costs four megabytes rather than
a million objects' worth.

The cost of a fixed number of bits is that it runs out. Java does not promote an
`int` to something larger when it overflows, and it does not raise an error. It
wraps round, silently:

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

The largest `int` plus one is the most negative `int`. This is not a bug; it is
two's-complement arithmetic doing exactly what the hardware does, and the
specification requires it. It is also a real source of production defects —
milliseconds in an `int`, byte counts of large files, an id column that passed two
thousand million. When a calculation must not wrap, say so with
`Math.addExact` and friends, which throw instead.

`double` has a different limitation. It stores binary fractions, and most decimal
fractions have no exact binary form:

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

The second line is the interesting one. `float` is not more accurate than `double`
— it has fewer digits, so the error is hidden rather than absent. Printing a
`float` shows only as many digits as are needed to identify it, and that is not
enough digits to reveal the problem. This is why `float` is the wrong default: it
makes a bug quieter without making it smaller.

Never use either for money. `BigDecimal` exists for that, and lesson 8 shows the
conversion.

### `char` is a number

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

A `char` is a 16-bit unsigned number that `println` happens to print as a
character. Do arithmetic on it and the result is an `int` — which is why line 2
prints 66 rather than `B`, and why you have to cast it back. Note also the single
quotes: `'A'` is a `char`, `"A"` is a `String`, and they are not interchangeable.

### References, and the one value primitives cannot hold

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

All three 42s print identically and are not the same thing. `primitive` is 32 bits
of value. `boxed` is a reference to an `Integer` object that contains those 32
bits. `text` is a reference to a `String` object containing two characters.

`missing` is a reference to nothing. Printing it is fine — `println` writes the
word `null`. Calling a method on it cannot be: there is no object to run the
method. That is a `NullPointerException`, and it is the single most common failure
in Java programs.

Java 21 tells you precisely which expression was null, by name:
`because "Types.missing" is null`. Older messages said only
`NullPointerException` and left you to guess which of the four things on the line
it meant. If you ever see a slot number such as `<local5>` instead of a name, the
class was compiled without debug information — `javac -g` restores the names, and
IDEs pass it by default.

Fields get a default value, which is why `missing` was `null` rather than a
compile error: `0` for numeric primitives, `false` for `boolean`, `null` for every
reference. Local variables get no default at all, as lesson 3 showed.

## Common mistakes

**Using `float` to save memory in ordinary code.** It saves four bytes per value
and costs nine significant digits. Use `double` unless you are storing millions of
them or matching a binary format.

**Using `double` for money.** `0.1 + 0.2` is the whole argument. Use
`BigDecimal`, or integer counts of the smallest unit.

**Letting an `int` overflow.** Especially with milliseconds, file sizes and
database ids. `long` costs four more bytes.

**Writing `'A'` when you mean `"A"`.** `char` and `String` are different types,
and `"A" + "B"` is `"AB"` while `'A' + 'B'` is `131`.

**Treating `Integer` as interchangeable with `int`.** An `Integer` can be `null`,
so unboxing one can throw a `NullPointerException` on a line that looks like plain
arithmetic.

## Practice

```java Types.java
public class Types {
    public static void main(String[] args) {
        int seconds = 60 * 60 * 24 * 365 * 100;
        System.out.println(seconds);
    }
}
```

<details><summary>How many seconds are there in a century, according to this?</summary>

```output
-1141367296
```

A negative number of seconds. The real answer is 3,153,600,000.

Every value in that expression is an `int`, so the multiplication is done in 32
bits and wraps round — twice, as it happens, which is why the result is not even
close. It is not an error, not a warning and not obviously wrong at a glance,
which is what makes this class of bug expensive.

The fix is to make the arithmetic 64-bit, and it has to happen *before* the
overflow: `long seconds = 60L * 60 * 24 * 365 * 100;`. Writing
`long seconds = 60 * 60 * 24 * 365 * 100;` does not help, because the right-hand
side is still computed as an `int` and only then widened.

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

<details><summary>What do the two lines print?</summary>

```output
xx
xx
```

When either side of `+` is a `String`, the other side is converted to its text
form and the two are joined — in whichever order they were written. This is the
one place Java silently converts a type for you, and it is why
`System.out.println("total: " + count)` works for any `count` at all. Lesson 6
returns to it, including the trap where `"total: " + 1 + 2` prints `total: 12`.

</details>
