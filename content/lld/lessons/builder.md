---
title: Builder: assembling something with many parts
description: Builder exists to kill the four-boolean constructor and the half-built object. Where it earns its place, and why Python needs it far less than Java does.
kind: lesson
track: lld
block: Patterns
order: 14
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A builder collects the parts of an object one call at a time and validates them all at the end, so there is never a half-built object and no constructor with eight parameters. Its two real wins are conditional assembly in a loop and one validation point for rules that span several fields.
faq:
  - question: Does Python need the builder pattern?
    answer: Much less than Java does, because keyword arguments and dataclass defaults already remove the telescoping constructor. What Python still gains is conditional assembly and a single validation point, so use a builder when parts are added in a loop.
  - question: Should the build method return a new object every time?
    answer: Yes, and the result should be immutable. A builder that hands out the same mutable object twice lets a later call change an object someone is already using, which is a bug that is very hard to find.
  - question: Why not just validate in the constructor?
    answer: You still should. The builder validates rules that span several parts before the object exists; the constructor defends the object itself. A frozen dataclass with a post-init check and a builder in front of it are not alternatives.
  - question: What is the difference from a factory?
    answer: A factory decides which class to make in one step. A builder makes one known class in many steps. If the answer to "what type am I creating" is already known and the difficulty is the number of parts, you want a builder.
---

A builder collects an object's parts one call at a time and validates them all at
the end — so there is never a half-built object, and no constructor with eight
parameters.

On this page you will learn:

- how a long constructor and a chain of setters each fail, in different ways
- where the invalid state actually goes, because it does not disappear
- the two cases where a builder genuinely earns its place
- why Python needs it far less than Java does

:::syntax
```python
query = (QueryBuilder("orders")
         .select("id", "total_cents")
         .where("status = 'paid'")
         .limit(10)
         .build())          # the one place cross-field rules are checked
```

Every method returns `self`, which is what makes the chain readable. `build`
validates once and hands back something frozen.
:::

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| A constructor whose parameter list has stopped being readable — and the chain of setters that replaces it, which leaves a window where the object is invalid | Parts arrive one at a time or conditionally, or a rule spans several fields | Three fields and no cross-field rule: write the constructor |

## Assembling a query one call at a time

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Query:
    table: str
    columns: tuple[str, ...]
    filters: tuple[str, ...]
    limit: int | None

    def sql(self) -> str:
        parts = [f"SELECT {', '.join(self.columns)}", f"FROM {self.table}"]
        if self.filters:
            parts.append("WHERE " + " AND ".join(self.filters))
        if self.limit is not None:
            parts.append(f"LIMIT {self.limit}")
        return " ".join(parts)


class QueryBuilder:
    def __init__(self, table: str) -> None:
        self._table = table
        self._columns: list[str] = []
        self._filters: list[str] = []
        self._limit: int | None = None

    def select(self, *columns: str) -> "QueryBuilder":
        self._columns.extend(columns)
        return self

    def where(self, clause: str) -> "QueryBuilder":
        self._filters.append(clause)
        return self

    def limit(self, count: int) -> "QueryBuilder":
        self._limit = count
        return self

    def build(self) -> Query:
        """The one place the rules that span several parts are checked."""
        if not self._columns:
            raise ValueError("a query needs at least one column")
        if self._limit is not None and self._limit <= 0:
            raise ValueError("limit must be positive")
        return Query(self._table, tuple(self._columns), tuple(self._filters), self._limit)


query = (
    QueryBuilder("orders")
    .select("id", "total_cents")
    .where("status = 'paid'")
    .where("total_cents > 1000")
    .limit(10)
    .build()
)
print(query.sql())

# Conditional assembly: this is where a builder genuinely earns its place.
builder = QueryBuilder("orders").select("id")
for status in ("paid", "shipped"):
    builder.where(f"status = '{status}'")
print(builder.build().sql())

try:
    QueryBuilder("orders").build()
except ValueError as error:
    print("rejected:", error)
```

```output
SELECT id, total_cents FROM orders WHERE status = 'paid' AND total_cents > 1000 LIMIT 10
SELECT id FROM orders WHERE status = 'paid' AND status = 'shipped'
rejected: a query needs at least one column
```

Three things to notice. Every method returns `self`, which is what makes the
chain readable. `build` is the only place validation happens. And `Query` is a
frozen dataclass, so once built it cannot be changed.

A caution, since this example writes SQL: a real query builder must bind
parameters rather than paste values into a string. Interpolating a user's input
into `where` is how injection happens, and a builder makes it *easier* to do
accidentally because the string looks like it has been through a process.

## Why it works — there is no moment when the object is wrong

A constructor with many parameters fails in two ways that a builder does not.

**It cannot validate across parts until all parts are present.** "A limit is only
allowed with an order by" is a rule about two fields. In a constructor you can
write that check, but only because the constructor receives everything at once —
and that is precisely why the constructor has nine parameters.

**Setters produce a window where the object is half-built.** The alternative to a
long constructor is usually `q = Query(); q.table = "orders"; q.limit = 10`. Now
there is a period during which the object exists and is invalid, and any code
that sees it during that period is working with nonsense. Worse, the object can
never be immutable, because the setters have to stay.

The builder closes both: parts accumulate on a throwaway object that nobody else
holds, the rules are checked once at the end, and what comes out is finished and
frozen. **The invalid state still exists — it has just been moved into an object
whose only job is to be temporarily invalid.** That is the trade, and it is a
good one, because the builder is never passed to anybody.

The three ways to assemble something, compared:

| Question | Long constructor | Chain of setters | Builder |
| --- | --- | --- | --- |
| Can it validate across fields? | Yes — which is exactly why it has nine parameters | No: the method may change after the body was set | Yes, once, in `build()` |
| Is there a window where the object is invalid? | No | Yes, and anybody holding it can see it | Yes — but only inside a throwaway nobody else holds |
| Can the product be immutable? | Yes | No: the setters have to stay | Yes |
| Adding parts conditionally, in a loop | Awkward | Natural | Natural |

## Python has most of this already

Keyword arguments and defaults remove the telescoping constructor on their own:

```python
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Query:
    table: str
    columns: tuple[str, ...]
    filters: tuple[str, ...] = ()
    limit: int | None = None

    def __post_init__(self) -> None:
        if not self.columns:
            raise ValueError("a query needs at least one column")
        if self.limit is not None and self.limit <= 0:
            raise ValueError("limit must be positive")

    def sql(self) -> str:
        parts = [f"SELECT {', '.join(self.columns)}", f"FROM {self.table}"]
        if self.filters:
            parts.append("WHERE " + " AND ".join(self.filters))
        if self.limit is not None:
            parts.append(f"LIMIT {self.limit}")
        return " ".join(parts)


print(Query(table="orders", columns=("id",), limit=5).sql())
print(Query(table="orders", columns=("id", "total_cents"), filters=("status = 'paid'",)).sql())

try:
    Query(table="orders", columns=())
except ValueError as error:
    print("rejected:", error)
```

```output
SELECT id FROM orders LIMIT 5
SELECT id, total_cents FROM orders WHERE status = 'paid'
rejected: a query needs at least one column
```

Four lines of dataclass, validation in `__post_init__`, call sites that read like
the builder's chain did. For a fixed set of parts this is the better answer, and
offering it in an interview shows you know what the pattern was compensating for.

The builder still wins when parts arrive **one at a time and conditionally** —
the loop in the first example. Writing that with keyword arguments means building
a tuple of filters separately and passing it at the end, which is a builder with
no name.

## The same pattern in Java

Java has no keyword arguments and no defaults, so this is where builder is not
optional — it is how the standard library does it too.

```java
import java.util.ArrayList;
import java.util.List;

public class QueryBuilderDemo {

    record Query(String table, List<String> columns, List<String> filters, Integer limit) {
        /** Compact constructor: the object defends itself, even so. */
        Query {
            if (columns.isEmpty()) {
                throw new IllegalArgumentException("a query needs at least one column");
            }
            columns = List.copyOf(columns);
            filters = List.copyOf(filters);
        }

        String sql() {
            StringBuilder out = new StringBuilder("SELECT " + String.join(", ", columns))
                .append(" FROM ").append(table);
            if (!filters.isEmpty()) {
                out.append(" WHERE ").append(String.join(" AND ", filters));
            }
            if (limit != null) {
                out.append(" LIMIT ").append(limit);
            }
            return out.toString();
        }
    }

    static final class Builder {
        private final String table;
        private final List<String> columns = new ArrayList<>();
        private final List<String> filters = new ArrayList<>();
        private Integer limit;

        Builder(String table) { this.table = table; }

        Builder select(String... names) { columns.addAll(List.of(names)); return this; }
        Builder where(String clause) { filters.add(clause); return this; }
        Builder limit(int count) { this.limit = count; return this; }

        Query build() {
            if (limit != null && limit <= 0) {
                throw new IllegalArgumentException("limit must be positive");
            }
            return new Query(table, columns, filters, limit);
        }
    }

    public static void main(String[] args) {
        System.out.println(new Builder("orders")
            .select("id", "total_cents")
            .where("status = 'paid'")
            .where("total_cents > 1000")
            .limit(10)
            .build().sql());

        Builder builder = new Builder("orders").select("id");
        for (String status : List.of("paid", "shipped")) {
            builder.where("status = '" + status + "'");
        }
        System.out.println(builder.build().sql());

        try {
            new Builder("orders").build();
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
SELECT id, total_cents FROM orders WHERE status = 'paid' AND total_cents > 1000 LIMIT 10
SELECT id FROM orders WHERE status = 'paid' AND status = 'shipped'
rejected: a query needs at least one column
```

The `Query { ... }` block with no parameter list is a record's compact
constructor, and it is doing two jobs worth copying. It validates, so the record
defends itself even if somebody bypasses the builder. And it reassigns `columns`
and `filters` to `List.copyOf(...)`, which is the defensive copy: without it, the
caller still holds the `ArrayList` that went in and can change the contents of a
supposedly immutable record afterwards.

That copy is the most commonly forgotten line in a Java builder, and it is the
kind of detail an interviewer notices.

:::warning
The most commonly forgotten line in a builder is the defensive copy.
`tuple(self._columns)` in Python and `List.copyOf(columns)` in Java stop the
caller still holding the mutable list that went in. Without it, a "frozen"
product can be changed from outside after it was built.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A builder that returns a mutable object | The half-built window is back, just later | `build()` must return something frozen |
| Reusing a builder after `build()` | The second product quietly includes filters added for the first | Forbid reuse, or have `build()` copy everything |
| No validation at all | A `build` that only calls the constructor is a chain of setters with a nicer name | The cross-field checks are the reason the pattern exists |
| Forgetting the defensive copy | The caller still holds the list that went in, and can append to a supposedly immutable product | `tuple(...)` on the way out, or `List.copyOf(...)` in Java |
| Building it before you need it | Three fields wrapped in a fluent chain in any language | Write the constructor; add the builder when the parameter list stops being readable or the first cross-field rule appears |

## Practice

An HTTP request needs a method, a URL, optional headers, an optional body, and a
rule: a body is not allowed with GET. Where does that rule go?

### Answer

In `build()`, because it is a rule about two parts and neither part alone can
check it. The method setter cannot reject it — the body may not have been added
yet — and the body setter cannot either, because the method may change
afterwards. That is the signature of a rule that belongs at the end, and it is
the clearest small example of what a builder buys you over a chain of setters.
Keep a second check in the request's own constructor as well: the builder
protects the usual path, and the constructor protects the object from everybody
who did not use it.

:::keypoints
- A builder accumulates parts on a throwaway object and validates them once, so nothing half-built is ever handed out.
- The invalid state has not gone — it moved into an object whose only job is to be temporarily invalid, and which nobody else holds.
- `build()` is where rules spanning several fields belong, because no single setter can check them.
- Keep validation in the product's own constructor too: the builder protects the usual path, the constructor protects the object from everybody else.
- Copy collections on the way out, or a frozen product can still be changed by whoever passed the list in.
- In Python, keyword arguments and dataclass defaults already remove the telescoping constructor — reach for a builder when parts arrive in a loop.
:::
