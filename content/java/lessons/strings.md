---
title: Java strings and their methods
description: Why a String can never be changed, what each method returns instead, and the handful of calls that cover almost everything you do with text.
kind: lesson
track: java
block: C · Data structures
order: 15
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A Java String cannot be changed after it is made. Every method that looks like an edit returns a new String and leaves the original alone, so you have to assign the result or it is thrown away.
faq:
  - question: Why did toUpperCase not change my string?
    answer: Because it cannot. It returns a new String, so you must assign it — name = name.toUpperCase(). A string method whose result is unused has done nothing.
  - question: Is it length, length() or size()?
    answer: A String uses length(), an array uses length with no brackets, and a List uses size(). The compiler names the one it wanted.
  - question: Why is building a string in a loop slow?
    answer: Because each + makes a whole new string and copies the old contents into it. StringBuilder keeps one buffer and copies once at the end.
  - question: What is the difference between strip and trim?
    answer: trim only removes characters up to the space character. strip knows what Unicode counts as whitespace. Prefer strip.
  - question: How do I compare two strings?
    answer: Use equals, or equalsIgnoreCase to ignore case. Never ==, which asks whether they are the same object.
---

A `String` holds text. Once it exists, its contents can never change.

Every method that looks like an edit returns a **new** string.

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

The first call did nothing. It built the string `ANA`, nobody kept it, and it was
thrown away.

The second call kept the result. `name` is still `ana` either way.

This is the first bug almost everyone writes: **a string method whose result is
not assigned has done nothing.**

**The methods you will use most**

| Method | Does |
| --- | --- |
| `.strip()` | Remove surrounding whitespace |
| `.toLowerCase()` / `.toUpperCase()` | Change case |
| `.equals(s)` / `.equalsIgnoreCase(s)` | Compare **contents** |
| `.contains(s)` | Is it in there? |
| `.indexOf(s)` | Position, or `-1` |
| `.substring(a, b)` | A section |
| `.split(regex)` | Into an array — the argument is a **regex** |
| `String.join(sep, parts)` | Back into one string |

:::warning
A `String` is immutable. Every method returns a **new** one, so
`name.strip();` on its own line does nothing.
:::

## The methods you will use most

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

`indexOf` returns the position of the first match, counting from zero. It returns
**−1** when there is no match:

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

The guard printed nothing, which is correct here by accident.

`> 0` is wrong, because 0 is a real position. A string that *starts* with the
word would also be missed. Use `>= 0`, or use `contains`.

## Characters and parts

`charAt` gives one character. `substring` gives a range, and its end is
**excluded**.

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

`substring(3)` runs to the end. `substring(3, 7)` takes characters 3, 4, 5 and 6.

Java has no negative indexing, so to take a fixed number from the right you
subtract from `length()`.

An index past the end throws:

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

The message writes the range as `[3, 99)`. The square bracket includes its end,
the round bracket excludes it — the same rule as above, in one character.

The trace is ten frames deep, and nine of them are library code. The bottom
frame, `Text.main(Text.java:6)`, is the only line you wrote. Read that one first.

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

The last two lines are the trap. `split` takes a **regular expression**, not plain
text.

`"one   two"` split on one space gives four pieces, two of them empty, because
there are three spaces to split on. `\\s+` means "one or more spaces" and gives
the two you wanted.

For the same reason, splitting on `"."` matches every character. The literal dot
is `"\\."`.

## Why it works

A `String` wraps a private array of bytes that nothing can replace. Because the
contents cannot change, Java can:

- share one object for every copy of the same literal in the source
- remember the hash code after computing it once, which makes strings fast map
  keys
- pass the same string to any number of threads with no locking

The cost is that building text piece by piece makes a new object each time.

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

Same result, different work.

The first loop made four strings and copied everything it had so far into each
one. Over `n` pieces that is about `n²` character copies.

`StringBuilder` keeps one buffer and makes a `String` once at the end.

For four items it does not matter. For forty thousand it is the difference
between instant and a visible pause.

One `"a" + b + "c"` expression needs no builder — the compiler already handles it.
It is the **loop** that is the problem.

## Text blocks

Multi-line text needs no escaping since Java 15.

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

The shared indentation is removed automatically. The position of the closing
`"""` decides how much.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Discarding the result | `name.strip();` alone changes nothing | `name = name.strip();` |
| Comparing with `==` | Two strings with the same text can be different objects | `.equals()` |
| `indexOf(...) > 0` | A match at position 0 is missed | `>= 0` |
| Treating `split`'s argument as plain text | It is a **regex**, so `.`, `|` and `\` need escaping | Escape, or `Pattern.quote` |
| Building strings in a loop with `+` | A new string every pass | `StringBuilder` |
| `substring` past the end | Throws rather than stopping | Check the length |
| Calling a method on a null string | `NullPointerException` | `"yes".equals(name)` — literal first |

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

Nothing changed. Both calls built a new string and both results were thrown away.

Chaining fixes it, because each call works on the result of the last:

`name = name.strip().toUpperCase();`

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

`a == b` is true because Java stores one copy of the literal `"yes"` and points
both names at it.

`a == c` is false because `new String` asks for a second object.

`equals` is true for both, because it compares the text.

This is why `==` on text is dangerous: it is not reliably wrong, it is
*sometimes right*. A test written with literals passes, and the same code fails
on text from a file or a keyboard.

</details>

:::keypoints
- Strings are immutable: every method returns a new one, so keep the result.
- Compare with `.equals()`; `==` compares references and is sometimes true by luck.
- `split` takes a regular expression, not literal text.
- Use `StringBuilder` when building a string in a loop.
- Putting the literal first — `"yes".equals(name)` — is null-safe.
:::
