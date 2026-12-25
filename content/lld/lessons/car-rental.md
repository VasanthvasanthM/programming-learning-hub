---
title: Design a car rental system
description: Availability over a date range is an interval overlap problem. The half-open interval that makes a same-day handover legal, and the off-by-one everyone ships.
kind: lesson
track: lld
block: Design problems
order: 40
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A vehicle is not available or unavailable — it is available for a date range, which makes this an interval overlap problem. Treat a booking as half-open, from pickup inclusive to dropoff exclusive, and a car returned on the fifth can be collected on the fifth without a false conflict.
faq:
  - question: What is the overlap condition?
    answer: Two half-open ranges overlap when a.start is before b.end and b.start is before a.end. Both comparisons are strict. Using less-than-or-equal on either side makes a same-day handover look like a double booking.
  - question: Why half-open rather than inclusive on both ends?
    answer: Because the dropoff day is a boundary, not a day of use. With inclusive ends you must subtract one day somewhere, and that subtraction is forgotten in exactly one of the places it is needed.
  - question: Should a customer book a category or a specific car?
    answer: A category. Which car they get is an allocation decision made as late as possible, which lets the branch move vehicles around and still honour every booking.
  - question: What is the usual extension question?
    answer: One-way rental, where the car is dropped at a different branch. It breaks the assumption that a vehicle belongs to one location and turns availability into a question about where the car will be, not only when.
---

A vehicle is not available or unavailable — it is available **for a date range**,
which makes this an interval overlap problem.

On this page you will learn:

- why a boolean on the vehicle cannot express a future booking
- the overlap condition, and why both comparisons must be strict
- why half-open ranges remove the day-subtraction everyone forgets
- why allocating the specific car as late as possible reduces contention

:::syntax
```python
# half-open: pickup inclusive, dropoff exclusive
def overlaps(a_start, a_end, b_start, b_end) -> bool:
    return a_start < b_end and b_start < a_end      # BOTH comparisons strict
```

A car returned on the fifth can be collected on the fifth, with no false
conflict. Loosen either comparison and a same-day handover looks like a double
booking.
:::

| What is actually graded | The answer |
| --- | --- |
| How availability is modelled | As a range question, never a flag. There is nowhere to put a stale boolean |
| The overlap condition | `a.start < b.end and b.start < a.end` — both strict |
| Why half-open | The dropoff day is a boundary, not a day of use. Inclusive ends force a subtraction that gets forgotten in exactly one place |
| Whether a customer books a car or a category | A category. Which car they get is an allocation decision made as late as possible |

| The question | Car rental | Hotel booking |
| --- | --- | --- |
| Is the unit unique? | Yes — this plate, this car | No — rooms of a type are interchangeable |
| So availability is | Interval overlap, per vehicle | A count of rooms taken, per night |
| And a conflict is | Two ranges overlapping on one plate | A night whose free count has reached zero |

Same booking problem, two different data structures — and knowing which you have
is the decision.

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Does the customer book a specific car, or a class of car? | A class, almost always — and that matters, because allocation can then be deferred |
| Are pickup and dropoff dates or timestamps? | Dates keep the example readable; real systems use timestamps plus a turnaround window for cleaning |
| One branch or several? | Several means one-way rentals, which is the extension question |
| Is pricing per day, with weekend and seasonal rates? | Then it is a strategy, for the same reason as the parking lot's fee |
| What happens when a car is returned late? | It makes the next booking of that car unservable — a real operational problem, and worth naming |

## Entities and relationships

```text
  +------------------+ 1    0..* +---------------------+
  |     Vehicle      |o---------*|     Reservation     |
  +------------------+           +---------------------+
  | plate (identity) |           | id                  |
  | category         |           | plate               |
  +------------------+           | pickup   (INCLUSIVE)|
          ^ *                    | dropoff  (EXCLUSIVE)|
          |                      | overlaps(from, to)  |
  +------------------+           +---------------------+
  |   RentalBranch   |
  +------------------+           +---------------------+
  | vehicles         |           |   <<Protocol>>      |
  | reservations     |           |     PriceRule       |
  | available(cat,   |           | price(days, cat)    |
  |   from, to)      |           +---------------------+
  | reserve(...)     |
  +------------------+
```

The two capitalised words are the design. A reservation is a **half-open
interval**: the car is in use from `pickup`, and free again on `dropoff`. Get
that wrong and you either refuse a legitimate same-day handover or accept a
genuine double booking, and both bugs look like rounding errors in a date
library.

## Why it works — two strict comparisons and nothing else

```python
from dataclasses import dataclass
from datetime import date
from enum import Enum


class Category(Enum):
    SMALL = "small"
    ESTATE = "estate"
    VAN = "van"


@dataclass(frozen=True)
class Vehicle:
    plate: str
    category: Category


@dataclass(frozen=True)
class Reservation:
    id: str
    plate: str
    pickup: date        # inclusive: the car is in use from this day
    dropoff: date       # EXCLUSIVE: the car is free again on this day

    def overlaps(self, pickup: date, dropoff: date) -> bool:
        """Half-open [pickup, dropoff). Touching at a boundary is not overlap."""
        return self.pickup < dropoff and pickup < self.dropoff


class RentalBranch:
    def __init__(self, vehicles: list[Vehicle]) -> None:
        self.vehicles = vehicles
        self.reservations: list[Reservation] = []
        self._issued = 0

    def available(self, category: Category, pickup: date, dropoff: date) -> list[str]:
        if pickup >= dropoff:
            raise ValueError("dropoff must be after pickup")
        busy = {r.plate for r in self.reservations if r.overlaps(pickup, dropoff)}
        return [
            vehicle.plate
            for vehicle in self.vehicles
            if vehicle.category is category and vehicle.plate not in busy
        ]

    def reserve(self, category: Category, pickup: date, dropoff: date) -> str:
        free = self.available(category, pickup, dropoff)
        if not free:
            return f"no {category.value} free {pickup.isoformat()} to {dropoff.isoformat()}"
        self._issued += 1
        booking = Reservation(f"R-{self._issued}", free[0], pickup, dropoff)
        self.reservations.append(booking)
        return (f"{booking.id}: {booking.plate} "
                f"{pickup.isoformat()} to {dropoff.isoformat()}")


day = date.fromisoformat

branch = RentalBranch([
    Vehicle("S-1", Category.SMALL),
    Vehicle("S-2", Category.SMALL),
    Vehicle("V-1", Category.VAN),
])

print(branch.reserve(Category.SMALL, day("2026-06-01"), day("2026-06-05")))
print(branch.reserve(Category.SMALL, day("2026-06-03"), day("2026-06-08")))
print(branch.reserve(Category.SMALL, day("2026-06-04"), day("2026-06-06")))
print(branch.reserve(Category.SMALL, day("2026-06-05"), day("2026-06-07")))
print("small free 1 to 5 June:",
      branch.available(Category.SMALL, day("2026-06-01"), day("2026-06-05")))
print(branch.reserve(Category.VAN, day("2026-06-01"), day("2026-06-02")))

try:
    branch.available(Category.SMALL, day("2026-06-05"), day("2026-06-05"))
except ValueError as error:
    print("rejected:", error)
```

```output
R-1: S-1 2026-06-01 to 2026-06-05
R-2: S-2 2026-06-03 to 2026-06-08
no small free 2026-06-04 to 2026-06-06
R-3: S-1 2026-06-05 to 2026-06-07
small free 1 to 5 June: []
R-4: V-1 2026-06-01 to 2026-06-02
rejected: dropoff must be after pickup
```

The fourth line is the whole page. `S-1` was booked from 1 June to 5 June, and
the same car was booked again **from 5 June** — no conflict, because the dropoff
is exclusive. A fleet of two cars served three overlapping bookings, and the
system neither double-booked nor invented a shortage.

Write the condition with `<=` on either side and that fourth line becomes
"no small free". Nobody notices in testing, because the test data rarely has a
booking that starts exactly when another ends. In production it is the most
common day of all: cars are returned in the morning and collected in the
afternoon.

The third line shows the other half working. 4 June to 6 June genuinely overlaps
both existing bookings, so it is refused rather than squeezed in.

And the last line is the guard. A zero-length range is not a rental, and allowing
it means `overlaps` returns `False` for everything — a range that conflicts with
nothing and so appears bookable against every car at once.

Notice what is missing: there is no `is_available` flag on `Vehicle`. Availability
is not a property of a car, it is a question about a car *and* a date range, and a
boolean cannot hold the answer.

## Key method signatures

```text
  Reservation.overlaps(pickup: date, dropoff: date) -> bool
  RentalBranch.available(category: Category, pickup: date, dropoff: date) -> list[str]
  RentalBranch.reserve(category: Category, pickup: date, dropoff: date) -> Reservation | Refusal
  PriceRule.price_cents(days: int, category: Category) -> int
```

`available` taking a range rather than returning a boolean is the signature that
makes the design correct by construction — there is nowhere to put a stale flag.

The scan over all reservations is honest at this scale and wrong at a large one.
Say so: in a real system this is an index on `(plate, pickup, dropoff)` and the
overlap becomes a range query, or a per-day availability table if the ranges are
short and bounded.

## Concurrency concerns

**The booking race is check-then-act over a range.** Two customers asking for the
last small car on overlapping dates both see it free. The fix is the same as every
other claim on this track, with one extra wrinkle: the condition is a range
rather than an equality.

```text
  INSERT INTO reservations (plate, pickup, dropoff)
  SELECT :plate, :pickup, :dropoff
   WHERE NOT EXISTS (
     SELECT 1 FROM reservations
      WHERE plate = :plate AND pickup < :dropoff AND :pickup < dropoff)
```

One statement, and a zero row count means somebody booked it first. Databases
that support exclusion constraints can enforce the same thing declaratively,
which is better still because then no query can get it wrong.

**Allocating the specific car as late as possible reduces contention.** If a
customer books a category and the plate is assigned at pickup, two bookings of the
same category never conflict until the fleet is actually full. That turns a
per-vehicle race into a per-category counter.

**A late return is not a concurrency bug, and should not be modelled as one.** The
car exists, the next booking exists, and reality has broken the schedule. The
design needs a path for it — reassign the next customer to another vehicle in the
category — which is another reason to allocate late.

Collected:

| The concern | The answer |
| --- | --- |
| The booking race | Check-then-act over a *range*. One conditional `INSERT ... WHERE NOT EXISTS (...overlap...)`, where a zero row count means somebody booked first — or an exclusion constraint, which is better still because then no query can get it wrong |
| Reducing contention | Allocate the plate at pickup, not at booking. Two bookings of one category then never conflict until the fleet is actually full — a per-vehicle race becomes a per-category counter |
| A late return | Not a concurrency bug and should not be modelled as one. The car exists, the next booking exists, and reality broke the schedule — the design needs a reassignment path, which is another reason to allocate late |
| The scan over reservations | Honest at this scale, wrong at a large one. An index on `(plate, pickup, dropoff)` turns the overlap into a range query |

## The same design in Java

```java
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class CarRentalDemo {

    enum Category {
        SMALL("small"), ESTATE("estate"), VAN("van");

        private final String label;
        Category(String label) { this.label = label; }
        @Override public String toString() { return label; }
    }

    record Vehicle(String plate, Category category) {}

    record Reservation(String id, String plate, LocalDate pickup, LocalDate dropoff) {

        /** Half-open [pickup, dropoff). Touching at a boundary is not overlap. */
        boolean overlaps(LocalDate from, LocalDate to) {
            return pickup.isBefore(to) && from.isBefore(dropoff);
        }
    }

    static final class RentalBranch {
        private final List<Vehicle> vehicles;
        private final List<Reservation> reservations = new ArrayList<>();
        private int issued = 0;

        RentalBranch(List<Vehicle> vehicles) { this.vehicles = vehicles; }

        List<String> available(Category category, LocalDate pickup, LocalDate dropoff) {
            if (!pickup.isBefore(dropoff)) {
                throw new IllegalArgumentException("dropoff must be after pickup");
            }
            Set<String> busy = new HashSet<>();
            for (Reservation reservation : reservations) {
                if (reservation.overlaps(pickup, dropoff)) { busy.add(reservation.plate()); }
            }
            return vehicles.stream()
                .filter(v -> v.category() == category && !busy.contains(v.plate()))
                .map(Vehicle::plate)
                .toList();
        }

        String reserve(Category category, LocalDate pickup, LocalDate dropoff) {
            List<String> free = available(category, pickup, dropoff);
            if (free.isEmpty()) {
                return "no " + category + " free " + pickup + " to " + dropoff;
            }
            issued++;
            Reservation booking = new Reservation("R-" + issued, free.get(0), pickup, dropoff);
            reservations.add(booking);
            return booking.id() + ": " + booking.plate() + " " + pickup + " to " + dropoff;
        }
    }

    public static void main(String[] args) {
        RentalBranch branch = new RentalBranch(List.of(
            new Vehicle("S-1", Category.SMALL),
            new Vehicle("S-2", Category.SMALL),
            new Vehicle("V-1", Category.VAN)));

        System.out.println(branch.reserve(Category.SMALL,
            LocalDate.parse("2026-06-01"), LocalDate.parse("2026-06-05")));
        System.out.println(branch.reserve(Category.SMALL,
            LocalDate.parse("2026-06-03"), LocalDate.parse("2026-06-08")));
        System.out.println(branch.reserve(Category.SMALL,
            LocalDate.parse("2026-06-04"), LocalDate.parse("2026-06-06")));
        System.out.println(branch.reserve(Category.SMALL,
            LocalDate.parse("2026-06-05"), LocalDate.parse("2026-06-07")));
        System.out.println("small free 1 to 5 June: " + branch.available(Category.SMALL,
            LocalDate.parse("2026-06-01"), LocalDate.parse("2026-06-05")));
        System.out.println(branch.reserve(Category.VAN,
            LocalDate.parse("2026-06-01"), LocalDate.parse("2026-06-02")));

        try {
            branch.available(Category.SMALL,
                LocalDate.parse("2026-06-05"), LocalDate.parse("2026-06-05"));
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
R-1: S-1 2026-06-01 to 2026-06-05
R-2: S-2 2026-06-03 to 2026-06-08
no small free 2026-06-04 to 2026-06-06
R-3: S-1 2026-06-05 to 2026-06-07
small free 1 to 5 June: []
R-4: V-1 2026-06-01 to 2026-06-02
rejected: dropoff must be after pickup
```

`!pickup.isBefore(dropoff)` rather than `pickup.isAfter(dropoff)` is the guard
written correctly: the second form lets an equal pair through, which is the
zero-length range that conflicts with nothing. Java's date API has no `>=`, so
the negation has to be done by hand, and this is the spot where it is most often
done wrong.

`pickup.isBefore(to) && from.isBefore(dropoff)` is the same two strict
comparisons as the Python. Both comparisons are strict, both directions — and
that symmetry is the thing to remember, because the condition reads correctly even
when you cannot recall which end is exclusive.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An `is_available` boolean on the vehicle | It cannot express a future booking, so the system can only answer "free right now" | Make availability a question about a range |
| An inclusive dropoff date | Either phantom conflicts on handover days, or real double bookings — depending on which comparison you loosened | Half-open: pickup inclusive, dropoff exclusive, both comparisons strict |
| Allowing a zero-length range | It overlaps nothing, so it is bookable against every car at once | Reject it at the boundary |
| Assigning a specific car at booking time | More contention, and the branch loses the ability to shuffle its fleet | Book a category; allocate the plate at pickup |
| Scanning reservations with no index | Fine on a page, quadratic in a fleet | An index on `(plate, pickup, dropoff)`, and a range query |
| Modelling the counter staff, the keys and the car park | No decisions in any of them | Name them and move on |

## The extension question

**"The customer collects in one city and drops off in another. What changes?"**

Availability stops being a question about a vehicle and becomes a question about a
vehicle *and a place*, and saying that first is the answer.

Concretely: a reservation gains `pickup_branch` and `dropoff_branch`, and a
vehicle no longer has a home. To know whether a car can serve a booking you need
to know where it will be when the booking starts, which means availability is
computed by walking that vehicle's reservations in order and tracking where each
one leaves it. A car dropped in another city on the fifth is simply not available
at the original branch on the sixth, however empty its calendar looks.

The part worth volunteering is that this makes the fleet drift. One-way rentals
accumulate cars where people travel to and strip them from where people travel
from, so the system needs **repositioning** — empty moves between branches that
occupy a vehicle without earning anything. Those are reservations too, with no
customer, and modelling them as such means the availability logic does not need a
special case. The pricing consequence is the familiar one: one-way fees exist to
pay for the repositioning, which is why they are sometimes larger than the rental.

:::keypoints
- A vehicle is available for a range, never simply available — a boolean cannot hold a future booking.
- Two half-open ranges overlap when `a.start < b.end and b.start < a.end`, with both comparisons strict.
- Half-open ranges mean the dropoff day is a boundary, so no subtraction is needed anywhere.
- A zero-length range overlaps nothing and would be bookable against every car, so reject it.
- Customers book a category; allocate the plate as late as possible, which turns a per-vehicle race into a per-category counter.
- A late return is reality breaking the schedule, not a race — the design needs a reassignment path for it.
:::
