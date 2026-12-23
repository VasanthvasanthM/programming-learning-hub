---
title: Java strings and their methods
description: Why a String can never be changed, what each method returns instead, and the handful of calls that cover almost everything you will do with text.
kind: lesson
track: java
block: C · Data structures
order: 15
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A Java String cannot be changed after it is made. Every method that looks like it edits text returns a new String and leaves the original alone, so the result has to be assigned or it is thrown away. That one rule explains most string surprises in Java.
faq:
  - question: Why did toUpperCase not change my string?
    answer: Because it cannot. It returns a new String with the uppercase text and leaves yours untouched, so you have to assign the result — name = name.toUpperCase(). A string method whose result is not used has done nothing.
  - question: Is it length, length() or size()?
    answer: A String uses length(), an array uses the field length with no brackets, and a List uses size(). Three spellings for one idea is a genuine wart; the compiler names the one it wanted.
  - question: Why is building a string in a loop slow?
    answer: Because each concatenation makes a whole new string and copies the old contents into it, so a loop over n pieces copies roughly n squared characters. StringBuilder keeps one growing buffer instead and copies once at the end.
  - question: What is the difference between strip and trim?
    answer: trim removes anything up to and including the space character, which predates Unicode. strip knows what Unicode considers whitespace, so it also removes things like a non-breaking space. Prefer strip in new code.
  - question: How do I compare two strings?
    answer: With equals for exact comparison, equalsIgnoreCase to ignore case, and compareTo for ordering. Never with ==, which asks whether they are the same object and is occasionally true by accident.
---

A `String` holds text, and once it exists its contents can never change. Every
method that looks like an edit returns a **new** string.

```java Text.java
public class Text {
    public static void main(String[] args) {
        String name = "ana";

        name.toUpperCase();
        System.out.println(name);

        String shouted = name.toUpperCase();
        System.out.println(shouted);
        System.out.println(name);
    }
}
```

```output
ana
ANA
ana
```

The first call did nothing observable. It built the string `ANA`, nobody kept it,
and it was discarded. The second call kept the result. `name` is `ana` in both
cases, because no method can reach into it and change it.

This is the single most useful fact about Java strings, and the cause of the
first bug almost everyone writes: **a string method whose result is not assigned
has done nothing at all.**

## The methods that cover most work

```java Text.java
public class Text {
    public static void main(String[] args) {
        String line = "  Order 1041 shipped  ";

        System.out.println("[" + line.strip() + "]");
        System.out.println(line.strip().length());
        System.out.println(line.contains("shipped"));
        System.out.println(line.strip().startsWith("Order"));
        System.out.println(line.indexOf("1041"));
        System.out.println(line.strip().replace("shipped", "delivered"));
        System.out.println("ab".repeat(3));
        System.out.println("  ".isBlank());
    }
}
```

```output
[Order 1041 shipped]
18
true
true
8
Order 1041 delivered
ababab
true
```

`indexOf` returns the position of the first match, counting from zero, and **−1**
when there is no match — not an exception, and not zero, which is a real
position:

```java Text.java
public class Text {
    public static void main(String[] args) {
        String line = "Order 1041 shipped";

        System.out.println(line.indexOf("Order"));
        System.out.println(line.indexOf("cancelled"));

        if (line.indexOf("cancelled") > 0) {
            System.out.println("this looks right and is wrong");
        }
    }
}
```

```output
0
-1
```

The guard printed nothing, and it would also print nothing for a string that
*starts* with `cancelled`, because position 0 is not greater than 0. Test
`indexOf(...) >= 0`, or use `contains` and say what you mean.

## Reading characters and parts

`charAt` gives one character; `substring` gives a range whose end is **exclusive**.

```java Text.java
public class Text {
    public static void main(String[] args) {
        String code = "GB-2026-0417";

        System.out.println(code.charAt(0));
        System.out.println(code.substring(3));
        System.out.println(code.substring(3, 7));
        System.out.println(code.substring(code.length() - 4));
    }
}
```

```output
G
2026-0417
2026
0417
```

`substring(3)` runs to the end. `substring(3, 7)` takes characters 3, 4, 5 and 6
— four characters, from the start index up to but **not including** the end
index. Subtracting from `length()` is how you take a fixed number from the right,
since there is no negative indexing in Java.

An index past the end is an exception rather than a clamp:

```java Text.java
public class Text {
    public static void main(String[] args) {
        String code = "GB-2026-0417";

        System.out.println(code.substring(3, 7));
        System.out.println(code.substring(3, 99));
    }
}
```

```output
2026
Exception in thread "main" java.lang.StringIndexOutOfBoundsException: Range [3, 99) out of bounds for length 12
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:55)
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:52)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:213)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:210)
	at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:98)
	at java.base/jdk.internal.util.Preconditions.outOfBoundsCheckFromToIndex(Preconditions.java:112)
	at java.base/jdk.internal.util.Preconditions.checkFromToIndex(Preconditions.java:349)
	at java.base/java.lang.String.checkBoundsBeginEnd(String.java:4855)
	at java.base/java.lang.String.substring(String.java:2823)
	at Text.main(Text.java:6)
[exit status 1]
```

Two things in that output are worth more than the exception itself.

The message writes the range as `[3, 99)`, and that notation is the rule this
section just described: a square bracket includes its end, a round bracket
excludes it. The library is telling you, in one character, that `substring` runs
up to 99 without reaching it.

And the trace is ten frames deep, nine of which are inside `java.base` — code
you did not write and cannot fix. The bottom frame, `Text.main(Text.java:6)`, is
the only line in the file you own, and it is the one to read first. A long trace
is not a worse error than a short one; it just has more library between the
mistake and the complaint. Lesson 34 is about reading these properly.

## Splitting and joining

```java Text.java
public class Text {
    public static void main(String[] args) {
        String csv = "ana,bo,cy";
        String[] parts = csv.split(",");

        System.out.println(parts.length);
        System.out.println(parts[1]);
        System.out.println(String.join(" | ", parts));

        String spaced = "one   two";
        System.out.println(spaced.split(" ").length);
        System.out.println(spaced.split("\\s+").length);
    }
}
```

```output
3
bo
ana | bo | cy
4
2
```

The last two lines are the trap worth remembering: `split` takes a **regular
expression**, not a literal. Splitting `"one   two"` on a single space gives four
pieces, two of which are empty, because there are three spaces to split on.
`\\s+` means "one or more whitespace characters" and gives the two pieces you
wanted. For the same reason, splitting on `"."` matches every character — the
literal is `"\\."`.

## Why it works

A `String` is a wrapper around a private array of bytes that nothing can replace.
Because the contents cannot change, Java can safely do three things that make
strings cheap:

- share one object between every reference to the same literal, which is why
  `"yes" == "yes"` is true and `new String("yes") == "yes"` is false;
- cache the hash code after computing it once, which is what makes strings fast
  keys in a `HashMap`;
- hand the same string to any number of threads with no locking at all.

The cost is that building text piece by piece makes a new object each time:

```java Building.java
public class Building {
    public static void main(String[] args) {
        String joined = "";
        for (int i = 1; i <= 4; i++) {
            joined = joined + i + ",";
        }
        System.out.println(joined);

        StringBuilder builder = new StringBuilder();
        for (int i = 1; i <= 4; i++) {
            builder.append(i).append(",");
        }
        System.out.println(builder.toString());
    }
}
```

```output
1,2,3,4,
1,2,3,4,
```

Identical results, different work. The first loop created four intermediate
strings and copied every character it had so far into each one; over `n` pieces
that is roughly `n²` character copies. `StringBuilder` keeps one buffer, appends
into it, and produces a `String` once at the end. For four items it does not
matter; for forty thousand lines of a report it is the difference between
instant and a visible pause.

Concatenating a handful of values in one expression needs no builder — the
compiler already turns `"a" + b + "c"` into a single efficient operation. It is
the **loop** that is the problem.

## Text blocks

Multi-line text needs no escaping since Java 15:

```java Blocks.java
public class Blocks {
    public static void main(String[] args) {
        String query = """
                SELECT id, total
                FROM orders
                WHERE status = 'paid'
                """;

        System.out.print(query);
        System.out.println("lines: " + query.lines().count());
    }
}
```

```output
SELECT id, total
FROM orders
WHERE status = 'paid'
lines: 3
```

The common indentation is stripped automatically — the position of the closing
`"""` decides how much — so the text lines up with the code around it without
carrying that indentation into the value.

## Common mistakes

**Discarding the result.** `name.strip();` on its own line does nothing.
Assign it.

**Comparing with `==`.** It compares references. Two strings with identical
contents can be different objects, and then `==` is false while `equals` is true.

**`indexOf(...) > 0`.** A match at the very start returns 0, so the guard misses
it. Use `>= 0` or `contains`.

**Treating `split`'s argument as a literal.** It is a regular expression, so `.`
and `|` and `\` need escaping.

**Building strings in a loop with `+`.** Correct, and quadratic. Use a
`StringBuilder` once the loop count is not tiny.

**`substring` with an end index past the end.** It throws rather than clamping;
the message names `begin`, `end` and `length`.

**Calling a method on a null string.** `name.isEmpty()` when `name` is null
throws a `NullPointerException`. `"yes".equals(name)` is null-safe the other way
round.

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String name = "  Ana  ";
        name.strip();
        name.toUpperCase();
        System.out.println("[" + name + "]");
    }
}
```

<details><summary>Two methods were called. What prints?</summary>

```output
[  Ana  ]
```

Nothing changed. Both calls built a new string and both results were thrown
away, so the original — spaces and all — is what prints.

Chaining fixes it in one line, because each call is applied to the result of the
last: `name = name.strip().toUpperCase();`.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String a = "yes";
        String b = "yes";
        String c = new String("yes");

        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a.equals(c));
    }
}
```

<details><summary>Which of the three comparisons are true?</summary>

```output
true
false
true
```

`a == b` is true because both names point at the one object the compiler created
for the literal `"yes"` and shared between them. `a == c` is false because
`new String` is an explicit instruction to make a second object with the same
contents. `equals` is true for both, because it compares the text.

This is the whole argument for never comparing strings with `==`: it is not
reliably wrong, it is **sometimes right**, which means a test written against
literals passes and the same code fails on text that arrived from a file or a
keyboard.

</details>
