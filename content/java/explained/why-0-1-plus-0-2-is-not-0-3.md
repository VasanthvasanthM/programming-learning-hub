---
title: "Why 0.1 + 0.2 is not 0.3 in Java"
description: What a double can and cannot represent, why the error is in the storage rather than the addition, and the two correct ways to handle money.
kind: concept
track: java
slug: why-0-1-plus-0-2-is-not-0-3
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A double stores numbers in binary, and 0.1 has no exact binary form — just as a third has no exact decimal form. The stored values are slightly wrong before any addition happens, so the sum is slightly wrong too.
related:
  - int-vs-integer
  - why-java-runs-everywhere
faq:
  - question: Is this a bug in Java?
    answer: No. Every language using the same floating-point standard behaves identically — Python, JavaScript, C and the rest. It is a property of binary fractions, not of Java.
  - question: Does float fix it?
    answer: No, it is worse. A float has fewer bits, so the error is larger and shows up sooner.
  - question: What should I use for money?
    answer: Whole pence in a long or an int, or BigDecimal with a scale. Never a double.
  - question: How do I compare two doubles?
    answer: With a tolerance — Math.abs(a - b) < 0.000001 — chosen for your data. Never with ==.
  - question: Why does printing 0.1 show 0.1 then?
    answer: Because println prints the shortest decimal that reads back as the same double. The stored value is not exactly 0.1; the printing hides that until an arithmetic result needs more digits.
---

```java Sum.java
public class Sum {
    public static void main(String[] args) {
        System.out.println(0.1 + 0.2);
        System.out.println(0.1 + 0.2 == 0.3);
        System.out.println(0.3);
    }
}
```

```output
0.30000000000000004
false
0.3
```

The addition is not where it went wrong. `0.1` and `0.2` were already slightly
wrong before they were added.

## Why 0.1 cannot be stored exactly

A `double` stores numbers in binary — sums of halves, quarters, eighths and so
on. One tenth is not such a sum, so it has no exact form.

The decimal system has the same problem with a third:

```java Thirds.java
public class Thirds {
    public static void main(String[] args) {
        System.out.println(1.0 / 3);
        System.out.println(1.0 / 3 * 3);
        System.out.println(new java.math.BigDecimal(0.1));
    }
}
```

```output
0.3333333333333333
1.0
0.1000000000000000055511151231257827021181583404541015625
```

The last line is the whole explanation. `new BigDecimal(0.1)` asks what the
`double` **actually** holds, with no rounding, and the answer is not 0.1.

That is the value every calculation starts from.

## Why printing hides it

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        double tenth = 0.1;

        System.out.println(tenth);
        System.out.println(String.format("%.20f", tenth));
        System.out.println(0.1 + 0.2);
        System.out.println(String.format("%.20f", 0.1 + 0.2));
    }
}
```

```output
0.1
0.10000000000000000000
0.30000000000000004
0.30000000000000004000
```

`println` prints the **shortest decimal that reads back as the same double**. For
`0.1` that is `0.1`, which is why the problem stays invisible until an arithmetic
result needs more digits to be distinguished.

Now look at the `%.20f` lines, which are more interesting than they appear.
Asking for twenty decimal places gave `0.10000000000000000000` — twenty digits of
a value that is **not** what the `double` holds. Java's `%f` formats the shortest
decimal and then pads with zeros, rather than expanding the true binary value.

So the formatter cannot show you the stored number either. `new BigDecimal(0.1)`,
used in the previous section, is the only way to see it.

## Where it bites

```java Money.java
public class Money {
    public static void main(String[] args) {
        double total = 0;
        for (int i = 0; i < 10; i++) {
            total += 0.1;
        }

        System.out.println(total);
        System.out.println(total == 1.0);

        double price = 1.10;
        double paid = 1.00;
        System.out.println(price - paid);
    }
}
```

```output
0.9999999999999999
false
0.10000000000000009
```

Ten additions of a tenth, and the answer is not one.

The last line is the one that reaches a customer: £1.10 minus £1.00 is not 10p,
and a comparison against `0.10` fails. Every penny-level rounding bug in a report
starts here.

## Fix 1 · whole pence

```java Pence.java
public class Pence {
    static String format(int pence) {
        String sign = pence < 0 ? "-" : "";
        int abs = Math.abs(pence);
        return sign + "£" + abs / 100 + "." + String.format("%02d", abs % 100);
    }

    public static void main(String[] args) {
        int total = 0;
        for (int i = 0; i < 10; i++) {
            total += 10;
        }

        System.out.println(total);
        System.out.println(total == 100);
        System.out.println(format(total));
        System.out.println(format(110 - 100));
        System.out.println(format(-250));
    }
}
```

```output
100
true
£1.00
£0.10
-£2.50
```

Count in the smallest unit — pence, cents, tenths of a gram — and use a whole
number. Ten additions of 10 is exactly 100, because integers are exact.

This is what most financial code actually does, and it is the simplest fix by
far.

## Fix 2 · BigDecimal

```java Decimals.java
import java.math.BigDecimal;
import java.math.RoundingMode;

public class Decimals {
    public static void main(String[] args) {
        BigDecimal a = new BigDecimal("0.1");
        BigDecimal b = new BigDecimal("0.2");

        System.out.println(a.add(b));
        System.out.println(a.add(b).equals(new BigDecimal("0.3")));
        System.out.println(a.add(b).compareTo(new BigDecimal("0.30")));

        BigDecimal price = new BigDecimal("1.10");
        System.out.println(price.subtract(new BigDecimal("1.00")));

        System.out.println(new BigDecimal("10").divide(new BigDecimal("3"), 4, RoundingMode.HALF_UP));
    }
}
```

```output
0.3
true
0
0.10
3.3333
```

`BigDecimal` stores a decimal exactly, and `0.1 + 0.2` is `0.3`.

Three details decide whether it works:

- Always construct from a **string**. `new BigDecimal(0.1)` takes the broken
  `double` and preserves its error exactly, as the second example on this page
  showed.
- `equals` compares the scale as well as the value, so `0.3` does not equal
  `0.30`. Use `compareTo(...) == 0`, which is why the third line prints `0`.
- Division needs a scale and a rounding mode, or an exact result is impossible
  and it throws.

## Comparing doubles

```java Comparing.java
public class Comparing {
    static boolean closeEnough(double a, double b) {
        return Math.abs(a - b) < 0.000001;
    }

    public static void main(String[] args) {
        System.out.println(0.1 + 0.2 == 0.3);
        System.out.println(closeEnough(0.1 + 0.2, 0.3));
        System.out.println(Math.abs((0.1 + 0.2) - 0.3));

        System.out.println(Double.compare(0.1 + 0.2, 0.3));
    }
}
```

```output
false
true
5.551115123125783E-17
1
```

Where a `double` is the right type — measurements, averages, anything physical —
compare with a tolerance rather than `==`.

The size of the error, `5.5e-17`, shows why: it is about one part in ten
thousand million million. For a temperature reading that is irrelevant. For a
balance it is a bug.

## Which type to use

| For | Use |
| --- | --- |
| Money | whole pence in an `int`/`long`, or `BigDecimal` |
| Measurements, averages, physics | `double` |
| Exact decimal arithmetic | `BigDecimal` from a string |
| Counting anything | `int` or `long` |
| Comparing two doubles | a tolerance, never `==` |

:::keypoints
- `0.1` has no exact binary form, so the stored value is wrong before any
  arithmetic.
- `println` prints the shortest decimal that reads back the same, which hides it.
- Every language using the same standard behaves identically — this is not a
  Java bug.
- Use whole pence or `BigDecimal` for money, and build `BigDecimal` from a
  string.
- Compare doubles with a tolerance.
:::
