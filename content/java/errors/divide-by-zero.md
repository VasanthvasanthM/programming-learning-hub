---
title: "Java: ArithmeticException — / by zero"
description: Why integer division by zero throws while floating-point division quietly gives Infinity, and what NaN does to every comparison that follows.
kind: error
track: java
slug: divide-by-zero
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: Integer division by zero throws ArithmeticException. Floating-point division by zero does not — it gives Infinity or NaN and carries on, which is usually the harder bug of the two.
related:
  - possible-lossy-conversion
  - numberformatexception
faq:
  - question: Why does 1.0 / 0 not throw?
    answer: Because the floating-point standard defines the result as Infinity. Integer types have no such value, so the only thing left is to throw.
  - question: What is NaN?
    answer: "Not a Number" — the result of an undefined operation such as 0.0 / 0.0. It spreads through every calculation it touches and is not equal to anything, including itself.
  - question: How do I test for NaN?
    answer: With Double.isNaN(x). A comparison cannot do it, because x == x is false when x is NaN.
  - question: Does the modulo operator throw too?
    answer: Yes. 10 % 0 throws the same exception, because the remainder is defined in terms of the division.
  - question: Should I check or catch?
    answer: Check. A zero divisor is an ordinary, expected case — an empty list has a count of zero — and an if reads better than a try.
---

```java App.java
public class App {
    public static void main(String[] args) {
        int total = 10;
        int count = 0;

        System.out.println(total / count);
    }
}
```

```output
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at App.main(App.java:6)
[exit status 1]
```

The message is as short as the problem. Integer types have no value for
"infinity", so dividing by zero has no result to give and the only option is to
throw.

`%` throws too, because the remainder is defined in terms of the division.

## Decimals do not throw

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println(10.0 / 0);
        System.out.println(-10.0 / 0);
        System.out.println(0.0 / 0.0);
        System.out.println(10 % 0.0);

        System.out.println(Double.POSITIVE_INFINITY);
        System.out.println(Double.NaN);
    }
}
```

```output
Infinity
-Infinity
NaN
NaN
Infinity
NaN
```

Nothing threw. The floating-point standard defines these results, so Java
produces them and carries on.

| Expression | Integer | Floating point |
| --- | --- | --- |
| `10 / 0` | throws | `Infinity` |
| `-10 / 0` | throws | `-Infinity` |
| `0 / 0` | throws | `NaN` |
| `10 % 0` | throws | `NaN` |

This is the harder bug of the two. A throw stops the program at the line that
caused it; an `Infinity` travels on into a report.

## What NaN does next

```java App.java
public class App {
    public static void main(String[] args) {
        double broken = 0.0 / 0.0;

        System.out.println(broken + 1);
        System.out.println(broken * 0);
        System.out.println(broken > 0);
        System.out.println(broken < 0);
        System.out.println(broken == broken);
        System.out.println(Double.isNaN(broken));
    }
}
```

```output
NaN
NaN
false
false
false
true
```

Read the last four lines together. `NaN` is **not** greater than zero, **not**
less than zero, and **not equal to itself**.

So a value guarded by `if (value > 0)` and `else if (value <= 0)` falls through
both branches. The only reliable test is `Double.isNaN(value)`.

`NaN` also spreads: every arithmetic operation involving it produces `NaN`,
including multiplying by zero. One undefined division early on can turn an entire
column of a report into `NaN`.

## The usual cause · an average of nothing

```java App.java
import java.util.List;

public class App {
    static double averageWrong(List<Integer> values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return total / values.size();
    }

    public static void main(String[] args) {
        System.out.println(averageWrong(List.of(4, 8, 10)));

        try {
            System.out.println(averageWrong(List.of()));
        } catch (ArithmeticException e) {
            System.out.println("empty list: " + e.getMessage());
        }
    }
}
```

```output
7.0
empty list: / by zero
```

An empty list is not an exceptional event — it is Tuesday. A report with no rows
yet, a filter that matched nothing, a new user with no orders.

Note also that `averageWrong(List.of(4, 8, 10))` returned `7.0` rather than
`7.333...`: `total / values.size()` is integer division, and the widening to
`double` happens afterwards. Two bugs in one line.

## The fix

```java App.java
import java.util.List;
import java.util.OptionalDouble;

public class App {
    static OptionalDouble average(List<Integer> values) {
        if (values.isEmpty()) {
            return OptionalDouble.empty();
        }
        double total = 0;
        for (int value : values) {
            total += value;
        }
        return OptionalDouble.of(total / values.size());
    }

    public static void main(String[] args) {
        System.out.println(average(List.of(4, 8, 10)).getAsDouble());
        System.out.println(average(List.of()).isPresent());

        System.out.println(average(List.of()).orElse(0));

        System.out.println(List.of(4, 8, 10).stream().mapToInt(Integer::intValue).average().getAsDouble());
    }
}
```

```output
7.333333333333333
false
0.0
7.333333333333333
```

Three things changed. The empty case is checked first. `total` is a `double`, so
the division is not integer division. And the result is an `OptionalDouble`, so
the caller has to decide what an average of nothing means.

The last line shows that the standard library already made the same decision:
`IntStream.average()` returns an `OptionalDouble` for exactly this reason.

## Check, do not catch

```java App.java
public class App {
    static String describe(int total, int count) {
        if (count == 0) {
            return "no items";
        }
        return "average " + (total / count);
    }

    public static void main(String[] args) {
        System.out.println(describe(10, 2));
        System.out.println(describe(10, 0));
    }
}
```

```output
average 5
no items
```

A `try` around a division says the zero was unexpected. An `if` says it was one
of the cases, which is nearly always the truth.

## How to fix it, in 20 seconds

1. Find the division on the line the trace names.
2. Where does the divisor come from? A count, a size, or user input.
3. Check for zero before dividing, and decide what the answer is then.
4. If the result is a decimal, make one operand a `double` as well.
5. Getting `Infinity` or `NaN` instead? The division is floating point — test with
   `Double.isNaN`.

:::keypoints
- Integer division by zero throws; floating point gives `Infinity` or `NaN`.
- `NaN` is not equal to itself, so comparisons cannot detect it — use
  `Double.isNaN`.
- `NaN` spreads through every later calculation.
- An empty collection is an ordinary case: check the count rather than catching.
:::
