---
title: Facade: one door into a complicated subsystem
description: A facade hides a sequence, not a class. Why the ordering and the undo step are the real content, and the line between a facade and a god object.
kind: lesson
track: lld
block: Patterns
order: 19
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A facade gives one simple entry point to a subsystem that takes several correctly ordered steps. What it really hides is the ordering and the compensation when a step fails — not the classes, which stay available to anyone who needs them directly.
faq:
  - question: How is a facade different from an adapter?
    answer: An adapter matches an interface that already exists, so its shape is dictated to it. A facade invents a new and simpler interface over several objects. Adapter solves incompatibility; facade solves complexity.
  - question: Should a facade be the only way into the subsystem?
    answer: No. That is the difference between a facade and a wall. The pieces stay public so an unusual caller — a migration, an admin tool, a report — can use them directly without the facade growing a method for every special case.
  - question: When does a facade become a god object?
    answer: When it starts holding state, or when its methods stop being sequences of other people's calls and start containing rules of their own. A facade with fifteen methods and a cache is no longer hiding complexity, it is hoarding it.
  - question: Does a facade add behaviour?
    answer: It adds sequencing and error handling, and nothing else. Deciding what order to reserve and charge in is the facade's job. Deciding how much to charge is not — that belongs to a pricing object the facade calls.
---

A facade gives one simple entry point to a subsystem that takes several correctly
ordered steps. What it hides is the **ordering** — not the classes.

On this page you will learn:

- why the sequence, and not the classes, is the thing being hidden
- why the undo step is the real content of a facade
- the line between a facade and a god object
- what to do when a step cannot be undone

:::syntax
```python
class Checkout:
    def buy(self, ...) -> Result:
        if not self._inventory.reserve(sku, quantity):
            return Result(False, "out of stock")

        payment = self._payments.charge(card, cents)
        if payment is None:
            self._inventory.release(sku, quantity)     # undo step one
            return Result(False, "payment declined")
        ...
```

One method, one correct ordering, and the compensation for every step that had
already succeeded.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Facade | `Checkout` | Owns one correct ordering, and the undo for each step |
| Subsystem parts | `Inventory`, `Payments`, `Shipping` | Do one thing each — and stay public |
| Clients | Web handler, mobile API, batch importer | Share one version of the ordering instead of each rebuilding it |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| Several callers each reconstructing the same multi-step sequence from memory, and each getting the compensation wrong | A subsystem is genuinely awkward to use *correctly*, and more than one caller needs it | There is one caller, or the parts are already easy to order — a facade over two calls is just a rename |

## Three subsystems, one call

```python
from dataclasses import dataclass


class Inventory:
    def __init__(self, stock: dict[str, int]) -> None:
        self._stock = dict(stock)

    def reserve(self, sku: str, quantity: int) -> bool:
        if self._stock.get(sku, 0) < quantity:
            return False
        self._stock[sku] -= quantity
        return True

    def release(self, sku: str, quantity: int) -> None:
        self._stock[sku] = self._stock.get(sku, 0) + quantity


class Payments:
    def __init__(self, declined: set[str]) -> None:
        self._declined = declined
        self.charges: list[tuple[str, int]] = []

    def charge(self, card: str, cents: int) -> str | None:
        if card in self._declined:
            return None
        self.charges.append((card, cents))
        return f"pay-{len(self.charges)}"


class Shipping:
    def __init__(self) -> None:
        self.labels: list[str] = []

    def create_label(self, sku: str, address: str) -> str:
        self.labels.append(address)
        return f"label-{len(self.labels)}"


@dataclass(frozen=True)
class Result:
    ok: bool
    detail: str


class Checkout:
    """The facade. One method, and the three parts stay usable on their own."""

    def __init__(self, inventory: Inventory, payments: Payments, shipping: Shipping) -> None:
        self._inventory = inventory
        self._payments = payments
        self._shipping = shipping

    def buy(self, sku: str, quantity: int, card: str, cents: int, address: str) -> Result:
        if not self._inventory.reserve(sku, quantity):
            return Result(False, "out of stock")

        payment = self._payments.charge(card, cents)
        if payment is None:
            self._inventory.release(sku, quantity)      # undo step one
            return Result(False, "payment declined")

        label = self._shipping.create_label(sku, address)
        return Result(True, f"{payment} / {label}")


inventory = Inventory({"cable": 2})
payments = Payments(declined={"bad-card"})
shipping = Shipping()
checkout = Checkout(inventory, payments, shipping)

print(checkout.buy("cable", 1, "good-card", 450, "10115 Berlin"))
print(checkout.buy("cable", 1, "bad-card", 450, "Kyoto 600-8216"))
print(checkout.buy("cable", 1, "good-card", 450, "Nairobi 00100"))
print(checkout.buy("cable", 1, "good-card", 450, "Lima 15001"))
print("charges:", payments.charges)
print("labels:", shipping.labels)
```

```output
Result(ok=True, detail='pay-1 / label-1')
Result(ok=False, detail='payment declined')
Result(ok=True, detail='pay-2 / label-2')
Result(ok=False, detail='out of stock')
charges: [('good-card', 450), ('good-card', 450)]
labels: ['10115 Berlin', 'Nairobi 00100']
```

Two items of stock, four attempts, two sales. Read the second and third lines
together: the declined payment put its reservation back, so the third customer
could buy the item the second one had briefly held. Without that one `release`
call, the shop would have two items and sell one.

## Why it works — the sequence is the thing being hidden

It is tempting to describe a facade as "hiding complicated classes". The classes
here are not complicated — `reserve` is four lines. What is complicated, and
what a caller gets wrong, is everything about the **order**:

**Reserve before charging.** Charge first and you have taken money for an item
you do not have, which is a refund, an apology, and a support ticket.

**Undo on failure.** This is the content. Step one succeeded and step two failed,
so step one must be reversed — and nothing in `Inventory` or `Payments` knows
that, because neither can see the other. Only something standing above both can
own the rule.

**Where to stop.** A label is created after payment and never before. A caller
assembling these in the wrong order gets a shipping label for an unpaid order.

So the facade's real product is **one correct ordering, written once**. Every
caller that would otherwise reconstruct it from memory — the web handler, the
mobile API, the admin tool, the batch importer — now shares one version, and the
day the ordering changes there is one place to change it.

The second property is just as important and is the one that separates a facade
from a wall: **`Inventory`, `Payments` and `Shipping` are still public.** A stock
reconciliation job can call `Inventory` directly. A refund tool can call
`Payments`. Neither has to go through checkout, and neither forces `Checkout` to
grow a method it does not want.

```text
   web handler ---+
   mobile API  ---+---> +--------------+
   batch import ---+    |   Checkout   |   one correct ordering
                        |    buy(...)  |
                        +--------------+
                          |     |     |
              +-----------+     |     +-----------+
              v                 v                 v
       +-----------+     +-----------+     +-----------+
       | Inventory |     | Payments  |     | Shipping  |
       +-----------+     +-----------+     +-----------+
              ^                 ^
              |                 |
     stock job ----------------- refund tool      (still reachable directly)
```

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class CheckoutFacade {

    static final class Inventory {
        private final Map<String, Integer> stock;

        Inventory(Map<String, Integer> stock) { this.stock = new HashMap<>(stock); }

        boolean reserve(String sku, int quantity) {
            int have = stock.getOrDefault(sku, 0);
            if (have < quantity) { return false; }
            stock.put(sku, have - quantity);
            return true;
        }

        void release(String sku, int quantity) {
            stock.merge(sku, quantity, Integer::sum);
        }
    }

    static final class Payments {
        private final Set<String> declined;
        final List<String> charges = new ArrayList<>();

        Payments(Set<String> declined) { this.declined = declined; }

        /** null means declined -- deliberately awkward, see the note below. */
        String charge(String card, int cents) {
            if (declined.contains(card)) { return null; }
            charges.add(card + ":" + cents);
            return "pay-" + charges.size();
        }
    }

    static final class Shipping {
        final List<String> labels = new ArrayList<>();

        String createLabel(String sku, String address) {
            labels.add(address);
            return "label-" + labels.size();
        }
    }

    record Result(boolean ok, String detail) {}

    /** The facade. */
    record Checkout(Inventory inventory, Payments payments, Shipping shipping) {

        Result buy(String sku, int quantity, String card, int cents, String address) {
            if (!inventory.reserve(sku, quantity)) {
                return new Result(false, "out of stock");
            }
            String payment = payments.charge(card, cents);
            if (payment == null) {
                inventory.release(sku, quantity);        // undo step one
                return new Result(false, "payment declined");
            }
            String label = shipping.createLabel(sku, address);
            return new Result(true, payment + " / " + label);
        }
    }

    public static void main(String[] args) {
        Inventory inventory = new Inventory(Map.of("cable", 2));
        Payments payments = new Payments(Set.of("bad-card"));
        Shipping shipping = new Shipping();
        Checkout checkout = new Checkout(inventory, payments, shipping);

        System.out.println(checkout.buy("cable", 1, "good-card", 450, "10115 Berlin"));
        System.out.println(checkout.buy("cable", 1, "bad-card", 450, "Kyoto 600-8216"));
        System.out.println(checkout.buy("cable", 1, "good-card", 450, "Nairobi 00100"));
        System.out.println(checkout.buy("cable", 1, "good-card", 450, "Lima 15001"));
        System.out.println("charges: " + payments.charges);
        System.out.println("labels: " + shipping.labels);
    }
}
```

```output
Result[ok=true, detail=pay-1 / label-1]
Result[ok=false, detail=payment declined]
Result[ok=true, detail=pay-2 / label-2]
Result[ok=false, detail=out of stock]
charges: [good-card:450, good-card:450]
labels: [10115 Berlin, Nairobi 00100]
```

The `null` return from `charge` is left in deliberately, because it is what most
real code looks like and it is worth naming as a defect rather than a style. A
`null` that means "declined" is indistinguishable from a `null` that means
somebody forgot to return anything, and the compiler helps with neither. In a
real design this returns an `Optional<String>`, or better a small sealed
interface with `Settled`, `Declined` and `Pending` cases — which is exactly the
third state the adapter page's practice question was about.

Records give the facade's result a readable `toString` for free, which is why the
Java output prints `Result[ok=true, ...]` without any formatting code.

The line that keeps a facade from becoming a god object:

| Does it belong in the facade? | Example | Why |
| --- | --- | --- |
| Yes — it changes the sequence | Reserve before charging; release the reservation when the charge fails | Only something standing above both subsystems can know this |
| Yes — error handling across steps | Reporting "out of stock" versus "payment declined" | Neither subsystem can see the other's failure |
| No — it changes what one step decides | How much to charge, what tax applies, who is eligible | That is a rule, and it belongs inside the step |
| No — state of its own | A cache, a session | A facade with a lifecycle is a service, and the simplicity it advertised is gone |

:::warning
The undo is the most commonly missing piece, and it is invisible in the happy
path: step one succeeded, step two failed, and nothing put step one back. Write
the failing case first.
:::

## When a step cannot be undone

The compensation above is easy because releasing stock is cheap and local. Real
subsystems are not always so kind, and this is the follow-up question an
interviewer asks.

**If the payment succeeded and the label fails**, you cannot un-charge for free —
a refund is a new transaction with its own fees and its own failure modes. So the
facade must choose: refund and fail, or keep the money and retry the label.
Almost always the second, because a paid order with no label is a recoverable
operational problem while a refunded order that actually shipped is a loss.

**That choice is a business rule**, which means the facade is now holding one —
and that is the boundary where a facade stops being a facade. When the
compensation logic gets its own branches, lift it into a named object (a saga, a
process manager, a workflow) and let the facade call that. The name matters less
than noticing the moment.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Making the subsystem private behind it | Every unusual caller forces a new facade method, and in a year there are forty | Leave the parts public — a facade is a door, not a wall |
| Putting rules in the facade | Pricing, tax, eligibility and discounting end up where nobody looks for them | The facade calls the object that decides; it does not decide |
| Giving it state | A cache or a session turns it into a service with a lifecycle | Keep it stateless, and let the parts own what they own |
| Forgetting the undo | The most common real bug, and invisible in the happy path | Write the failing case first |
| Confusing it with a layer | Naming every class in a package `SomethingFacade` describes your folders, not your design | One facade per subsystem that is genuinely awkward to use correctly |

## Practice

Your `Checkout` facade now needs a gift-card path: the card covers part of the
total and a payment card covers the rest. Where does that go?

### Answer

Not in `buy` as a fourth branch. Splitting a total across funding sources is a
rule about money, so it belongs in a payments object — something like
`PaymentPlan` that takes the total and the available sources and produces the
list of charges to make. The facade's sequence does not change at all: reserve,
take payment, label, undo on failure. That is the test for whether something
belongs in a facade — if it changes the *sequence*, it is the facade's business;
if it changes what one step *decides*, it belongs inside that step. Keeping that
line is what prevents the god object the FAQ above warns about.

:::keypoints
- A facade hides a sequence, not a class — the classes here are four lines each.
- The compensation when a later step fails is the real content, and only something above both subsystems can own it.
- The subsystem parts stay public. That is the difference between a facade and a wall.
- Sequencing and error handling are the facade's business; what any single step *decides* is not.
- State turns a facade into a service with a lifecycle, which is where it becomes a god object.
- When the compensation grows its own branches, lift it into a named object and let the facade call that.
:::
