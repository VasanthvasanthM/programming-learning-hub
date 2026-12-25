---
title: Single responsibility: one reason to change
description: The single responsibility principle is about reasons to change, not about class size. How to find the reasons, and what splitting a class actually buys you.
kind: lesson
track: lld
block: Principles
order: 1
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A class should have one reason to change, where a reason to change means one source of new requirements — the tax rules, the output format, the storage. If two of those arrive from two different people, they belong in two classes, however small each one ends up.
faq:
  - question: Does single responsibility mean one method per class?
    answer: No. It means one reason to change. A class with eight methods that all move together under the same requirement has one responsibility; a class with two methods that change for two unrelated reasons has two.
  - question: How do I know what the responsibilities are?
    answer: Ask who asks for changes. If a pricing change comes from one person and a report layout change from another, those are two responsibilities, because the two requests arrive on different days and must not break each other.
  - question: Will this not give me hundreds of tiny classes?
    answer: It gives you more classes than a god object and far fewer than one per method. Split when a second reason to change actually appears, not when you imagine it might. Splitting in advance is the mistake on the other side.
  - question: Does a dataclass that also validates break the principle?
    answer: Usually not. Checking that a quantity is positive is part of what the value is, so it changes when the value changes. Checking against a tax table is not, because the tax table has its own owner and its own release cycle.
---

A class should have **one reason to change**. A reason to change is a source of
new requirements — the tax rules, the report layout, the storage — not a count of
methods or a number of lines.

On this page you will learn:

- what counts as a reason to change, and why it is a person rather than a verb
- how to split a class by reason, and what that split actually buys you
- three questions that find the responsibilities when you have no change log
- why cutting a seam before the second reason arrives costs more than it saves

:::syntax
```python
class Invoice:      ...   # what an invoice is  — changes with the business rules
class TextReport:   ...   # how it looks        — changes with the reader
class FileStore:    ...   # where it lives      — changes with the infrastructure
```

One class per reason to change. The comment on each line *is* the reason — and a
class you cannot write that comment for does not have exactly one.
:::

| Reason to change | Who asks for it | Which class owns it |
| --- | --- | --- |
| How tax or totals are computed | Finance | `Invoice` |
| What the printed invoice looks like | Whoever reads it | `TextReport`, `CsvReport` |
| Where the file is written | Infrastructure | `FileStore` |

Three owners, three release cycles. Put them in one class and every change
re-tests all three.

## The class that does four things

Here is an invoice class of the kind that appears in every real codebase. It
holds data, does arithmetic, formats text, and writes a file.

```python
class Invoice:
    def __init__(self, number, lines):
        self.number = number
        self.lines = lines

    def total(self):
        return sum(qty * price for _, qty, price in self.lines)

    def as_text(self):
        body = "\n".join(f"{name}: {qty} x {price}" for name, qty, price in self.lines)
        return f"Invoice {self.number}\n{body}\nTotal: {self.total()}"

    def save(self, path):
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(self.as_text())


invoice = Invoice("INV-1", [("cable", 2, 4.5), ("adapter", 1, 12.0)])
print(invoice.as_text())
invoice.save("invoice.txt")
print("saved")
```

```output
Invoice INV-1
cable: 2 x 4.5
adapter: 1 x 12.0
Total: 21.0
saved
```

It works. Nothing here is wrong yet. The problem only appears when the second
requirement arrives.

:::note
Splitting is not a size optimisation. The split version below is **longer** than
the one it replaces. What you buy is that each change touches one file — a
different property, and the one that still matters in month three.
:::

## Why it works — a reason to change is a person, not a verb

The usual explanation, "a class should do one thing", is useless, because "one
thing" has no definition. `as_text` does one thing. So does `save`. So does the
whole class, if you call that one thing "handle invoices".

The useful definition is the original one: **a class should have one reason to
change, and a reason to change is a group of people who ask for changes.**

Count the people who can send a change request to the class above:

- Someone in finance changes how tax is applied. That edits `total`.
- Someone who reads the invoices wants a second column. That edits `as_text`.
- Someone moves storage from a file to an object store. That edits `save`.

Three groups, three release cycles, one file. The cost of that is not abstract:

**Every change re-tests everything.** A formatting change forces you to re-test
the arithmetic, because they share a file and a reviewer cannot be sure which
lines moved.

**Two changes collide.** The tax change and the layout change arrive in the same
week and touch the same class, so one of them waits or the merge conflicts.

**You cannot reuse half of it.** The arithmetic is useful in a monthly summary.
The file writing is not. With one class you take both or neither.

That is the whole mechanism. Splitting does not make the code shorter — the
version below is longer. It makes each change touch one file, which is a
different property, and it is the one that matters after month three.

## Splitting by reason

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Line:
    name: str
    quantity: int
    unit_price: float


@dataclass(frozen=True)
class Invoice:
    """What an invoice is. Changes when the business rules change."""

    number: str
    lines: tuple[Line, ...]

    def total(self) -> float:
        return sum(line.quantity * line.unit_price for line in self.lines)


class TextReport:
    """How an invoice looks. Changes when the reader changes."""

    def render(self, invoice: Invoice) -> str:
        rows = [f"{line.name}: {line.quantity} x {line.unit_price}" for line in invoice.lines]
        return "\n".join([f"Invoice {invoice.number}", *rows, f"Total: {invoice.total()}"])


class CsvReport:
    def render(self, invoice: Invoice) -> str:
        rows = [f"{line.name},{line.quantity},{line.unit_price}" for line in invoice.lines]
        return "\n".join(["name,quantity,unit_price", *rows])


class FileStore:
    """Where an invoice lives. Changes when the infrastructure changes."""

    def __init__(self, folder: str) -> None:
        self.folder = folder

    def save(self, name: str, text: str) -> str:
        path = f"{self.folder}/{name}"
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(text)
        return path


invoice = Invoice("INV-1", (Line("cable", 2, 4.5), Line("adapter", 1, 12.0)))
print(TextReport().render(invoice))
print("---")
print(CsvReport().render(invoice))
print("---")
print(FileStore(".").save("invoice.csv", CsvReport().render(invoice)))
```

```output
Invoice INV-1
cable: 2 x 4.5
adapter: 1 x 12.0
Total: 21.0
---
name,quantity,unit_price
cable,2,4.5
adapter,1,12.0
---
./invoice.csv
```

Adding the CSV format cost one new class and changed nothing that already
existed. That is the property you are buying.

Drawn, the dependencies all point one way. The reports and the store know about
`Invoice`, and `Invoice` knows about neither:

```text
                   +--------------------+
                   |      Invoice       |   data + arithmetic
                   +--------------------+
                   | number: str        |
                   | lines: tuple[Line] |
                   +--------------------+
                   | total(): float     |
                   +--------------------+
                       ^            ^
                 reads |            | reads
          +------------+            +-------------+
          |                                       |
 +--------------------+                 +--------------------+
 |     TextReport     |                 |     FileStore      |
 +--------------------+                 +--------------------+
 | render(Invoice)    |                 | save(name, text)   |
 +--------------------+                 +--------------------+
```

`Invoice` has no arrow leaving it. A class with no outgoing dependencies is the
one you can test with no setup at all, and that is usually the class that holds
the rules worth protecting.

## The same design in Java

Most low-level design interviews are conducted in Java, so here is the same
split, with the same numbers. A `record` is the data class, an `interface` is
the Protocol, and the dependency arrows point exactly where they did before.

```java
import java.util.List;

public class InvoiceReports {

    record Line(String name, int quantity, double unitPrice) {}

    /** What an invoice is. Changes when the business rules change. */
    record Invoice(String number, List<Line> lines) {
        double total() {
            return lines.stream().mapToDouble(l -> l.quantity() * l.unitPrice()).sum();
        }
    }

    interface Report {
        String render(Invoice invoice);
    }

    /** How an invoice looks. Changes when the reader changes. */
    static final class TextReport implements Report {
        public String render(Invoice invoice) {
            StringBuilder out = new StringBuilder("Invoice " + invoice.number());
            for (Line line : invoice.lines()) {
                out.append("\n").append(line.name()).append(": ")
                   .append(line.quantity()).append(" x ").append(line.unitPrice());
            }
            return out.append("\nTotal: ").append(invoice.total()).toString();
        }
    }

    static final class CsvReport implements Report {
        public String render(Invoice invoice) {
            StringBuilder out = new StringBuilder("name,quantity,unit_price");
            for (Line line : invoice.lines()) {
                out.append("\n").append(line.name()).append(",")
                   .append(line.quantity()).append(",").append(line.unitPrice());
            }
            return out.toString();
        }
    }

    public static void main(String[] args) {
        Invoice invoice = new Invoice("INV-1",
            List.of(new Line("cable", 2, 4.5), new Line("adapter", 1, 12.0)));
        System.out.println(new TextReport().render(invoice));
        System.out.println("---");
        System.out.println(new CsvReport().render(invoice));
    }
}
```

```output
Invoice INV-1
cable: 2 x 4.5
adapter: 1 x 12.0
Total: 21.0
---
name,quantity,unit_price
cable,2,4.5
adapter,1,12.0
```

Byte for byte the same output as the Python version, which is the point worth
taking away: **the responsibilities are a property of the design, not of the
language.** What changed is only the machinery — `@dataclass(frozen=True)`
became `record`, `Protocol` became `interface`, and Java needs the `Report`
interface spelled out where Python inferred it from the method name.

Save it as `InvoiceReports.java` and run it with `java InvoiceReports.java`; a
single-file program needs no build tool from Java 11 onwards.

## How to find the responsibilities in an interview

You will not have a change log to count. Use these three questions instead, in
this order.

**What would I have to fake to test this?** If testing the arithmetic needs a
temporary folder, the arithmetic and the storage are in the same class.

**Which fields does each method touch?** A class whose methods split into two
groups touching two disjoint sets of fields is two classes already. In the first
version, `total` and `as_text` touch `lines`, while `save` touches no field at
all — it only calls `as_text`.

**Can I describe the class without using "and"?** "Holds the invoice and writes
it to disk" contains its own answer. Watch for "and", "manager", "handler",
"processor" and "utils": all five are names for an unnamed second
responsibility.

Applied to the cases people argue about:

| The class | One responsibility? | Why |
| --- | --- | --- |
| Eight methods that all move when the pricing rules move | Yes | One owner, one release cycle |
| Two methods that change for two unrelated reasons | No | Two owners, and their changes collide |
| A value object that checks its own quantity is positive | Yes | The check is part of what the value *is* |
| A value object that checks a quantity against a tax table | No | The tax table has its own owner and its own release cycle |
| A `run()` that only calls three collaborators in order | Yes | Coordination is a legitimate job of its own |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Splitting by layer instead of by reason | One `Persistence` class now changes for every entity in the system — two classes with one reason each became one with two | Split by who asks for the change, not by the verb in the method name |
| Reading "one thing" as "one method" | A nine-hundred-line `execute()` satisfies the slogan and nothing else | Count reasons to change, not methods |
| Cutting the seam before the second reason exists | A class with one method and one caller: cost paid, benefit not yet earned | Split when the second owner actually appears |
| Letting the data class reach the outside world | `Invoice.total()` calls a network service, so the rules can no longer be tested alone | Pass the rate in, or pass a small object that knows it |
| Calling a class well-factored because it is short | Twenty lines that parse a date format *and* decide a refund policy | Size is a symptom, not the definition — count the owners |

## Practice

A `ReportMailer` class has four methods: `fetch_orders(month)`,
`build_html(orders)`, `send(html, address)`, and `run(month, address)` which
calls the other three. How many responsibilities does it have, and where is the
seam?

### Answer

Three, and `run` is not one of them. `fetch_orders` changes when the database
changes, `build_html` changes when the layout changes, and `send` changes when
the mail provider changes — three different owners. `run` only orders the other
three, which is a fourth and legitimate job: coordination. Keep `run`, pass the
three collaborators into it, and you can then test the layout with no database
and no mail server anywhere near it.

:::keypoints
- A reason to change is a group of people who ask for changes — not a verb, not a line count.
- Splitting does not make code shorter. It makes each change touch one file.
- Ask what you would have to fake to test it: needing a temporary folder means storage is mixed in.
- Methods that touch disjoint sets of fields are already two classes.
- "and", `Manager`, `Handler`, `Processor` and `Utils` are all names for an unnamed second responsibility.
- Cut the seam when the second reason arrives, not when you can imagine it.
:::
