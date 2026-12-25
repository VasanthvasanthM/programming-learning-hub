---
title: Comments and style
description: The three comment forms, what Javadoc adds, and the naming and brace conventions every Java codebase follows, none of which the compiler enforces.
kind: lesson
track: java
block: A · Getting started
order: 7
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java has three comment forms — // to the end of the line, /* */ across lines, and /** */ for Javadoc. The naming conventions around them are conventions, not rules, and the compiler accepts code that breaks every one.
faq:
  - question: What makes a Javadoc comment different?
    answer: Only the extra asterisk, as far as the compiler is concerned. The javadoc tool reads /** */ comments before a class or method and generates documentation, and IDEs show them when you hover.
  - question: Do conventions matter if the compiler ignores them?
    answer: Yes, because the compiler is not your audience. A name that breaks convention makes a reader stop and check whether something unusual is happening.
  - question: Should I comment out code instead of deleting it?
    answer: No. Version control remembers it. A commented-out block only tells the next reader that someone was unsure.
  - question: Why four spaces and not tabs?
    answer: Convention, and a strong one. The standard style guides, the JDK source and every mainstream formatter use four spaces.
---

| Form | Used for |
| --- | --- |
| `// ...` | To the end of the line |
| `/* ... */` | Across lines — **cannot** be nested |
| `/** ... */` | Javadoc, for the API others call |

| Thing | Convention |
| --- | --- |
| Class | `PascalCase` |
| Method, variable | `camelCase` |
| Constant | `UPPER_SNAKE_CASE` |
| Package | `all.lower.case` |

The compiler ignores every one of those. Every reader does not.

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

- `//` comments to the end of the line
- `/* */` comments across lines
- `/** */` is Javadoc, below

Note the two printed lines. The `//` inside `https://` is not a comment, and
neither is the `/* */` inside the string. Comment markers inside a string literal
are just characters.

## Javadoc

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

The extra asterisk is the only difference the compiler sees. The `javadoc` tool
turns these into documentation, and your editor shows them when you hover over a
call.

Worth writing on anything another person will call. Not worth writing on a
three-line private helper.

## Why it works

The compiler strips comments before it does anything else. So a comment cannot
change behaviour — and it also cannot be nested:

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

The first `*/` ended the comment. Everything after it is code again, and
`still outer? */` is not valid Java.

This is why commenting out a block that already contains a block comment breaks.
Use `//` on each line instead — your editor does it for you.

## Conventions the compiler ignores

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

That compiles and runs, and every name in it is wrong by convention.

| Thing | Convention | Example |
|---|---|---|
| class | UpperCamelCase | `OrderTotal` |
| method | lowerCamelCase | `orderTotal` |
| variable | lowerCamelCase | `unitPrice` |
| constant | UPPER_SNAKE_CASE | `MAX_USERS` |
| package | all lower case | `com.example.orders` |

So the version above should be `class Style`, `MAX_USERS`, `mainThing` and
`value`.

The compiler does not care. Every reader does, and so does every tool.

## Braces and spacing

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

The house style across Java, used by the JDK itself:

- opening brace on the same line
- `} else {` on one line
- four spaces of indentation, never tabs
- a space after `if`, `for` and `while`
- always braces, even for one statement

None of it is enforced. All of it is expected.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Nesting block comments | The first `*/` ends it | Use `//` per line |
| Commenting out code instead of deleting it | The file gets harder to read | Delete it; version control remembers |
| Comments that repeat the code | `// add one to count` is noise | Explain **why** |
| Stale comments | Worse than none — they are believed | Update or delete with the code |
| Breaking the naming conventions | Compiles, and slows every reader | Follow them |
| Javadoc on everything | Noise that rots | Write it for the API others call |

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

<details><summary>There are slashes everywhere. Which ones are comments?</summary>

```output
C:\Users\ana
division: 10 // 3
```

Only the one after the closing quote on the first line.

The `\\` in the path is an escaped backslash, so it prints as one. And the `//`
inside the second string is inside a string, so it prints as text.

Comment markers only work outside string literals. Syntax highlighting in your
editor is the quickest way to see which is which.

</details>

:::keypoints
- Three comment forms; `/* */` cannot be nested.
- Javadoc (`/** */`) is tooling-readable and belongs on public API.
- Naming conventions are not enforced, and every reader relies on them anyway.
- Comment the reason, the unit, or the workaround — never the syntax.
- A stale comment is worse than no comment, because it is trusted.
:::
