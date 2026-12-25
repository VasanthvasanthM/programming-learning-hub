---
title: Java if, else if and else
description: How Java picks a branch, why the condition must be true or false, and the two small mistakes that make an if run when you did not expect it to.
kind: lesson
track: java
block: B · Control flow
order: 9
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: An if runs its block when the condition is true. Java only accepts true or false there, never a number. Branches are tested top to bottom, and the first true one wins.
faq:
  - question: Can I write if (1) the way C allows?
    answer: No. The condition must be true or false, so if (1) does not compile. This rules out a whole family of typos.
  - question: Do I need the braces?
    answer: Not for a single statement, but write them anyway. A line added later looks like part of the branch and is not.
  - question: Why can I assign inside a condition?
    answer: Because an assignment has a value. So ready = true is a valid condition that is always true. Watch for a single = inside an if.
  - question: When should I use the ternary operator?
    answer: When both branches pick a value, such as a label. Use a full if when the branches do different work.
  - question: How do I test two things at once?
    answer: Use && for and, || for or. Both stop early, so if (name != null && name.length() > 3) is safe.
---

An `if` runs its block when the condition is true.

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 72;

        if (score >= 50) {
            System.out.println("pass");
        } else {
            System.out.println("fail");
        }
    }
}
```

```output
pass
```

The `else` block runs when the condition is false. It is optional.

:::syntax
```java
if (condition) {
    ...
} else if (other) {
    ...
} else {
    ...
}
```
:::

:::note
The condition must be a `boolean`. Java has **no truthiness** — `if (1)` does
not compile, which removes a whole class of bug other languages have.
:::

## Testing several things

`else if` adds more tests. Java checks them from the top and stops at the first
true one.

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 72;

        if (score >= 90) {
            System.out.println("distinction");
        } else if (score >= 50) {
            System.out.println("pass");
        } else {
            System.out.println("fail");
        }
    }
}
```

```output
pass
```

The order matters. Put `score >= 50` first and a score of 95 also prints `pass`,
because the first true test wins and the rest are skipped.

So write the narrow test above the broad one.

## The condition must be true or false

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int count = 3;

        if (count) {
            System.out.println("C would accept this");
        }
    }
}
```

```output
Conditions.java:5: error: incompatible types: int cannot be converted to boolean
        if (count) {
            ^
1 error
```

In C, `if (count)` means "if count is not zero". Java does not allow it. The
condition has to be `boolean` already.

This removes a common C bug, where `if (x = 0)` is an assignment that compiles
and is always false.

## Why it works

A condition is an **expression**. Java checks two things: that its type is
`boolean`, and that its value is `true`.

`score >= 50` works because `>=` produces a boolean.

An assignment also produces a value — the value assigned. So this compiles:

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        boolean ready = false;

        if (ready = true) {
            System.out.println("the condition assigned, then tested");
        }

        System.out.println("ready is now " + ready);
    }
}
```

```output
the condition assigned, then tested
ready is now true
```

`ready = true` is an assignment with the value `true`. So the condition is always
true, and `ready` changed on the way past.

With `int` the compiler saves you: `if (count = 3)` has type `int` and fails.
With `boolean` nothing saves you. A single `=` inside an `if` is almost always a
typo for `==`.

## Always write the braces

Java lets you drop the braces around a single statement. Then the indentation
lies to you.

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 3;

        if (score > 10)
            System.out.println("high");
            System.out.println("this is not part of the if");
    }
}
```

```output
this is not part of the if
```

An `if` without braces controls exactly one statement: the next one. The second
`println` was never inside the branch.

A stray semicolon does the same thing:

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 3;

        if (score > 100);
        {
            System.out.println("printed whatever score is");
        }
    }
}
```

```output
printed whatever score is
```

`if (score > 100);` is a complete `if` with an empty body. The block below is
just a block, and it always runs.

## Picking a value

When both branches produce a value, the `? :` operator says it in one line.

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 72;

        String label = score >= 50 ? "pass" : "fail";
        System.out.println(label);

        System.out.println("You " + (score >= 50 ? "passed" : "failed") + ".");
    }
}
```

```output
pass
You passed.
```

Read it as: condition, then the value if true, then the value if false.

Use it to pick a value. Use a full `if` when the branches do different work.

## Combining conditions

`&&` is and, `||` is or, `!` is not.

Both `&&` and `||` stop as soon as the answer is settled. This is called
short-circuiting, and it is what makes a null check work:

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        String name = null;

        if (name != null && name.length() > 3) {
            System.out.println("long enough");
        } else {
            System.out.println("no name, and no crash either");
        }
    }
}
```

```output
no name, and no crash either
```

`name != null` is false, so `name.length()` never runs.

Swap the two tests and the same line throws a `NullPointerException`. The order
is the guard.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Comparing text with `==` | Compares references, and is sometimes true by accident | `answer.equals("yes")` |
| A single `=` in a boolean condition | `if (ready = true)` always runs **and** assigns | `if (ready)` |
| A semicolon after the condition | `if (x > 5);` has an empty body | Delete it |
| Dropping the braces, then adding a line | The new line is outside the branch | Always write the braces |
| Comparing decimals with `==` | `0.1 + 0.2 == 0.3` is false | Compare against a small tolerance |
| A broad test above a narrow one | The narrow branch never runs | Narrowest condition first |

## Practice

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 50;

        if (score > 10)
            if (score > 100)
                System.out.println("huge");
        else
            System.out.println("which if does this belong to?");
    }
}
```

<details><summary>The else lines up with the outer if. Which one owns it?</summary>

```output
which if does this belong to?
```

The inner one. An `else` belongs to the nearest `if` above it that has no `else`
yet. Indentation has no say.

So this reads: if the score is over 10, print `huge` when it is over 100, and
otherwise print the question.

Braces remove the doubt.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String answer = "yes";

        if (answer == "yes") {
            System.out.println("reference comparison was true");
        } else {
            System.out.println("reference comparison was false");
        }
    }
}
```

<details><summary>Does == work here? Would it work on text from a keyboard?</summary>

```output
reference comparison was true
```

It prints `true`, and that is the trap.

Both `answer` and `"yes"` are written in the source, so Java stores one copy of
the text and both point at it. `==` compares them and finds the same object.

Text built while the program runs — from `Scanner`, a file, or `new
String("yes")` — is a second object. Then `==` is false and the branch stops
running.

A comparison that passes in your test and fails in production is the worst kind.
Use `.equals()` for text.

</details>

:::keypoints
- The condition must be a `boolean` — there is no truthiness in Java.
- Only the first matching branch of a chain runs, so order narrow to broad.
- Compare objects with `.equals()`; `==` compares references.
- Always write the braces, even for one line.
- A stray semicolon after the condition gives you an empty body that compiles.
:::
