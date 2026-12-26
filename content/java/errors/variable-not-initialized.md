---
title: "Java error: variable might not have been initialized"
description: Why a local variable has no default when a field does, what the compiler means by "might", and the three shapes that leave one path unassigned.
kind: error
track: java
slug: variable-not-initialized
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You read a local variable that some path through the code never assigned. Locals have no default value, unlike fields, because reading one before assigning it is always a mistake rather than sometimes intended.
related:
  - missing-return-statement
  - cannot-find-symbol
faq:
  - question: Why do fields get a default and locals not?
    answer: Because a field may legitimately be filled in later by a constructor or setter, while a local read before assignment is always a bug. So the compiler can afford to be strict about locals.
  - question: What does "might" mean here?
    answer: That at least one path reaches the read without an assignment. The compiler reasons about branches, not about which values your program will actually see.
  - question: Why does my if/else version compile?
    answer: Because every path assigns it. An if with no else leaves one path unassigned, which is exactly the case the compiler rejects.
  - question: Should I just write int x = 0 to silence it?
    answer: Only when zero is a meaningful starting value. A placeholder hides the real question, which is what the value should be when no branch set one.
  - question: Does final change anything?
    answer: A final local may be assigned once, later than its declaration — the compiler checks that every path assigns it exactly once. It is a stricter version of the same analysis.
---

```java App.java
public class App {
    public static void main(String[] args) {
        int total;

        System.out.println(total);
    }
}
```

```output
App.java:5: error: variable total might not have been initialized
        System.out.println(total);
                           ^
1 error
```

A **local** variable has no default. Declaring it reserves the name and nothing
else, so reading it before any assignment is rejected.

A field is different:

```java App.java
public class App {
    static int fieldTotal;
    static String fieldName;

    public static void main(String[] args) {
        System.out.println(fieldTotal);
        System.out.println(fieldName);
    }
}
```

```output
0
null
```

Both compiled and both printed a default.

The inconsistency is deliberate. A field may legitimately be filled in later by a
constructor or a setter. A local read before assignment is always a mistake, so
the compiler can afford to refuse it.

## Cause 1 · an if with no else

```java App.java
public class App {
    public static void main(String[] args) {
        int score = 70;
        String grade;

        if (score >= 50) {
            grade = "pass";
        }

        System.out.println(grade);
    }
}
```

```output
App.java:10: error: variable grade might not have been initialized
        System.out.println(grade);
                           ^
1 error
```

The word **might** is doing the work. The compiler reasons about paths, not
values: there is a path where `score` is below 50 and `grade` is never assigned.

That the only call uses 70 makes no difference.

Two fixes, and the choice says something different in each case:

```java App.java
public class App {
    public static void main(String[] args) {
        int score = 20;

        String withElse;
        if (score >= 50) {
            withElse = "pass";
        } else {
            withElse = "fail";
        }

        String withDefault = "fail";
        if (score >= 50) {
            withDefault = "pass";
        }

        System.out.println(withElse + " " + withDefault);
    }
}
```

```output
fail fail
```

The `else` version says the two cases are equally important. The default version
says "fail unless something says otherwise".

Prefer whichever is true, rather than adding `= null` to make the error go away.

## Cause 2 · assigned only inside a loop

```java App.java
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo");
        String longest;

        for (String name : names) {
            if (name.length() > 2) {
                longest = name;
            }
        }

        System.out.println(longest);
    }
}
```

```output
App.java:14: error: variable longest might not have been initialized
        System.out.println(longest);
                           ^
1 error
```

A loop may run zero times, and the `if` inside it may never match, so the
compiler cannot assume the assignment happened.

An empty-list starting value is what this code was missing anyway:

```java App.java
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "charlie");
        String longest = "";

        for (String name : names) {
            if (name.length() > longest.length()) {
                longest = name;
            }
        }

        System.out.println(longest.isEmpty() ? "no names" : longest);
    }
}
```

```output
charlie
```

## Cause 3 · assigned in a try only

```java App.java
public class App {
    public static void main(String[] args) {
        int value;

        try {
            value = Integer.parseInt("12");
        } catch (NumberFormatException e) {
            System.out.println("could not parse");
        }

        System.out.println(value);
    }
}
```

```output
App.java:11: error: variable value might not have been initialized
        System.out.println(value);
                           ^
1 error
```

The `catch` block did not assign it, so the path through the failure leaves it
unset. This is the most useful version of this error, because it points at a case
you had genuinely not decided.

Three honest answers:

```java App.java
public class App {
    static int withDefault(String input) {
        int value;
        try {
            value = Integer.parseInt(input);
        } catch (NumberFormatException e) {
            value = 0;
        }
        return value;
    }

    static int byReturning(String input) {
        try {
            return Integer.parseInt(input);
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    static int byRethrowing(String input) {
        try {
            return Integer.parseInt(input);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("not a number: " + input, e);
        }
    }

    public static void main(String[] args) {
        System.out.println(withDefault("x"));
        System.out.println(byReturning("x"));

        try {
            byRethrowing("x");
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

```output
0
-1
not a number: x
```

Assign in the catch, return from both branches, or throw. All three satisfy the
compiler because no path reaches the read unassigned.

## What counts as assigned

```java App.java
public class App {
    public static void main(String[] args) {
        final int once;
        once = 42;
        System.out.println(once);

        int fromSwitch;
        int day = 2;
        switch (day) {
            case 1 -> fromSwitch = 10;
            case 2 -> fromSwitch = 20;
            default -> fromSwitch = 0;
        }
        System.out.println(fromSwitch);

        int fromExpression = switch (day) {
            case 1 -> 10;
            case 2 -> 20;
            default -> 0;
        };
        System.out.println(fromExpression);
    }
}
```

```output
42
20
20
```

A `final` local may be assigned once, later than its declaration — the compiler
checks that every path assigns it exactly once, which is the same analysis made
stricter.

A switch **statement** satisfies it only if every branch assigns, `default`
included. A switch **expression** cannot have this problem at all, because it must
produce a value.

## How to fix it, in 20 seconds

1. Find the path with no assignment. Usually an `if` with no `else`, a loop, or a
   `catch`.
2. Decide what the value should be when nothing set it — that is the real
   question.
3. Assign that as the starting value, or assign in every branch.
4. Do not write `= null` or `= 0` unless that value means something.

:::keypoints
- Locals have no default; fields do, because a field may be filled in later.
- "Might" means at least one path, not the paths you tested.
- A loop can run zero times, so an assignment inside it does not count.
- A `catch` that does not assign is the most useful version of this error.
:::
