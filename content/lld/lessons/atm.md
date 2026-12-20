---
title: Design an ATM
description: Two problems in one: a state machine where illegal actions cost no if statements, and note dispensing where the obvious greedy algorithm quietly fails.
kind: lesson
track: lld
block: Design problems
order: 31
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An ATM is a state machine plus a change-making problem. Keep the legal transitions as data so an illegal action needs no validation code, and do not dispense notes greedily — with a limited supply of each denomination, greedy refuses withdrawals that are perfectly possible.
faq:
  - question: Why keep transitions in a table rather than in if statements?
    answer: Because the table is the specification. An action that is not in it is rejected with no code written for that case, and the whole machine can be printed, tested and reviewed as data instead of traced through branches.
  - question: Why does greedy note dispensing fail?
    answer: Greedy assumes an unlimited supply of each note. With one 500 and three 200s, a request for 600 takes the 500 first and then cannot make the remaining 100, even though three 200s match exactly.
  - question: Should the ATM check the balance or should the bank?
    answer: The bank. The ATM holds no authority over an account, and two ATMs can be used at once, so the balance check and the debit have to be one atomic operation on the bank side.
  - question: What is the usual extension question?
    answer: What happens when the cash is dispensed but the network call confirming the debit times out. It is the hardest part of the problem and it has nothing to do with the class diagram.
---

## Clarify first

**Is this the machine or the bank?** The most important question. An ATM is a
terminal: it does not own balances and cannot authorise anything. If the
interviewer wants the account model too, that is a different and larger problem.

**Which denominations, and does the machine know its own stock?** Decides whether
dispensing is a real algorithm or a stub.

**One card type, or also deposits, transfers and balance queries?** Each is a
transition in the same state machine, so the shape does not change — but the
answer tells you how many to draw.

**Is the PIN checked locally or remotely?** Remotely, always. Worth saying so,
because it means authentication is a network call that can fail and the state
machine needs a path for that.

**Does cash come out before or after the account is debited?** This is the
extension question in disguise and it is worth flagging early that you know it is
the hard part.

## Entities and relationships

```text
  +------------------+        +-------------------+
  |       Atm        |o-- 1   |    CashBin        |
  +------------------+        +-------------------+
  | state: State     |        | counts: {int:int} |
  | do(action)        |       | plan(amount)      |
  | withdraw(amount)  |       | commit(plan)      |
  +------------------+        +-------------------+
          |  ..>                        ^
          v                             | strategy
  +-------------------+        +---------------------+
  |   <<Protocol>>    |        |  GreedyPlanner      |
  |      Bank         |        |  ExactPlanner       |
  | authorise(pin)    |        +---------------------+
  | debit(acct, amt)  |
  +-------------------+        +---------------------+
                               |  TRANSITIONS        |
                               |  (State, action)    |
                               |     -> State        |
                               +---------------------+
```

`Bank` is a Protocol owned by the ATM, which is the dependency inversion pattern
again: the terminal declares what it needs from the bank, and the network client
implements it. That is what makes the whole machine testable without a network.

## Why it works — the transition table is the specification

```python
from enum import Enum, auto


class State(Enum):
    IDLE = auto()
    CARD_INSERTED = auto()
    AUTHENTICATED = auto()
    DISPENSING = auto()


# The legal moves, as data. An action absent from this table cannot happen, and
# rejecting it costs no `if` anywhere in the ATM.
TRANSITIONS: dict[tuple[State, str], State] = {
    (State.IDLE, "insert_card"): State.CARD_INSERTED,
    (State.CARD_INSERTED, "enter_pin"): State.AUTHENTICATED,
    (State.CARD_INSERTED, "eject"): State.IDLE,
    (State.AUTHENTICATED, "withdraw"): State.DISPENSING,
    (State.DISPENSING, "take_cash"): State.AUTHENTICATED,
    (State.AUTHENTICATED, "eject"): State.IDLE,
}


class Atm:
    def __init__(self, cash: dict[int, int]) -> None:
        self.state = State.IDLE
        self.cash = dict(cash)

    def do(self, action: str) -> str:
        target = TRANSITIONS.get((self.state, action))
        if target is None:
            return f"{action} rejected in {self.state.name}"
        self.state = target
        return f"{action} -> {self.state.name}"


def plan_greedy(inventory: dict[int, int], amount: int) -> dict[int, int] | None:
    """Largest note first. Correct only with an unlimited supply of each."""
    picked: dict[int, int] = {}
    left = amount
    for note in sorted(inventory, reverse=True):
        take = min(left // note, inventory[note])
        if take:
            picked[note] = take
            left -= note * take
    return None if left else picked


def plan_exact(inventory: dict[int, int], amount: int) -> dict[int, int] | None:
    """Fewest notes that match exactly, respecting how many of each exist."""
    notes = sorted(inventory, reverse=True)

    def search(index: int, left: int) -> dict[int, int] | None:
        if left == 0:
            return {}
        if index == len(notes):
            return None
        note = notes[index]
        # Try the most of this note first, so the first hit uses fewest notes.
        for take in range(min(left // note, inventory[note]), -1, -1):
            rest = search(index + 1, left - note * take)
            if rest is not None:
                return {note: take, **rest} if take else rest
        return None

    return search(0, amount)


atm = Atm({500: 1, 200: 3, 100: 0})

print(atm.do("enter_pin"))          # not legal from IDLE
print(atm.do("insert_card"))
print(atm.do("enter_pin"))
print(atm.do("withdraw"))
print(atm.do("take_cash"))
print(atm.do("eject"))

print()
print("stock:", atm.cash)
print("greedy for 600:", plan_greedy(atm.cash, 600))
print("exact for 600:", plan_exact(atm.cash, 600))
print("exact for 650:", plan_exact(atm.cash, 650))
```

```output
enter_pin rejected in IDLE
insert_card -> CARD_INSERTED
enter_pin -> AUTHENTICATED
withdraw -> DISPENSING
take_cash -> AUTHENTICATED
eject -> IDLE

stock: {500: 1, 200: 3, 100: 0}
greedy for 600: None
exact for 600: {200: 3}
exact for 650: None
```

Three results in that output are the design.

**`enter_pin` was rejected in `IDLE` with no validation code.** There is exactly
one `if` in the whole machine and it is the table lookup. Adding deposits means
adding rows, not branches, and the complete behaviour of the ATM can be read by
printing `TRANSITIONS`.

**Greedy refused 600 that the machine could pay.** It took the single 500 note,
then needed 100 and had none, and gave up — while three 200s match exactly. This
is the part of the problem interviewers actually probe, and "use the largest note
first" is the answer most candidates give. Greedy is only correct for a canonical
denomination set *with unlimited supply of each*, and an ATM has neither.

**`exact` also refused 650, and that is correct.** With no 50 or 100 notes in
stock there is no combination, so the machine must decline rather than
approximate. An ATM that dispensed 600 for a 650 request would be a much worse
bug than one that says no.

## Key method signatures

```text
  Atm.do(action: str) -> str                       # the state machine
  CashBin.plan(amount: int) -> dict[int, int] | None    # which notes, or None
  CashBin.commit(plan: dict[int, int]) -> None     # decrement, atomically
  Bank.authorise(card: str, pin: str) -> bool
  Bank.debit(account: str, amount: int) -> str     # returns a transaction id
```

`plan` and `commit` being separate is the point worth defending. Planning is a
pure function of the stock and the amount, so it is trivially testable; committing
mutates. Fusing them makes the algorithm untestable and the mutation
untraceable.

## Concurrency concerns

**Inside one machine there is no concurrency worth modelling.** One card slot, one
customer, one cash bin. A candidate who introduces locks here is solving a problem
the hardware does not have.

**Between machines there is.** The same account at two ATMs is the classic
double-spend: both read a balance of 100, both authorise 100, both dispense. The
check and the debit must be one atomic operation **at the bank**, not at the
terminal — `UPDATE accounts SET balance = balance - :amount WHERE id = :id AND
balance >= :amount`, and the withdrawal is authorised only if a row changed.

**The cash bin needs its own atomicity.** `plan` then `commit` is a check-then-act
pair, so the decrement must be a single guarded operation. Within one machine a
lock is sufficient and honest.

**The real hazard is partial failure, not contention.** Cash leaving the slot is
not transactional with a database row. That is the extension question below.

## The same design in Java

```java
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

public class AtmDemo {

    enum State { IDLE, CARD_INSERTED, AUTHENTICATED, DISPENSING }

    record Move(State state, String action) {}

    static final Map<Move, State> TRANSITIONS = Map.of(
        new Move(State.IDLE, "insert_card"), State.CARD_INSERTED,
        new Move(State.CARD_INSERTED, "enter_pin"), State.AUTHENTICATED,
        new Move(State.CARD_INSERTED, "eject"), State.IDLE,
        new Move(State.AUTHENTICATED, "withdraw"), State.DISPENSING,
        new Move(State.DISPENSING, "take_cash"), State.AUTHENTICATED,
        new Move(State.AUTHENTICATED, "eject"), State.IDLE);

    static final class Atm {
        State state = State.IDLE;
        final TreeMap<Integer, Integer> cash;

        Atm(Map<Integer, Integer> cash) {
            this.cash = new TreeMap<>(java.util.Comparator.reverseOrder());
            this.cash.putAll(cash);
        }

        String act(String action) {
            State target = TRANSITIONS.get(new Move(state, action));
            if (target == null) { return action + " rejected in " + state; }
            state = target;
            return action + " -> " + state;
        }
    }

    static Map<Integer, Integer> planGreedy(TreeMap<Integer, Integer> stock, int amount) {
        Map<Integer, Integer> picked = new LinkedHashMap<>();
        int left = amount;
        for (Map.Entry<Integer, Integer> entry : stock.entrySet()) {
            int note = entry.getKey();
            int take = Math.min(left / note, entry.getValue());
            if (take > 0) {
                picked.put(note, take);
                left -= note * take;
            }
        }
        return left == 0 ? picked : null;
    }

    static Map<Integer, Integer> planExact(TreeMap<Integer, Integer> stock, int amount) {
        Integer[] notes = stock.keySet().toArray(new Integer[0]);
        return search(stock, notes, 0, amount);
    }

    private static Map<Integer, Integer> search(
            TreeMap<Integer, Integer> stock, Integer[] notes, int index, int left) {
        if (left == 0) { return new LinkedHashMap<>(); }
        if (index == notes.length) { return null; }
        int note = notes[index];
        int most = Math.min(left / note, stock.get(note));
        for (int take = most; take >= 0; take--) {
            Map<Integer, Integer> rest = search(stock, notes, index + 1, left - note * take);
            if (rest != null) {
                if (take > 0) {
                    Map<Integer, Integer> out = new LinkedHashMap<>();
                    out.put(note, take);
                    out.putAll(rest);
                    return out;
                }
                return rest;
            }
        }
        return null;
    }

    public static void main(String[] args) {
        Atm atm = new Atm(Map.of(500, 1, 200, 3, 100, 0));

        System.out.println(atm.act("enter_pin"));
        System.out.println(atm.act("insert_card"));
        System.out.println(atm.act("enter_pin"));
        System.out.println(atm.act("withdraw"));
        System.out.println(atm.act("take_cash"));
        System.out.println(atm.act("eject"));

        System.out.println();
        System.out.println("stock: " + atm.cash);
        System.out.println("greedy for 600: " + planGreedy(atm.cash, 600));
        System.out.println("exact for 600: " + planExact(atm.cash, 600));
        System.out.println("exact for 650: " + planExact(atm.cash, 650));
    }
}
```

```output
enter_pin rejected in IDLE
insert_card -> CARD_INSERTED
enter_pin -> AUTHENTICATED
withdraw -> DISPENSING
take_cash -> AUTHENTICATED
eject -> IDLE

stock: {500=1, 200=3, 100=0}
greedy for 600: null
exact for 600: {200=3}
exact for 650: null
```

Same answers, same failure. Two Java details worth copying.

**A `record` as a composite map key.** `Move(State, String)` gets `equals` and
`hashCode` for free, which is exactly what Python's tuple key gave. Before
records, this needed a nested `Map<State, Map<String, State>>` or a hand-written
key class, which is why so much Java state-machine code is a `switch` instead.

**`TreeMap` with a reverse comparator** keeps the notes in descending order
permanently, so neither planner has to sort. Python sorted on each call;
declaring the order once is better, and it is why the Java `stock` prints
largest-first.

## Common mistakes

**Dispensing greedily.** The headline mistake, and the one the problem exists to
test.

**Branching on state with if statements.** Works for four states, becomes
unreadable at eight, and nobody can tell from the code which actions are legal.

**Letting the ATM decide whether the balance is sufficient.** It has no authority
and no consistent view. The bank decides, atomically.

**Fusing plan and commit.** You lose the ability to test the algorithm, and you
lose the ability to re-plan when a note jams.

**Modelling the card reader, the printer and the screen.** Three classes, no
decisions.

**Treating "insufficient funds" as an exception.** It is an expected outcome with
a screen of its own, like the full parking lot. Exceptions are for the ticket that
does not exist.

## The extension question

**"The cash has been dispensed and the call to the bank times out. What now?"**

This is the one that is always asked, and the answer has three parts.

**You cannot make cash and a database row transactional.** Say that plainly
first. There is no two-phase commit with a physical object, so the only
question is which order to fail in and how to repair.

**Debit first, dispense second.** If the debit succeeds and dispensing fails, the
customer is owed money and the machine knows it — a reversal entry fixes it and
the evidence is in the bank. The other order, dispensing first, risks cash out of
the slot with no record, which is unrecoverable.

**The repair mechanism is an idempotency key plus reconciliation.** Every
withdrawal carries a client-generated transaction id, so a retry after a timeout
is recognised as the same withdrawal rather than a second one. At end of day the
machine's note count is compared against the sum of its committed transactions,
and any difference becomes a reconciliation case for a human.

The point an interviewer is listening for is the first one. A candidate who tries
to make the dispenser transactional has missed that the boundary of the system is
physical, and everything beyond that boundary is compensation rather than
rollback.
