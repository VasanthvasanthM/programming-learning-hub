---
title: Java operators
description: Arithmetic, comparison, logical and bitwise operators, why 7 / 2 is 3, what short-circuiting skips, and the hidden cast inside += that wraps a byte.
kind: lesson
track: java
block: A · Getting started
order: 6
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java's operators are mostly the ones you expect, with two traps. Division between two whole numbers throws the remainder away, and a compound assignment such as += hides a cast that can silently truncate a value.
faq:
  - question: Why is 7 / 2 equal to 3?
    answer: Because both sides are int, so the remainder is thrown away. Make one side decimal — 7.0 / 2 — to get 3.5. The % operator gives you the remainder.
  - question: What is the difference between i++ and ++i?
    answer: Both add one. i++ gives the value before the increase, ++i the value after. On a line of its own they are identical.
  - question: When should I use & instead of &&?
    answer: Almost never for booleans. && stops as soon as the answer is known, which is what makes a null guard work. Use & and | for bit work on numbers.
  - question: Does Java have an exponent operator?
    answer: No. There is no ** and ^ is bitwise exclusive-or, not a power. Use Math.pow, which returns a double.
---

:::warning
The two traps worth knowing before anything else:

1. `7 / 2` is **3**. Division between two whole numbers throws the remainder away.
2. `count += x` contains a **hidden cast**, so it can truncate without a warning.
:::

| Operator | Note |
| --- | --- |
| `/` | Integer division when both sides are whole |
| `%` | Remainder; keeps the sign of the left side |
| `&&` / `\|\|` | Short-circuit — the right side may not run |
| `&` / `\|` | **Always** evaluate both sides |
| `^` | Exclusive-or, **not** a power |
| `==` on objects | Compares references, not contents |

## Arithmetic

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        System.out.println(7 + 2);
        System.out.println(7 - 2);
        System.out.println(7 * 2);
        System.out.println(7 / 2);
        System.out.println(7 % 2);
        System.out.println(7.0 / 2);
        System.out.println(-7 / 2);
        System.out.println(-7 % 2);
    }
}
```

```output
9
5
14
3
1
3.5
-3
-1
```

Look at line four. `7 / 2` is **3**, not 3.5.

Both sides are whole numbers, so Java does whole-number division and throws the
remainder away. `%` gives you that remainder.

Make one side decimal and you get a decimal: `7.0 / 2` is 3.5.

Negative division rounds **towards zero**, so `-7 / 2` is −3 rather than −4. And
`-7 % 2` is −1, taking its sign from the left-hand side.

## Comparison and logic

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        int stock = 0;
        String label = stock > 0 ? "in stock" : "sold out";
        System.out.println(label);

        int a = 5;
        int b = 5;
        System.out.println(a == b);
        System.out.println(a != b);
        System.out.println(a >= b && a <= b);
        System.out.println(!(a == b));
    }
}
```

```output
sold out
true
false
true
false
```

`==` compares numbers by value. On objects it compares references, which is why
`==` on strings is a bug.

`? :` picks between two values. Condition first, then the value if true, then the
value if false.

## Why it works

**`&&` and `||` stop early.** As soon as the answer is settled, the other side is
never evaluated.

```java Operators.java
public class Operators {
    static boolean check(String label, boolean answer) {
        System.out.println("  evaluated " + label);
        return answer;
    }

    public static void main(String[] args) {
        System.out.println("a && b, a is false:");
        boolean one = check("a", false) && check("b", true);
        System.out.println("  result " + one);

        System.out.println("a || b, a is true:");
        boolean two = check("a", true) || check("b", false);
        System.out.println("  result " + two);
    }
}
```

```output
a && b, a is false:
  evaluated a
  result false
a || b, a is true:
  evaluated a
  result true
```

`b` was never evaluated in either case. The output proves it: there is no
`evaluated b` line.

This is what makes `if (list != null && !list.isEmpty())` safe. The single `&`
always evaluates both sides, so the same line would throw.

**`i++` and `++i` differ in what the expression gives back.**

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        int i = 5;
        System.out.println(i++);
        System.out.println(i);

        int j = 5;
        System.out.println(++j);
        System.out.println(j);
    }
}
```

```output
5
6
6
6
```

`i++` printed 5 and then `i` was 6. `++j` printed 6.

Both added one. The difference is only the value of the expression, so on a line
of its own they are identical.

**`+=` hides a cast.**

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        byte count = 10;
        count += 300;
        System.out.println(count);
    }
}
```

```output
54
```

That is not a typo. 310 does not fit in a `byte`, so the value wrapped round to
54, with no warning.

The long form is refused:

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        byte count = 10;
        count = count + 300;
        System.out.println(count);
    }
}
```

```output
Operators.java:4: error: incompatible types: possible lossy conversion from int to byte
        count = count + 300;
                      ^
1 error
```

The two lines are not equivalent. `count += 300` is defined as
`count = (byte)(count + 300)`, with the cast built in. The cast is what silenced
the error.

This only matters for `byte`, `short` and `char`. On `int` and `long` you will
never see it.

## Bitwise operators

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        int flags = 0b1010;
        System.out.println(flags & 0b0010);
        System.out.println(flags | 0b0001);
        System.out.println(flags ^ 0b1111);
        System.out.println(flags << 1);
        System.out.println(flags >> 1);
        System.out.println(-8 >> 1);
        System.out.println(-8 >>> 28);
    }
}
```

```output
2
11
5
20
5
-4
15
```

| Operator | Means |
|---|---|
| `&` | bits set in both |
| `\|` | bits set in either |
| `^` | bits set in one but not both |
| `<<` | shift left, doubling |
| `>>` | shift right, keeping the sign |
| `>>>` | shift right, filling with zeros |

Note `^` is exclusive-or, not a power.

The last two lines show the difference between the two right shifts. `-8 >> 1`
stays negative; `-8 >>> 28` fills from the left with zeros and gives a large
positive number.

## Precedence

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        System.out.println(2 + 3 * 4);
        System.out.println((2 + 3) * 4);
        System.out.println(10 - 4 - 3);
        System.out.println("sum: " + 2 + 3);
        System.out.println(1 + 2 + " items");
    }
}
```

```output
14
20
3
sum: 23
3 items
```

The last two lines are the same rule in both directions. `+` runs left to right,
and as soon as one side is text, everything after it is joined as text.

The full table has fifteen levels and nobody remembers it. The useful version:
arithmetic beats comparison, comparison beats `&&`, `&&` beats `||`, and
everything beats assignment. Bracket anything else.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `7 / 2` giving 3 | Both sides are `int` | Make one side decimal: `7 / 2.0` |
| `count += 300` on a `byte` | The hidden cast truncates | Use a wider type |
| `&` where you meant `&&` | Both sides always run, so a null guard throws | `&&` |
| `^` as a power | It is exclusive-or | `Math.pow` |
| `==` on strings | Compares references | `.equals()` |
| `i++` inside a larger expression | Hard to read and easy to get wrong | Its own line |

## Practice

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        int scored = 7;
        int total = 10;
        System.out.println(scored / total * 100);
        System.out.println(scored * 100 / total);
        System.out.println((double) scored / total * 100);
    }
}
```

<details><summary>Three ways to compute a percentage. Which are right?</summary>

```output
0
70
70.0
```

The first is zero. `7 / 10` is whole-number division, which gives 0, and 0 × 100
is 0.

The second works because multiplying first keeps the value above 1 before
dividing.

The third converts to decimal before dividing, which is what you actually meant.

Multiplying first is the usual fix, but watch for overflow on large numbers.

</details>

```java Operators.java
public class Operators {
    public static void main(String[] args) {
        int i = 0;
        i = i++;
        System.out.println(i);
    }
}
```

<details><summary>i is incremented and assigned to itself. What is it now?</summary>

```output
0
```

Still zero.

`i++` gives back the value *before* the increase, which is 0. Java evaluates
that, then increments `i` to 1, then performs the assignment — which writes 0
back over it.

So the increment happened and was then overwritten. Never assign a variable from
its own `++`.

</details>

:::keypoints
- Integer division discards the remainder — make one side a decimal to avoid it.
- Compound assignment hides a cast, which can silently truncate.
- `&&` and `||` short-circuit; `&` and `|` always evaluate both sides.
- `^` is exclusive-or, never exponentiation.
- `==` compares references for objects; use `.equals()`.
:::
