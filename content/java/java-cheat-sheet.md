---
title: Java cheat sheet
description: The Java syntax you look up most often — types, strings, collections, loops, classes and files — on one page, with output you can check.
kind: reference
track: java
slug: java-cheat-sheet
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: One page of the Java you look up most often. Every block here was compiled and run against OpenJDK 21, so the output below each one is what it really prints rather than what it ought to.
faq:
  - question: Is this everything in Java?
    answer: No, deliberately. It is the subset you reach for weekly. Anything you use once a year is better looked up in the official documentation than half-remembered from a sheet.
  - question: Why does the sheet show output as well as code?
    answer: Because a sheet that shows only the call makes you guess the result. Seeing both means you can check your memory rather than trusting it.
  - question: Which Java version is this?
    answer: Java 21, the current long-term support release. Anything newer than Java 17 is marked where it appears, since many projects are still on 17.
  - question: Can I print this?
    answer: Yes — the page has a print stylesheet, so the code blocks keep their line breaks and nothing is cut off at the right margin.
---

Every block on this page was compiled and run against OpenJDK 21. The output is
what it printed.

## Types and variables

```java Types.java
public class Types {
    public static void main(String[] args) {
        int whole = 42;
        long big = 9_000_000_000L;
        double decimal = 19.99;
        boolean flag = true;
        char letter = 'A';
        String text = "ana";
        var inferred = "a String, decided by the compiler";

        final int CONSTANT = 100;

        System.out.println(whole + " " + big + " " + decimal);
        System.out.println(flag + " " + letter + " " + text);
        System.out.println(inferred);
        System.out.println(CONSTANT);
        System.out.println(Integer.MAX_VALUE + " " + Long.MAX_VALUE);
    }
}
```

```output
42 9000000000 19.99
true A ana
a String, decided by the compiler
100
2147483647 9223372036854775807
```

| Type | Holds | Default |
| --- | --- | --- |
| `int` | whole numbers to about 2.1 billion | `0` |
| `long` | whole numbers to about 9.2 quintillion | `0` |
| `double` | decimals, approximately | `0.0` |
| `boolean` | `true` or `false` | `false` |
| `char` | one 16-bit character | the null character |
| `String` | text, immutable | `null` |

## Converting

```java Converting.java
public class Converting {
    public static void main(String[] args) {
        System.out.println(Integer.parseInt("42") + 1);
        System.out.println(Double.parseDouble("19.99"));
        System.out.println(String.valueOf(42) + 1);
        System.out.println((int) 19.99);
        System.out.println(Math.round(19.99));
        System.out.println((int) 'A');
        System.out.println((char) 66);
        System.out.println(7 / 2 + " " + 7 % 2 + " " + 7 / 2.0);
    }
}
```

```output
43
19.99
421
19
20
65
B
3 1 3.5
```

`(int)` truncates; `Math.round` rounds. `7 / 2` is integer division — make one
side a decimal to avoid it.

## Strings

```java Strings.java
public class Strings {
    public static void main(String[] args) {
        String text = "  Order 1041 shipped  ";

        System.out.println("[" + text.strip() + "]");
        System.out.println(text.strip().length());
        System.out.println(text.contains("ship"));
        System.out.println(text.strip().startsWith("Order"));
        System.out.println(text.indexOf("1041"));
        System.out.println(text.strip().substring(0, 5));
        System.out.println(text.strip().replace("shipped", "sent"));
        System.out.println(String.join("-", "a", "b", "c"));
        System.out.println("ab".repeat(3));
        System.out.println("A,B,,C".split(",").length);
        System.out.println("A,B,,C".split(",", -1).length);
        System.out.println("ana".equals("ANA") + " " + "ana".equalsIgnoreCase("ANA"));
    }
}
```

```output
[Order 1041 shipped]
18
true
true
8
Order
Order 1041 sent
a-b-c
ababab
4
4
false true
```

`substring(a, b)` excludes `b`. `split` takes a regular expression, and drops
trailing empty strings unless you pass `-1`.

Always compare text with `equals`, never `==`.

## Formatting and text blocks

```java Formatting.java
public class Formatting {
    public static void main(String[] args) {
        System.out.printf("%s is %d years old%n", "ana", 30);
        System.out.printf("%-8s|%8s|%n", "left", "right");
        System.out.printf("%.2f %,d%n", 19.996, 1234567);

        String block = """
                line one
                line two
                """;
        System.out.print(block);

        System.out.println("tab\there, newline next\nand a quote: \"quoted\"");
    }
}
```

```output
ana is 30 years old
left    |   right|
20.00 1,234,567
line one
line two
tab	here, newline next
and a quote: "quoted"
```

`%n` is the platform's line separator and is the right choice in formatted
output. `%-8s` left-aligns in eight characters, `%8s` right-aligns.

## Control flow

```java Flow.java
public class Flow {
    public static void main(String[] args) {
        int score = 72;

        if (score >= 90) {
            System.out.println("distinction");
        } else if (score >= 50) {
            System.out.println("pass");
        } else {
            System.out.println("fail");
        }

        System.out.println(score >= 50 ? "passed" : "failed");

        String size = switch (score / 25) {
            case 0, 1 -> "low";
            case 2 -> "middle";
            default -> "high";
        };
        System.out.println(size);

        for (int i = 0; i < 3; i++) {
            System.out.print(i);
        }
        System.out.println();

        int n = 3;
        while (n > 0) {
            System.out.print(n--);
        }
        System.out.println();

        for (String name : new String[]{"ana", "bo"}) {
            System.out.print(name + " ");
        }
        System.out.println();
    }
}
```

```output
pass
passed
middle
012
321
ana bo 
```

A condition must be `boolean` — there is no "zero is false". Prefer the arrow
form of `switch`, which cannot fall through.

## Collections

```java Collections.java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

public class Collections {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo"));
        names.add("cy");
        names.remove("ana");
        System.out.println(names + " " + names.size() + " " + names.contains("bo"));

        Map<String, Integer> stock = new LinkedHashMap<>();
        stock.put("apples", 3);
        stock.merge("apples", 2, Integer::sum);
        System.out.println(stock + " " + stock.getOrDefault("plums", 0));

        Set<Integer> unique = new HashSet<>(List.of(1, 2, 2, 3));
        System.out.println(unique.size() + " distinct");

        System.out.println(new TreeMap<>(Map.of("b", 2, "a", 1)));

        List<String> fixed = List.of("x", "y");
        System.out.println(fixed + " cannot be changed");
    }
}
```

```output
[bo, cy] 2 true
{apples=5} 0
3 distinct
{a=1, b=2}
[x, y] cannot be changed
```

| Need | Use |
| --- | --- |
| A sequence | `ArrayList` |
| Keys and values | `HashMap` |
| No duplicates | `HashSet` |
| Insertion order | `LinkedHashMap` / `LinkedHashSet` |
| Sorted keys | `TreeMap` / `TreeSet` |
| A queue or stack | `ArrayDeque` |
| Fixed contents | `List.of`, `Map.of`, `Set.of` |

`HashMap` and `HashSet` promise no iteration order. `Map.of` and `Set.of` change
theirs between runs on purpose.

## Looping over collections

```java Looping.java
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Looping {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo");

        for (String name : names) {
            System.out.print(name + " ");
        }
        System.out.println();

        names.forEach(name -> System.out.print(name.toUpperCase() + " "));
        System.out.println();

        Map<String, Integer> stock = new TreeMap<>(Map.of("apples", 3, "pears", 7));
        for (Map.Entry<String, Integer> entry : stock.entrySet()) {
            System.out.print(entry.getKey() + "=" + entry.getValue() + " ");
        }
        System.out.println();

        System.out.println(names.stream().filter(n -> n.length() > 2).count());
        System.out.println(names.stream().map(String::toUpperCase).toList());
    }
}
```

```output
ana bo 
ANA BO 
apples=3 pears=7 
1
[ANA, BO]
```

Never remove from a collection while looping over it — use `removeIf`.

## Methods

```java Methods.java
public class Methods {
    static int twice(int value) {
        return value * 2;
    }

    static int sum(int... values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return total;
    }

    static String greet(String name) {
        return greet(name, "Hello");
    }

    static String greet(String name, String greeting) {
        return greeting + ", " + name;
    }

    public static void main(String[] args) {
        System.out.println(twice(21));
        System.out.println(sum(1, 2, 3) + " " + sum());
        System.out.println(greet("ana"));
        System.out.println(greet("bo", "Hi"));
    }
}
```

```output
42
6 0
Hello, ana
Hi, bo
```

Java has no default arguments. Overload instead, and have the short version call
the full one.

## Classes and records

```java Classes.java
public class Classes {
    record Point(int x, int y) {
        double distanceFromOrigin() {
            return Math.sqrt(x * x + y * y);
        }
    }

    static class Counter {
        private int count;

        void increment() {
            count++;
        }

        int count() {
            return count;
        }
    }

    public static void main(String[] args) {
        Point point = new Point(3, 4);
        System.out.println(point);
        System.out.println(point.x() + " " + point.distanceFromOrigin());
        System.out.println(point.equals(new Point(3, 4)));

        Counter counter = new Counter();
        counter.increment();
        counter.increment();
        System.out.println(counter.count());
    }
}
```

```output
Point[x=3, y=4]
3 5.0
true
2
```

A `record` generates the constructor, the accessors, `equals`, `hashCode` and
`toString`. Use one whenever the type is data.

## Exceptions

```java Exceptions.java
public class Exceptions {
    static int parse(String input) {
        try {
            return Integer.parseInt(input);
        } catch (NumberFormatException e) {
            return -1;
        } finally {
            System.out.println("finally always runs");
        }
    }

    public static void main(String[] args) {
        System.out.println(parse("42"));
        System.out.println(parse("x"));

        try {
            throw new IllegalArgumentException("said so");
        } catch (IllegalArgumentException e) {
            System.out.println("caught: " + e.getMessage());
        }
    }
}
```

```output
finally always runs
42
finally always runs
-1
caught: said so
```

Catch the specific type, never `Exception` on its own. Never `return` from a
`finally` block.

## Files

```java FileOps.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;

public class FileOps {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("notes.txt");

        Files.writeString(file, "first\n");
        Files.writeString(file, "second\n", StandardOpenOption.APPEND);

        System.out.print(Files.readString(file));

        List<String> lines = Files.readAllLines(file);
        System.out.println(lines.size() + " lines");
        System.out.println(Files.exists(file));
        System.out.println(Path.of("data", "orders.csv"));
    }
}
```

```output
first
second
2 lines
true
data\orders.csv
```

Writing replaces the file unless you pass `APPEND`. The path separator above is
Windows'; the same code prints forward slashes elsewhere, which is why
`Path.of("a", "b")` is the right way to join.

## Useful statics

```java Useful.java
import java.util.Arrays;
import java.util.List;
import java.util.Objects;

public class Useful {
    public static void main(String[] args) {
        System.out.println(Math.max(2, 3) + " " + Math.abs(-7) + " " + Math.pow(2, 10));
        System.out.println(Math.sqrt(16) + " " + Math.floor(1.9) + " " + Math.ceil(1.1));

        int[] numbers = {5, 3, 9};
        Arrays.sort(numbers);
        System.out.println(Arrays.toString(numbers));
        System.out.println(Arrays.stream(numbers).sum());

        System.out.println(Objects.equals(null, null));
        System.out.println(Objects.requireNonNullElse(null, "fallback"));
        System.out.println(String.valueOf((Object) null));

        List<Integer> values = List.of(4, 8, 15);
        System.out.println(values.stream().mapToInt(Integer::intValue).max().getAsInt());
    }
}
```

```output
3 7 1024.0
4.0 1.0 2.0
[3, 5, 9]
17
true
fallback
null
15
```

`Objects.equals` handles nulls on both sides. `Math.pow` returns a `double`, so
`Math.pow(2, 10)` is `1024.0`.

## The commands

```bash
javac -d out src/com/example/Main.java   # compile to out/
java -cp out com.example.Main            # run, by class NAME
java Main.java                           # compile and run, one file
javac -proc:none -Xlint:all Main.java    # all warnings
java --version                           # which JDK is this
jshell                                   # an interactive prompt
```

`java` takes a class name, not a file path. `-cp` replaces the default of the
current directory rather than adding to it.

:::keypoints
- Compare text with `equals`, never `==`.
- `substring(a, b)` and every other range exclude the end index.
- `HashMap` and `HashSet` promise no order; `Map.of` and `Set.of` change theirs
  between runs.
- Use whole pence or `BigDecimal` for money, never a `double`.
- Use a `record` whenever the type is data.
:::
