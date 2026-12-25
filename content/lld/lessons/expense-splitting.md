---
title: Design an expense splitting app
description: Split strategies behind one interface, the remainder problem when cents do not divide by three, and why settling up is derived rather than stored.
kind: lesson
track: lld
block: Design problems
order: 35
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Splitting is a strategy per expense — equal, exact, by shares — and every strategy must return amounts that sum to exactly the total, which forces you to handle the remainder when cents do not divide evenly. Balances are then derived from the expense list, never stored, and settling up is a greedy pass over them.
faq:
  - question: What happens when a total does not divide evenly?
    answer: Someone pays an extra cent. Hand the remainder out one cent at a time so the shares sum back to the total exactly; dividing and rounding each share independently loses or invents money, which is the bug this problem is really testing.
  - question: Should balances be stored or computed?
    answer: Computed from the expenses. A stored balance can drift from the expenses that produced it, and once it has drifted there is no way to tell which is right. Deriving it means the expense list is the only truth.
  - question: Is the greedy settle-up algorithm optimal?
    answer: No, and claiming it is is a common error. Minimising the number of transfers is NP-hard in general. Greedy gives a good answer quickly and never more transfers than there are people minus one, which is what the product needs.
  - question: What is the usual extension question?
    answer: Multiple currencies. It breaks the assumption that balances can be added at all, and the right answer separates the recorded amount from the amount used for settlement.
---

Splitting is a strategy per expense, and every strategy must return amounts that
sum to **exactly** the total. Balances are then derived from the expense list,
never stored.

On this page you will learn:

- why the remainder, not the division, is what this problem is really testing
- why balances must be computed from expenses rather than updated in place
- why the greedy settle-up is good enough, and why claiming it is optimal is wrong
- what multiple currencies break, and where the exchange rate has to live

:::syntax
```python
class Split(Protocol):
    def shares(self, total: int, members: list[str]) -> dict[str, int]: ...
    # postcondition: sum(shares.values()) == total, always
```

Whole cents, as `int`, everywhere. A splitting app built on floats is off by
fractions of a cent within a week.
:::

| What is actually graded | The answer |
| --- | --- |
| What happens when the total does not divide evenly | Hand the remainder out one cent at a time. Rounding each share independently loses or invents money |
| Whether balances are stored | No. The expense list is the only truth, so nothing can drift from it |
| Whether greedy settling is optimal | It is not — minimising transfers is NP-hard. It is fast and never exceeds *people − 1* transfers, which is what the product needs |
| What a settlement is | Another expense. Otherwise a paid debt reappears |

| Derived balances give you | Why |
| --- | --- |
| Concurrent expense entry with no locks | Appends commute: addition is commutative, so order does not matter |
| Correct edits and deletions for free | An edit is simply a different list, and everything recomputes |
| One place to be wrong | A stored balance that has drifted cannot be told apart from a correct one |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| How can an expense be split? | Equally, by exact amounts, by percentage, by shares. The answer is "all of them eventually", which makes it a strategy from the first minute |
| Can the person who paid be excluded from the split? | Yes — someone buys the taxi they are not in. So the payer and the members are independent |
| Are there groups, or just pairwise friendships? | Groups, usually. A balance is still pairwise underneath |
| One currency? | Say yes for now, and flag it as the extension question |
| Do settlements get recorded? | They must, or a paid debt reappears. The elegant version is that a settlement is simply another expense |

## Entities and relationships

```text
  +---------------+ 1    0..* +------------------+ o-- 1  +----------------+
  |     Group     |*---------*|     Expense      |------->|  <<abstract>>  |
  +---------------+           +------------------+        |     Split      |
  | members       |           | description      |        +----------------+
  | add(expense)  |           | payer            |        | shares(total,  |
  | balances()    |           | total_cents      |        |   members)     |
  +---------------+           | members          |        +----------------+
                              +------------------+          ^    ^     ^
                                                             |    |     |
                                              EqualSplit  ExactSplit  ShareSplit

  +----------------+
  |     User       |      balances() -> {user: net_cents}   (DERIVED, not stored)
  +----------------+      settle(balances) -> [(payer, payee, cents)]
```

Two decisions are in that drawing.

**`payer` and `members` are separate fields.** The person who paid is not
necessarily one of the people who owe. Collapsing them is the first modelling
mistake here.

**There is no `Balance` entity.** Balances are a function of the expense list.
Storing them creates a second source of truth that can disagree with the first,
and when it does there is no way to know which is right.

## Why it works — every split must sum to the total

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


class Split(ABC):
    @abstractmethod
    def shares(self, total: int, members: list[str]) -> dict[str, int]:
        """Who owes what, in cents. Must sum to exactly `total`."""


class EqualSplit(Split):
    def shares(self, total: int, members: list[str]) -> dict[str, int]:
        base, extra = divmod(total, len(members))
        # Cents do not divide by three. Hand the remainder out one cent at a
        # time, so the shares always sum back to the total.
        return {m: base + (1 if i < extra else 0) for i, m in enumerate(members)}


@dataclass
class ExactSplit(Split):
    amounts: dict[str, int]

    def shares(self, total: int, members: list[str]) -> dict[str, int]:
        given = sum(self.amounts.values())
        if given != total:
            raise ValueError(f"exact split sums to {given}, not {total}")
        return dict(self.amounts)


@dataclass
class ShareSplit(Split):
    """Weights: a couple counts as two, a single person as one."""

    weights: dict[str, int]

    def shares(self, total: int, members: list[str]) -> dict[str, int]:
        units = sum(self.weights[m] for m in members)
        out: dict[str, int] = {}
        given = 0
        for index, member in enumerate(members):
            if index == len(members) - 1:
                out[member] = total - given          # the last share absorbs rounding
            else:
                out[member] = total * self.weights[member] // units
                given += out[member]
        return out


@dataclass(frozen=True)
class Expense:
    description: str
    payer: str                      # who paid, not necessarily a member
    total_cents: int
    members: tuple[str, ...]        # who owes a share
    split: Split


class Group:
    def __init__(self, members: list[str]) -> None:
        self.members = members
        self.expenses: list[Expense] = []

    def add(self, expense: Expense) -> dict[str, int]:
        shares = expense.split.shares(expense.total_cents, list(expense.members))
        self.expenses.append(expense)
        return shares

    def balances(self) -> dict[str, int]:
        """Positive means owed to you. Derived every time, never stored."""
        net = {m: 0 for m in self.members}
        for expense in self.expenses:
            shares = expense.split.shares(expense.total_cents, list(expense.members))
            net[expense.payer] += expense.total_cents
            for member, owed in shares.items():
                net[member] -= owed
        return net


def settle(balances: dict[str, int]) -> list[tuple[str, str, int]]:
    """Largest debtor pays largest creditor, repeatedly."""
    owes = sorted(([m, -v] for m, v in balances.items() if v < 0),
                  key=lambda row: (-row[1], row[0]))
    owed = sorted(([m, v] for m, v in balances.items() if v > 0),
                  key=lambda row: (-row[1], row[0]))

    transfers: list[tuple[str, str, int]] = []
    i = j = 0
    while i < len(owes) and j < len(owed):
        pay = min(owes[i][1], owed[j][1])
        transfers.append((owes[i][0], owed[j][0], pay))
        owes[i][1] -= pay
        owed[j][1] -= pay
        if owes[i][1] == 0:
            i += 1
        if owed[j][1] == 0:
            j += 1
    return transfers


everyone = ("ama", "bo", "cem")
group = Group(list(everyone))

dinner = group.add(Expense("dinner", "ama", 10000, everyone, EqualSplit()))
print("dinner shares:", dinner, "sum", sum(dinner.values()))

awkward = EqualSplit().shares(1000, list(everyone))
print("1000 split three ways:", awkward, "sum", sum(awkward.values()))

try:
    ExactSplit({"ama": 2000, "bo": 2000}).shares(5000, ["ama", "bo"])
except ValueError as error:
    print("rejected:", error)

group.add(Expense("taxi", "bo", 4500, everyone, EqualSplit()))
group.add(Expense("hotel", "cem", 30000, everyone,
                  ShareSplit({"ama": 2, "bo": 1, "cem": 1})))

print("balances:", group.balances())
for payer, payee, amount in settle(group.balances()):
    print(f"  {payer} pays {payee} {amount}")
```

```output
dinner shares: {'ama': 3334, 'bo': 3333, 'cem': 3333} sum 10000
1000 split three ways: {'ama': 334, 'bo': 333, 'cem': 333} sum 1000
rejected: exact split sums to 4000, not 5000
balances: {'ama': -9834, 'bo': -7833, 'cem': 17667}
  ama pays cem 9834
  bo pays cem 7833
```

The first two lines are the point of the whole page. 10000 split three ways is
3333.33 each, and there is no such thing as a third of a cent. The shares printed
are 3334, 3333 and 3333 — **they sum to exactly 10000**, because the remainder was
handed out rather than rounded away. The common implementation,
`round(total / len(members), 2)` for each member, produces three shares of 33.33
that sum to 99.99, and a group that is permanently one cent out of balance for
reasons nobody can find.

The third line shows why `shares` is the right place for validation: an exact
split that does not add up is a programming error, not a user error, and it is
caught where the invariant lives rather than three layers later.

The balances line is derived from three expenses with three different split
strategies, and it sums to zero — which is the invariant worth asserting in a
test, because every bug in this problem breaks it.

## Key method signatures

```text
  Split.shares(total: int, members: list[str]) -> dict[str, int]   # sums to total
  Group.add(expense: Expense) -> dict[str, int]
  Group.balances() -> dict[str, int]              # derived; sums to zero
  settle(balances: dict[str, int]) -> list[tuple[str, str, int]]
```

Everything is `int` cents. Say that out loud: a splitting app built on floats will
produce a group that is off by fractions of a cent within a week, and it is the
single most predictable failure in this problem.

`settle` being a free function rather than a method is deliberate — it is a pure
transformation of balances to transfers, so it needs no group, no database and no
mocking to test.

## Concurrency concerns

This problem has less contention than the others and more consistency risk,
which is worth saying rather than inventing locks.

| The concern | The answer |
| --- | --- |
| Two people adding expenses at once | Fine, with no lock. Expenses are appends and they commute — a direct benefit of deriving balances instead of incrementing them |
| Two people settling at once | The real risk: both pay the same debt. Record the settlement with the balance version it was computed from and reject it if the group has moved on — optimistic concurrency, because conflicts are rare and the user can see the new balance and retry |
| Editing or deleting an old expense | With derived balances it is simply a different list, and everything recomputes. With stored balances you must reverse the old effect and apply the new one, which is where real apps lose money |
| Ten years of history | Do not replay everything per page load. A periodic snapshot — balances as of a date, plus the expenses since — bounds the work while keeping the expense list authoritative |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class ExpenseSplitDemo {

    interface Split {
        /** Who owes what, in cents. Must sum to exactly total. */
        Map<String, Integer> shares(int total, List<String> members);
    }

    static final class EqualSplit implements Split {
        public Map<String, Integer> shares(int total, List<String> members) {
            int base = total / members.size();
            int extra = total % members.size();
            Map<String, Integer> out = new LinkedHashMap<>();
            for (int i = 0; i < members.size(); i++) {
                out.put(members.get(i), base + (i < extra ? 1 : 0));
            }
            return out;
        }
    }

    record ExactSplit(Map<String, Integer> amounts) implements Split {
        public Map<String, Integer> shares(int total, List<String> members) {
            int given = amounts.values().stream().mapToInt(Integer::intValue).sum();
            if (given != total) {
                throw new IllegalArgumentException(
                    "exact split sums to " + given + ", not " + total);
            }
            return new LinkedHashMap<>(amounts);
        }
    }

    record ShareSplit(Map<String, Integer> weights) implements Split {
        public Map<String, Integer> shares(int total, List<String> members) {
            int units = members.stream().mapToInt(weights::get).sum();
            Map<String, Integer> out = new LinkedHashMap<>();
            int given = 0;
            for (int i = 0; i < members.size(); i++) {
                String member = members.get(i);
                if (i == members.size() - 1) {
                    out.put(member, total - given);
                } else {
                    int share = total * weights.get(member) / units;
                    out.put(member, share);
                    given += share;
                }
            }
            return out;
        }
    }

    record Expense(String description, String payer, int totalCents,
                   List<String> members, Split split) {}

    static final class Group {
        final List<String> members;
        final List<Expense> expenses = new ArrayList<>();

        Group(List<String> members) { this.members = members; }

        Map<String, Integer> add(Expense expense) {
            Map<String, Integer> shares =
                expense.split().shares(expense.totalCents(), expense.members());
            expenses.add(expense);
            return shares;
        }

        Map<String, Integer> balances() {
            Map<String, Integer> net = new LinkedHashMap<>();
            for (String member : members) { net.put(member, 0); }
            for (Expense expense : expenses) {
                net.merge(expense.payer(), expense.totalCents(), Integer::sum);
                expense.split().shares(expense.totalCents(), expense.members())
                    .forEach((member, owed) -> net.merge(member, -owed, Integer::sum));
            }
            return net;
        }
    }

    record Transfer(String payer, String payee, int cents) {}

    static List<Transfer> settle(Map<String, Integer> balances) {
        List<Map.Entry<String, Integer>> owes = new ArrayList<>();
        List<Map.Entry<String, Integer>> owed = new ArrayList<>();
        balances.forEach((name, value) -> {
            if (value < 0) { owes.add(Map.entry(name, -value)); }
            if (value > 0) { owed.add(Map.entry(name, value)); }
        });
        Comparator<Map.Entry<String, Integer>> biggestFirst =
            Map.Entry.<String, Integer>comparingByValue().reversed()
                .thenComparing(Map.Entry::getKey);
        owes.sort(biggestFirst);
        owed.sort(biggestFirst);

        int[] owesLeft = owes.stream().mapToInt(Map.Entry::getValue).toArray();
        int[] owedLeft = owed.stream().mapToInt(Map.Entry::getValue).toArray();
        List<Transfer> transfers = new ArrayList<>();
        int i = 0;
        int j = 0;
        while (i < owesLeft.length && j < owedLeft.length) {
            int pay = Math.min(owesLeft[i], owedLeft[j]);
            transfers.add(new Transfer(owes.get(i).getKey(), owed.get(j).getKey(), pay));
            owesLeft[i] -= pay;
            owedLeft[j] -= pay;
            if (owesLeft[i] == 0) { i++; }
            if (owedLeft[j] == 0) { j++; }
        }
        return transfers;
    }

    public static void main(String[] args) {
        List<String> everyone = List.of("ama", "bo", "cem");
        Group group = new Group(new ArrayList<>(everyone));

        Map<String, Integer> dinner = group.add(
            new Expense("dinner", "ama", 10000, everyone, new EqualSplit()));
        System.out.println("dinner shares: " + dinner + " sum "
            + dinner.values().stream().mapToInt(Integer::intValue).sum());

        Map<String, Integer> awkward = new EqualSplit().shares(1000, everyone);
        System.out.println("1000 split three ways: " + awkward + " sum "
            + awkward.values().stream().mapToInt(Integer::intValue).sum());

        try {
            new ExactSplit(Map.of("ama", 2000, "bo", 2000))
                .shares(5000, List.of("ama", "bo"));
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        group.add(new Expense("taxi", "bo", 4500, everyone, new EqualSplit()));
        group.add(new Expense("hotel", "cem", 30000, everyone,
            new ShareSplit(Map.of("ama", 2, "bo", 1, "cem", 1))));

        System.out.println("balances: " + group.balances());
        for (Transfer transfer : settle(group.balances())) {
            System.out.println("  " + transfer.payer() + " pays "
                + transfer.payee() + " " + transfer.cents());
        }
    }
}
```

```output
dinner shares: {ama=3334, bo=3333, cem=3333} sum 10000
1000 split three ways: {ama=334, bo=333, cem=333} sum 1000
rejected: exact split sums to 4000, not 5000
balances: {ama=-9834, bo=-7833, cem=17667}
  ama pays cem 9834
  bo pays cem 7833
```

Same numbers, same remainder handling. `LinkedHashMap` throughout rather than
`HashMap` is load-bearing again: the remainder goes to the *first* members, so
the iteration order has to be the member order, not a hash order. With a plain
`HashMap` the extra cent would land on an arbitrary person and the output would
differ between runs of the same program.

`net.merge(key, delta, Integer::sum)` is the Java spelling of `net[key] += delta`
with a safe default, and it is worth preferring to `get`-then-`put` for the same
check-then-act reason that keeps appearing on this track.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Rounding each share independently | The shares no longer sum to the total: money is lost or invented | Divide, then hand the remainder out one cent at a time |
| Floats for money | A group is off by fractions of a cent within a week — the most predictable failure in this problem | Whole cents as `int`, everywhere |
| Storing balances | They drift from the expenses that produced them, and then nothing can say which is right | Derive them; the expense list is the only truth |
| Not recording settlements | A paid debt reappears on the next recomputation | A settlement is just another expense |
| Claiming greedy settling is optimal | A confident wrong answer to a question the interviewer knows | Say it is good, bounded by *people − 1* transfers, and that the optimum is NP-hard |
| Assuming the payer is always in the split | The person who bought a taxi they were not in is charged for it | Payer and members are independent |

## The extension question

**"Someone paid in a different currency. What changes?"**

The honest first sentence is that balances can no longer be added, so the single
`net` map is wrong as it stands.

The working design separates two amounts per expense: the **recorded amount** in
the currency it was paid in, which never changes, and the **settlement amount** in
the group's chosen currency, computed with the rate *at the time of the expense*
and then frozen. Balances are summed in the settlement currency only. The expense
keeps both, so a receipt still shows what was actually paid.

The decision an interviewer is probing is where the rate comes from, and the right
answer is that it is stored on the expense rather than looked up at display time.
If balances are recomputed with today's rate, every group's history changes
silently every day — a debt agreed last month quietly becomes a different number,
and no user will ever accept that. Freezing the rate makes the expense immutable,
which is the same reasoning that keeps balances derived from expenses rather than
the other way round.

:::keypoints
- Every split strategy must return shares that sum to exactly the total — the remainder is the real content of this problem.
- Whole cents as integers, everywhere. Floats drift within a week.
- Derive balances from the expense list; a stored balance can drift and then nothing can say which is right.
- Because expenses are appends and addition commutes, concurrent entry needs no locks at all.
- A settlement is another expense, or a paid debt reappears.
- Greedy settling is fast and bounded by *people − 1* transfers; the true optimum is NP-hard, so do not claim it.
:::
