---
title: Comments and style
description: The three comment forms, what Javadoc adds, and the naming and brace conventions every Java codebase follows — none of which the compiler enforces.
kind: lesson
track: java
block: A · Getting started
order: 7
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: Java has three comment forms — // to end of line, /* */ over several lines, and /** */ for Javadoc documentation. The naming conventions around them are conventions, not rules, and the compiler will happily accept code that breaks every one of them.
faq:
  - question: What makes a Javadoc comment different from an ordinary one?
    answer: Only the extra asterisk, as far as the compiler is concerned. The javadoc tool reads /** */ comments placed immediately before a class, method or field and generates HTML documentation from them, and IDEs show them when you hover over a call.
  - question: Do comment conventions actually matter if the compiler ignores them?
    answer: Yes, because the compiler is not your audience. Java codebases live for decades and are read far more than they are written, and a name that breaks convention makes a reader stop and check whether something unusual is happening.
  - question: Should I comment out code instead of deleting it?
    answer: No. Version control remembers it; a commented-out block only tells the next reader that someone was unsure. Delete it. The one exception is a short commented line showing an alternative you deliberately rejected, with the reason.
  - question: Why four spaces and not tabs?
    answer: Convention, and a strong one — the standard Java style guides, the JDK source and every mainstream formatter use four spaces. Nothing breaks if you use tabs, but you will be fighting the tooling and every diff you produce.
---

Java has three ways to write a comment, and a set of naming conventions so widely
followed that breaking them reads as a mistake even though the compiler does not
care.

## The three forms

```java Style.java
public class Style {
    public static void main(String[] args) {
        // a single-line comment

        /* a block comment,
           over two lines */

        System.out.println("https://example.com/orders");  // not a comment
        System.out.println("100 % of 50 /* still a string */");
    }
}
```

```output
https://example.com/orders
100 % of 50 /* still a string */
```

The last two lines are the point. Comment markers inside a string literal are
ordinary characters: the `//` in a URL does not start a comment, and neither does
the `/*` inside the second string. The compiler reads string literals before it
reads comments, so there is no ambiguity — but a syntax highlighter that gets this
wrong will colour half your file green, which is how you know it is a bad one.

The third form carries documentation:

```java Style.java
public class Style {

    /**
     * Returns the total cost of an order, including delivery.
     *
     * @param items     how many items were ordered, never negative
     * @param unitPrice the price of one item, in whole pence
     * @return the total in whole pence
     */
    static int orderTotal(int items, int unitPrice) {
        return items * unitPrice + 499;
    }

    public static void main(String[] args) {
        System.out.println(orderTotal(3, 250));
    }
}
```

```output
1249
```

A `/** */` block placed immediately before a class, method or field is **Javadoc**.
The `javadoc` tool turns these into HTML, and every IDE shows them when you hover
over a call — which is the real reason to write them. `@param` describes one
argument, `@return` the result, and `@throws` an exception the caller should know
about.

Document the things a caller cannot see from the signature: the units, whether
null is allowed, what counts as invalid. "Returns the total" adds nothing; "in
whole pence" prevents a defect.

## Why it works

A comment is removed by the compiler before your code is analysed, so a comment
can never change behaviour. That is worth stating because of one case where it
nearly looks as though it could:

```java Style.java
public class Style {
    public static void main(String[] args) {
        /* outer
           /* inner */
           still outer? */
        System.out.println("done");
    }
}
```

```output
Style.java:5: error: ';' expected
           still outer? */
                      ^
1 error
```

**Block comments do not nest.** The comment ended at the first `*/`, so
`still outer? */` is code — and nonsense. This is why commenting out a region that
already contains a block comment breaks, and why `//` on every line, which your
editor can do in one keystroke, is the safe way to disable a block of code.

### The conventions, and what happens when you ignore them

| Thing | Convention | Example |
|---|---|---|
| class, interface, record, enum | `UpperCamelCase`, a noun | `OrderTotal` |
| method | `lowerCamelCase`, usually a verb | `calculateTotal` |
| variable, parameter, field | `lowerCamelCase` | `unitPrice` |
| constant (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRIES` |
| package | all lower case, dots, no underscores | `com.example.orders` |
| type parameter | one capital letter | `T`, `K`, `V` |

Now watch the compiler not care:

```java style.java
public class style {
    static int MaxUsers = 10;

    public static void Main_Thing(int Value) {
        System.out.println(Value + MaxUsers);
    }

    public static void main(String[] args) {
        Main_Thing(5);
    }
}
```

```output
15
```

Every name in that file breaks a convention and it compiles and runs perfectly.
That is the whole reason conventions have to be discussed: nothing enforces them,
and a codebase where half the authors invent their own becomes unreadable one file
at a time.

The reason they are worth following is that a Java reader uses capitalisation as
information. `Order.process()` is a static call on a class; `order.process()` is a
call on an object. `MAX_RETRIES` cannot change; `maxRetries` might. Break the
convention and every reader has to look it up.

### Braces and indentation

The Java convention is the opening brace at the **end** of the line, four spaces
of indentation, and braces even around single statements:

```java Style.java
public class Style {
    public static void main(String[] args) {
        int stock = 0;

        if (stock > 0) {
            System.out.println("in stock");
        } else {
            System.out.println("sold out");
        }
    }
}
```

```output
sold out
```

This differs from C#, where the brace goes on its own line, and from nothing else
that matters. Keeping the braces on single-statement `if`s is not fussiness: it is
the fix for a specific class of bug where a second line is added later and
silently falls outside the condition.

Let a formatter do all of this. Every IDE has one, `google-java-format` and
Spotless run in a build, and an argument about brace placement is an argument
nobody should be paid to have.

## Common mistakes

**Commenting what the code says.** `i++; // increment i` is noise. Comment the
*why*: the constraint, the reason for the odd order, the bug this guards against.

**Leaving commented-out code in place.** Git remembers it. The next reader cannot
tell whether it matters.

**Nesting block comments.** They do not nest; use `//` per line.

**Writing Javadoc that repeats the signature.** `@param items the items` is worse
than no comment, because it has to be maintained.

**Starting a class name with a lower-case letter,** or a variable with a capital.
Both compile; both make every later reader hesitate.

## Practice

```java Style.java
public class Style {
    public static void main(String[] args) {
        String path = "C:\\Users\\ana";   // a Windows path
        System.out.println(path);
        System.out.println("division: 10 // 3");
    }
}
```

<details><summary>Does either line contain a comment?</summary>

```output
C:\Users\ana
division: 10 // 3
```

Neither. The `//` on the first line is after the string, in real code, and is a
comment — but it is not part of the output. The `//` inside the second string is
just two characters.

The backslashes are a separate rule: `\\` in a string literal means one backslash,
because a single `\` starts an escape sequence. A Windows path in Java source
needs every separator doubled, which is one reason `java.nio.file.Path` exists.

</details>

<details><summary>Which of these names would a Java reader expect, and why: userCount, UserCount, USER_COUNT?</summary>

All three are legal, and each says something different to a reader.

`userCount` is a variable or a field — something that holds a value and may change.
`UserCount` is a type: a class, record or interface, so a reader expects to be able
to write `new UserCount(...)` or use it as a type. `USER_COUNT` is a `static final`
constant, fixed at compile time and usually shared across the class.

Choosing the wrong one does not break the build. It makes every reader of that line
check what kind of thing they are looking at, which is exactly the cost conventions
exist to remove.

</details>
