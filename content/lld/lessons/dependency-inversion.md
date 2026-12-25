---
title: Dependency inversion: who owns the interface
description: The inversion is in the source dependency, not the call. Why the abstraction must live with the policy, and what changes the day you move it there.
kind: lesson
track: lld
block: Principles
order: 5
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: High-level policy must not depend on low-level detail; both depend on an abstraction, and the abstraction is owned by the policy. The call still runs downwards at run time — only the source-code dependency at the module boundary is reversed, which is exactly what the word inversion means.
faq:
  - question: What exactly is inverted?
    answer: The source-code dependency at the module boundary. Before, the policy module imports the database module. After, the database module imports the policy module's interface. At run time the policy still calls the database, so the call direction never changes.
  - question: Do I need a dependency injection framework for this?
    answer: No. Passing collaborators into the constructor is the whole technique. A framework only automates the wiring when there are many objects; it is not what makes the dependency inverted.
  - question: Should every dependency be inverted?
    answer: Only the volatile ones. Inverting the standard library buys nothing, because it does not change and does not need faking. Invert what talks to a network, a disk, a clock, or a third party.
  - question: How do I tell a good abstraction from a leaky one?
    answer: Read the method names. If they are execute_sql and smtp_send, the detail has leaked through the interface and swapping the implementation will still change the policy. The names should be in the policy's own vocabulary — save, notify, charge.
---

High-level policy must not depend on low-level detail. Both depend on an
abstraction — and the abstraction is owned by the policy.

On this page you will learn:

- what exactly is inverted, and why the direction of the *call* never changes
- the three things that change the moment the arrow at the boundary turns round
- how to tell a real abstraction from one shaped like its implementation
- what a composition root is, and why it is allowed to import everything

:::syntax
```python
class Notifier(Protocol):                           # declared BY the policy
    def notify(self, address: str, text: str) -> None: ...

class PlaceOrder:
    def __init__(self, notifier: Notifier) -> None:  # received, never built
        self._notifier = notifier
```

The policy names the shape it needs and is handed an implementation. It never
constructs one.
:::

| At the module boundary | Before | After |
| --- | --- | --- |
| Source-code dependency | Policy imports the detail | Detail imports the policy's interface |
| The call, at run time | Policy calls the detail | Policy calls the detail — unchanged |
| Who owns the interface | Nobody: there is none | The policy |
| Testing the rules | Needs a mail server | Needs nothing |
| A driver upgrade | Re-reads and re-tests the policy | Stops at the module that wraps the driver |

## The policy that builds its own details

```python
class EmailClient:
    def __init__(self, host: str, port: int) -> None:
        self.host = host
        self.port = port

    def send(self, address: str, text: str) -> str:
        return f"[{self.host}:{self.port}] -> {address}: {text}"


class PlaceOrder:
    """High-level policy that reaches down and constructs its own tools."""

    def __init__(self) -> None:
        self._email = EmailClient("smtp.example.com", 587)
        self._rows: list[str] = []

    def __call__(self, order_id: str, address: str) -> str:
        self._rows.append(order_id)
        return self._email.send(address, f"Order {order_id} received")


print(PlaceOrder()("A-1", "ada@example.com"))
```

```output
[smtp.example.com:587] -> ada@example.com: Order A-1 received
```

This runs, and the rule it enforces — record the order, then tell the customer —
is correct. The problem is that there is now no way to exercise that rule without
a mail server, and no way to send by any other channel without editing the rule.

## Why it works — the arrow at the boundary turns round

Draw the first version and every arrow points the same way:

```text
  BEFORE                        AFTER

  +----------------+            +---------------------------------+
  |   PlaceOrder   | policy     | policy module                   |
  +----------------+            |                                 |
          |                     |  PlaceOrder --uses--> Notifier  |
          | imports,            |                      <<Protocol>>|
          | constructs          +---------------------------------+
          v                                       ^
  +----------------+                              | implements
  |  EmailClient   | detail            +---------------------+
  +----------------+                   | detail module       |
                                       |   SmtpNotifier      |
                                       +---------------------+
```

In the "after" picture the policy module imports nothing from the detail module,
and the detail module imports the policy's interface. **At run time, `PlaceOrder`
still calls `SmtpNotifier`.** Only the source dependency moved. That is the
entire content of the word "inversion", and it is the part most explanations
leave out.

Three concrete things change the moment the arrow turns.

**The policy becomes testable with no infrastructure.** Not "easier to test" —
testable at all, in milliseconds, with no network, no container, no cleanup.

**The detail layer becomes replaceable without reading the policy.** Whoever
writes the second notifier reads one Protocol with one method, not the ordering
rules.

**The policy stops being rebuilt when the detail changes.** The blast radius of
a database driver upgrade now stops at the module that wraps the driver.

Here is the inverted version, with a fake standing in for both details:

```python
from dataclasses import dataclass
from typing import Protocol


# --- policy layer: it declares the interfaces it needs -------------------
@dataclass(frozen=True)
class Order:
    id: str
    email: str
    total_cents: int


class OrderStore(Protocol):
    def save(self, order: Order) -> None: ...
    def count(self) -> int: ...


class Notifier(Protocol):
    def notify(self, address: str, text: str) -> None: ...


class PlaceOrder:
    """Knows the rules. Knows nothing about SQL or SMTP."""

    def __init__(self, store: OrderStore, notifier: Notifier) -> None:
        self._store = store
        self._notifier = notifier

    def __call__(self, order: Order) -> str:
        if order.total_cents <= 0:
            raise ValueError("order total must be positive")
        self._store.save(order)
        self._notifier.notify(order.email, f"Order {order.id} received")
        return order.id


# --- detail layer: it implements the policy's interfaces -----------------
class InMemoryOrderStore:
    def __init__(self) -> None:
        self._rows: list[Order] = []

    def save(self, order: Order) -> None:
        self._rows.append(order)

    def count(self) -> int:
        return len(self._rows)


class RecordingNotifier:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []

    def notify(self, address: str, text: str) -> None:
        self.sent.append((address, text))


store = InMemoryOrderStore()
notifier = RecordingNotifier()
place_order = PlaceOrder(store, notifier)

print("id:", place_order(Order("A-1", "ada@example.com", 2500)))
print("rows:", store.count())
print("sent:", notifier.sent)

try:
    place_order(Order("A-2", "lin@example.com", 0))
except ValueError as error:
    print("rejected:", error)
print("rows after rejection:", store.count())
```

```output
id: A-1
rows: 1
sent: [('ada@example.com', 'Order A-1 received')]
rejected: order total must be positive
rows after rejection: 1
```

That last line is the one worth noticing. It checks a real rule — a rejected
order writes nothing — and it needed no database to check it. Before the
inversion, that assertion was not reachable from a unit test at all.

## The same design in Java

This is the arrangement Java frameworks are built around — the interfaces are
often called ports and the implementations adapters.

```java
import java.util.ArrayList;
import java.util.List;

public class OrderPolicy {

    record Order(String id, String email, int totalCents) {}

    // --- policy layer: it declares the interfaces it needs ---
    interface OrderStore {
        void save(Order order);
        int count();
    }

    interface Notifier {
        void notify(String address, String text);
    }

    static final class PlaceOrder {
        private final OrderStore store;
        private final Notifier notifier;

        PlaceOrder(OrderStore store, Notifier notifier) {
            this.store = store;
            this.notifier = notifier;
        }

        String place(Order order) {
            if (order.totalCents() <= 0) {
                throw new IllegalArgumentException("order total must be positive");
            }
            store.save(order);
            notifier.notify(order.email(), "Order " + order.id() + " received");
            return order.id();
        }
    }

    // --- detail layer: it implements the policy's interfaces ---
    static final class InMemoryOrderStore implements OrderStore {
        private final List<Order> rows = new ArrayList<>();
        public void save(Order order) { rows.add(order); }
        public int count() { return rows.size(); }
    }

    static final class RecordingNotifier implements Notifier {
        final List<String> sent = new ArrayList<>();
        public void notify(String address, String text) { sent.add(address + " | " + text); }
    }

    public static void main(String[] args) {
        InMemoryOrderStore store = new InMemoryOrderStore();
        RecordingNotifier notifier = new RecordingNotifier();
        PlaceOrder placeOrder = new PlaceOrder(store, notifier);

        System.out.println("id: " + placeOrder.place(new Order("A-1", "ada@example.com", 2500)));
        System.out.println("rows: " + store.count());
        System.out.println("sent: " + notifier.sent);

        try {
            placeOrder.place(new Order("A-2", "lin@example.com", 0));
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
        System.out.println("rows after rejection: " + store.count());
    }
}
```

```output
id: A-1
rows: 1
sent: [ada@example.com | Order A-1 received]
rejected: order total must be positive
rows after rejection: 1
```

Two things differ from the Python, and both are worth knowing before an
interview.

**Java makes the direction visible in the file layout.** Put `OrderStore` in
the policy package and the detail package has an `import` of the policy, which
you can see. Python's Protocols are satisfied structurally, so a class can
satisfy an interface it never imports — convenient, and it means the arrow is
not visible in the imports at all. If you are arguing about dependency
direction in a Python codebase, you have to read the type hints.

**The constructor is the whole framework.** Spring, Guice and the rest do
exactly what the three lines in `main` do, with the wiring moved into
configuration. The principle is the constructor taking interfaces; the
framework is only a labour-saving device on top of it.

Not every dependency is worth inverting:

| Dependency | Invert it? | Why |
| --- | --- | --- |
| A mail server, a payment provider, a network call | Yes | Volatile, and you cannot test the rules against it |
| The clock, random numbers, generated identifiers | Yes | Perfectly stable, but the answer is unpredictable |
| A disk, or a third party's API | Yes | Slow, and it fails in ways you need to simulate |
| `math`, `json`, `list` | No | It will not change and does not need faking |

:::tip
Judge an abstraction by its method names. `execute_sql` and `smtp_send` mean the
detail has leaked through the interface and swapping the implementation will
still change the policy. `save`, `notify` and `charge` are in the policy's own
vocabulary — which is the test.
:::

## The composition root

Somebody still has to say which implementation is real. That place is called the
composition root: usually the entry point, one file, allowed to import
everything.

```text
  main.py  (composition root — imports both layers on purpose)
      |
      |  PlaceOrder(PostgresOrderStore(dsn), SmtpNotifier(host, port))
      v
  policy module  <------ implements ------  detail module
```

This is not a loophole. Concentrating the wiring in one place is the point: every
other module gets to be ignorant, and when you want to know what is actually
plugged in, there is exactly one file to read.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Defining the interface in the detail package | The policy imports `email/`, so the arrow never turned — inverted on the diagram, not in the imports | The interface belongs where it is used |
| An abstraction shaped like the implementation | `Database.execute(sql)` lets you swap one SQL database for another and nothing else | `OrderStore.save(order)`, in the policy's vocabulary |
| Reaching for the dependency instead of receiving it | `Registry.get("store")` in the constructor is the same coupling, now invisible in the signature | List every collaborator in the constructor |
| Inverting stable dependencies | Permanent indirection against something that will not change and needs no fake | Invert what is volatile or unpredictable |
| Letting the interface grow to fit a second implementation | `set_subject()` appears on `Notifier` because the SMS version wanted it | Interfaces should get narrower as you learn, not wider |

## Practice

A `MonthlyReport` class calls `datetime.now()` directly to decide which month to
report. `datetime` is part of the standard library and will not change. Is that a
dependency inversion problem?

### Answer

Not a stability problem — a determinism one, and the repair is the same. Nothing
about `datetime` will change, but `now()` returns a different value on every
call, so the class cannot be tested for "the last day of a month" without waiting
for one. Pass in a `Clock` with a `now()` method, which is one Protocol and one
real implementation that calls `datetime.now()`. The same reasoning applies to
random numbers, generated identifiers and the file system: inject anything whose
answer you cannot predict, even when the thing providing it is perfectly stable.
A related trap is worth knowing: read the clock once and store the result at
start-up, and a long-running process will serve yesterday's date for ever.

:::keypoints
- Only the source-code dependency at the module boundary is inverted. At run time the policy still calls the detail.
- The abstraction is owned by the policy, so it lives in the policy's module.
- A constructor that takes interfaces is the whole technique; a framework only automates the wiring.
- Invert what is volatile or unpredictable — the network, the clock, the identifiers — not the standard library.
- Judge an abstraction by its method names: the policy's vocabulary, never the implementation's.
- One composition root imports both layers on purpose, so every other module gets to stay ignorant.
:::
