---
title: Java return values
description: What return actually does to a method, how to hand back more than one value, and why returning null is a decision you make for every caller after you.
kind: lesson
track: java
block: D · Functions
order: 25
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: return ends the method immediately and hands one value back to the caller. A method returns at most one thing, so several results are returned as a record, and the compiler proves that every path either returns or throws before the file will build.
faq:
  - question: Can a method return two values?
    answer: Not directly, and the modern answer is a record — one small type naming both halves. An array or a Map works and loses the names, and an output parameter is not possible in Java because parameters are copies.
  - question: Why does the compiler say "missing return statement"?
    answer: Because some path through the method reaches the end without returning. It is a proof about every branch, not just the ones you tested, which is why an if with no else is often the cause.
  - question: Should I return null when there is nothing to return?
    answer: Prefer Optional for a value that may legitimately be absent, an empty collection for a missing list, and an exception for a genuine error. A null forces every caller to remember a check the compiler cannot enforce.
  - question: Does return stop a loop?
    answer: It stops the whole method, loops and all, which is why returning from inside a nested search is simpler than a labelled break. Use break when the method has more work to do afterwards.
  - question: Can I write code after a return?
    answer: Not in the same block — the compiler rejects it as an unreachable statement. That check only applies to code that provably cannot run, so a return inside an if leaves the rest of the method perfectly reachable.
---

`return` does two things at once: it ends the method immediately, and it hands
one value back.

```java Pricing.java
public class Pricing {
    static double withTax(double amount) {
        double tax = amount * 0.2;
        return amount + tax;
    }

    public static void main(String[] args) {
        double total = withTax(50);
        System.out.println(total);
        System.out.println(withTax(10) + withTax(10));
    }
}
```

```output
60.0
24.0
```

The returned value is an ordinary value: assign it, print it, add two of them
together, or pass it straight into another call. A method's result is an
expression, which is what makes small methods composable.

| | |
| --- | --- |
| Every path must return | The compiler refuses `missing return statement` |
| `return` | Leaves the **method** immediately |
| Several results | A `record`, not an array or a map |
| "Nothing found" | `Optional`, or an empty collection — not `null` |
| A mutable field | Return a copy or an immutable view |

## Every path has to return

```java Grades.java
public class Grades {
    static String grade(int score) {
        if (score >= 50) {
            return "pass";
        }
    }

    public static void main(String[] args) {
        System.out.println(grade(70));
    }
}
```

```output
Grades.java:6: error: missing return statement
    }
    ^
1 error
```

The method returns `String` and the path where `score` is below 50 falls off the
end. It makes no difference that `main` only ever calls it with 70 — the compiler
proves this about **every** path, not the ones you happen to exercise, which is
why this is caught at build time and a missing test would not have caught it at
all.

Two shapes fix it. An `else`, or — usually better — returning at the bottom:

```java Grades.java
public class Grades {
    static String grade(int score) {
        if (score >= 90) {
            return "distinction";
        }
        if (score >= 50) {
            return "pass";
        }
        return "fail";
    }

    public static void main(String[] args) {
        System.out.println(grade(95) + " " + grade(70) + " " + grade(20));
    }
}
```

```output
distinction pass fail
```

Early returns like these are worth preferring over a nested `if/else` tree: each
one handles a case and leaves, so the reader never has to hold more than one
branch in mind, and the final `return` is the "everything else" case stated once.

## Returning stops everything

```java Searching.java
public class Searching {
    static String find(String[][] grid, String target) {
        for (int row = 0; row < grid.length; row++) {
            for (int col = 0; col < grid[row].length; col++) {
                if (grid[row][col].equals(target)) {
                    return "found at " + row + "," + col;
                }
            }
        }
        return "not found";
    }

    public static void main(String[] args) {
        String[][] grid = {{"a", "b"}, {"c", "d"}};
        System.out.println(find(grid, "d"));
        System.out.println(find(grid, "z"));
    }
}
```

```output
found at 1,1
not found
```

`return` leaves both loops and the method together. That is why a nested search
written as its own method needs neither a label nor a flag, as lesson 12 noted —
the method boundary does the job.

## More than one result

A method returns one value. When you have two, name them:

```java Stats.java
public class Stats {
    record Summary(int count, int total) {
        double average() {
            return count == 0 ? 0 : (double) total / count;
        }
    }

    static Summary summarise(int[] values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return new Summary(values.length, total);
    }

    public static void main(String[] args) {
        Summary summary = summarise(new int[]{4, 8, 10});

        System.out.println(summary);
        System.out.println(summary.count() + " values, average " + summary.average());
    }
}
```

```output
Summary[count=3, total=22]
3 values, average 7.333333333333333
```

A `record` is a one-line class: the components are final, the constructor,
`equals`, `hashCode` and `toString` are generated, and it can carry methods of its
own like `average()`. Printing it gives `Summary[count=3, total=22]` rather than
an identity, which is why records are safe to print on a page whose output is
compared byte for byte.

The alternatives are worse. An `int[]{count, total}` compiles and tells the
caller nothing about which element is which. A `Map<String, Integer>` is worse
still — now the field names are strings nobody checks.

## Why it works

Returning is the other half of the frame from lesson 23. When a method is
called, a frame is pushed; `return` pops it, leaving the value where the caller
expects it. Everything local to the method is discarded with the frame, which is
why returning a local variable is safe — the value is copied out before the frame
goes.

For an object, what is copied out is the reference, with the same consequence as
everywhere else: a method that returns a field hands the caller a way to reach
that object.

```java Exposure.java
import java.util.ArrayList;
import java.util.List;

public class Exposure {
    static class Basket {
        private final List<String> items = new ArrayList<>(List.of("apples"));

        List<String> items() {
            return items;
        }

        List<String> safeItems() {
            return List.copyOf(items);
        }
    }

    public static void main(String[] args) {
        Basket basket = new Basket();

        basket.items().add("sneaked in");
        System.out.println(basket.items());

        try {
            basket.safeItems().add("rejected");
        } catch (UnsupportedOperationException e) {
            System.out.println("safeItems cannot be modified");
        }
    }
}
```

```output
[apples, sneaked in]
safeItems cannot be modified
```

`private final` protected the field from being replaced and did nothing to stop
it being modified — the getter handed out the only reference it had. Returning
`List.copyOf(items)` is the version that keeps the object's state its own, and is
the habit lesson 39 formalises.

## Returning nothing in particular

When there may genuinely be no result, `null` is one answer and not the best one:

```java Lookup.java
import java.util.List;
import java.util.Optional;

public class Lookup {
    static Optional<String> firstLongerThan(List<String> names, int length) {
        for (String name : names) {
            if (name.length() > length) {
                return Optional.of(name);
            }
        }
        return Optional.empty();
    }

    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "charlie");

        System.out.println(firstLongerThan(names, 3).orElse("none"));
        System.out.println(firstLongerThan(names, 10).orElse("none"));
        System.out.println(firstLongerThan(names, 3).isPresent());
    }
}
```

```output
charlie
none
true
```

`Optional` puts the absence in the **type**, so the caller cannot forget it: there
is no way to use the value without first saying what should happen when it is
missing. A `null` return relies on every caller, for ever, remembering a check
the compiler never mentions.

Three rules of thumb worth following: return `Optional` for a value that may
legitimately be absent, return an **empty collection** rather than `null` for a
missing list, and throw for a genuine error rather than returning a sentinel.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| A path with no return | `missing return statement` — usually an `if` with no `else` | Close every path |
| Computing into a local and not returning it | The local dies with the frame | `return` it |
| Code after a `return` in the same block | `unreachable statement` | Delete it |
| Returning a mutable field | The caller can change your object's state | Return a copy or an unmodifiable view |
| Returning `null` for "nothing found" | It travels and fails elsewhere | `Optional`, or an empty collection |
| An array or map to carry several values | Nothing is named | A `record` |
| `return` in a loop when work remains | Ends the whole method | That is what `break` is for |

## Practice

```java Practice.java
public class Practice {
    static int size(String text) {
        if (text == null) {
            return 0;
        } else {
            return text.length();
        }
    }

    public static void main(String[] args) {
        System.out.println(size("hello") + " " + size(null));
    }
}
```

<details><summary>Does this compile, and what does it print?</summary>

```output
5 0
```

It compiles, because both branches return and there is no path to the end of the
method. The `else` is doing real work for the compiler here — without it, the
code after the `if` would be the missing-return path.

Written the other way round, as a guard clause, the `else` becomes unnecessary:
`if (text == null) return 0;` followed by `return text.length();`. Both are
correct; the second reads better once there are three such guards.

</details>

```java Practice.java
public class Practice {
    static boolean isEmpty(String text) {
        return text.length() == 0;
        System.out.println("checked " + text);
    }

    public static void main(String[] args) {
        System.out.println(isEmpty(""));
    }
}
```

<details><summary>The println is after the return. What happens?</summary>

```output
Practice.java:4: error: unreachable statement
        System.out.println("checked " + text);
        ^
1 error
```

A compile error, not a warning and not dead code that simply never runs. Java
rejects statements it can prove are unreachable.

This is a narrow check rather than a general one: it applies only where
unreachability is certain. A `return` inside an `if` leaves everything after the
`if` perfectly reachable, and `while (true) { ... }` with no `break` makes the
line after it unreachable in exactly the same way. The usual cause is a `return`
added to the top of a method during debugging and then forgotten — which the
compiler now refuses to let you forget.

</details>

:::keypoints
- The compiler requires a return on every path — an `if` with no `else` is the usual gap.
- `return` ends the method, not just the loop.
- A `record` is how you return several named values.
- Never return `null` for "nothing found"; return `Optional` or an empty collection.
- Returning a mutable field hands out your object's internals.
:::
