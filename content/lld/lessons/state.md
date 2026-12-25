---
title: State: when behaviour depends on the state
description: Replacing a status field and a grid of if statements with objects that each know only their own transitions. Where the refusals live, and when a table is better.
kind: lesson
track: lld
block: Patterns
order: 21
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: The state pattern gives each state its own object, so each one defines only the transitions it allows and a shared base refuses the rest. It replaces a grid of status checks whose size is states multiplied by actions with a set of small classes that never mention each other.
faq:
  - question: How is state different from strategy?
    answer: Who chooses the next behaviour. A strategy is handed in from outside and never replaces itself; a state assigns the next state during its own method. The code can look identical, so the difference is in where the decision lives.
  - question: Where do illegal transitions get rejected?
    answer: In one base class with a refusing implementation of every action. Each concrete state overrides only what it permits, so the number of things you must write is the number of legal transitions, not states times actions.
  - question: When is a transition table better than state objects?
    answer: When the states carry no behaviour beyond moving to the next one. A dictionary from state and event to the next state is smaller, easier to validate, and can be drawn automatically. Use objects when each state does real work.
  - question: Should the state object hold the data?
    answer: No. The context holds the data and passes itself to the state, as below. States that hold data cannot be shared, and transferring fields between state objects on every transition is where this pattern gets a bad reputation.
---

The state pattern gives each state its own object, so each one defines only the
transitions it allows — and a shared base refuses the rest.

On this page you will learn:

- why a grid of status checks grows in two dimensions and a set of state classes does not
- where illegal transitions get rejected, and why that is one place rather than twelve
- the single line of code that separates state from strategy
- when a transition table is the better answer

:::syntax
```python
class Created(State):
    name = "created"

    def pay(self, order: "Order") -> str:
        order.state = Paid()          # the state writes back to the context
        return "paid"
    # everything not overridden here is refused by the base class
```

Each state overrides only the actions it permits.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| State (base) | `State` | Refuses every action, with one message written once |
| Concrete states | `Created`, `Paid`, `Shipped`, `Cancelled` | Override only the transitions they permit |
| Context | `Order` | Holds the **data**, delegates the decisions, and passes itself to the state |

| With four states and three actions | Status field and `if` ladders | State objects |
| --- | --- | --- |
| Cases you must write | Twelve, spread over three methods | Four — one per legal transition |
| Is the coverage checkable? | No: a missing branch falls through to the final `else` | Yes: anything not overridden is refused |
| Adding a fifth state | Find and update every ladder | A new file; no existing class mentions it |
| "Can a shipped order be cancelled?" | Read four branches in three methods and hope | Open `Shipped` and see it has no `cancel` |
| The refusal message | Written twelve times, usually inconsistently | Written once |

## An order that refuses what it cannot do

```python
class State:
    """The base refuses everything. Subclasses permit what they allow."""

    name = "state"

    def pay(self, order: "Order") -> str:
        return self._refuse("pay")

    def ship(self, order: "Order") -> str:
        return self._refuse("ship")

    def cancel(self, order: "Order") -> str:
        return self._refuse("cancel")

    def _refuse(self, action: str) -> str:
        return f"cannot {action} an order that is {self.name}"


class Created(State):
    name = "created"

    def pay(self, order: "Order") -> str:
        order.state = Paid()
        return "paid"

    def cancel(self, order: "Order") -> str:
        order.state = Cancelled()
        return "cancelled"


class Paid(State):
    name = "paid"

    def ship(self, order: "Order") -> str:
        order.state = Shipped()
        return "shipped"

    def cancel(self, order: "Order") -> str:
        order.state = Cancelled()
        return "cancelled and refunded"


class Shipped(State):
    name = "shipped"
    # Permits nothing. Every action is refused by the base.


class Cancelled(State):
    name = "cancelled"


class Order:
    """The context. It holds the data and delegates the decisions."""

    def __init__(self) -> None:
        self.state: State = Created()

    def pay(self) -> str:
        return self.state.pay(self)

    def ship(self) -> str:
        return self.state.ship(self)

    def cancel(self) -> str:
        return self.state.cancel(self)


order = Order()
for action in ("ship", "pay", "pay", "ship", "cancel"):
    print(f"{order.state.name:>9} . {action}() -> {getattr(order, action)()}")
```

```output
  created . ship() -> cannot ship an order that is created
  created . pay() -> paid
     paid . pay() -> cannot pay an order that is paid
     paid . ship() -> shipped
  shipped . cancel() -> cannot cancel an order that is shipped
```

Five attempts, three refused, and no class contains a single comparison against
a status value.

## Why it works — you only write the legal transitions

The version this replaces looks like this, and it grows in two dimensions:

```text
  def cancel(self):
      if   self.status == "created": self.status = "cancelled"
      elif self.status == "paid":    self.status = "cancelled"; self.refund()
      elif self.status == "shipped": raise Error("too late")
      elif self.status == "cancelled": raise Error("already cancelled")
      ...and the same ladder again inside pay(), ship(), refund(), return_item()
```

With four states and three actions that is twelve cases, spread over three
methods, and **nothing anywhere tells you whether all twelve are covered.** Add a
fifth state and you must find and update every ladder; miss one and the new state
silently falls through to whatever the final `else` does.

The state pattern changes what you are required to write. Each class overrides
**only the actions it permits** — `Created` has two methods, `Paid` has two,
`Shipped` and `Cancelled` have none. The count of things you write is the count
of legal transitions, which is far smaller than states multiplied by actions, and
everything unwritten is refused in one place by the base class.

That produces three properties worth stating in an interview:

**Adding a state cannot break an existing one.** A new `Returned` class is a new
file. No existing class mentions it, so no existing behaviour can change — the
open/closed principle again, obtained from the structure.

**The legal transitions are readable.** To answer "can a shipped order be
cancelled?" you open `Shipped` and see that it has no `cancel`. In the ladder
version you read four branches in three methods and hope.

**The refusal message is written once.** In the ladder it is written twelve
times, usually inconsistently, which is why real systems return "invalid status"
for some combinations and a helpful message for others.

```text
   +------------+   delegates    +----------------+
   |   Order    |--------------->|     State      |  base refuses everything
   | state      |   pay/ship/    +----------------+
   | pay()      |   cancel(self) | pay(order)     |
   | ship()     |                | ship(order)    |
   | cancel()   |<---------------| cancel(order)  |
   +------------+  sets state    +----------------+
                                   ^    ^    ^    ^
                                   |    |    |    |
                             Created Paid Shipped Cancelled
                                   |    |
                                   +----+-- each sets order.state to the next
```

Note the direction of the lower arrow: the state writes back to the context. That
is the difference from strategy in one line of code, and it is what makes this a
state machine rather than a pluggable algorithm.

## The same pattern in Java

```java
import java.util.List;

public class OrderStates {

    static class State {
        final String name;

        State(String name) { this.name = name; }

        String pay(Order order) { return refuse("pay"); }
        String ship(Order order) { return refuse("ship"); }
        String cancel(Order order) { return refuse("cancel"); }

        private String refuse(String action) {
            return "cannot " + action + " an order that is " + name;
        }
    }

    static final class Created extends State {
        Created() { super("created"); }

        @Override String pay(Order order) { order.state = new Paid(); return "paid"; }
        @Override String cancel(Order order) { order.state = new Cancelled(); return "cancelled"; }
    }

    static final class Paid extends State {
        Paid() { super("paid"); }

        @Override String ship(Order order) { order.state = new Shipped(); return "shipped"; }
        @Override String cancel(Order order) {
            order.state = new Cancelled();
            return "cancelled and refunded";
        }
    }

    static final class Shipped extends State {
        Shipped() { super("shipped"); }
        // Permits nothing.
    }

    static final class Cancelled extends State {
        Cancelled() { super("cancelled"); }
    }

    static final class Order {
        State state = new Created();

        String act(String action) {
            return switch (action) {
                case "pay" -> state.pay(this);
                case "ship" -> state.ship(this);
                case "cancel" -> state.cancel(this);
                default -> throw new IllegalArgumentException(action);
            };
        }
    }

    public static void main(String[] args) {
        Order order = new Order();
        for (String action : List.of("ship", "pay", "pay", "ship", "cancel")) {
            String before = order.state.name;
            System.out.printf("%9s . %s() -> %s%n", before, action, order.act(action));
        }
    }
}
```

```output
  created . ship() -> cannot ship an order that is created
  created . pay() -> paid
     paid . pay() -> cannot pay an order that is paid
     paid . ship() -> shipped
  shipped . cancel() -> cannot cancel an order that is shipped
```

The `switch` in `act` is only there because the demonstration drives the order
from strings; real code calls `order.pay()` directly and has no switch anywhere.
Worth saying out loud if you write something similar at a whiteboard, because an
interviewer may read it as the ladder you were supposed to be removing.

Java also offers a second form that is often better: an `enum` implementing the
state interface, with the behaviour on each constant. That gives you a fixed,
exhaustive set of states, free `valueOf` for loading from a database column, and
a `switch` the compiler can check for completeness.

:::tip
Stateless states can be shared rather than rebuilt — a module-level instance in
Python, an `enum` constant in Java. The Java `enum` form also gives you a fixed,
exhaustive set of states, a free `valueOf` for loading from a database column,
and a `switch` the compiler can check for completeness.
:::

## When a transition table is the better answer

If states carry no behaviour — no refund to issue, no label to print, just a
move to the next state — then objects are ceremony and a table is clearer:

```text
  TRANSITIONS = {
      ("created", "pay"):     "paid",
      ("created", "cancel"):  "cancelled",
      ("paid",    "ship"):    "shipped",
      ("paid",    "cancel"):  "cancelled",
  }
  # anything not in the table is illegal, in one lookup
```

This is smaller, trivially testable, can be validated for unreachable states, and
can be rendered as a diagram automatically. Reach for state objects when each
state does real work on entry or exit; reach for a table when the machine is
genuinely just a machine. Offering both, and saying which you would pick, is a
stronger answer than implementing either.

| Reach for | When |
| --- | --- |
| State objects | Each state does real work on entry or exit — a refund to issue, a label to print |
| A transition table | The states only move to the next one. The table is smaller, trivially testable, and can be rendered as a diagram automatically |

:::warning
`order.state = Paid()` — the state writes back to the context. That single line
is the difference from strategy, where the object is handed in from outside and
never replaces itself.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Keeping the status field as well | Two sources of truth, and they will disagree | Derive the string from the state when you need to store it |
| Putting the data in the state | States must copy fields to each other on every transition — where this pattern earns its bad reputation | The context owns the data and passes itself in |
| Creating a new state object per transition when they are stateless | Harmless, but wasteful | Share one instance per state: a module-level object, or an enum constant |
| Letting the context decide transitions | `if isinstance(self.state, Created)` in `Order.pay()` puts the ladder back and makes the classes decoration | The context delegates; the state decides |
| No base refusal | Each state must then implement every action — the states-times-actions count you were escaping | A base class that rejects everything, with the message written once |

## Practice

A video upload moves through uploading, transcoding, ready and failed. From
`failed` a user may retry, which goes back to `transcoding`. Where does the retry
count live?

### Answer

On the context, not on the state. `Failed` is entered more than once, so a count
stored in the state object is either reset on every transition (losing the count)
or has to be copied from the previous `Failed` instance (which is the
field-shuffling mistake above). The upload owns `attempts`; `Failed.retry(upload)`
reads and increments it and refuses past a limit. The general rule is the one
that keeps this pattern clean: **states hold behaviour, the context holds data**
— and a useful follow-up for an interviewer is that the limit itself is a policy,
so it belongs in configuration the context is given rather than as a literal
inside `Failed`.

:::keypoints
- Each state overrides only the transitions it permits, and the base refuses everything else in one place.
- What you must write is the number of legal transitions, not states multiplied by actions.
- Adding a state cannot break an existing one, because no existing class mentions it.
- States hold behaviour and the context holds data — states carrying fields have to shuffle them on every transition.
- The state assigning the next state is the one line that separates this from strategy.
- When the states carry no behaviour of their own, a transition table is smaller, testable, and drawable.
:::
