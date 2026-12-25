---
title: Design a food ordering system
description: The order lifecycle, why a line item must carry the price it was bought at, and how a delivery partner gets assigned without two orders claiming the same rider.
kind: lesson
track: lld
block: Design problems
order: 39
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An order line must store the price it was placed at rather than pointing at the menu, or last week's receipts change when the restaurant raises a price. The rest is a lifecycle with legal transitions and a partner assignment that has to be an atomic claim.
faq:
  - question: Why copy the price onto the order line?
    answer: Because an order is a historical record. If the line references the menu item, raising a price rewrites every past receipt, every refund calculation and every report. The menu is current state; the order is what happened.
  - question: Should the order total be stored or computed?
    answer: Computed from the lines, which themselves store frozen prices. That way the total can never disagree with the lines, and there is no field to migrate when tax rules change.
  - question: How is a delivery partner assigned?
    answer: By a strategy — nearest free, highest rated, fewest deliveries today — behind an interface, with the actual claim done atomically so two orders cannot take the same rider.
  - question: What is the usual extension question?
    answer: Scheduled orders, or a partner carrying several orders at once. Batching is the harder one because it turns a single assignment into a routing problem with its own constraints.
---

An order line must store the price it was placed at, rather than pointing at the
menu. Everything else is a lifecycle with legal transitions and an assignment
that has to be an atomic claim.

On this page you will learn:

- why a menu is current state and an order is what happened
- why the total is derived from the lines, and the lines are frozen
- why selecting a delivery partner and removing them must be one operation
- why cancellation is a race against real-world work rather than a status change

:::syntax
```python
@dataclass(frozen=True)
class OrderLine:
    name: str                # COPIED from the menu item
    unit_price_cents: int    # COPIED — not a reference
    quantity: int
```

The menu item is used at the moment of ordering and then forgotten. Keep a
reference instead and raising a price rewrites every past receipt.
:::

| Which is it? | Menu | Order |
| --- | --- | --- |
| What it is | Current state | A historical record |
| Changes when | The restaurant edits it | Never, once placed |
| Price | Today's | The one it was placed at, frozen |

| What is actually graded | The answer |
| --- | --- |
| Whether the line copies or references | Copies. This is the whole problem wearing the costume of a detail |
| Whether the total is stored | No: derived from immutable lines, so it can never disagree with them |
| How a partner is assigned | A strategy behind an interface — and `claim` must choose *and* remove in one operation |
| What makes cancellation special | It races physical work: `CANCELLED` is reachable only from the early states, and anything later is a refund decision |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Is the menu shared with the order, or copied into it? | The question that matters most, and the one that sounds like a detail |
| Who delivers — the restaurant, or a partner pool? | A pool means assignment, which is the concurrency part |
| Can an order be cancelled, and until when? | Decides how many terminal states the lifecycle has, and who absorbs the cost |
| One restaurant per order? | Say yes. Multi-restaurant orders are a different problem |
| Are prices inclusive of tax and delivery? | Decides whether the total is one number or several |

## Entities and relationships

```text
  +---------------+ 1   0..* +----------------+ 1   1..* +------------------+
  |  Restaurant   |*--------*|     Order      |*--------*|    OrderLine     |
  +---------------+          +----------------+          +------------------+
  | menu: {id:Item}|         | id, customer   |          | item_id          |
  +---------------+          | status         |          | name  (COPIED)   |
         |  *-- 0..*         | placed_at      |          | unit_cents(COPIED)|
         v                   | total_cents()  |          | quantity         |
  +---------------+          +----------------+          +------------------+
  |   MenuItem    |                  |  o-- 0..1
  +---------------+                  v
  | id, name      |          +--------------------+     +-------------------+
  | price_cents   |          | DeliveryPartner    |     |  <<Protocol>>     |
  +---------------+          +--------------------+     | AssignmentRule    |
    (CURRENT state)          | id, free: bool     |     | pick(partners,    |
                             +--------------------+     |   order)          |
                                                        +-------------------+
```

The capitalised words are the design. `OrderLine` holds `name` and `unit_cents`
as **copies**, not as a reference to `MenuItem`. The menu is current state; the
order is a record of what happened. They must not be the same object.

## Why it works — an order is history, a menu is state

```python
from dataclasses import dataclass, field
from enum import Enum
from typing import Protocol


class Status(Enum):
    PLACED = "placed"
    ACCEPTED = "accepted"
    PREPARING = "preparing"
    OUT_FOR_DELIVERY = "out for delivery"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


ALLOWED: dict[Status, set[Status]] = {
    Status.PLACED: {Status.ACCEPTED, Status.CANCELLED},
    Status.ACCEPTED: {Status.PREPARING, Status.CANCELLED},
    Status.PREPARING: {Status.OUT_FOR_DELIVERY},
    Status.OUT_FOR_DELIVERY: {Status.DELIVERED},
    Status.DELIVERED: set(),
    Status.CANCELLED: set(),
}


@dataclass
class MenuItem:
    """Current state. Changes whenever the restaurant changes it."""

    id: str
    name: str
    price_cents: int


@dataclass(frozen=True)
class OrderLine:
    """History. The price is COPIED, never looked up again."""

    item_id: str
    name: str
    unit_cents: int
    quantity: int

    @property
    def subtotal_cents(self) -> int:
        return self.unit_cents * self.quantity


@dataclass
class Order:
    id: str
    customer: str
    lines: list[OrderLine] = field(default_factory=list)
    status: Status = Status.PLACED
    partner: str | None = None

    def add(self, item: MenuItem, quantity: int) -> None:
        self.lines.append(OrderLine(item.id, item.name, item.price_cents, quantity))

    def total_cents(self) -> int:
        return sum(line.subtotal_cents for line in self.lines)

    def move_to(self, target: Status) -> str:
        if target not in ALLOWED[self.status]:
            return f"{self.id}: cannot go {self.status.value} -> {target.value}"
        self.status = target
        return f"{self.id}: {target.value}"


class AssignmentRule(Protocol):
    def pick(self, free: list[str], order: Order) -> str | None: ...


class FirstFree(AssignmentRule):
    def pick(self, free: list[str], order: Order) -> str | None:
        return free[0] if free else None


class PartnerPool:
    def __init__(self, partners: list[str], rule: AssignmentRule) -> None:
        self._free = list(partners)
        self._rule = rule

    def claim(self, order: Order) -> str:
        """One operation: choose and remove, so two orders cannot share a rider."""
        chosen = self._rule.pick(self._free, order)
        if chosen is None:
            return f"{order.id}: no partner free"
        self._free.remove(chosen)
        order.partner = chosen
        return f"{order.id}: assigned {chosen}"


burger = MenuItem("m1", "burger", 850)
juice = MenuItem("m2", "juice", 300)

order = Order("ORD-1", "ama")
order.add(burger, 2)
order.add(juice, 1)
print("total at order time:", order.total_cents())

burger.price_cents = 1100                      # the restaurant raises its price
print("menu price now:", burger.price_cents)
print("total still:", order.total_cents())
print("line still says:", order.lines[0].name, order.lines[0].unit_cents)

print(order.move_to(Status.DELIVERED))         # cannot skip ahead
print(order.move_to(Status.ACCEPTED))
print(order.move_to(Status.DELIVERED))         # still cannot

pool = PartnerPool(["rider-a", "rider-b"], FirstFree())
print(pool.claim(order))
second = Order("ORD-2", "bo")
print(pool.claim(second))
print(pool.claim(Order("ORD-3", "cem")))
```

```output
total at order time: 2000
menu price now: 1100
total still: 2000
line still says: burger 850
ORD-1: cannot go placed -> delivered
ORD-1: accepted
ORD-1: cannot go accepted -> delivered
ORD-1: assigned rider-a
ORD-2: assigned rider-b
ORD-3: no partner free
```

Three results in there carry the lesson.

**`total still: 2000` after the menu went to 1100.** The order kept the price it
was placed at. A design where `OrderLine` holds a `MenuItem` reference would now
report 2500, and every receipt, refund and report in the system would have
changed retroactively because a restaurant edited a price. This is the same
reasoning as freezing a currency rate onto an expense: a record of what happened
must not move when current state moves.

**`line still says: burger 850`.** The name is copied as well as the price.
Renaming "burger" to "classic burger" must not rewrite yesterday's receipts
either, and a reference would rewrite both.

**Two transitions were refused by the table rather than by scattered checks.**
`placed -> delivered` and `accepted -> delivered` are simply absent from
`ALLOWED`, so skipping the kitchen is not a rule anybody had to write. Note that
the refusals are not errors: `move_to` reports them and leaves the order alone,
because a restaurant tapping the wrong button is an expected event.

The partner lines show the claim working. `ORD-1` took `rider-a`, `ORD-2` took
`rider-b`, and `ORD-3` was told there was nobody free rather than being given a
rider who was already out.

## Key method signatures

```text
  Order.add(item: MenuItem, quantity: int) -> None      # copies name and price
  Order.total_cents() -> int                            # derived from lines
  Order.move_to(target: Status) -> Result
  AssignmentRule.pick(free: list[str], order: Order) -> str | None
  PartnerPool.claim(order: Order) -> Result             # choose AND remove
```

`add` taking a `MenuItem` and storing scalars is the signature that enforces the
whole design: the menu item is used at the moment of ordering and then forgotten.

`claim` combining selection and removal into one method is deliberate. A
`pick` followed by a separate `assign` is the check-then-act shape that lets two
orders take the same rider.

## Concurrency concerns

| The concern | What goes wrong | The answer |
| --- | --- | --- |
| Partner assignment | Two orders complete at once, one rider is free, both calls return the same name | The last-parking-space shape again: a lock around choose-and-remove, or `UPDATE partners SET order_id = :order WHERE id = :partner AND order_id IS NULL` |
| Status transitions | The restaurant marks `PREPARING` while the customer cancels, and both succeed | Make the transition conditional: `WHERE id = :id AND status = :expected`, so one loses cleanly |
| Cancellation | By the time the cancel arrives the food may be cooked | `CANCELLED` is reachable only from `PLACED` and `ACCEPTED`. Anything later is a refund decision, not a state change |
| Order totals | Nothing | They are derived from immutable lines, so two readers always agree — a direct benefit of the frozen `OrderLine` |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class FoodOrderingDemo {

    enum Status {
        PLACED("placed"), ACCEPTED("accepted"), PREPARING("preparing"),
        OUT_FOR_DELIVERY("out for delivery"), DELIVERED("delivered"),
        CANCELLED("cancelled");

        private final String label;
        Status(String label) { this.label = label; }
        @Override public String toString() { return label; }
    }

    static final Map<Status, Set<Status>> ALLOWED = new EnumMap<>(Status.class);
    static {
        ALLOWED.put(Status.PLACED, Set.of(Status.ACCEPTED, Status.CANCELLED));
        ALLOWED.put(Status.ACCEPTED, Set.of(Status.PREPARING, Status.CANCELLED));
        ALLOWED.put(Status.PREPARING, Set.of(Status.OUT_FOR_DELIVERY));
        ALLOWED.put(Status.OUT_FOR_DELIVERY, Set.of(Status.DELIVERED));
        ALLOWED.put(Status.DELIVERED, Set.of());
        ALLOWED.put(Status.CANCELLED, Set.of());
    }

    /** Current state. Mutable on purpose. */
    static final class MenuItem {
        final String id;
        String name;
        int priceCents;

        MenuItem(String id, String name, int priceCents) {
            this.id = id;
            this.name = name;
            this.priceCents = priceCents;
        }
    }

    /** History. The price is copied, never looked up again. */
    record OrderLine(String itemId, String name, int unitCents, int quantity) {
        int subtotalCents() { return unitCents * quantity; }
    }

    static final class Order {
        final String id;
        final String customer;
        final List<OrderLine> lines = new ArrayList<>();
        Status status = Status.PLACED;
        String partner = null;

        Order(String id, String customer) {
            this.id = id;
            this.customer = customer;
        }

        void add(MenuItem item, int quantity) {
            lines.add(new OrderLine(item.id, item.name, item.priceCents, quantity));
        }

        int totalCents() {
            return lines.stream().mapToInt(OrderLine::subtotalCents).sum();
        }

        String moveTo(Status target) {
            if (!ALLOWED.get(status).contains(target)) {
                return id + ": cannot go " + status + " -> " + target;
            }
            status = target;
            return id + ": " + target;
        }
    }

    interface AssignmentRule {
        String pick(List<String> free, Order order);
    }

    static final class FirstFree implements AssignmentRule {
        public String pick(List<String> free, Order order) {
            return free.isEmpty() ? null : free.get(0);
        }
    }

    static final class PartnerPool {
        private final List<String> free;
        private final AssignmentRule rule;

        PartnerPool(List<String> partners, AssignmentRule rule) {
            this.free = new ArrayList<>(partners);
            this.rule = rule;
        }

        /** Choose and remove in one operation. */
        synchronized String claim(Order order) {
            String chosen = rule.pick(free, order);
            if (chosen == null) { return order.id + ": no partner free"; }
            free.remove(chosen);
            order.partner = chosen;
            return order.id + ": assigned " + chosen;
        }
    }

    public static void main(String[] args) {
        MenuItem burger = new MenuItem("m1", "burger", 850);
        MenuItem juice = new MenuItem("m2", "juice", 300);

        Order order = new Order("ORD-1", "ama");
        order.add(burger, 2);
        order.add(juice, 1);
        System.out.println("total at order time: " + order.totalCents());

        burger.priceCents = 1100;
        System.out.println("menu price now: " + burger.priceCents);
        System.out.println("total still: " + order.totalCents());
        System.out.println("line still says: " + order.lines.get(0).name()
            + " " + order.lines.get(0).unitCents());

        System.out.println(order.moveTo(Status.DELIVERED));
        System.out.println(order.moveTo(Status.ACCEPTED));
        System.out.println(order.moveTo(Status.DELIVERED));

        PartnerPool pool = new PartnerPool(List.of("rider-a", "rider-b"), new FirstFree());
        System.out.println(pool.claim(order));
        System.out.println(pool.claim(new Order("ORD-2", "bo")));
        System.out.println(pool.claim(new Order("ORD-3", "cem")));
    }
}
```

```output
total at order time: 2000
menu price now: 1100
total still: 2000
line still says: burger 850
ORD-1: cannot go placed -> delivered
ORD-1: accepted
ORD-1: cannot go accepted -> delivered
ORD-1: assigned rider-a
ORD-2: assigned rider-b
ORD-3: no partner free
```

Identical output, line for line, including the frozen 850 and the two refused
transitions.

`EnumMap` rather than `HashMap` for the transition table is the small Java win
here: it is backed by an array indexed by ordinal, so lookups are constant time
with no hashing, and it cannot hold a key that is not a `Status`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `OrderLine` holding a reference to `MenuItem` | The defining mistake: prices change, and every historical order silently changes with them | Copy the name and the price onto the line |
| Storing the order total | A second source of truth that can drift from the lines | Derive it |
| Letting any status go to any status | A whole class of bug that a four-line table removes | Declare the legal transitions |
| A `pick` that does not remove | Two orders, one rider | `claim` chooses and removes in one operation |
| The customer's address as a live reference | A customer who moves house changes where last month's order went | It is a snapshot too |
| Treating cancellation as a status like any other | A cancel succeeds after the food is cooked | It races physical work, and needs its own rule about when it is still allowed |

## The extension question

**"A rider carries three orders at once. What changes?"**

Assignment stops being a claim and becomes routing, and saying that plainly is
the first half.

The design change is that `DeliveryPartner` gains a *capacity* and a current
*route* rather than a boolean `free`, and `AssignmentRule.pick` has to consider
whether adding this order to an existing route is acceptable — which means the
rule needs the route, the pickup point and the promised times, not just a list of
names. The interface widens for a real reason, which is the legitimate version of
the thing the interface segregation page warns about.

The part worth volunteering: **batching trades delivery time for rider
efficiency, and the trade is per order, not per system.** Two orders from the same
restaurant going to the same street are nearly free to batch; two from opposite
directions make both customers wait. So the rule needs a rejection path — "no
acceptable batch, assign a fresh rider" — and a system that always batches when
capacity allows will reliably make the second customer angry.

:::keypoints
- A menu is current state; an order is what happened. The line copies the name and the price, never a reference.
- The delivery address is a snapshot too, for exactly the same reason.
- Derive the total from the lines, so it can never disagree with them — and so no reader needs a lock.
- Declare the legal status transitions, and make each transition conditional on the status you expected.
- `claim` must select and remove a partner in one operation, or two orders take the same rider.
- Cancellation races real-world work: allow it only from the early states, and treat anything later as a refund decision.
:::
