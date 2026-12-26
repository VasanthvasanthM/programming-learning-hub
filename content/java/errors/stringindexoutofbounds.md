---
title: "Java: StringIndexOutOfBoundsException"
description: What charAt and substring consider a valid position, why the two methods disagree about the end of a string, and the off-by-one that causes most cases.
kind: error
track: java
slug: stringindexoutofbounds
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You asked for a character position the string does not have. Valid positions for charAt are 0 to length minus 1, while substring accepts length itself as an end — which is the inconsistency behind most of these.
related:
  - arrayindexoutofbounds
  - nullpointerexception
faq:
  - question: Why does substring accept length and charAt not?
    answer: Because substring's second argument is a boundary rather than a character position. substring(2, 2) is an empty string and charAt(length) has no character to return.
  - question: What does "Range [3, 99)" mean?
    answer: A half-open range — from 3 up to but not including 99. The square bracket includes its end and the round bracket excludes it.
  - question: Is an empty string a cause?
    answer: Often. charAt(0) on "" throws, because a zero-length string has no position 0 at all.
  - question: How do I take the last character safely?
    answer: charAt(length() - 1), after checking the string is not empty. There is no negative indexing in Java.
  - question: Does this happen with Unicode?
    answer: Positions count char values, not visible characters. An emoji occupies two positions, so stepping by one can land between them — see the end of this page.
---

```java App.java
public class App {
    public static void main(String[] args) {
        String word = "java";

        System.out.println(word.charAt(3));
        System.out.println(word.charAt(4));
    }
}
```

```output
a
Exception in thread "main" java.lang.StringIndexOutOfBoundsException: Index 4 out of bounds for length 4
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:55)
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:52)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:213)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:210)
	at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:98)
	at java.base/jdk.internal.util.Preconditions.outOfBoundsCheckIndex(Preconditions.java:106)
	at java.base/jdk.internal.util.Preconditions.checkIndex(Preconditions.java:302)
	at java.base/java.lang.String.checkIndex(String.java:4822)
	at java.base/java.lang.StringLatin1.charAt(StringLatin1.java:46)
	at java.base/java.lang.String.charAt(String.java:1544)
	at App.main(App.java:6)
[exit status 1]
```

Four characters, so the valid positions are 0, 1, 2 and 3. Position 4 is one past
the end.

The trace is ten frames of library code. The bottom frame is the only line you
wrote, and the first line of the message is the whole diagnosis.

`StringLatin1.charAt` appears because a string whose characters all fit in one
byte is stored compactly. A string containing an em dash would show
`StringUTF16.charAt` instead — same bug, different storage.

## charAt and substring disagree

```java App.java
public class App {
    public static void main(String[] args) {
        String word = "java";

        System.out.println("[" + word.substring(4) + "]");
        System.out.println("[" + word.substring(2, 4) + "]");
        System.out.println("[" + word.substring(2, 2) + "]");

        try {
            word.charAt(4);
        } catch (StringIndexOutOfBoundsException e) {
            System.out.println("charAt(4): " + e.getMessage());
        }
    }
}
```

```output
[]
[va]
[]
charAt(4): Index 4 out of bounds for length 4
```

`substring(4)` on a four-character string is legal and gives an empty string.
`charAt(4)` is not.

The reason is what the number means:

| Method | The index is | Valid values |
| --- | --- | --- |
| `charAt(i)` | a character position | `0` to `length - 1` |
| `substring(begin)` | a start boundary | `0` to `length` |
| `substring(begin, end)` | two boundaries | `0 <= begin <= end <= length` |

A boundary sits *between* characters, so there is one more of them than there are
characters. That is why `substring(2, 2)` is an empty string rather than an error.

## Cause 1 · the off-by-one loop

```java App.java
public class App {
    public static void main(String[] args) {
        String word = "java";

        for (int i = 0; i <= word.length(); i++) {
            System.out.println(i + ": " + word.charAt(i));
        }
    }
}
```

```output
0: j
1: a
2: v
3: a
Exception in thread "main" java.lang.StringIndexOutOfBoundsException: Index 4 out of bounds for length 4
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:55)
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:52)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:213)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:210)
	at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:98)
	at java.base/jdk.internal.util.Preconditions.outOfBoundsCheckIndex(Preconditions.java:106)
	at java.base/jdk.internal.util.Preconditions.checkIndex(Preconditions.java:302)
	at java.base/java.lang.String.checkIndex(String.java:4822)
	at java.base/java.lang.StringLatin1.charAt(StringLatin1.java:46)
	at java.base/java.lang.String.charAt(String.java:1544)
	at App.main(App.java:6)
[exit status 1]
```

Four correct passes and a fifth that should not have happened. `i < length()`.

Or avoid the index entirely:

```java App.java
public class App {
    public static void main(String[] args) {
        String word = "java";

        for (char c : word.toCharArray()) {
            System.out.print(c + " ");
        }
        System.out.println();

        word.chars().forEach(c -> System.out.print((char) c));
        System.out.println();
    }
}
```

```output
j a v a 
java
```

## Cause 2 · an empty string

```java App.java
public class App {
    static String initial(String name) {
        return String.valueOf(name.charAt(0));
    }

    public static void main(String[] args) {
        System.out.println(initial("ana"));

        try {
            System.out.println(initial(""));
        } catch (StringIndexOutOfBoundsException e) {
            System.out.println("empty: " + e.getMessage());
        }
    }
}
```

```output
a
empty: Index 0 out of bounds for length 0
```

`Index 0 out of bounds for length 0` means the string is empty. There is no
first character.

Text that came from a file, a form or a `split` is empty more often than you
expect — a trailing comma, a blank line, a field nobody filled in.

## Cause 3 · a range past the end

```java App.java
public class App {
    public static void main(String[] args) {
        String code = "GB-2026";

        System.out.println(code.substring(3, 7));

        try {
            System.out.println(code.substring(3, 99));
        } catch (StringIndexOutOfBoundsException e) {
            System.out.println(e.getMessage());
        }

        try {
            System.out.println(code.substring(5, 2));
        } catch (StringIndexOutOfBoundsException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

```output
2026
Range [3, 99) out of bounds for length 7
Range [5, 2) out of bounds for length 7
```

`Range [3, 99)` is the half-open notation: from 3, up to but not including 99.
The square bracket includes its end and the round one excludes it.

`Range [5, 2)` is the other failure — a start after the end. That usually means
two numbers were swapped, or a subtraction went negative. Note that the message
reports it the same way rather than saying anything about the order, so the clue
is that the first number is larger than the second.

## The safe forms

```java App.java
public class App {
    static String firstFour(String text) {
        return text.substring(0, Math.min(4, text.length()));
    }

    static String lastChar(String text) {
        return text.isEmpty() ? "" : String.valueOf(text.charAt(text.length() - 1));
    }

    public static void main(String[] args) {
        System.out.println(firstFour("GB-2026-0417"));
        System.out.println("[" + firstFour("GB") + "]");
        System.out.println(lastChar("java"));
        System.out.println("[" + lastChar("") + "]");
    }
}
```

```output
GB-2
[GB]
a
[]
```

`Math.min(n, text.length())` clamps a range to what exists, which is the shortest
fix for "take up to n characters".

For the last character, check `isEmpty()` first. Java has no negative indexing,
so `charAt(-1)` throws as well.

## Counting characters is not counting symbols

```java App.java
public class App {
    public static void main(String[] args) {
        String withAccent = "café";
        String emoji = "a😀b";

        System.out.println(withAccent + " has length " + withAccent.length());
        System.out.println(emoji + " has length " + emoji.length());
        System.out.println("code points: " + emoji.codePointCount(0, emoji.length()));
        System.out.println("charAt(1) is a half: " + Character.isHighSurrogate(emoji.charAt(1)));
    }
}
```

```output
café has length 5
a😀b has length 4
code points: 3
charAt(1) is a half: true
```

`length()` counts `char` values, not visible symbols.

The accented word shows as four letters and has length 5, because the accent is a
separate combining character. The emoji string shows three symbols and has length
4, because the emoji takes two `char` values.

So `charAt(1)` there is half of an emoji, not a character anyone would recognise.
Splitting a string at an arbitrary position can produce invalid text — use
`codePoints()` when the string may contain anything beyond plain Latin letters.

## How to fix it, in 20 seconds

1. Read the index and the length in the first line.
2. Index equal to length means a loop used `<=`.
3. Index 0 with length 0 means the string is empty.
4. `begin` greater than `end` means two numbers are the wrong way round.
5. Clamp with `Math.min(n, text.length())` when taking a fixed number.

:::keypoints
- `charAt` accepts 0 to `length - 1`; `substring` accepts `length` as a boundary.
- `substring(n, n)` is an empty string, not an error.
- Index 0 of length 0 means the string is empty — a common case in real data.
- `length()` counts `char` values, so an emoji occupies two positions.
:::
