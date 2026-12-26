---
title: "Java error: ';' expected"
description: Why the compiler points at the line after the mistake, and the four things that produce this error besides an actually missing semicolon.
kind: error
track: java
slug: semicolon-expected
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: The compiler reached a point where a statement had to end and found something else. The caret usually sits just past the real mistake, so check the end of the line it names and the line above it.
related:
  - cannot-find-symbol
  - incompatible-types
faq:
  - question: Why does the caret point at the wrong place?
    answer: Because the parser only knows something is wrong when it meets the next token. The missing semicolon is behind the caret, at the end of the previous statement.
  - question: Do I need a semicolon after a closing brace?
    answer: Not after a method, class, if or loop. You do need one after a field or variable declaration, and after an array or lambda assignment, because those are statements.
  - question: Why do I get several of these from one mistake?
    answer: Because the parser carries on in a confused state. Fix the first one and recompile before reading the others.
  - question: Can a missing bracket cause this?
    answer: Yes. An unclosed bracket or quote makes the parser read the rest of the line as part of the expression, so the error surfaces further on.
---

```java App.java
public class App {
    public static void main(String[] args) {
        int total = 10
        System.out.println(total);
    }
}
```

```output
App.java:3: error: ';' expected
        int total = 10
                      ^
1 error
```

The caret is past the end of line 3, which is where the semicolon should have
been.

That is the general rule for this error: **the mistake is behind the caret.** The
parser only discovers the problem when it reads the next token, so it reports the
position where the statement should have ended.

## Cause 1 · a genuinely missing semicolon

The case above. Check the end of the line the error names.

## Cause 2 · a semicolon missing further up

```java App.java
public class App {
    public static void main(String[] args) {
        String name = "ana"
        int age = 30;
        System.out.println(name + " " + age);
    }
}
```

```output
App.java:3: error: ';' expected
        String name = "ana"
                           ^
1 error
```

Reported on line 3 with the caret after the string. When the line the compiler
names looks complete, read the one above it.

## Cause 3 · an unclosed bracket

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println("hello";
    }
}
```

```output
App.java:3: error: ')' or ',' expected
        System.out.println("hello";
                                  ^
1 error
```

A different message from the same family. The parser was still inside the
brackets, so what it expected next was another argument or a closing bracket —
hence `')' or ',' expected`.

With a missing closing bracket the error can appear lines later, because
everything after it is read as part of the unfinished expression.

## Cause 4 · a semicolon after a declaration that needs one

A brace ends a method, a class, an `if` or a loop without a semicolon. Some
things that look similar are statements and do need one.

```java App.java
public class App {
    public static void main(String[] args) {
        int[] numbers = {1, 2, 3}
        System.out.println(numbers.length);
    }
}
```

```output
App.java:3: error: ';' expected
        int[] numbers = {1, 2, 3}
                                 ^
1 error
```

The braces here are an array initialiser inside an assignment, so the statement
still has to be terminated. The same is true of a lambda assigned to a variable,
and of a field holding an anonymous class.

| Ends with | Semicolon? |
| --- | --- |
| method, class, `if`, loop, `switch` block | No |
| variable or field declaration | **Yes** |
| array initialiser in an assignment | **Yes** |
| lambda assigned to a variable | **Yes** |
| `do { ... } while (...)` | **Yes** |

## Cause 5 · a stray character

A smart quote pasted from a document, a comma where a semicolon belongs, or a
missing operator all produce this. The caret marks where a statement should have
ended, so look at the characters immediately before it.

## How to fix it, in 20 seconds

1. Look at the **end of the line the caret is on**, not the start.
2. If that line is complete, read the line above it.
3. Check for an unclosed `(`, `"` or `{` on either line.
4. Fix one thing and recompile — several of these usually come from one mistake.

:::keypoints
- The caret sits where the statement should have ended, so the mistake is just
  before it.
- A complete-looking line means the problem is on the line above.
- An unclosed bracket or quote produces this error further down.
- A declaration needs a semicolon even when it ends with a brace.
:::
