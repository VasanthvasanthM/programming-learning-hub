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
reviewed: 2026-12-23
answer: Java's operators are mostly the ones you expect, with two traps. Division between two whole numbers throws the remainder away, and a compound assignment such as += contains a hidden cast that can silently truncate a value the equivalent long form would refuse.
faq:
  - question: Why is 7 / 2 equal to 3?
    answer: Because both operands are int, so the division is integer division and the remainder is discarded. Make either side fractional — 7.0 / 2 or (double) a / b — to get 3.5. The % operator gives you the discarded remainder.
  - question: What is the difference between i++ and ++i?
    answer: Both add one. i++ evaluates to the value before the increase, ++i to the value after. On a line of its own they are identical; inside a larger expression they differ, which is why mixing them into one is a reliable source of confusion.
  - question: When should I use & instead of &&?
    answer: Almost never for booleans. && stops as soon as the answer is known, which is what lets you write list != null && !list.isEmpty(). The single & always evaluates both sides, so that same line would throw. Use & and | for bit manipulation on integers.
  - question: Does Java have an exponent operator?
    answer: No. There is no ** and ^ is bitwise exclusive-or, not a power. Use Math.pow(base, exponent), which returns a double, or multiply for small integer powers.
---

Most of Java's operators behave the way you would guess from any C-like language.
This page is mostly about the two that do not.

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

**`7 / 2` is 3.** When both sides are whole numbers the division is whole-number
division, and the remainder is thrown away — not rounded, truncated. `7.0 / 2` is
3.5 because one side is a `double`, which makes the whole expression a `double`.

`%` gives you what the division discarded. In Java it keeps the **sign of the
left-hand operand**, so `-7 % 2` is `-1`, not `1`. This matters when you use `%`
to wrap an index round: a negative input produces a negative result, and
`array[-1]` throws. Use `Math.floorMod(a, b)` when you want a result that is
never negative.

## Comparison, logic and the conditional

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

`condition ? x : y` is the one operator in Java that takes three operands. It is
an *expression*, so it produces a value, which is what makes it useful on the
right of an assignment where an `if` would need four lines. Nest it more than once
and it becomes unreadable; that is the only rule about it worth keeping.

`==` on numbers compares values. `==` on objects compares references, which is why
it is the wrong way to compare strings and has a page of its own.

## Why it works

### Short-circuiting is a feature you depend on

`&&` and `||` evaluate their right-hand side **only if the answer is still in
doubt**:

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

`b` was never evaluated in either case. Once the left side of `&&` is false the
answer is false whatever follows, and once the left side of `||` is true the answer
is true.

This is not an optimisation — it is a guarantee you write code against. It is what
makes `if (name != null && name.length() > 0)` safe: the length is only asked for
when there is something to ask. Swap the order and that line throws a
`NullPointerException`.

Java also has `&` and `|`, which do the same logic but always evaluate both sides.
For booleans that is almost never what you want.

### `i++` and `++i`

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

Both forms add one to the variable. They differ in what the *expression* is worth:
`i++` is worth the old value, `++i` the new one. As a statement on its own —
`count++;` — there is no difference, and that is where you should keep them.

### The hidden cast in `+=`

This is the trap worth remembering from this page:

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

A `byte` holds −128 to 127. Adding 300 to 10 cannot fit, and the result is 54 —
310 wrapped round into eight bits, silently, with no warning.

Write the same thing the long way and the compiler refuses it:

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

The two lines are not equivalent. The specification defines `a += b` as
`a = (T)(a + b)`, where `T` is the type of `a` — there is a **cast built into the
operator**. That cast is convenient when you write `double total += anInt`, and it
is a silent truncation when the left-hand side is narrower than the result. The
same applies to `-=`, `*=`, `/=` and `%=`, and to `char` and `short` as well as
`byte`.

### Bit operators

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

`&` is bitwise and, `|` bitwise or, `^` exclusive or. `<<` shifts left, which
doubles; `>>` shifts right **keeping the sign**, which is why `-8 >> 1` is `-4`.
`>>>` shifts right filling with zeros, so a negative number becomes a large
positive one — it exists because Java has no unsigned integers.

You will meet these in permission flags, hash functions and binary formats, and
rarely anywhere else. `0b1010` is a binary literal, which is the clearest way to
write a bit pattern.

### Precedence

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

Multiplication before addition, as in arithmetic. Operators of equal precedence go
left to right, which is why `10 - 4 - 3` is 3 and not 9.

The last two lines are the same rule applied to strings, and they look
contradictory until you read them left to right. `"sum: " + 2` makes `"sum: 2"`,
which then absorbs the `3`. But `1 + 2` is arithmetic, because neither side is a
string yet, and only the result meets `" items"`.

The full precedence table has fifteen levels and nobody remembers it. The useful
version: arithmetic beats comparison, comparison beats `&&`, `&&` beats `||`,
and everything beats assignment. Bracket anything else.

## Common mistakes

**Integer division where you wanted a fraction.** `(a / b) * 100` for a percentage
gives 0 whenever `a < b`. Multiply first, or cast one side to `double`.

**Using `%` for a wrapping index with negatives.** Use `Math.floorMod`.

**`&` where `&&` was meant.** It evaluates both sides, so the null check does not
protect the line after it.

**Expecting `^` to be a power.** It is exclusive-or. `2 ^ 3` is 1, not 8.

**Combining `++` with other uses of the same variable in one expression.**
`array[i++] = i;` is legal, unreadable, and a different expression from what most
people think they wrote.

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

<details><summary>Three ways to write a percentage. Which are right?</summary>

```output
0
70
70.0
```

The first is wrong, and wrong in the quietest way: `7 / 10` is 0 in whole-number
arithmetic, and 0 times anything is 0. You get a plausible-looking zero per cent
for every input where the part is smaller than the whole, which is every input
that matters.

The second and third are both correct. Multiplying first keeps the precision
inside `int`; casting moves the whole calculation into `double`. Prefer the second
when the answer should be a whole number and the third when it should not — and
beware that the second overflows if `scored` is large enough that
`scored * 100` exceeds two thousand million.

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

<details><summary>What is i afterwards?</summary>

```output
0
```

Still zero. `i++` evaluates to the *old* value, 0, and the increment happens to
`i` — but then the assignment writes that saved 0 back over it. The increment is
genuinely lost.

This is a famous interview question and a terrible line of code. If you ever want
this, write `i++;` on its own.

</details>
