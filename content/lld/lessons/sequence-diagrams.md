---
title: Sequence diagrams: proving the objects can talk
description: A class diagram says what exists; a sequence diagram says whether a use case is possible with it. The notation, and a program that draws one from its own calls.
kind: lesson
track: lld
block: Principles
order: 10
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A sequence diagram shows one use case as an ordered exchange of messages between objects. Its job is to test a class diagram: walk a real scenario across the boxes and the missing method, the wrong owner and the object with nothing to do all become visible immediately.
faq:
  - question: When should I draw one in an interview?
    answer: Right after the class diagram, for the single most important use case, and only if the interviewer has not moved on. It takes two minutes and it catches the kind of mistake that is embarrassing to find later — an object that cannot reach the data it needs.
  - question: Do I need activation bars and exact arrowheads?
    answer: No. Lifelines in a row, arrows in order, and a label on each arrow carry almost all of the value. Solid for a call and dashed for a return is worth keeping because it makes the nesting readable.
  - question: What is the difference between alt and opt?
    answer: alt is a choice between branches where exactly one runs, like if and else. opt is a single branch that may not run at all, like an if with no else. par means the branches run at the same time, which is where the concurrency questions start.
  - question: Should every object in the class diagram appear?
    answer: No, only the ones this scenario touches. An object that appears in no sequence diagram for any important use case is worth questioning — it may exist only because the noun was in the problem statement.
---

A class diagram says what exists. A sequence diagram says whether a use case is
actually possible with it.

On this page you will learn:

- what one message looks like, and which marks on a lifeline are worth knowing
- the four ways walking a scenario breaks a class diagram
- the difference between `alt`, `opt`, `loop` and `par`
- which scenario to draw second, which is the half that gets graded

:::syntax
```text
  sender --message()--> receiver        solid arrow out, dashed arrow back
```

One labelled arrow per message, with lifelines in the order they are first
spoken to. If arrows cross, the order is usually wrong — not the drawing.
:::

| What walking a scenario finds | What you see | What it usually means |
| --- | --- | --- |
| A missing method | You want to draw an arrow and the receiver has nothing to call | The most common finding — and two minutes of drawing beats twenty of coding |
| A missing reference | The arrow has somewhere to land, but the sender cannot reach the receiver | A field is missing, or more often the message is coming from the wrong object |
| An object with no incoming arrows | Something is never spoken to, in any scenario you draw | A noun from the problem statement that turned out not to be an object |
| An ordering that is wrong under failure | The card is charged before the seat is held | Every "what if this fails halfway" question lives here |

## A sequence diagram the program drew itself

The clearest way to see what these diagrams record is to make a running program
emit one. This decorator wraps every public method so each call appends the
sender, the receiver and the nesting depth, which is precisely the information a
sequence diagram holds.

```python
import functools

CALLS: list[tuple[int, str, str, str]] = []
STACK: list[str] = ["Actor"]


def traced(cls: type) -> type:
    """Record every public call as (depth, sender, receiver, method)."""
    for name, member in list(vars(cls).items()):
        if not callable(member) or name.startswith("_"):
            continue

        def wrap(method, method_name):
            @functools.wraps(method)
            def inner(self, *args, **kwargs):
                receiver = type(self).__name__
                CALLS.append((len(STACK) - 1, STACK[-1], receiver, method_name))
                STACK.append(receiver)
                try:
                    return method(self, *args, **kwargs)
                finally:
                    STACK.pop()

            return inner

        setattr(cls, name, wrap(member, name))
    return cls


@traced
class SeatMap:
    def __init__(self) -> None:
        self._held: set[int] = set()

    def hold(self, seat: int) -> bool:
        if seat in self._held:
            return False
        self._held.add(seat)
        return True


@traced
class Payments:
    def charge(self, cents: int) -> str:
        return "pay_1"


@traced
class Booking:
    def __init__(self, seats: SeatMap, payments: Payments) -> None:
        self._seats = seats
        self._payments = payments

    def book(self, seat: int, cents: int) -> str:
        if not self._seats.hold(seat):
            return "seat taken"
        return f"confirmed {self._payments.charge(cents)}"


booking = Booking(SeatMap(), Payments())
print("result:", booking.book(12, 1500))
print("result:", booking.book(12, 1500))
print()
for depth, sender, receiver, method in CALLS:
    print(f"{'  ' * depth}{sender} -> {receiver}: {method}()")
```

```output
result: confirmed pay_1
result: seat taken

Actor -> Booking: book()
  Booking -> SeatMap: hold()
  Booking -> Payments: charge()
Actor -> Booking: book()
  Booking -> SeatMap: hold()
```

Two scenarios, side by side, and the second one is the interesting half: when the
seat is already held, `Payments.charge` is never reached. A sequence diagram makes
that visible as a *shape* — one branch is shorter than the other — which is how
you notice that the money and the seat are correctly ordered.

## Why it works — it tests the class diagram against a use case

A class diagram is a claim: these objects, these references, this ownership. It
is easy to draw a claim that cannot actually do anything, and very hard to see
that by looking at it. Walking one scenario across it is the cheapest possible
test, and it fails in four specific ways that are each worth recognising.

**A missing method.** You reach an arrow you want to draw and the receiving class
has nothing to call. This is the most common finding, and it is better to discover
it in two minutes of drawing than in twenty minutes of coding.

**A missing reference.** The arrow has somewhere to land but the sender has no
way to reach the receiver. Either a field is missing from the class diagram, or —
more often — the message is coming from the wrong object.

**An object with no incoming arrows.** In every scenario you draw, something is
never spoken to. Usually it is a noun from the problem statement that turned out
not to be an object, or a manager class that is only a place to put code.

**An ordering that is wrong under failure.** The diagram above charges the card
*after* holding the seat. Draw it the other way and the shape immediately raises
the question: what undoes the payment when the seat is gone? Sequencing is where
every "what if this fails halfway" question lives, which is why interviewers like
this diagram.

## The same tracer in Java

Python used a decorator. Java's equivalent is a dynamic proxy, which wraps any
interface and intercepts every call to it — the same technique Spring uses for
transactions and logging, so it is worth seeing once.

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class TracedBooking {

    static final List<String> CALLS = new ArrayList<>();
    static final Deque<String> STACK = new ArrayDeque<>(List.of("Actor"));

    public interface SeatMap { boolean hold(int seat); }
    public interface Payments { String charge(int cents); }
    public interface Booking { String book(int seat, int cents); }

    @SuppressWarnings("unchecked")
    static <T> T traced(Class<T> iface, T target) {
        InvocationHandler handler = (proxy, method, args) -> {
            String receiver = iface.getSimpleName();
            CALLS.add("  ".repeat(STACK.size() - 1)
                + STACK.peek() + " -> " + receiver + ": " + method.getName() + "()");
            STACK.push(receiver);
            try {
                return method.invoke(target, args);
            } finally {
                STACK.pop();
            }
        };
        return (T) Proxy.newProxyInstance(
            iface.getClassLoader(), new Class<?>[] {iface}, handler);
    }

    public static void main(String[] args) {
        Set<Integer> held = new HashSet<>();
        SeatMap seats = traced(SeatMap.class, seat -> held.add(seat));
        Payments payments = traced(Payments.class, cents -> "pay_1");
        Booking booking = traced(Booking.class, (seat, cents) ->
            !seats.hold(seat) ? "seat taken" : "confirmed " + payments.charge(cents));

        System.out.println("result: " + booking.book(12, 1500));
        System.out.println("result: " + booking.book(12, 1500));
        System.out.println();
        CALLS.forEach(System.out::println);
    }
}
```

```output
result: confirmed pay_1
result: seat taken

Actor -> Booking: book()
  Booking -> SeatMap: hold()
  Booking -> Payments: charge()
Actor -> Booking: book()
  Booking -> SeatMap: hold()
```

The same diagram, from the same scenario, in a language where the objects are
interfaces and lambdas rather than classes. That is the useful evidence: a
sequence diagram describes the *conversation*, and the conversation did not
change when the implementation language did.

One Java-specific note that matters in interviews: `Proxy.newProxyInstance`
only works on interfaces. If `Booking` were a concrete class with no interface,
nothing could intercept its calls — which is the real reason Java codebases
declare an interface for every service, and the reason a design where everything
is a `final class` is hard to instrument later.

## The notation

```text
  Actor      Booking        SeatMap       Payments
    |           |              |              |
    |--book()-->|              |              |     solid arrow  = synchronous call
    |           |--hold()----->|              |
    |           |<---true------|                    dashed arrow = return value
    |           |--charge()------------------>|
    |           |<--"pay_1"-------------------|
    |<--"ok"----|              |              |
    |           |              |              |

  Fragments, drawn as a labelled box around part of the exchange:

  alt  [seat already held]    a choice: exactly one branch runs  (if / else)
  opt  [has a voucher]        a branch that may not run at all   (if, no else)
  loop [for each seat]        repetition
  par  [notify, invoice]      branches that run at the same time

  Other marks worth knowing:

  a message from a lifeline to itself      a private method, or recursion
  an open arrowhead instead of a solid one an asynchronous message: the sender
                                           does not wait for a reply
  an X at the bottom of a lifeline         the object is destroyed here
```

The asynchronous arrowhead matters more than it looks. The moment a message does
not wait for its reply, every question about ordering, retries and duplicate
delivery is in scope — so use it deliberately, and be ready to say what happens
when the reply never comes.

The four fragments, and the code each one stands for:

| Fragment | Meaning | In code |
| --- | --- | --- |
| `alt` | A choice where exactly one branch runs | `if` / `else` |
| `opt` | A single branch that may not run at all | `if` with no `else` |
| `loop` | Repetition | `for`, `while` |
| `par` | Branches that run at the same time | Two threads, or two messages nobody waits on |

:::warning
An open arrowhead means the sender does not wait for a reply. The moment a
message is asynchronous, ordering, retries and duplicate delivery are all in
scope — so use it deliberately, and be ready to say what happens when the reply
never comes.
:::

## Drawing one in an interview

**Pick one scenario and name it.** "A customer books the last seat." Not "booking"
— a scenario has a specific outcome.

**Put the actor on the left and the lifelines in call order.** Left to right in
the order they are first spoken to, which keeps the arrows from crossing. Crossing
arrows are usually a sign the order is wrong, not that the drawing is untidy.

**Draw only the messages that change state or make a decision.** Getters clutter
the picture and change nothing.

**Then draw the failure scenario.** This is the half candidates skip and the half
that is graded. "The seat is taken" and "the payment is declined" are different
diagrams, and the second one is where you get to talk about compensation.

**Say the invariant out loud.** "No two tickets for one seat" is the thing the
diagram is protecting. Naming it tells the interviewer you know what the ordering
is for.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Drawing the happy path only | The happy path is rarely where the design is decided | Draw two — success, and the most interesting failure |
| Turning it into a flowchart | Boxes with conditions inside describe control flow, not a conversation between objects | Branch with `alt` and `opt`; needing many of them means the logic belongs inside one object |
| Showing every getter | Twenty arrows of which eighteen read a field | Draw only the messages that change state or make a decision |
| A database at the right-hand end that every lifeline talks to | There is no domain model — just procedures over tables | That is a real finding, and this diagram is how you see it. Say it out loud |
| Forgetting the actor | Nothing says what started the exchange, which is the first question anyone asks | Actor on the left, always |

## Practice

Your class diagram has `Controller`, `OrderService`, `InventoryRepo` and
`PaymentGateway`. The scenario is "place an order for an item that just went out
of stock". Draw the sequence in words, then say what the diagram tells you.

### Answer

Actor calls `Controller.place(...)`, which calls `OrderService.place(...)`, which
calls `InventoryRepo.reserve(item, qty)` and gets back a refusal, and returns an
out-of-stock result without ever reaching `PaymentGateway`. Two things fall out.
First, `PaymentGateway` has no incoming arrow in this scenario, which is correct
and is exactly the ordering you want to be able to point at. Second, `Controller`
adds a lifeline and no decision — it forwards and returns. That is fine if it is
translating a transport into a call, and it is a layer with no purpose if it is
doing anything more interesting than that, so be ready to say which.

:::keypoints
- A sequence diagram tests a class diagram by walking one real scenario across it.
- It fails in four ways: a missing method, a missing reference, an object nobody speaks to, and an ordering that is wrong under failure.
- Lifelines go left to right in the order they are first spoken to; crossing arrows usually mean the order is wrong.
- `alt` is if/else, `opt` is an if with no else, `loop` repeats, and `par` is where the concurrency questions start.
- Draw the failure scenario as well as the happy one — that is the half that gets graded.
- Say the invariant the ordering protects out loud, such as "no two tickets for one seat".
:::
