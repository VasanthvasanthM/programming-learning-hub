---
title: Printing and reading input
description: println, print and printf, text blocks, and why Scanner hands you a string even when the person typed a number — plus the locale trap in formatted output.
kind: lesson
track: java
block: A · Getting started
order: 5
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-23
answer: System.out.println writes a line, print omits the newline and printf formats values into a template. Reading input needs a Scanner over System.in, and it always hands you text — convert it yourself with Integer.parseInt before doing arithmetic.
faq:
  - question: What is the difference between print, println and printf?
    answer: print writes exactly what you give it. println adds a line break afterwards. printf fills placeholders in a template and adds nothing, so you write %n yourself where you want the line to end.
  - question: Why is it System.out.println and not just print?
    answer: Because out is a field of the System class holding a PrintStream, and println is a method on that stream. There is no free-standing function in Java — everything belongs to a class, and printing is no exception.
  - question: Why does my input come back as a string when I typed a number?
    answer: Because a keyboard produces characters and Java will not guess what they mean. Convert it yourself with Integer.parseInt for a whole number or Double.parseDouble for a fractional one, and handle the case where the text is not a number.
  - question: Should I use %n or \n in printf?
    answer: Use %n. It emits the line separator the operating system actually uses, where \n is always a single line-feed character. For output read only by people the difference rarely matters; for a file another program parses, it can.
---

Printing is the first tool you have for seeing what your program is doing, and
three methods cover almost everything.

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

`println` writes its argument and ends the line. `print` writes its argument and
nothing else. `println()` with no argument just ends the line, which is how you
get a blank one.

`printf` is the third, and it is the one worth learning properly:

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

The placeholders you will use:

| Placeholder | Means |
|---|---|
| `%s` | any value, as text |
| `%d` | a whole number |
| `%f` | a fractional number; `%.2f` for two decimal places |
| `%-10s` | left-aligned in 10 characters |
| `%5d` | right-aligned in 5 characters |
| `%%` | a literal per-cent sign |
| `%n` | end of line |

`String.format` takes the same template and returns the text instead of printing
it, which is what you want when the result goes into a message, a file or a test.

Look at the last two lines of that output. `"total: " + 1 + 2` prints
`total: 12`, because `+` works left to right: the string absorbs the `1`, and then
the result absorbs the `2`. Brackets fix it. This is the single most common
surprise in Java string building, and `printf` avoids it entirely.

## Why it works

`System` is a class. `out` is a field in it holding a `PrintStream`, which is an
object that knows how to write bytes somewhere. `println` is a method on that
object. So `System.out.println("x")` is three ordinary things — a class, a field,
a method call — and not special syntax at all. That is why it is so long, and why
you cannot shorten it to `print("x")`.

There is a second stream next to it:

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

Read that output carefully, because it is lying about the order. The program
printed the error line **second**. `System.out` and `System.err` are two separate
streams, and this site captures them separately and prints output before errors —
so anything written to `err` appears at the end of the block, whatever order it
happened in. In your terminal both streams go to the same screen and the lines
appear in the order they were written.

The distinction is not cosmetic. In a shell you can redirect one and not the
other, which is why diagnostics belong on `err` and results on `out`. Every stack
trace you have seen arrives on `err`.

### Text blocks

For anything multi-line, Java 15 and later has a triple-quoted block:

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

The indentation of the closing `"""` decides how much leading whitespace is
stripped from every line, so the block can be indented to match the code around it
without that indentation appearing in the string. Note `print` rather than
`println`: a text block ending in a newline already has one.

### The locale trap in formatted output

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

The same number, the same template, two different decimal separators. When you
call `printf` or `String.format` **without** a locale, Java uses the machine's
default — so the same code produces `1234.50` on your laptop and `1234,50` on a
server in Berlin. For text a person reads, that is correct and desirable. For a
number another program must parse, it is a defect waiting for a deployment, and
the fix is to pass `Locale.ROOT` explicitly.

## Reading input

Input needs a `Scanner` wrapped around `System.in`:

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

That example has no output block, because there is nobody at this keyboard to type
into it — the examples on this site are run by a build, with no terminal attached.
Run it yourself and it behaves as it reads.

What it does show is the habit worth forming: **read whole lines, then convert**.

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

`Scanner` also offers `nextInt`, `nextDouble` and friends, which read a number
directly. They are a trap for a specific reason: `nextInt` consumes the digits and
leaves the line break sitting in the buffer, so the next `nextLine` returns an
empty string rather than waiting for anything. Thousands of people have lost an
evening to that, and it has its own page under the error pages. Reading lines and
converting them yourself avoids it completely.

## Common mistakes

**`"total: " + 1 + 2`.** Left to right: you get `total: 12`. Bracket the
arithmetic.

**Expecting `printf` to end the line.** It does not. Finish the template with
`%n`.

**Mixing `nextInt` and `nextLine`.** The leftover line break makes the next read
return nothing.

**`NumberFormatException: For input string: "abc"`.** `Integer.parseInt` throws
when the text is not a number — including when it has a space on the end, which is
what happens when someone types `30 `. Use `.trim()`, and catch the exception if
a person is typing.

**Closing a `Scanner` on `System.in`.** It closes the underlying stream, so every
later read fails. For a program that reads from the keyboard, simply do not close
it.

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

<details><summary>Predict both lines exactly.</summary>

```output
3 items at 4.50 each = 13.50
total: 13.5
```

Two things to notice. `%.2f` pads to two decimal places, so `4.5` prints as
`4.50`; plain string concatenation prints the `double` as Java writes it, which is
`13.5` with no trailing zero. And `items * each` binds tighter than `+`, so the
second line multiplies first and does not suffer the `total: 12` problem — though
bracketing it anyway costs nothing and removes the need to think about it.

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

<details><summary>How many lines of output is this?</summary>

```output
onetwothree
```

One line. Only the last call ends it. This is the usual cause of "my output is all
on one line" — `print` where `println` was meant — and the usual cause of the
reverse, a blank line between every item, is a `println` inside a loop that was
meant to be a `print`.

</details>
