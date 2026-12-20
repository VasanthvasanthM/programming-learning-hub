---
title: Strategy: swapping an algorithm at run time
description: The pattern behind every sort key and every Comparator. Its three roles, why a branch becomes a parameter, and when a plain function is the better answer.
kind: lesson
track: lld
block: Patterns
order: 11
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Strategy puts an algorithm behind an interface so the caller can choose which one to use, at run time, without the surrounding code knowing the difference. It is the pattern underneath every sort key and every Comparator, which is why it is the one worth learning first.
faq:
  - question: What are the three roles in strategy?
    answer: The strategy interface, two or more concrete strategies, and the context that holds one and calls it. The context is the part people forget, and its defining property is that it never names a concrete strategy.
  - question: When is a plain function better than a strategy class?
    answer: When the algorithm is one method with no state and no configuration. Python and modern Java both pass functions, so a class whose only job is to hold one method is pure ceremony. Use a class when the strategy has its own fields.
  - question: How is strategy different from state?
    answer: Who chooses. A strategy is chosen from outside and does not change itself; a state object chooses the next state from inside. The code can look identical, and the difference is where the decision lives.
  - question: Is strategy not just the open/closed principle?
    answer: Strategy is one way of achieving it, and the most common one. Open/closed is the goal — add behaviour without editing existing code; strategy is the specific arrangement of an interface plus a registry that gets you there.
---

## Three rankings, one search page

```python
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Listing:
    title: str
    price_cents: int
    days_old: int


class Ranking(Protocol):
    def score(self, listing: Listing) -> int: ...


class Cheapest:
    def score(self, listing: Listing) -> int:
        return -listing.price_cents


class Newest:
    def score(self, listing: Listing) -> int:
        return -listing.days_old


class BestValue:
    """A rule that combines two things. Still one strategy."""

    def score(self, listing: Listing) -> int:
        return -(listing.price_cents // 1000 + listing.days_old)


class SearchPage:
    """The context. It holds a ranking and never names one."""

    def __init__(self, ranking: Ranking) -> None:
        self._ranking = ranking

    def show(self, listings: list[Listing]) -> list[str]:
        ordered = sorted(listings, key=self._ranking.score, reverse=True)
        return [item.title for item in ordered]


LISTINGS = [
    Listing("studio near the park", 90_000, 30),
    Listing("two rooms by the station", 70_000, 90),
    Listing("loft above the bakery", 120_000, 2),
]

for ranking in (Cheapest(), Newest(), BestValue()):
    print(type(ranking).__name__, SearchPage(ranking).show(LISTINGS))
```

```output
Cheapest ['two rooms by the station', 'studio near the park', 'loft above the bakery']
Newest ['loft above the bakery', 'studio near the park', 'two rooms by the station']
BestValue ['studio near the park', 'loft above the bakery', 'two rooms by the station']
```

Three orderings, and `SearchPage` contains no `if` at all. The three roles are
visible: `Ranking` is the strategy interface, the three classes are concrete
strategies, and `SearchPage` is the context.

## Why it works — the branch becomes a parameter

The version this replaces is a method with a mode argument:

```text
  def show(listings, mode):
      if mode == "cheapest":  ...
      elif mode == "newest":  ...
      elif mode == "value":   ...
```

Everything the open/closed page said about that shape applies, and strategy adds
two properties that a registry of plain data does not.

**The choice becomes a value you can pass around and store.** A mode string has
to be interpreted by whoever receives it, so every layer between the user and the
sort has to carry the string and know what it means. A strategy object is already
the behaviour, so the layers in between carry something they do not have to
understand. That is the practical difference: the knowledge stops leaking
upwards.

**The algorithm gets somewhere to keep its own state.** `BestValue` weighs price
against age. The moment that weighting becomes configurable, it becomes a field
on the strategy — `BestValue(price_weight=2)` — and nothing else changes. With a
mode string you would be threading a weight parameter through every caller that
does not use it.

The cost is the one the KISS page warns about: three classes where there was one
function, and a reader must open two files to see what a search actually does.
Which is why the next section matters.

## In Python the strategy is often just a function

`sorted(key=...)` is the strategy pattern, in the standard library, with the
interface spelled "a callable taking one argument". So the class version above
collapses:

```python
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class Listing:
    title: str
    price_cents: int
    days_old: int


Ranking = Callable[[Listing], int]

RANKINGS: dict[str, Ranking] = {
    "cheapest": lambda item: -item.price_cents,
    "newest": lambda item: -item.days_old,
    "best value": lambda item: -(item.price_cents // 1000 + item.days_old),
}


def show(listings: list[Listing], ranking: Ranking) -> list[str]:
    return [item.title for item in sorted(listings, key=ranking, reverse=True)]


LISTINGS = [
    Listing("studio near the park", 90_000, 30),
    Listing("two rooms by the station", 70_000, 90),
    Listing("loft above the bakery", 120_000, 2),
]

for name, ranking in RANKINGS.items():
    print(name, show(LISTINGS, ranking))
```

```output
cheapest ['two rooms by the station', 'studio near the park', 'loft above the bakery']
newest ['loft above the bakery', 'studio near the park', 'two rooms by the station']
best value ['studio near the park', 'loft above the bakery', 'two rooms by the station']
```

Same three orderings, no classes, and the registry is four lines. If an
interviewer asks you to implement strategy in Python, write the class version so
the roles are visible, then say this out loud — knowing when the pattern
collapses into a language feature is a better signal than reciting it.

## The same pattern in Java

Java's `Comparator` is the same idea, and `Comparator.comparingInt` turns a
method reference into one:

```java
import java.util.Comparator;
import java.util.List;

public class RankingStrategies {

    record Listing(String title, int priceCents, int daysOld) {}

    interface Ranking {
        int score(Listing listing);
    }

    record Cheapest() implements Ranking {
        public int score(Listing l) { return -l.priceCents(); }
    }

    record Newest() implements Ranking {
        public int score(Listing l) { return -l.daysOld(); }
    }

    record BestValue() implements Ranking {
        public int score(Listing l) { return -(l.priceCents() / 1000 + l.daysOld()); }
    }

    /** The context. It holds a ranking and never names one. */
    static final class SearchPage {
        private final Ranking ranking;

        SearchPage(Ranking ranking) { this.ranking = ranking; }

        List<String> show(List<Listing> listings) {
            return listings.stream()
                .sorted(Comparator.comparingInt(ranking::score).reversed())
                .map(Listing::title)
                .toList();
        }
    }

    public static void main(String[] args) {
        List<Listing> listings = List.of(
            new Listing("studio near the park", 90000, 30),
            new Listing("two rooms by the station", 70000, 90),
            new Listing("loft above the bakery", 120000, 2));

        for (Ranking ranking : List.<Ranking>of(new Cheapest(), new Newest(), new BestValue())) {
            System.out.println(ranking.getClass().getSimpleName()
                + " " + new SearchPage(ranking).show(listings));
        }
    }
}
```

```output
Cheapest [two rooms by the station, studio near the park, loft above the bakery]
Newest [loft above the bakery, studio near the park, two rooms by the station]
BestValue [studio near the park, loft above the bakery, two rooms by the station]
```

Because `Ranking` has one abstract method it is a functional interface, so every
one of those records could be written as a lambda instead — `Ranking cheapest = l
-> -l.priceCents();`. Java reaches the same collapse Python did, just with the
interface still named.

One Java detail worth copying: `List.<Ranking>of(...)` carries an explicit type
witness. Without it the compiler infers an intersection of the three record types
rather than `Ranking`, and the loop will not compile — a small thing that costs
people time in interviews.

## Strategy, or just a function?

| Situation | Use |
| --- | --- |
| One method, no state, no configuration | A function or lambda |
| The algorithm has its own fields or options | A strategy class |
| You need to name the variants for configuration or a registry | A class, or a named function in a dictionary |
| Two or more methods belong together (`encode` and `decode`) | A class — a function cannot carry a pair |
| The variant must be serialisable or comparable | A class |

## Common mistakes

**A context that still branches.** If `SearchPage.show` contains `if
isinstance(self._ranking, Cheapest)`, the pattern has been added without
removing what it replaced.

**Strategies that need different arguments.** The moment one strategy needs the
user's location and another does not, the interface starts growing parameters
nobody uses. Pass that data to the strategy's constructor instead, so the method
signature stays the same for all of them.

**Letting the context build the strategy.** `SearchPage` that does
`self._ranking = Cheapest()` by default has become coupled to a concrete
strategy, and every test now has to override it. Pass it in.

**One strategy per combination.** `CheapestThenNewest` as a fourth class is the
class explosion again. Either compose strategies — one that takes a list and
applies them in order as tie-breakers — or accept a small amount of duplication.

**Confusing it with state.** Both are an interface, a few implementations, and an
object holding one. The difference is that a strategy is handed in from outside
and never replaces itself, while a state sets the next state during its own
method. If your strategies are assigning to `context._strategy`, you have
written the state pattern.

## Practice

A payroll system has `calculate(employee)` with branches for hourly, salaried and
commissioned staff. Hourly needs the timesheet, commissioned needs the sales
figures, salaried needs neither. Design the strategy interface.

### Answer

The temptation is `calculate(employee, timesheet, sales)`, which forces every
caller to fetch data two thirds of strategies ignore — and that is a wide
interface in the sense the interface-segregation page described. Instead give
each strategy the data it needs at construction time:
`HourlyPay(timesheet_repo)`, `CommissionPay(sales_repo)`, `SalariedPay()`. The
interface stays `calculate(employee) -> int` for all three, the strategies differ
in their constructors rather than in their methods, and the composition root is
the only place that knows which repositories exist.
