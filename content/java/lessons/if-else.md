---
title: Java if, else if and else
description: How Java chooses a branch, why assigning inside a condition compiles instead of failing, and the brace habit that prevents the oldest bug in C.
kind: lesson
track: java
block: B · Control flow
order: 9
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: An if runs its block when its condition is true, and Java only accepts a boolean there — not a number, not a string. Branches are tested top to bottom and the first true one wins, so the order of an else if chain is part of its meaning.
faq:
  - question: Can I write if (1) the way C allows?
    answer: No. A condition must be a boolean, so if (1) fails with "incompatible types: int cannot be converted to boolean". This is the single most useful difference between Java conditions and C ones, because it rules out a whole family of typos.
  - question: Do I need the braces?
    answer: The compiler does not, for a single statement. Write them anyway. A statement added later under a brace-less if looks like part of the branch and is not, which is a bug that survives review because the indentation agrees with the intention.
  - question: Why can I assign inside a condition?
    answer: Because an assignment is an expression whose value is what was assigned, so flag = true is a boolean expression and the compiler accepts it. With int variables the type rules catch the mistake; with booleans nothing does.
  - question: When should I use the ternary operator?
    answer: When both branches produce a value for the same purpose, such as picking a label. Use a full if when the branches do different work. A ternary with side effects, or a nested one, is harder to read than the if it replaced.
  - question: How do I test two things at once?
    answer: Combine them with && for and, || for or. Both short-circuit, so the right-hand side is skipped when the left already decides the answer, which is what makes if (list != null && !list.isEmpty()) safe.
---

An `if` runs its block when its condition is true. The condition has to be a
`boolean` — Java will not accept a number, a string, or a reference and quietly
decide what it means.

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

## Testing several things in order

`else if` chains as many tests as you need. They are checked from the top, and
the **first** true one wins — the rest are not even evaluated.

```java Conditions.java
public class Conditions {
    public static void main(String[] args) {
        int score = 72;

        if (score >= 90) {
            System.out.println("distinction");
        } else if (score >= 50) {
            System.out.println("pass");
        } else if (score >= 0) {
            System.out.println("fail");
        } else {
            System.out.println("not a score at all");
        }
    }
}
```

```output
pass
```

Because the first match wins, the order is part of the meaning. Put those three
tests the other way round — `score >= 0` first — and every score prints `fail`,
including 95, with nothing to show for it in the compiler's opinion.

The final `else` is optional. Leaving it out means "and otherwise do nothing",
which is sometimes right and is sometimes a case you forgot.

## Conditions must be boolean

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

In C, `if (count)` means "if count is not zero", and so `if (x = 0)` — an
assignment, not a comparison — is a legal condition that is always false. Java
removes that entire category of bug by requiring the condition to be a `boolean`
already.

It removes most of it. There is one gap, below.

## Why it works

A condition is an **expression**, and `if` cares about one thing: whether that
expression's type is `boolean` and its value is `true`.

That is why `score >= 50` works — `>=` produces a boolean. It is also why this
compiles, which surprises everyone the first time:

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

`ready = true` is an assignment, and in Java an assignment is an expression whose
value is the value assigned. So `ready = true` is an expression of type `boolean`
with the value `true`: a perfectly legal condition that is always true, and that
changes `ready` on the way past.

With `int` variables the type rules catch this for you — `if (count = 3)` fails
to compile, because the expression's type is `int`. With `boolean` variables
nothing catches it. This is the one place where Java's "conditions must be
boolean" rule does not save you, and it is worth recognising by sight: a single
`=` inside an `if` is almost always a typo for `==`.

## The braces

Java lets you leave the braces off a single statement. Indentation then lies to
you:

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

The second `println` was never inside the branch. An `if` without braces governs
exactly one statement — the next one — and the compiler does not read
indentation. This is the bug that put a brace style in every house style guide
ever written, and the fix is free: always write the braces.

A semicolon makes the same joke more quietly:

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

`if (score > 100);` is a complete `if` statement whose body is the empty
statement. The block below it is then just a block, which always runs.

## Choosing a value instead of a branch

When both branches produce a value for the same purpose, the conditional
operator says so in one line:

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

Use it for picking a value. Do not use it to perform two different actions — that
is what `if` is for, and a ternary doing work reads worse than the `if` it
replaced.

## Combining conditions

`&&` is and, `||` is or, `!` is not. Both `&&` and `||` **short-circuit**: the
right-hand side is not evaluated once the left-hand side settles the answer.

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

`name != null` is false, so `name.length()` is never called. Reverse the two
tests and the same line throws a `NullPointerException`. Short-circuiting is not
an optimisation detail here; it is what makes the guard work, and the order of
the two halves is the whole guard.

## Common mistakes

**Comparing strings with `==`.** `if (answer == "yes")` compares references, not
text, and is occasionally true by accident, which is worse than always wrong. Use
`answer.equals("yes")`, or `"yes".equals(answer)` when `answer` may be null.

**A single `=` in a boolean condition.** `if (ready = true)` compiles, always
runs, and changes `ready`. Write `if (ready)` — comparing a boolean to `true` is
redundant anyway.

**A stray semicolon after the condition.** `if (x > 5);` is an `if` with an empty
body, and whatever follows runs unconditionally.

**Omitting braces and then adding a line.** The new line is outside the branch
however it is indented.

**Comparing doubles with `==`.** `0.1 + 0.2 == 0.3` is false, for the reason
lesson 8 showed. Compare with a tolerance instead.

**An `else if` chain whose order is wrong.** The first true test wins, so a broad
condition placed above a narrow one makes the narrow one unreachable without any
complaint from the compiler.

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

<details><summary>The else is lined up with the outer if. Which one owns it?</summary>

```output
which if does this belong to?
```

The inner one. An `else` attaches to the nearest unmatched `if`, and
indentation has no say in it — so this reads as "if the score is over 10, then
print `huge` if it is over 100 and otherwise print the question".

Had the `else` belonged to the outer `if` as the layout suggests, a score of 50
would have printed nothing at all. Braces remove the ambiguity entirely, which
is why this is the example people cite when arguing for them.

</details>

```java Conditions.java
public class Conditions {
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

<details><summary>Does == work here? And would it work if the text came from input?</summary>

```output
reference comparison was true
```

It prints `true`, and that is the trap rather than the lesson.

Both `answer` and the literal `"yes"` are compile-time constants, so the
compiler interns them to the **same** object and `==` finds one reference
compared with itself. Build the same text at run time — from `Scanner`, from a
file, from `new String("yes")` — and there are two objects with equal contents,
so `==` is false and the branch silently stops running. A comparison that is
true in your test and false in production is the worst kind, which is why
`.equals()` is the only right answer for text.

</details>
