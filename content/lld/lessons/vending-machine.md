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

A vending machine is a state machine with money attached. The states are the easy
half; the hard half is that coins, stock and the physical dispenser are three
things that can disagree.

On this page you will learn:

- why states as objects suit this problem where a table suited the ATM
- why the coins go into an escrow rather than the coin box
- why `can_make` must be checked *before* dispensing, not after
- what a card reader changes, and what it does not

:::syntax
```python
class State:
    def handle(self, machine: Machine, event: str, arg: object) -> tuple[str, State]:
        ...   # returns what to show, and the next state
```

Each state class owns its own legal moves, so an illegal action is impossible
rather than checked.
:::

| What is actually graded | The answer |
| --- | --- |
| States as objects or as a table | Objects, because each state here has substantial behaviour. The ATM is the other way round — knowing *why* you chose is the graded part |
| Where pending money lives | In escrow, not the coin box: until the item is dispensed the coins must stay returnable |
| When change is checked | Before dispensing. A machine that takes 200 for a 120 item with no 80 in change must refuse up front |
| What happens if the item jams | A compensating refund, not a pretended sale — the same physical boundary the ATM has |

| The invariant worth stating | Why |
| --- | --- |
| Escrow is empty whenever the state is `Idle` | It makes "refundable money" a property of the design rather than a thing to remember |
| Stock is decremented after a *confirmed* dispense | The count and the coil can disagree, and only the dispense knows which is right |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Does it give change, and does it know its own coin stock? | The difference between a toy and the real problem. A machine that cannot make change must refuse the sale before dispensing |
| One item per transaction, or a basket? | It changes the state machine, so ask before drawing it |
| Coins only, or cards too? | A card payment has no escrow and no change, so it is a different payment strategy behind the same selection flow |
| What happens if the item jams after payment? | Worth raising early — it is the ATM's partial-failure problem again, and knowing it exists earns credit |
| Who refills it, and does refilling need its own mode? | Usually yes: a service state in which the normal transitions are suspended |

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

| The concern | What goes wrong | The answer |
| --- | --- | --- |
| Escrow versus coin box | Sweeping coins into the box on insertion means a refund takes them back out — and the box count is wrong if the power fails in between | Hold in escrow, settle once. The invariant becomes *escrow is empty whenever the state is `Idle`* |
| Checking change too late | Dispensing first and then discovering you cannot make 80 leaves you owing money with the item already gone | Call `can_make` before dispensing |
| Stock versus the physical dispenser | The count says one cola and the coil is jammed | Decrement after a confirmed dispense, and treat a jam as a compensating refund |
| Telemetry | The one genuinely concurrent part: reporting stock while serving customers | Read a snapshot rather than locking the inventory — a stale count is fine, a stalled machine is not |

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

| Mistake | What happens | The fix |
| --- | --- | --- |
| Sweeping coins straight into the coin box | A refund has to take coins back out, and a power failure in between leaves the count wrong | Hold pending coins in escrow and settle once |
| Dispensing before checking change | The item is gone and the machine owes 80 it does not have | `can_make` first, always |
| Branching on a status string | The rules for each state end up spread across every method | Each state class owns its own legal moves |
| Decrementing stock before the dispense is confirmed | A jam is recorded as a sale | Decrement after confirmation, and refund on a jam |
| Modelling the coil, the keypad and the display | No decisions, and the clock running | Name them and move on |
| One `pay(amount)` method for coins and cards | A card payment needs authorise, capture and release, so the single method forces a refund after every failed dispense | Three operations on the payment interface, which coins map onto escrow, sweep and refund |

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

:::keypoints
- States as objects suit a machine whose states have real behaviour; a transition table suits one whose states mostly move.
- Pending coins live in escrow, and the invariant to state out loud is that escrow is empty whenever the machine is idle.
- Check that change can be made *before* dispensing, never after.
- Decrement stock after a confirmed dispense, and treat a jam as a compensating refund rather than a sale.
- Telemetry reads a snapshot; it must not lock the inventory while customers are being served.
- A card reader changes the payment method, not the machine — but it inverts the order of money and goods, so the interface needs authorise, capture and release.
:::
