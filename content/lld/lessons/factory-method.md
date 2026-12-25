---
title: Factory method: letting a subclass choose the class
description: The real factory method is an overridable creation step inside an algorithm. How it differs from the static factory everybody actually means, and when each is right.
kind: lesson
track: lld
block: Patterns
order: 12
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A factory method is a creation step inside an algorithm that subclasses override, so the base class runs the process without ever naming the class it builds. The static method with a switch that most people call a factory is a different, simpler thing — useful, but not this pattern.
faq:
  - question: What is the difference between a factory method and a static factory?
    answer: A factory method is an instance method overridden by subclasses, so the choice of class is made by inheritance. A static factory is one function with a branch, so the choice is made by its argument. Both are useful; only the first is the design pattern.
  - question: Why not just pass the writer in instead?
    answer: Usually you should, and that is dependency injection. The factory method earns its place when the base class also owns an algorithm that must not be duplicated, and the only thing varying is which object that algorithm builds.
  - question: Does Python need this pattern at all?
    answer: Less often, because a class is a value — you can store the class itself in a field and call it. Writing the subclass version is still worth knowing, because an interviewer asking for factory method wants to see the override.
  - question: Where does this show up in a real library?
    answer: Anywhere a base class builds something a subclass must decide. Python's own unittest builds its result object through a method subclasses override, and most web frameworks create their request and response objects the same way.
---

A factory method is an overridable creation step *inside* an algorithm, so a base
class can run a whole process without ever naming the class it builds.

On this page you will learn:

- the two parallel hierarchies this pattern creates, and how to recognise the shape
- why the hole belongs in the algorithm rather than in the caller
- how it differs from the static factory everybody actually means
- when to inject the collaborator instead and skip the pattern entirely

:::syntax
```python
class ExportJob(ABC):
    @abstractmethod
    def create_writer(self) -> Writer: ...   # the factory method

    def run(self, rows: list[Row]) -> str:
        writer = self.create_writer()        # the algorithm calls the hole
        ...
```

An abstract creation step, called by a concrete algorithm that the base class
owns and never duplicates.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Creator (abstract) | `ExportJob` | Owns the algorithm and declares the creation step |
| Concrete creators | `CsvExport`, `MarkdownExport` | Override the creation step, and nothing else |
| Product (interface) | `Writer` | All the algorithm is allowed to call |
| Concrete products | `CsvWriter`, `MarkdownWriter` | One per creator |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| An algorithm that must not be duplicated, but that has to build an object whose class it should not import | The base class owns the process, only the product varies, and the choice should travel with the type | The subclass would contain nothing but the creation step — pass the collaborator in instead |

## An algorithm that never names its product

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Row:
    name: str
    amount_cents: int


class Writer(Protocol):
    def header(self, columns: list[str]) -> str: ...
    def row(self, values: list[str]) -> str: ...


class CsvWriter:
    def header(self, columns: list[str]) -> str:
        return ",".join(columns)

    def row(self, values: list[str]) -> str:
        return ",".join(values)


class MarkdownWriter:
    def header(self, columns: list[str]) -> str:
        divider = " | ".join("---" for _ in columns)
        return f"| {' | '.join(columns)} |\n| {divider} |"

    def row(self, values: list[str]) -> str:
        return f"| {' | '.join(values)} |"


class ExportJob(ABC):
    """Owns the algorithm. Never names a writer."""

    @abstractmethod
    def create_writer(self) -> Writer:
        """The factory method. Subclasses decide the product."""

    def run(self, rows: list[Row]) -> str:
        writer = self.create_writer()
        lines = [writer.header(["name", "amount"])]
        for row in rows:
            lines.append(writer.row([row.name, f"{row.amount_cents / 100:.2f}"]))
        return "\n".join(lines)


class CsvExport(ExportJob):
    def create_writer(self) -> Writer:
        return CsvWriter()


class MarkdownExport(ExportJob):
    def create_writer(self) -> Writer:
        return MarkdownWriter()


ROWS = [Row("cable", 450), Row("adapter", 1200)]
print(CsvExport().run(ROWS))
print()
print(MarkdownExport().run(ROWS))
```

```output
name,amount
cable,4.50
adapter,12.00

| name | amount |
| --- | --- |
| cable | 4.50 |
| adapter | 12.00 |
```

`ExportJob.run` is written once and works for both formats. It contains the
column names, the ordering, the money formatting — everything that must not
differ between exports — and the one thing that does differ is behind a method
a subclass fills in.

## Why it works — the hole is in the right place

Look at what `run` would need in order to build a writer itself. It would need to
know the writer classes, which means importing them, which means the module
holding the algorithm depends on every format that will ever exist. The factory
method removes that import and replaces it with a hole: *something* produces a
writer, and the base class does not care what.

Two consequences follow, and the second is the one worth remembering.

**The base class stays closed while the set of products grows.** A third format
is a third subclass, and `run` is untouched — the open/closed property, obtained
through inheritance rather than through a registry.

**The algorithm and the choice have different owners.** This is the real
difference from simply passing a writer in. With injection, the caller chooses
the writer *and* the algorithm is shared. With a factory method, the subclass
chooses, which means **the choice travels with the type**. `MarkdownExport` is a
thing you can name, store in a list of scheduled jobs, and reconstruct from a
configuration file by name — all without the thing scheduling it knowing that
writers exist at all.

When you do not need that, inject the writer. It is less machinery for the same
result, and the "Common mistakes" section below is mostly about people reaching
for the subclass version when they wanted the parameter version.

```text
  +------------------------+              +-------------------+
  |   <<abstract>>         |   creates    |  <<Protocol>>     |
  |      ExportJob         |- - - - - - ->|      Writer       |
  +------------------------+              +-------------------+
  | run(rows): str         |              | header(columns)   |
  | create_writer(): Writer|              | row(values)       |
  +------------------------+              +-------------------+
        ^            ^                       ^           ^
        |            |                       |           |
  +-----------+  +----------------+   +-----------+  +----------------+
  | CsvExport |  | MarkdownExport |   | CsvWriter |  | MarkdownWriter |
  +-----------+  +----------------+   +-----------+  +----------------+
        |                |                  ^              ^
        +----- creates --|------------------+              |
                         +---------------- creates --------+
```

Two parallel hierarchies, which is the shape to recognise: one of creators, one
of products, and each creator knows exactly one product.

## The static factory, which is what people usually mean

```python
from typing import Protocol


class Writer(Protocol):
    def row(self, values: list[str]) -> str: ...


class CsvWriter:
    def row(self, values: list[str]) -> str:
        return ",".join(values)


class TsvWriter:
    def row(self, values: list[str]) -> str:
        return "\t".join(values)


WRITERS: dict[str, type[Writer]] = {"csv": CsvWriter, "tsv": TsvWriter}


def make_writer(kind: str) -> Writer:
    """A static factory: one function, chosen by argument, no subclassing."""
    try:
        return WRITERS[kind]()
    except KeyError:
        raise ValueError(f"unknown writer: {kind}") from None


print(make_writer("csv").row(["cable", "4.50"]))
print(make_writer("tsv").row(["cable", "4.50"]))
try:
    make_writer("xml")
except ValueError as error:
    print("rejected:", error)
```

```output
cable,4.50
cable	4.50
rejected: unknown writer: xml
```

This is not the Gang of Four factory method, and saying so out loud in an
interview is a point in your favour. It is a *static factory*, and it is usually
the better choice: one function, no hierarchy, and the string it takes is exactly
what arrives from a configuration file or an HTTP parameter.

Note `dict[str, type[Writer]]` — the dictionary holds the **classes**, not
instances. A class is an ordinary value in Python, so the entire pattern is a
dictionary lookup followed by a call. That is the most common honest answer to
"implement a factory in Python".

## The same pattern in Java

```java
import java.util.List;

public class ExportJobs {

    record Row(String name, int amountCents) {}

    interface Writer {
        String header(List<String> columns);
        String row(List<String> values);
    }

    static final class CsvWriter implements Writer {
        public String header(List<String> columns) { return String.join(",", columns); }
        public String row(List<String> values) { return String.join(",", values); }
    }

    static final class MarkdownWriter implements Writer {
        public String header(List<String> columns) {
            String divider = columns.stream().map(c -> "---").reduce((a, b) -> a + " | " + b).orElse("");
            return "| " + String.join(" | ", columns) + " |\n| " + divider + " |";
        }
        public String row(List<String> values) {
            return "| " + String.join(" | ", values) + " |";
        }
    }

    abstract static class ExportJob {
        /** The factory method. Subclasses decide the product. */
        protected abstract Writer createWriter();

        String run(List<Row> rows) {
            Writer writer = createWriter();
            StringBuilder out = new StringBuilder(writer.header(List.of("name", "amount")));
            for (Row row : rows) {
                out.append("\n").append(writer.row(
                    List.of(row.name(), String.format(java.util.Locale.ROOT, "%.2f", row.amountCents() / 100.0))));
            }
            return out.toString();
        }
    }

    static final class CsvExport extends ExportJob {
        protected Writer createWriter() { return new CsvWriter(); }
    }

    static final class MarkdownExport extends ExportJob {
        protected Writer createWriter() { return new MarkdownWriter(); }
    }

    public static void main(String[] args) {
        List<Row> rows = List.of(new Row("cable", 450), new Row("adapter", 1200));
        System.out.println(new CsvExport().run(rows));
        System.out.println();
        System.out.println(new MarkdownExport().run(rows));
    }
}
```

```output
name,amount
cable,4.50
adapter,12.00

| name | amount |
| --- | --- |
| cable | 4.50 |
| adapter | 12.00 |
```

Same output, and two Java-specific notes.

`String.format` is given `Locale.ROOT` on purpose. Without it the decimal
separator comes from the machine's locale, so the same program prints `4,50` on
a large share of the world's computers — a difference that passes every test
written in one country and corrupts the export file in another.

And the Java version cannot take Python's shortcut of storing the class itself.
`Class<? extends Writer>` plus `getDeclaredConstructor().newInstance()` is
possible but gives up compile-time checking, so in Java the registry normally
holds a `Supplier<Writer>` — `Map.of("csv", CsvWriter::new)` — which is a
constructor reference and the closest Java gets to a class as a value.

Three things get called "a factory". Only one of them is this pattern:

| Question | Factory method | Static factory | Injection |
| --- | --- | --- | --- |
| Who chooses the class? | The subclass, by overriding | The argument | The caller, at construction |
| What you write | A creator hierarchy | One function and a registry | A constructor parameter |
| Is it the Gang of Four pattern? | Yes | No | No |
| Can the choice be named and stored? | Yes — `MarkdownExport` is a type | Yes — a string from configuration | No — it is a live object |
| Reach for it when | The base class also owns an algorithm | The choice arrives as a string | You simply need the collaborator |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using a subclass where a parameter would do | You have created a type whose single purpose is to encode an argument | Pass the argument |
| Calling the factory method from the constructor | The overriding subclass may not be initialised yet, so the override reads fields that are still empty | Call it from `run`, not from `__init__` |
| A static factory that keeps growing | Credentials, buffer sizes and retry counts turn it into a composition root wearing a factory's name | Give it a settings object, or move the wiring where it belongs |
| Returning different interfaces from different branches | Every caller must check what it got — the branch you were trying to delete | One return type, or separate functions |
| Confusing it with abstract factory | One factory method creates one product; a family of matching products is a different shape | Use abstract factory when mixing two families would be a bug |

## Practice

A `PaymentProcessor` base class runs validate, charge and receipt in a fixed
order, and each payment provider needs its own HTTP client with its own
authentication. Factory method, static factory, or injection?

### Answer

Injection for the client, and the fixed order stays in the base class as an
ordinary method — no factory at all. The provider's client is configuration that
arrives from outside the class, and a factory method would require a subclass per
provider whose only content is "build my client", which is the first mistake in
the list above. The signal that you want a factory method instead is different:
if the base class needed to create a *fresh* client for every call, because the
object is short-lived or carries per-request state, then it needs a creation step
rather than a stored collaborator — and that step is the factory method.

:::keypoints
- A factory method is an instance method a subclass overrides, called by an algorithm the base class owns.
- The shape to recognise is two parallel hierarchies — creators and products — with each creator knowing exactly one product.
- The base class stays closed while the set of products grows, by inheritance rather than by a registry.
- The choice travels with the type, so a creator can be named, scheduled, and rebuilt from configuration by name.
- The static factory — one function, one registry, chosen by argument — is not this pattern, and is usually the better choice.
- Never call the factory method from a constructor: the override may read fields that are still empty.
:::
