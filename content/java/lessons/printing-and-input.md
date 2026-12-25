---
title: Printing and reading input
description: println, print and printf, text blocks, and why Scanner hands you a string even when the person typed a number, plus the locale trap in formatted output.
kind: lesson
track: java
block: A · Getting started
order: 5
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: System.out.println writes a line, print leaves out the newline, and printf fills a template. Reading input needs a Scanner, and it always gives you text — convert it with Integer.parseInt before doing arithmetic.
faq:
  - question: What is the difference between print, println and printf?
    answer: print writes exactly what you give it. println adds a line break. printf fills placeholders in a template and adds nothing, so you write %n yourself.
  - question: Why is it System.out.println and not just print?
    answer: Because out is a field of System holding a PrintStream, and println is a method on it. Java has no free-standing functions.
  - question: Why does my input come back as text when I typed a number?
    answer: Because a keyboard produces characters and Java will not guess. Convert with Integer.parseInt, and handle the case where the text is not a number.
  - question: Should I use %n or \n in printf?
    answer: Use %n. It writes the line ending the operating system actually uses, where \n is always a single line-feed character.
---

**Three ways to print**

| Call | Does |
| --- | --- |
| `System.out.println(x)` | Prints and ends the line |
| `System.out.print(x)` | Prints, no newline |
| `System.out.printf(fmt, ...)` | Fills a template — needs `%n` for a newline |

| Format | Means |
| --- | --- |
| `%d` | Whole number — **never** a decimal |
| `%.2f` | Two decimal places |
| `%s` | Anything, via `toString()` |
| `%n` | A platform newline |

## Three ways to print

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        System.out.println("a line, then a newline");
        System.out.print("no newline");
        System.out.print(" — still the same line");
        System.out.println();
        System.out.println();
        System.out.println("after a blank line");
    }
}
```

```output
a line, then a newline
no newline — still the same line

after a blank line
```

- `println` writes a line and ends it
- `print` writes without ending the line
- `println()` with nothing in it ends the current line

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        String name = "ana";
        int orders = 3;
        double total = 19.5;

        System.out.println("Customer " + name + " placed " + orders + " orders.");
        System.out.printf("Customer %s placed %d orders totalling %.2f.%n", name, orders, total);
        System.out.println(String.format("%-10s|%5d|", name, orders));
        System.out.println("total: " + 1 + 2);
        System.out.println("total: " + (1 + 2));
    }
}
```

```output
Customer ana placed 3 orders.
Customer ana placed 3 orders totalling 19.50.
ana       |    3|
total: 12
total: 3
```

`printf` placeholders, in order of how often you need them:

| Placeholder | Means |
|---|---|
| `%s` | any value as text |
| `%d` | a whole number |
| `%.2f` | a decimal, two places |
| `%-10s` | text, padded right to 10 |
| `%5d` | a number, padded left to 5 |
| `%n` | a line ending |

The last two lines of output are the trap. `"total: " + 1 + 2` runs left to right:
the text joins with `1`, then that joins with `2`. Brackets fix it.

## Standard output and standard error

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        System.out.println("this goes to standard output");
        System.err.println("this goes to standard error");
        System.out.println("and this is output again");
    }
}
```

```output
this goes to standard output
and this is output again
this goes to standard error
```

Look at the order. The error line printed second and appears last.

They are two separate streams, and they are flushed at different times. So never
rely on the order of `System.out` and `System.err` lines relative to each other.

Use `System.err` for errors, so that a user can redirect one stream and not the
other.

## Text blocks

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        String report = """
                Order summary
                  items: 3
                  total: 19.50
                """;
        System.out.print(report);
    }
}
```

```output
Order summary
  items: 3
  total: 19.50
```

The shared indentation is removed automatically, so the text can line up with
your code.

## Why it works

`System.out` is not a keyword. It is a field called `out` on a class called
`System`, holding a `PrintStream`. `println` is a method on that stream.

That is why the name is so long: Java has no free-standing functions, so even
printing belongs to an object.

`printf` formats according to a **locale**, which decides the decimal separator:

```java Printing.java
import java.util.Locale;

public class Printing {
    public static void main(String[] args) {
        double price = 1234.5;
        System.out.println(String.format(Locale.ROOT, "%.2f", price));
        System.out.println(String.format(Locale.GERMANY, "%.2f", price));
        System.out.println(String.format(Locale.ROOT, "%,.2f", price));
    }
}
```

```output
1234.50
1234,50
1,234.50
```

Germany writes the decimal point as a comma. If you do not pass a locale, Java
uses whatever the machine is set to — so the same code can produce `1234.50` on
your computer and `1234,50` on a user's.

For output another program will read, always pass `Locale.ROOT`.

## Reading input

A `Scanner` reads from `System.in`.

```java Printing.java
import java.util.Scanner;

public class Printing {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);

        System.out.print("Your name: ");
        String name = scanner.nextLine();

        System.out.print("Your age: ");
        int age = Integer.parseInt(scanner.nextLine());

        System.out.println("Hello " + name + ", next year you will be " + (age + 1) + ".");
    }
}
```

That example has no output block, because it waits for someone to type. Run it
yourself.

`nextLine()` always returns a `String`, even when the person typed digits. Convert
it:

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        String typed = "30";          // what nextLine() would have returned
        int age = Integer.parseInt(typed);
        System.out.println(age + 1);
    }
}
```

```output
31
```

Without the conversion, `typed + 1` would give `"301"` — joining text, not adding
numbers.

`Integer.parseInt` throws `NumberFormatException` when the text is not a number,
which has its own error page.

Use `nextLine()` rather than `nextInt()`. Mixing the two leaves the line ending in
the buffer and makes the next `nextLine()` return an empty string, which is the
single most common `Scanner` complaint.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| `"total: " + 1 + 2` | `total: 12` — it joins left to right | Add brackets: `+ (1 + 2)` |
| `%d` for a decimal | `IllegalFormatConversionException` | `%f`, or `%.2f` |
| Forgetting `%n` in `printf` | Output runs together on one line | End the format with `%n` |
| Formatting without a locale | The decimal separator follows the machine | Pass a `Locale` |
| Expecting input to be a number | `Scanner` gives text | Convert it yourself |
| Mixing `nextInt()` and `nextLine()` | The next `nextLine()` comes back empty | Consume the rest of the line first |

## Practice

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        int items = 3;
        double each = 4.5;
        System.out.printf("%d items at %.2f each = %.2f%n", items, each, items * each);
        System.out.println("total: " + items * each);
    }
}
```

<details><summary>Two lines, same numbers. Why do they look different?</summary>

```output
3 items at 4.50 each = 13.50
total: 13.5
```

`printf` was told to show two decimal places, so it printed `13.50`.

`println` printed the `double` as Java writes it, which is the shortest text that
round-trips back to the same value — so the trailing zero is left off.

Neither is wrong. Use `printf` when the format matters, such as money.

Note also that `"total: " + items * each` printed `13.5` rather than joining
`3` — because `*` binds tighter than `+`, so the multiplication happened first.

</details>

```java Printing.java
public class Printing {
    public static void main(String[] args) {
        System.out.print("one");
        System.out.print("two");
        System.out.println("three");
    }
}
```

<details><summary>Three calls. How many lines?</summary>

```output
onetwothree
```

One line. `print` adds nothing between the values, and only the final `println`
ends the line.

If you want spaces, write them: `System.out.print("one ");`

</details>

:::keypoints
- `println` ends the line, `print` does not, `printf` fills a template.
- `+` with a string joins left to right, so bracket your arithmetic.
- `%d` is whole numbers only; a decimal there throws.
- `printf` needs `%n` — it adds no newline of its own.
- A `Scanner` gives text, and `nextInt` leaves the newline behind for `nextLine`.
:::
