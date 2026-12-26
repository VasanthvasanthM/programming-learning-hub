---
title: "Java: String vs StringBuilder"
description: Why joining text in a loop gets slower as it grows, what StringBuilder does differently, and the case where the compiler has already fixed it for you.
kind: concept
track: java
slug: string-vs-stringbuilder
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A String cannot change, so joining one in a loop builds a new object every pass and copies everything so far into it. StringBuilder keeps one growing buffer and produces a String once at the end.
related:
  - why-strings-are-immutable
  - equals-vs-double-equals
faq:
  - question: Is + always slow?
    answer: No. The compiler turns a single expression such as "a" + b + "c" into one efficient operation. Only joining inside a loop is the problem.
  - question: How much slower is it?
    answer: Joining n pieces with + copies roughly n squared characters. At four pieces it is irrelevant; at forty thousand lines it is the difference between instant and a visible pause.
  - question: What about StringBuffer?
    answer: The same class with every method synchronised, for use across threads. It is slower and almost never what you want — use StringBuilder.
  - question: Should I use String.join or a stream?
    answer: Yes, when you are joining a collection with a separator. They are clearer than a manual loop and do the buffering for you.
  - question: Does StringBuilder change the String?
    answer: No. Nothing changes a String. The builder holds its own buffer and toString copies it into a new String at the end.
---

A `String` cannot change. Every operation that looks like an edit builds a new
one.

```java Joining.java
public class Joining {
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

Identical results, very different work.

The first loop created four intermediate strings and copied every character it
had so far into each one. The second appended into a single buffer and made one
`String` at the end.

## Why it gets slower as it grows

Each `+` in the first loop copies the whole result so far.

```java Copies.java
public class Copies {
    static long charactersCopied(int pieces) {
        long copied = 0;
        int lengthSoFar = 0;
        for (int i = 0; i < pieces; i++) {
            copied += lengthSoFar + 1;
            lengthSoFar += 1;
        }
        return copied;
    }

    public static void main(String[] args) {
        for (int pieces : new int[]{10, 100, 1000, 10000}) {
            System.out.println(pieces + " pieces copies about " + charactersCopied(pieces) + " characters");
        }
    }
}
```

```output
10 pieces copies about 55 characters
100 pieces copies about 5050 characters
1000 pieces copies about 500500 characters
10000 pieces copies about 50005000 characters
```

Ten times the pieces, a hundred times the copying. That is the shape of the
problem — the work grows with the **square** of the number of pieces.

A `StringBuilder` copies each character once into the buffer, plus occasional
reallocation as the buffer grows. Ten times the pieces is ten times the work.

## The case the compiler already fixed

```java Single.java
public class Single {
    public static void main(String[] args) {
        String name = "ana";
        int age = 30;

        String sentence = "Name: " + name + ", age: " + age + ".";
        System.out.println(sentence);

        String constant = "a" + "b" + "c";
        System.out.println(constant == "abc");
    }
}
```

```output
Name: ana, age: 30.
true
```

One expression with four joins, and no builder in sight. The compiler handles
this itself, so writing a `StringBuilder` for a single line of concatenation
makes the code longer and no faster.

The second pair is more extreme: `"a" + "b" + "c"` is computed at **compile
time** and becomes the literal `"abc"`, which is why `==` against the literal is
true.

So the rule is narrower than "avoid `+`":

| Shape | Use |
| --- | --- |
| One expression, a few values | `+` |
| Values that are all literals | `+`, folded at compile time |
| A loop appending to a result | `StringBuilder` |
| A collection and a separator | `String.join` or a stream |

## The clearer alternatives

```java Alternatives.java
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

public class Alternatives {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "cy");

        System.out.println(String.join(", ", names));

        System.out.println(names.stream()
                .map(String::toUpperCase)
                .collect(Collectors.joining(" | ", "[", "]")));

        System.out.println(IntStream.rangeClosed(1, 4)
                .mapToObj(Integer::toString)
                .collect(Collectors.joining(",")));

        System.out.println("-".repeat(20));
    }
}
```

```output
ana, bo, cy
[ANA | BO | CY]
1,2,3,4
--------------------
```

`String.join` is the shortest answer when you have a collection and a separator.

`Collectors.joining` takes a separator, a prefix and a suffix, which is what a
manual loop with a "first time" flag is usually doing badly.

`repeat` replaces the loop that appends the same character n times.

## What a builder can also do

```java Builder.java
public class Builder {
    public static void main(String[] args) {
        StringBuilder builder = new StringBuilder("hello world");

        builder.append("!");
        builder.insert(0, ">> ");
        builder.replace(3, 8, "HELLO");
        builder.deleteCharAt(builder.length() - 1);

        System.out.println(builder);
        System.out.println(builder.length());
        System.out.println(builder.reverse());

        System.out.println(new StringBuilder("racecar").reverse().toString().equals("racecar"));
    }
}
```

```output
>> HELLO world
14
dlrow OLLEH >>
true
```

`insert`, `replace`, `deleteCharAt` and `reverse` all change the builder in
place and return it, which is why they chain.

`reverse()` is the one most people arrive looking for: `String` has no such
method, because a `String` cannot be reversed in place.

Note that `reverse` **changed** the builder — the third line printed the reversed
text, and the builder now holds it. That is the difference from every `String`
method, which leaves the original alone.

## StringBuffer

```java Buffer.java
public class Buffer {
    public static void main(String[] args) {
        StringBuffer buffer = new StringBuffer();
        buffer.append("the same methods");

        StringBuilder builder = new StringBuilder();
        builder.append("without the locking");

        System.out.println(buffer);
        System.out.println(builder);
        System.out.println(StringBuffer.class.getSuperclass().getSimpleName());
        System.out.println(StringBuilder.class.getSuperclass().getSimpleName());
    }
}
```

```output
the same methods
without the locking
AbstractStringBuilder
AbstractStringBuilder
```

Both extend the same base class and have the same methods. `StringBuffer`
synchronises every one of them, which costs time and is almost never needed —
a builder is nearly always local to one method and one thread.

Use `StringBuilder`. `StringBuffer` exists because it is older.

:::keypoints
- A `String` cannot change, so `+` in a loop copies everything so far each pass.
- The work grows with the square of the number of pieces.
- One expression of concatenation is fine — the compiler handles it.
- Use `String.join` or `Collectors.joining` for a collection and a separator.
- Prefer `StringBuilder` to `StringBuffer`, which only adds locking.
:::
