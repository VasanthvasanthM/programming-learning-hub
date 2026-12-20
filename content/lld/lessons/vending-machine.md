---
title: Design a vending machine
description: The textbook state pattern problem. States as objects rather than a table, why that choice is the real question, and where the inventory and the coins disagree.
kind: lesson
track: lld
block: Design problems
order: 32
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A vending machine is a state machine with money attached. Encoding the states as objects puts each state's rules in its own class and makes an illegal action impossible rather than checked; the harder half is that coins, stock and the physical dispenser are three things that can disagree.
faq:
  - question: States as objects, or states in a table?
    answer: Objects when each state has substantial behaviour of its own, a table when the states mostly just move. The vending machine is the first; the ATM is the second. Knowing why you chose one is what is actually being graded.
  - question: Where does the money go while a selection is pending?
    answer: Into an escrow, not the coin box. Until the item is dispensed the coins must be returnable, so they are held separately and only swept into the box after a successful dispense.
  - question: Should the machine refuse a sale when it cannot make change?
    answer: Yes, and that check has to happen before dispensing. A machine that takes 200 for a 120 item with no 80 in change has to either refuse up front or refund everything.
  - question: What is the usual extension question?
    answer: Two items at once, or a card reader. Both test whether the money handling is separable from the state machine, because a card payment has no change and no escrow.
---

## Clarify first

**Does it give change, and does it know its own coin stock?** The difference
between a toy and the real problem. A machine that cannot make change must refuse
the sale before dispensing.

**One item per transaction, or a basket?** Changes the state machine, so ask
before drawing it.

**Coins only, or cards too?** A card payment has no escrow and no change, so it is
a different payment strategy behind the same selection flow.

**What happens if the item jams after payment?** Worth raising early, because it
is the same partial-failure problem the ATM has and it earns credit for knowing it
exists.

**Who refills it, and does refilling need its own mode?** Usually yes — a service
state where the normal transitions are suspended.

## Entities and relationships

```text
  +---------------------+ o-- 1  +------------------+
  |      Machine        |------->|   <<abstract>>   |
  +---------------------+        |      State       |
  | stock: {str:int}    |        +------------------+
  | prices: {str:int}   |        | handle(machine,   |
  | inserted: int       |        |   event, arg)     |
  | handle(event, arg)  |        |   -> (msg, State) |
  +---------------------+        +------------------+
            |                        ^      ^      ^
            | o-- 1                  |      |      |
            v                     Idle  HasCredit  Service
  +---------------------+
  |      CoinBox        |     escrow (returnable) vs box (swept after a sale)
  +---------------------+
  | escrow: int         |
  | box: {int:int}      |
  | can_make(change)    |
  +---------------------+
```

The arrow from `Machine` to `State` is the pattern: the machine holds its current
state and forwards every event to it, and the state decides both the answer and
which state comes next. The machine itself contains no rules at all.

## Why it works — each state owns its own legal moves

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


class State(ABC):
    @abstractmethod
    def handle(self, machine: "Machine", event: str, arg) -> tuple[str, "State"]:
        """Return what to tell the customer, and the state to move to."""


class Idle(State):
    def handle(self, machine, event, arg):
        if event == "coin":
            machine.inserted += arg
            return f"credit {machine.inserted}", HasCredit()
        return f"{event} ignored, insert a coin first", self


class HasCredit(State):
    def handle(self, machine, event, arg):
        if event == "coin":
            machine.inserted += arg
            return f"credit {machine.inserted}", self

        if event == "refund":
            refund, machine.inserted = machine.inserted, 0
            return f"refunded {refund}", Idle()

        if event == "select":
            price = machine.prices.get(arg)
            if price is None:
                return f"no such item {arg}", self
            if machine.stock.get(arg, 0) == 0:
                return f"{arg} sold out", self
            if machine.inserted < price:
                return f"{arg} costs {price}, credit {machine.inserted}", self

            machine.stock[arg] -= 1
            change = machine.inserted - price
            machine.inserted = 0
            return f"dispensed {arg}, change {change}", Idle()

        return f"{event} ignored", self


@dataclass
class Machine:
    stock: dict[str, int]
    prices: dict[str, int]
    inserted: int = 0

    def __post_init__(self) -> None:
        self.state: State = Idle()

    def handle(self, event: str, arg=None) -> str:
        message, self.state = self.state.handle(self, event, arg)
        return f"[{type(self.state).__name__}] {message}"


machine = Machine(stock={"cola": 1, "chips": 0}, prices={"cola": 120, "chips": 100})

for event, arg in [
    ("select", "cola"),      # nothing paid yet
    ("coin", 50),
    ("select", "cola"),      # not enough
    ("coin", 100),
    ("select", "chips"),     # sold out
    ("select", "cola"),
    ("select", "cola"),      # back to idle, and now empty
]:
    print(machine.handle(event, arg))
```

```output
[Idle] select ignored, insert a coin first
[HasCredit] credit 50
[HasCredit] cola costs 120, credit 50
[HasCredit] credit 150
[HasCredit] chips sold out
[Idle] dispensed cola, change 30
[Idle] select ignored, insert a coin first
```

The thing to notice is what `Machine.handle` contains: one line of dispatch and
no rules. "You cannot select before paying" is not a check anywhere — it is the
absence of a selection branch in `Idle`. Adding a service mode for the person who
refills the machine is a new class, and no existing state changes.

Compare that with the ATM on the previous page, which put its transitions in a
dictionary. Both are correct, and the choice between them is the real interview
question:

| | States as objects | States in a table |
| --- | --- | --- |
| Behaviour per state | Substantial, differs a lot | Thin, mostly moves |
| Adding a state | A new class, nothing else changes | A few new rows |
| Reading the whole machine | Open several files | Print one dictionary |
| Where the rules live | With the state they belong to | Scattered into handlers |
| Good fit | Vending machine, order lifecycle | ATM, simple protocol |

The vending machine earns objects because `HasCredit` has real logic — price,
stock, sufficiency, change — that belongs nowhere else. A design that used
objects for the ATM's four thin states would be ceremony, and one that used a
table here would push all this logic back into the machine.

## Key method signatures

```text
  Machine.handle(event: str, arg: object) -> str
  State.handle(machine: Machine, event: str, arg: object) -> tuple[str, State]
  CoinBox.hold(coin: int) -> None              # into escrow
  CoinBox.can_make(change: int) -> bool         # checked BEFORE dispensing
  CoinBox.settle(change: int) -> dict[int, int] # sweep escrow, return change
  CoinBox.refund() -> int                       # escrow back, box untouched
```

A string `event` with an untyped `arg` is a demonstration shortcut and worth
naming as one. Production code uses a small set of event types — `CoinInserted`,
`ItemSelected`, `RefundRequested` — so that the compiler, or the type checker,
knows `select` carries a product code and `coin` carries an amount.

## Concurrency concerns

Like the ATM, a single machine has one customer and needs no locks, and saying so
is better than inventing contention. The interesting failures are elsewhere.

**Escrow versus coin box is the real invariant.** Coins taken for a pending
selection must stay returnable. Sweeping them into the box on insertion means a
refund has to take coins back out, and now the box count is wrong if the power
fails in between. Hold in escrow, settle once, and the invariant becomes
*escrow is empty whenever the state is Idle*.

**Check `can_make` before dispensing, not after.** Dispensing first and
discovering you cannot make 80 in change leaves you owing money with the item
already gone.

**Stock and the physical dispenser can disagree.** The count says one cola, the
coil is jammed. The repair is the same shape as the ATM's: decrement after a
confirmed dispense, and treat a jam as a compensating refund rather than
pretending the sale happened.

**Telemetry is the one genuinely concurrent part.** A machine reporting stock to
a central service does so while serving customers. Make that a read of a snapshot
rather than a lock on the inventory, for the same reason the parking lot's gate
sign is allowed to be a few seconds stale.

## The same design in Java

```java
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class VendingMachineDemo {

    interface State {
        /** What to tell the customer, and the state to move to. */
        Result handle(Machine machine, String event, Object arg);
    }

    record Result(String message, State next) {}

    static final class Idle implements State {
        public Result handle(Machine machine, String event, Object arg) {
            if (event.equals("coin")) {
                machine.inserted += (int) arg;
                return new Result("credit " + machine.inserted, new HasCredit());
            }
            return new Result(event + " ignored, insert a coin first", this);
        }
    }

    static final class HasCredit implements State {
        public Result handle(Machine machine, String event, Object arg) {
            if (event.equals("coin")) {
                machine.inserted += (int) arg;
                return new Result("credit " + machine.inserted, this);
            }
            if (event.equals("refund")) {
                int refund = machine.inserted;
                machine.inserted = 0;
                return new Result("refunded " + refund, new Idle());
            }
            if (event.equals("select")) {
                String item = (String) arg;
                Integer price = machine.prices.get(item);
                if (price == null) {
                    return new Result("no such item " + item, this);
                }
                if (machine.stock.getOrDefault(item, 0) == 0) {
                    return new Result(item + " sold out", this);
                }
                if (machine.inserted < price) {
                    return new Result(item + " costs " + price
                        + ", credit " + machine.inserted, this);
                }
                machine.stock.merge(item, -1, Integer::sum);
                int change = machine.inserted - price;
                machine.inserted = 0;
                return new Result("dispensed " + item + ", change " + change, new Idle());
            }
            return new Result(event + " ignored", this);
        }
    }

    static final class Machine {
        final Map<String, Integer> stock;
        final Map<String, Integer> prices;
        int inserted = 0;
        State state = new Idle();

        Machine(Map<String, Integer> stock, Map<String, Integer> prices) {
            this.stock = new HashMap<>(stock);
            this.prices = new HashMap<>(prices);
        }

        String handle(String event, Object arg) {
            Result result = state.handle(this, event, arg);
            state = result.next();
            return "[" + state.getClass().getSimpleName() + "] " + result.message();
        }
    }

    record Press(String event, Object arg) {}

    public static void main(String[] args) {
        Machine machine = new Machine(
            Map.of("cola", 1, "chips", 0),
            Map.of("cola", 120, "chips", 100));

        for (Press press : List.of(
                new Press("select", "cola"),
                new Press("coin", 50),
                new Press("select", "cola"),
                new Press("coin", 100),
                new Press("select", "chips"),
                new Press("select", "cola"),
                new Press("select", "cola"))) {
            System.out.println(machine.handle(press.event(), press.arg()));
        }
    }
}
```

```output
[Idle] select ignored, insert a coin first
[HasCredit] credit 50
[HasCredit] cola costs 120, credit 50
[HasCredit] credit 150
[HasCredit] chips sold out
[Idle] dispensed cola, change 30
[Idle] select ignored, insert a coin first
```

The `Result` record is doing real work here. Returning two values from a method
is free in Python and needs a type in Java, and defining it makes the contract
better in both languages: a state handler produces an answer *and* a successor,
and neither is optional.

`stock.merge(item, -1, Integer::sum)` is the Java spelling of
`stock[item] -= 1`. The longer form is not an improvement, but it is the one that
works on a `Map` with no risk of a missing key.

## Common mistakes

**Putting the rules in the machine and the names in the states.** A state class
whose `handle` immediately calls back into `machine.can_sell(...)` has the
pattern's structure with none of its benefit.

**Sweeping coins into the box on insertion.** Makes a refund a withdrawal from the
takings and breaks the only invariant that matters.

**Checking change after dispensing.** The item is gone and you still owe 80.

**Modelling each product as a class.** `Cola extends Product` with no behaviour is
three files for a row of data.

**Forgetting the service mode.** Every real machine has one, and it is the cheapest
state to add if the design is right — which is exactly why an interviewer asks for
it.

**An enum of states plus a `switch` in the machine.** This is the table design
without the table's advantage: the rules are centralised *and* unreadable.

## The extension question

**"Add a card reader. What changes?"**

The state machine barely changes, and the clean answer says why: card payment is
a different `PaymentMethod`, not a different machine. `HasCredit` becomes
`Paying`, and behind it sits an interface with two implementations — coins, which
have escrow and change, and card, which has an authorisation hold and neither.

The part that shows you have thought it through: **a card payment inverts the
order of the money and the goods.** Coins are collected first and the item follows;
a card is authorised first, the item is dispensed, and only then is the
authorisation captured. So `PaymentMethod` needs three operations rather than one
— `authorise`, `capture` and `release` — and the coin implementation maps them
onto escrow, sweep and refund. Model it with a single `pay(amount)` method and
the card case cannot be expressed without a refund for every failed dispense,
which is both slower and visible on the customer's statement.
