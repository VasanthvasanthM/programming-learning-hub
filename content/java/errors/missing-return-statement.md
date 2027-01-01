---
title: "Java error: missing return statement"
description: Why the compiler points at the closing brace, what it means by a path, and the four shapes that leave one path without a return.
kind: error
track: java
slug: missing-return-statement
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: Some path through the method reaches the end without returning a value. The compiler proves this about every branch, not just the ones you tested, which is why an if with no else is the usual cause.
related:
  - cannot-find-symbol
  - incompatible-types
  - stackoverflowerror
  - variable-not-initialized
faq:
  - question: Why does the caret point at the closing brace?
    answer: Because the fault is the absence of something. The brace is where a path falls out of the method without returning, so that is the position reported.
  - question: My if covers every case — why is it still an error?
    answer: Because the compiler reasons about the shape of the code, not the values. It cannot know that your conditions are exhaustive unless an else or a final return says so.
  - question: Does a throw count as returning?
    answer: Yes. A path that always throws never reaches the end, so it satisfies the check.
  - question: Why does while (true) with no return compile?
    answer: Because the compiler knows the loop cannot finish, so the end of the method is unreachable. The same loop with a non-constant condition does not.
---

```java App.java
public class App {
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
App.java:6: error: missing return statement
    }
    ^
1 error
```

The method promises a `String` and the path where `score` is below 50 falls off
the end.

The caret is on the **closing brace**, because the fault is the absence of
something: that brace is where a path leaves the method with nothing to return.

It makes no difference that `main` only ever calls it with 70. The compiler
proves this about every path, not the ones you happen to exercise.

## Cause 1 · an if with no else

The case above. Two shapes fix it.

```java App.java
public class App {
    static String withElse(int score) {
        if (score >= 50) {
            return "pass";
        } else {
            return "fail";
        }
    }

    static String withFinalReturn(int score) {
        if (score >= 90) {
            return "distinction";
        }
        if (score >= 50) {
            return "pass";
        }
        return "fail";
    }

    public static void main(String[] args) {
        System.out.println(withElse(70) + " " + withElse(20));
        System.out.println(withFinalReturn(95) + " " + withFinalReturn(70) + " " + withFinalReturn(20));
    }
}
```

```output
pass fail
distinction pass fail
```

The second is usually better once there are three cases: each branch handles one
and leaves, and the final `return` is the "everything else" case stated once.

## Cause 2 · a return inside a loop only

```java App.java
import java.util.List;

public class App {
    static String findLong(List<String> names) {
        for (String name : names) {
            if (name.length() > 3) {
                return name;
            }
        }
    }

    public static void main(String[] args) {
        System.out.println(findLong(List.of("ana", "charlie")));
    }
}
```

```output
App.java:10: error: missing return statement
    }
    ^
1 error
```

A loop may run zero times, so the compiler cannot assume the `return` inside it
is ever reached. Add the not-found case after the loop:

```java App.java
import java.util.List;

public class App {
    static String findLong(List<String> names) {
        for (String name : names) {
            if (name.length() > 3) {
                return name;
            }
        }
        return "none";
    }

    public static void main(String[] args) {
        System.out.println(findLong(List.of("ana", "charlie")));
        System.out.println(findLong(List.of("ana", "bo")));
    }
}
```

```output
charlie
none
```

## Cause 3 · a switch with no default

```java App.java
public class App {
    enum Size { SMALL, LARGE }

    static int millilitres(Size size) {
        switch (size) {
            case SMALL:
                return 250;
            case LARGE:
                return 600;
        }
    }

    public static void main(String[] args) {
        System.out.println(millilitres(Size.SMALL));
    }
}
```

```output
App.java:11: error: missing return statement
    }
    ^
1 error
```

The two cases cover every constant the enum has, and the compiler still refuses —
because a `switch` **statement** with no `default` can fall through to the end.

A switch **expression** solves it properly:

```java App.java
public class App {
    enum Size { SMALL, LARGE }

    static int millilitres(Size size) {
        return switch (size) {
            case SMALL -> 250;
            case LARGE -> 600;
        };
    }

    public static void main(String[] args) {
        System.out.println(millilitres(Size.SMALL));
        System.out.println(millilitres(Size.LARGE));
    }
}
```

```output
250
600
```

No `default`, no error — and if someone adds a constant to the enum next year,
that switch becomes a compile error naming the file and line. A `default`
returning 0 would have compiled and silently given the wrong answer.

## Cause 4 · computing without returning

```java App.java
public class App {
    static int add(int a, int b) {
        int sum = a + b;
    }

    public static void main(String[] args) {
        System.out.println(add(2, 3));
    }
}
```

```output
App.java:4: error: missing return statement
    }
    ^
1 error
```

The value was computed into a local and the local disappears with the method.
Computing is not returning.

## What satisfies the compiler

```java App.java
public class App {
    static String byThrowing(int score) {
        if (score >= 0) {
            return "ok";
        }
        throw new IllegalArgumentException("negative score: " + score);
    }

    static String byInfiniteLoop() {
        while (true) {
            return "the end of this method is unreachable";
        }
    }

    public static void main(String[] args) {
        System.out.println(byThrowing(10));
        System.out.println(byInfiniteLoop());

        try {
            byThrowing(-1);
        } catch (IllegalArgumentException e) {
            System.out.println("threw: " + e.getMessage());
        }
    }
}
```

```output
ok
the end of this method is unreachable
threw: negative score: -1
```

A `throw` counts: that path never reaches the end.

`while (true)` counts too, because the compiler knows a constant-true condition
cannot finish — so the line after the loop is unreachable and there is nothing to
return from. Change the condition to a variable and the same method stops
compiling.

## How to fix it, in 20 seconds

1. Find the branch with no `return`. Usually an `if` with no `else`.
2. A loop? Add the not-found case after it.
3. A `switch` statement? Convert it to a switch expression.
4. Computed into a variable? Return the variable.

:::keypoints
- The caret is on the closing brace, because the fault is a missing path.
- The compiler proves this about every branch, not the ones you tested.
- A loop may run zero times, so a `return` inside it does not count.
- A `throw` counts as leaving; so does `while (true)`.
:::
