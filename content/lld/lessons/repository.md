---
title: Repository: a collection that hides a database
description: The interface should read like a collection of domain objects, not like SQL. Why a generic find_by method undoes the pattern, and where the aggregate boundary goes.
kind: lesson
track: lld
block: Patterns
order: 25
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A repository offers a collection-like interface over stored domain objects, so policy code reads and writes objects instead of rows. Its method names must come from the domain, because a generic query method leaks the storage language back through the interface and takes the benefit away.
faq:
  - question: Why is a generic find_by method a problem?
    answer: Because the caller then has to express its question in the storage layer's language, so the repository stops hiding anything. It also makes the N+1 query pattern the path of least resistance, since filtering in the caller looks the same as filtering in the database.
  - question: How many repositories should I have?
    answer: One per aggregate — the object that owns a consistency boundary — not one per table. An order and its lines are saved and loaded together, so there is an order repository and no line repository.
  - question: Is this not just a data access object?
    answer: A DAO mirrors a table and speaks in rows. A repository mirrors a collection of domain objects and speaks in objects. The distinction shows up in the method names: insert and selectById against save and the domain question you actually asked.
  - question: What about transactions?
    answer: A repository does not solve them. Two repositories saving in one transaction need something above both of them — a unit of work that owns the transaction and that the repositories enlist in. Saying so is a good answer when an interviewer probes.
---

A repository offers a collection-like interface over stored domain objects, so
policy code reads and writes **objects** instead of rows.

On this page you will learn:

- why the method names must come from the domain, not from the storage layer
- why a generic `find_by` undoes the entire pattern
- where the aggregate boundary goes, and the symptom of getting it wrong in either direction
- why a repository does not give you transactions

:::syntax
```python
class OrderRepository(Protocol):
    def add(self, order: Order) -> None: ...
    def get(self, order_id: str) -> Order | None: ...
    def unpaid_over(self, cents: int) -> list[Order]: ...   # a DOMAIN question
```

One method per question the application actually asks. That feels like a lot of
methods, and it is exactly the right number.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Repository interface | `OrderRepository` | Declared by the policy, in the policy's vocabulary |
| Implementations | `InMemoryOrders`, `SqlOrders` | One real, one a complete working substitute — not a mock |
| Policy | `chase_debtors` | Pure logic over the interface, testable in a millisecond |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| Query logic spread across callers, so there is no single place to make a question fast and no way to test a rule without a database | There are domain questions worth naming, and the policy must be testable without infrastructure | It would be one thin method per table with no rules above it — then it is a data access object, so call it one |

:::warning
A repository with a generic `find_by(criteria)` or `query()` method is a database
connection with extra steps. The caller then phrases its question in the storage
layer's vocabulary, so nothing is hidden — and because `find_by({})` plus a
filter is as easy to write as a precise query, N+1 becomes the default.
:::

## One policy, two implementations

```python
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Order:
    id: str
    customer: str
    total_cents: int
    status: str


class OrderRepository(Protocol):
    """Reads like a collection. Every name comes from the domain."""

    def add(self, order: Order) -> None: ...
    def get(self, order_id: str) -> Order | None: ...
    def unpaid_over(self, cents: int) -> list[Order]: ...


def _unpaid_over(rows: dict[str, Order], cents: int) -> list[Order]:
    matching = (
        order
        for order in rows.values()
        if order.status == "unpaid" and order.total_cents > cents
    )
    return sorted(matching, key=lambda order: order.id)


class InMemoryOrders:
    def __init__(self) -> None:
        self._rows: dict[str, Order] = {}

    def add(self, order: Order) -> None:
        self._rows[order.id] = order

    def get(self, order_id: str) -> Order | None:
        return self._rows.get(order_id)

    def unpaid_over(self, cents: int) -> list[Order]:
        return _unpaid_over(self._rows, cents)


class SqlOrders:
    """Same interface. Records the statements it would send."""

    def __init__(self) -> None:
        self._rows: dict[str, Order] = {}
        self.statements: list[str] = []

    def add(self, order: Order) -> None:
        self.statements.append("INSERT INTO orders VALUES (?, ?, ?, ?)")
        self._rows[order.id] = order

    def get(self, order_id: str) -> Order | None:
        self.statements.append("SELECT * FROM orders WHERE id = ?")
        return self._rows.get(order_id)

    def unpaid_over(self, cents: int) -> list[Order]:
        self.statements.append(
            "SELECT * FROM orders WHERE status = 'unpaid' AND total_cents > ? ORDER BY id"
        )
        return _unpaid_over(self._rows, cents)


def chase_debtors(orders: OrderRepository, threshold_cents: int) -> list[str]:
    """Policy. It asks one question and never mentions storage."""
    return [
        f"{order.customer} owes {order.total_cents}"
        for order in orders.unpaid_over(threshold_cents)
    ]


SAMPLE = [
    Order("A-1", "ada", 2500, "unpaid"),
    Order("A-2", "lin", 900, "unpaid"),
    Order("A-3", "kofi", 4000, "paid"),
    Order("A-4", "mei", 7000, "unpaid"),
]

for repository in (InMemoryOrders(), SqlOrders()):
    for order in SAMPLE:
        repository.add(order)
    print(type(repository).__name__, chase_debtors(repository, 1000))

sql = SqlOrders()
for order in SAMPLE:
    sql.add(order)
chase_debtors(sql, 1000)
print("statements sent:", len(sql.statements))
print("the read:", sql.statements[-1])
```

```output
InMemoryOrders ['ada owes 2500', 'mei owes 7000']
SqlOrders ['ada owes 2500', 'mei owes 7000']
statements sent: 5
the read: SELECT * FROM orders WHERE status = 'unpaid' AND total_cents > ? ORDER BY id
```

Identical answers from both, and the reason to care is the first line: that result
was produced with no database. The same test that proves the debt-chasing rule
runs in a millisecond.

## Why it works — the question is asked once, in the domain's words

The method is called `unpaid_over`, not `find_by`. That choice is the whole
pattern, and three things follow from it.

**The question is answered where the data is.** `unpaid_over` becomes one
`WHERE` clause. The alternative — `all()` followed by filtering in Python —
transfers every order in the system to answer a question about four of them, and
the code looks perfectly reasonable.

**There is one place to make it fast.** When "unpaid over a threshold" gets slow,
the fix is an index, and the one query that needs it is named in one method. With
filtering spread across callers there is no single query to optimise.

**The policy becomes testable without infrastructure.** `chase_debtors` is pure
logic over an interface, so `InMemoryOrders` is a complete substitute — not a
mock with expectations, a real working implementation.

Now the trap, because it is the most common way this pattern is implemented and
then wasted:

```text
  class OrderRepository(Protocol):
      def find_by(self, criteria: dict) -> list[Order]: ...
      def query(self) -> QueryBuilder: ...
```

Both look flexible and both undo the point. The caller now has to phrase its
question in the storage layer's vocabulary, so the storage layer is no longer
hidden — swap in a document database and every caller changes. And because
`find_by({})` followed by a Python filter is just as easy to write as a precise
query, N+1 becomes the default. **A repository with a generic query method is a
database connection with extra steps.**

The right instinct is uncomfortable at first: a repository grows one method per
question the application actually asks. That feels like a lot of methods, and it
is exactly the right number — each one is a question someone needs answered, and
the list of them is a useful description of what the application does.

```text
       policy (chase_debtors)
               |
               | asks a DOMAIN question
               v
     +--------------------------+
     |   OrderRepository        |   add / get / unpaid_over
     +--------------------------+
          ^                 ^
          |                 |
  +----------------+  +--------------+
  | InMemoryOrders |  |  SqlOrders   |   same questions,
  +----------------+  +--------------+   different machinery
       (tests)            (production)
```

## Where the boundary goes

One repository per **aggregate**, which is the object that owns a consistency
rule — not one per table.

An order and its lines are saved together, validated together, and are never
individually meaningful: "the total must equal the sum of the lines" is a rule
spanning both. So there is an `OrderRepository` whose `get` returns a whole order
with its lines, and there is no `OrderLineRepository` at all. A customer, by
contrast, has its own identity and lifecycle, so it gets its own repository and
orders refer to it by id.

Getting this wrong in either direction has a recognisable symptom. Too many
repositories and the rules end up in service classes stitching pieces together,
because no object owns them. Too few and one repository loads half the database
to answer anything.

| Getting the boundary wrong | Symptom |
| --- | --- |
| Too many repositories — one per table | The rules end up in service classes stitching pieces together, because no object owns them |
| Too few | One repository loads half the database to answer anything |
| Right: one per aggregate | `OrderRepository.get` returns a whole order with its lines, and there is no `OrderLineRepository` at all |

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class OrderRepositories {

    record Order(String id, String customer, int totalCents, String status) {}

    interface OrderRepository {
        void add(Order order);
        Optional<Order> get(String id);
        List<Order> unpaidOver(int cents);
    }

    static List<Order> filterUnpaid(Map<String, Order> rows, int cents) {
        return rows.values().stream()
            .filter(order -> order.status().equals("unpaid") && order.totalCents() > cents)
            .sorted(Comparator.comparing(Order::id))
            .toList();
    }

    static final class InMemoryOrders implements OrderRepository {
        private final Map<String, Order> rows = new LinkedHashMap<>();

        public void add(Order order) { rows.put(order.id(), order); }
        public Optional<Order> get(String id) { return Optional.ofNullable(rows.get(id)); }
        public List<Order> unpaidOver(int cents) { return filterUnpaid(rows, cents); }
    }

    static final class SqlOrders implements OrderRepository {
        private final Map<String, Order> rows = new LinkedHashMap<>();
        final List<String> statements = new ArrayList<>();

        public void add(Order order) {
            statements.add("INSERT INTO orders VALUES (?, ?, ?, ?)");
            rows.put(order.id(), order);
        }

        public Optional<Order> get(String id) {
            statements.add("SELECT * FROM orders WHERE id = ?");
            return Optional.ofNullable(rows.get(id));
        }

        public List<Order> unpaidOver(int cents) {
            statements.add(
                "SELECT * FROM orders WHERE status = 'unpaid' AND total_cents > ? ORDER BY id");
            return filterUnpaid(rows, cents);
        }
    }

    static List<String> chaseDebtors(OrderRepository orders, int thresholdCents) {
        return orders.unpaidOver(thresholdCents).stream()
            .map(order -> order.customer() + " owes " + order.totalCents())
            .toList();
    }

    static final List<Order> SAMPLE = List.of(
        new Order("A-1", "ada", 2500, "unpaid"),
        new Order("A-2", "lin", 900, "unpaid"),
        new Order("A-3", "kofi", 4000, "paid"),
        new Order("A-4", "mei", 7000, "unpaid"));

    public static void main(String[] args) {
        for (OrderRepository repository : List.of(new InMemoryOrders(), new SqlOrders())) {
            SAMPLE.forEach(repository::add);
            System.out.println(repository.getClass().getSimpleName()
                + " " + chaseDebtors(repository, 1000));
        }

        SqlOrders sql = new SqlOrders();
        SAMPLE.forEach(sql::add);
        chaseDebtors(sql, 1000);
        System.out.println("statements sent: " + sql.statements.size());
        System.out.println("the read: " + sql.statements.get(sql.statements.size() - 1));
    }
}
```

```output
InMemoryOrders [ada owes 2500, mei owes 7000]
SqlOrders [ada owes 2500, mei owes 7000]
statements sent: 5
the read: SELECT * FROM orders WHERE status = 'unpaid' AND total_cents > ? ORDER BY id
```

`Optional<Order>` rather than a nullable return is worth adopting: it forces the
caller to say what happens when the order is absent, which is the case that
otherwise reaches production as a `NullPointerException`.

Java's ecosystem makes one mistake very easy here. Spring Data generates a
repository from an interface, and it is tempting to extend `JpaRepository`, which
arrives with `findAll`, `delete`, `flush` and a query-by-example method. That is
the generic repository, inherited. Declare your own narrow interface with the
questions you actually ask, and let the generated one be an implementation
detail behind it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning rows or ORM entities | Callers receive something with a `save()` on it, so they call it, and the repository is no longer the only writer | Return domain objects the caller cannot persist |
| A method per table instead of per aggregate | Loading an order and then separately loading its lines leaves "the total equals the sum of the lines" with nowhere to live | One repository per aggregate — per consistency boundary |
| Query logic in the caller | `orders.all()` and then a filter: a full table scan waiting for the table to grow | Name the question as a method and answer it where the data is |
| Sort and page parameters on every method | That is a query builder again, wearing the repository's name | Pass paging only where paging is genuinely a domain concern |
| Expecting it to give you transactions | Two repositories, two saves, and a crash between them leaves inconsistent data | A unit of work sits above both, owns the transaction, and the repositories enlist in it |

## Practice

A report needs the ten customers with the highest unpaid totals, across a
million orders. Does that go on the repository?

### Answer

Yes — as a named method such as `top_debtors(limit)`, returning a small result
type rather than `Order` objects. Two reasons an interviewer is looking for.
First, the work must happen in the database: a `GROUP BY` with an `ORDER BY` and
a `LIMIT` returns ten rows, while any version that loads orders to aggregate them
in application code moves a million rows to compute ten. Second, the result is
not an order and should not pretend to be — it is a customer and a sum, so give
it its own small read type. This is the point where many designs introduce a
separate read path alongside the repository, because reporting questions and
domain questions genuinely have different shapes, and saying that out loud is a
strong finish to the answer.

:::keypoints
- The interface should read like a collection of domain objects, never like SQL.
- Name the question — `unpaid_over`, not `find_by` — so it is answered where the data is and there is one place to make it fast.
- A generic query method hands the storage vocabulary back to the caller and makes N+1 the path of least resistance.
- One repository per aggregate, not per table: the order and its lines are loaded and saved together.
- The in-memory implementation is a complete working substitute, which is what makes the policy testable in a millisecond.
- Transactions are not the repository's job — a unit of work above it owns them.
:::
