---
title: Build a small Java project end to end
description: One program that reads a data file, validates it, summarises it and prints a report — built in five steps, using everything from the track.
kind: lesson
track: java
block: G · Real code
order: 45
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: This lesson builds one working program in five steps — read a file, parse each line into a record, reject bad rows, group and total the good ones, and print a report. Every step runs on its own before the next is added.
faq:
  - question: Why build it in steps?
    answer: Because each step can be run and checked. A program written all at once and then run for the first time gives you several failures mixed together with nothing to narrow them down.
  - question: Why a record for each row?
    answer: Because it names the fields. A String[] from split works and every later line has to remember that index 2 is the amount.
  - question: Should bad rows stop the program?
    answer: It depends, and the decision belongs to the program rather than the parser. This one collects the problems and reports them, because a report that silently skips rows is worse than one that names them.
  - question: Where would tests go?
    answer: Around parseLine and the summarising, which are pure functions of their input. That is a good reason to keep file reading in its own method.
  - question: What would I add next?
    answer: A command-line argument for the file name, a proper CSV library for quoted fields, and JUnit tests. Each is a small change because the pieces are already separate.
---

One program, built in five steps. The job: read a file of orders, reject the bad
rows, and print a report by customer.

Every step below runs on its own. That is the point — a program written all at
once and run for the first time at the end gives you several failures at once.

## Step 1 — write and read the file

```java Report.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class Report {
    static final Path FILE = Path.of("orders.csv");

    static void writeSampleData() throws IOException {
        Files.writeString(FILE, """
                ana,cables,2,499
                bo,adapter,1,1250
                ana,monitor,1,18999
                cy,cables,3,499
                bo,,2,300
                dee,keyboard,x,4500
                ana,mouse,1,2250
                """);
    }

    public static void main(String[] args) throws IOException {
        writeSampleData();

        List<String> lines = Files.readAllLines(FILE);
        System.out.println(lines.size() + " lines read");
        System.out.println("first: " + lines.get(0));
        System.out.println("last:  " + lines.get(lines.size() - 1));
    }
}
```

```output
7 lines read
first: ana,cables,2,499
last:  ana,mouse,1,2250
```

The columns are customer, item, quantity, and price in pence. Two rows are
deliberately broken — an empty item and a quantity of `x`.

Money is in **pence as a whole number**, never a `double`. Lesson 8 showed why:
`0.1 + 0.2` is not `0.3`, and a total that is wrong by a penny is a bug nobody
can explain.

## Step 2 — parse a line into a record

```java Report.java
public class Report {
    record Order(String customer, String item, int quantity, int pricePence) {
        int totalPence() {
            return quantity * pricePence;
        }
    }

    static Order parseLine(String line) {
        String[] parts = line.split(",");
        if (parts.length != 4) {
            throw new IllegalArgumentException("expected 4 columns, got " + parts.length);
        }
        if (parts[1].isBlank()) {
            throw new IllegalArgumentException("item must not be blank");
        }

        int quantity;
        try {
            quantity = Integer.parseInt(parts[2]);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("quantity is not a number: " + parts[2], e);
        }

        return new Order(parts[0], parts[1], quantity, Integer.parseInt(parts[3]));
    }

    public static void main(String[] args) {
        Order order = parseLine("ana,cables,2,499");
        System.out.println(order);
        System.out.println(order.totalPence());

        try {
            parseLine("dee,keyboard,x,4500");
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        try {
            parseLine("bo,,2,300");
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
Order[customer=ana, item=cables, quantity=2, pricePence=499]
998
rejected: quantity is not a number: x
rejected: item must not be blank
```

A record names the fields, so nothing later has to remember that index 2 was the
quantity. `totalPence()` lives on the record because it is a question about one
order.

The method throws rather than returning null, and each message says what was
wrong and what the value was.

## Step 3 — collect the good rows and the bad ones

```java Report.java
import java.util.ArrayList;
import java.util.List;

public class Report {
    record Order(String customer, String item, int quantity, int pricePence) {
        int totalPence() {
            return quantity * pricePence;
        }
    }

    record ParseResult(List<Order> orders, List<String> problems) {}

    static Order parseLine(String line) {
        String[] parts = line.split(",");
        if (parts.length != 4) {
            throw new IllegalArgumentException("expected 4 columns, got " + parts.length);
        }
        if (parts[1].isBlank()) {
            throw new IllegalArgumentException("item must not be blank");
        }
        try {
            return new Order(parts[0], parts[1],
                    Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("not a number: " + e.getMessage(), e);
        }
    }

    static ParseResult parseAll(List<String> lines) {
        List<Order> orders = new ArrayList<>();
        List<String> problems = new ArrayList<>();

        for (int i = 0; i < lines.size(); i++) {
            try {
                orders.add(parseLine(lines.get(i)));
            } catch (IllegalArgumentException e) {
                problems.add("line " + (i + 1) + ": " + e.getMessage());
            }
        }

        return new ParseResult(orders, problems);
    }

    public static void main(String[] args) {
        List<String> lines = List.of(
                "ana,cables,2,499",
                "bo,,2,300",
                "dee,keyboard,x,4500",
                "ana,mouse,1,2250");

        ParseResult result = parseAll(lines);

        System.out.println(result.orders().size() + " good, " + result.problems().size() + " bad");
        result.problems().forEach(System.out::println);
    }
}
```

```output
2 good, 2 bad
line 2: item must not be blank
line 3: not a number: For input string: "x"
```

The loop keeps the index so a problem can name its line number. That is the
difference between "something was wrong with your file" and a message someone can
act on.

Nothing is skipped silently. Both lists come back, and the caller decides what to
do with the problems.

## Step 4 — summarise

```java Report.java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Report {
    record Order(String customer, String item, int quantity, int pricePence) {
        int totalPence() {
            return quantity * pricePence;
        }
    }

    static Map<String, Integer> totalsByCustomer(List<Order> orders) {
        Map<String, Integer> totals = new TreeMap<>();
        for (Order order : orders) {
            totals.merge(order.customer(), order.totalPence(), Integer::sum);
        }
        return totals;
    }

    static String formatPence(int pence) {
        return "£" + pence / 100 + "." + String.format("%02d", pence % 100);
    }

    public static void main(String[] args) {
        List<Order> orders = List.of(
                new Order("ana", "cables", 2, 499),
                new Order("bo", "adapter", 1, 1250),
                new Order("ana", "monitor", 1, 18999),
                new Order("cy", "cables", 3, 499));

        Map<String, Integer> totals = totalsByCustomer(orders);

        totals.forEach((customer, pence) ->
                System.out.println(customer + ": " + formatPence(pence)));

        int grand = totals.values().stream().mapToInt(Integer::intValue).sum();
        System.out.println("total: " + formatPence(grand));
    }
}
```

```output
ana: £199.97
bo: £12.50
cy: £14.97
total: £227.44
```

`TreeMap` rather than `HashMap`, so the customers come out in a defined order.
Lesson 19's rule: if the order of the output matters, say so in the type.

`merge(key, value, Integer::sum)` adds to an existing total or inserts the first
one.

`formatPence` divides by 100 for the pounds and pads the remainder to two digits.
Doing this with integers all the way means the total cannot drift.

## Step 5 — the whole program

```java Report.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Report {
    record Order(String customer, String item, int quantity, int pricePence) {
        int totalPence() {
            return quantity * pricePence;
        }
    }

    record ParseResult(List<Order> orders, List<String> problems) {}

    static Order parseLine(String line) {
        String[] parts = line.split(",");
        if (parts.length != 4) {
            throw new IllegalArgumentException("expected 4 columns, got " + parts.length);
        }
        if (parts[1].isBlank()) {
            throw new IllegalArgumentException("item must not be blank");
        }
        try {
            return new Order(parts[0], parts[1],
                    Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("not a number: " + e.getMessage(), e);
        }
    }

    static ParseResult parseAll(List<String> lines) {
        List<Order> orders = new ArrayList<>();
        List<String> problems = new ArrayList<>();

        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            if (line.isBlank()) {
                continue;
            }
            try {
                orders.add(parseLine(line));
            } catch (IllegalArgumentException e) {
                problems.add("line " + (i + 1) + ": " + e.getMessage());
            }
        }

        return new ParseResult(orders, problems);
    }

    static Map<String, Integer> totalsByCustomer(List<Order> orders) {
        Map<String, Integer> totals = new TreeMap<>();
        for (Order order : orders) {
            totals.merge(order.customer(), order.totalPence(), Integer::sum);
        }
        return totals;
    }

    static String formatPence(int pence) {
        return "£" + pence / 100 + "." + String.format("%02d", pence % 100);
    }

    static void printReport(ParseResult result) {
        Map<String, Integer> totals = totalsByCustomer(result.orders());

        System.out.println("ORDER REPORT");
        System.out.println("------------");

        totals.forEach((customer, pence) ->
                System.out.printf("%-6s %10s%n", customer, formatPence(pence)));

        int grand = totals.values().stream().mapToInt(Integer::intValue).sum();
        System.out.println("------------");
        System.out.printf("%-6s %10s%n", "total", formatPence(grand));
        System.out.println(result.orders().size() + " orders from " + totals.size() + " customers");

        if (!result.problems().isEmpty()) {
            System.out.println();
            System.out.println(result.problems().size() + " row(s) skipped:");
            result.problems().forEach(problem -> System.out.println("  " + problem));
        }
    }

    public static void main(String[] args) {
        Path file = Path.of("orders.csv");

        try {
            Files.writeString(file, """
                    ana,cables,2,499
                    bo,adapter,1,1250
                    ana,monitor,1,18999
                    cy,cables,3,499
                    bo,,2,300
                    dee,keyboard,x,4500
                    ana,mouse,1,2250
                    """);

            printReport(parseAll(Files.readAllLines(file)));
        } catch (NoSuchFileException e) {
            System.out.println("no such file: " + e.getMessage());
        } catch (IOException e) {
            System.out.println("could not read the file: " + e.getMessage());
        }
    }
}
```

```output
ORDER REPORT
------------
ana       £222.47
bo         £12.50
cy         £14.97
------------
total     £249.94
5 orders from 3 customers

2 row(s) skipped:
  line 5: item must not be blank
  line 6: not a number: For input string: "x"
```

Five good rows, two named problems, and a report that adds up.

`printf` with `%-6s %10s%n` left-aligns the name in six characters and
right-aligns the money in ten. `%n` is the platform's line separator, which is
the right choice over `\n` in formatted output.

## What each step used

| Step | From the track |
| --- | --- |
| Read the file | `Files`, `Path`, text blocks, checked exceptions (32) |
| Parse a line | `split`, `parseInt`, records, throwing (15, 31, 35) |
| Collect good and bad | `ArrayList`, a loop with an index, catch per row (17, 30) |
| Summarise | `TreeMap`, `merge`, a stream sum (19) |
| Print | `printf`, lambdas, method references (28) |

## Why it works — three separations

Three decisions did most of the work, and all three are about **separating**
things:

**Reading is separate from parsing.** `parseAll` takes a `List<String>` rather
than a `Path`, so it can be tested with a list written in the test and no file at
all.

**Parsing is separate from deciding.** `parseLine` throws; `parseAll` catches and
records. Changing the policy — stop at the first bad row, or write problems to a
second file — touches one method.

**Summarising is separate from printing.** `totalsByCustomer` returns a map, so
the same totals could be printed, written as CSV or sent somewhere else.

A single `main` with all of this in it would work. It would also be untestable,
and every change would risk the rest.

## What to add next

- Take the file name from `args[0]`, with a sensible default.
- Use a CSV library once a field can contain a quoted comma — hand-written
  `split` is fine until it is not.
- Add JUnit tests around `parseLine` and `totalsByCustomer`.
- Return `Optional<Order>` from the parser if you prefer that to an exception.

Each of those is a small change, because the pieces are already apart.

## Common mistakes

**Writing the whole program before running any of it.** Several failures arrive
together.

**Using `double` for money.** Use whole pence.

**Skipping bad rows silently.** Collect them and report them.

**Parsing inside the file-reading method.** Now neither can be tested alone.

**`HashMap` for output that is printed.** The order is not promised.

**One giant `main`.** It works and nothing in it can be reused or tested.

## Practice

```java Practice.java
public class Practice {
    static String formatPence(int pence) {
        return "£" + pence / 100 + "." + String.format("%02d", pence % 100);
    }

    public static void main(String[] args) {
        System.out.println(formatPence(499));
        System.out.println(formatPence(1250));
        System.out.println(formatPence(5));
        System.out.println(formatPence(100));
        System.out.println(formatPence(-250));
    }
}
```

<details><summary>Five amounts, including a negative one.</summary>

```output
£4.99
£12.50
£0.05
£1.00
£-2.-50
```

The first four are right. The last one is broken.

`-250 / 100` is `-2` and `-250 % 100` is `-50`, because integer division and
remainder both move towards zero in Java. So the minus sign appears twice and the
padding has nothing to pad.

A refund is a perfectly ordinary thing for an orders file to contain, so this is
a real bug rather than a curiosity. The fix is to format the absolute value and
put one sign at the front:

```java
String sign = pence < 0 ? "-" : "";
int abs = Math.abs(pence);
return sign + "£" + abs / 100 + "." + String.format("%02d", abs % 100);
```

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String line = "ana,cables,2,499";
        String empty = "ana,,2,499";
        String trailing = "ana,cables,2,";

        System.out.println(line.split(",").length);
        System.out.println(empty.split(",").length);
        System.out.println(trailing.split(",").length);
    }
}
```

<details><summary>Three lines, all with four columns. Does split agree?</summary>

```output
4
4
3
```

The third one gives **three**, not four.

`split` drops trailing empty strings by default. A row whose last column is empty
therefore looks like a row with a missing column, and the "expected 4 columns"
check rejects it with a misleading message.

`line.split(",", -1)` keeps them, and is what a CSV parser wants:

| Call | `"ana,cables,2,"` |
| --- | --- |
| `split(",")` | 3 parts |
| `split(",", -1)` | 4 parts, the last empty |

This is the kind of thing that works on your sample file and fails on real data.

</details>

:::keypoints
- Build in steps and run each one; a program first run at the end gives tangled
  failures.
- A record names the columns so nothing downstream counts indexes.
- Throw from the parser, catch per row, and report the problems with line
  numbers.
- Keep money in whole pence, and use `TreeMap` when the output order matters.
- Separate reading from parsing from summarising from printing — each becomes
  testable and replaceable.
:::
