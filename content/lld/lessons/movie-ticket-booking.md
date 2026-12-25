---
title: Design movie ticket booking
description: Two people tap the same seat at once. The hold with an expiry, why it must be computed rather than swept, and the atomic claim that makes double booking impossible.
kind: lesson
track: lld
block: Design problems
order: 34
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: The bookable unit is a show, not a movie, and a seat passes through free, held and booked rather than straight to booked. The hold with an expiry is the whole design — it gives a customer time to pay without letting an abandoned basket keep a seat for ever.
faq:
  - question: Why is a hold needed at all?
    answer: Because paying takes thirty seconds and a seat must not be sellable during them. Without a hold two customers both reach a payment page for the same seat and one of them is refunded after being charged.
  - question: Should expiry be a background job or computed on read?
    answer: Computed. A hold whose deadline has passed is expired whether or not a sweeper has run, so correctness never depends on a job. Keep the job only for releasing rows and sending notifications.
  - question: What is the right hold duration?
    answer: Long enough for a slow payment and short enough that a popular show is not blocked — a few minutes. The number belongs in configuration, because it is tuned by people watching conversion rates, not by engineers.
  - question: What is the usual extension question?
    answer: Booking several seats together, all or nothing. It turns one atomic claim into a multi-row transaction and raises the question of what happens when the fourth seat of four is gone.
---

The bookable unit is a **show**, not a movie, and a seat goes free → held →
booked rather than straight to booked. The hold with an expiry is the whole
design.

On this page you will learn:

- why a hold is needed at all, and what breaks without one
- why expiry must be arithmetic rather than a background job
- the single statement that makes a seat claim atomic
- why the seats you ask for, not the ones you hold, are the hard part of "four together"

:::syntax
```python
@dataclass
class SeatState:
    state: str              # FREE | HELD | BOOKED
    held_by: str | None
    expires_at: datetime | None     # a hold is a LEASE, not a flag
```

A hold whose deadline has passed is expired whether or not anything has cleaned
it up. That is what makes correctness independent of any job.
:::

| Seat state | What it means | How it ends |
| --- | --- | --- |
| `FREE` | Sellable now | A successful claim |
| `HELD` | Claimed by one customer while they pay | `confirm`, or the lease simply expiring — no sweeper required |
| `BOOKED` | Paid for | Nothing; this is terminal |

| What is actually graded | The answer |
| --- | --- |
| The real entity | A show: one film, one screen, one start time. Say it in the first minute |
| Why the hold exists | Paying takes thirty seconds, and the seat must not be sellable during them |
| How the claim is made atomic | One guarded `UPDATE` whose row count tells you whether you won |
| What is locked | Rows, never the show — a lock per screening serialises a blockbuster's opening night through one mutex |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Is the unit a movie, a screen, or a show? | A show — one film, one screen, one start time. Saying this early establishes that you can find the real entity |
| Are seats numbered, or is it open seating? | Numbered seats are the whole problem. Open seating reduces to a counter |
| Can a customer hold seats while paying? | Say yes, and explain why. It is the central mechanism |
| All-or-nothing for a group of seats? | Almost always yes — and it is the extension question |
| Are there seat classes and different prices? | Usually. Pricing goes behind an interface, for the same reason the parking lot's fee does |

## Entities and relationships

```text
  +-------------+ 1    1..* +-------------+       +-------------+
  |   Movie     |o---------*|    Show     |o-- 1  |   Screen    |
  +-------------+           +-------------+-----> +-------------+
  | title       |           | show_id     |       | seat layout |
  +-------------+           | starts_at   |       +-------------+
                            +-------------+
                                  | *-- 1..*
                                  v
                            +---------------+        +--------------+
                            |   ShowSeat    |o-- 0..1|     Hold     |
                            +---------------+        +--------------+
                            | seat: "A1"    |        | user         |
                            | state         |        | expires_at   |
                            +---------------+        +--------------+
                                  |  0..1
                                  v
                            +---------------+
                            |    Booking    |   payment ref, seats, total
                            +---------------+
```

The entity that matters is `ShowSeat`, and it is the one candidates leave out.
Seat `A1` is a property of the screen; *the availability of A1 for the 18:00
screening* belongs to the show. Put the state on the screen's seat and two
screenings of the same film fight over it.

## Why it works — a hold is a lease, and leases expire by arithmetic

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum


class SeatState(Enum):
    FREE = "free"
    HELD = "held"
    BOOKED = "booked"


@dataclass(frozen=True)
class Hold:
    seat: str
    user: str
    expires_at: datetime


class Show:
    """One screening. The bookable unit is the show, never the movie."""

    def __init__(self, show_id: str, seats: list[str], hold_seconds: int) -> None:
        self.show_id = show_id
        self.seats = {seat: SeatState.FREE for seat in seats}
        self.holds: dict[str, Hold] = {}
        self.hold_seconds = hold_seconds

    def _expire(self, now: datetime) -> list[str]:
        """A hold is expired when its deadline has passed. Arithmetic, not a job."""
        dead = [seat for seat, hold in self.holds.items() if hold.expires_at <= now]
        for seat in dead:
            del self.holds[seat]
            self.seats[seat] = SeatState.FREE
        return dead

    def hold(self, user: str, wanted: list[str], now: datetime) -> str:
        self._expire(now)
        taken = [s for s in wanted if self.seats.get(s) is not SeatState.FREE]
        if taken:
            return f"{user}: {taken} not available"
        expires = now + timedelta(seconds=self.hold_seconds)
        for seat in wanted:
            self.seats[seat] = SeatState.HELD
            self.holds[seat] = Hold(seat, user, expires)
        return f"{user}: holding {wanted} until {expires.time().isoformat()}"

    def confirm(self, user: str, wanted: list[str], now: datetime) -> str:
        self._expire(now)
        mine = [s for s in wanted if s in self.holds and self.holds[s].user == user]
        if len(mine) != len(wanted):
            lost = sorted(set(wanted) - set(mine))
            return f"{user}: hold expired for {lost}, start again"
        for seat in wanted:
            self.seats[seat] = SeatState.BOOKED
            del self.holds[seat]
        return f"{user}: booked {wanted}"

    def free_seats(self, now: datetime) -> list[str]:
        self._expire(now)
        return [seat for seat, state in self.seats.items() if state is SeatState.FREE]


T0 = datetime(2026, 5, 2, 18, 0, tzinfo=timezone.utc)
show = Show("SHOW-1", ["A1", "A2", "A3"], hold_seconds=120)

print(show.hold("ama", ["A1", "A2"], T0))
print(show.hold("ravi", ["A2"], T0 + timedelta(seconds=10)))
print("free at +10s:", show.free_seats(T0 + timedelta(seconds=10)))
print(show.confirm("ama", ["A1", "A2"], T0 + timedelta(seconds=30)))
print()
print(show.hold("ravi", ["A3"], T0 + timedelta(seconds=40)))
print("free at +3min:", show.free_seats(T0 + timedelta(minutes=3)))
print(show.confirm("ravi", ["A3"], T0 + timedelta(minutes=3)))
```

```output
ama: holding ['A1', 'A2'] until 18:02:00
ravi: ['A2'] not available
free at +10s: ['A3']
ama: booked ['A1', 'A2']

ravi: holding ['A3'] until 18:02:40
free at +3min: ['A3']
ravi: hold expired for ['A3'], start again
```

The last three lines are the design working. `ravi` held `A3` at 18:00:40 with a
two-minute lease, did not pay, and by 18:03:00 the seat was free again — reported
as free *before* any cleanup job existed, because `_expire` is called on every
read and compares two timestamps.

That is the property worth stating in an interview: **the expiry is computed, so
correctness does not depend on a job running.** The alternative design — a
sweeper that marks holds expired — has a failure mode that looks exactly like a
sold-out show: the job stops, nobody notices, and a popular screening quietly
stops selling. Keep the job, but only to release rows and send "your basket
expired" emails; never let it be the thing that makes a seat available.

The second line matters too. `ravi` was refused `A2` while `ama` held it, which
is the double-booking case this whole design exists to prevent.

## Key method signatures

```text
  Show.hold(user: str, seats: list[str], now: datetime) -> HoldResult
  Show.confirm(user: str, seats: list[str], now: datetime) -> Booking | Failure
  Show.release(user: str, seats: list[str]) -> None        # customer cancelled
  Show.free_seats(now: datetime) -> list[str]
  PriceRule.price_cents(show: Show, seat: str) -> int
```

`hold` and `confirm` as separate calls is the API shape the design requires:
payment happens between them, in the customer's browser, outside your process.
A single `book(seats, card)` call cannot express the gap and so cannot avoid the
problem.

`now` passed in rather than read inside is the clock-injection rule from the
dependency inversion page — and it is what makes the expiry above testable at all.

## Concurrency concerns

This problem is almost entirely about contention, so expect the whole interview to
live here.

**The claim must be atomic, per seat.** Check-then-set in application code is the
same bug as the last parking space:

```text
  UPDATE show_seats
     SET state = 'HELD', held_by = :user, expires_at = :deadline
   WHERE show_id = :show AND seat = :seat
     AND (state = 'FREE' OR (state = 'HELD' AND expires_at <= :now))
```

One statement, and the row count tells you whether you won. Note the second half
of the condition: an expired hold is claimable without anything having cleaned it
up, which is the same computed-expiry idea expressed in SQL.

**Several seats must be all-or-nothing.** One transaction, and claim the seats in
a deterministic order — sorted by seat identifier — so two groups asking for
overlapping seats cannot deadlock by locking them in opposite orders. This is the
cheapest deadlock prevention there is and interviewers like hearing it.

**Do not lock the show.** A lock per screening serialises a blockbuster's entire
opening night through one mutex. Lock rows, not the parent.

**The seat map is read far more than it is written.** Serve it from a cache that
may be a second or two stale, and treat the claim as the only authority. A
customer seeing a seat that has just gone is a mild annoyance; a customer unable
to load the map is a lost sale.

**Payment is the slow, failure-prone step.** It happens between `hold` and
`confirm`, so the hold must outlive a slow gateway, and `confirm` must be
idempotent — a retried confirmation of an already-booked seat by the same user is
a success, not a conflict.

Collected, with what each one protects:

| The concern | The answer | What it protects |
| --- | --- | --- |
| Claiming a seat | One guarded `UPDATE`; the row count tells you whether you won | Two customers reaching a payment page for the same seat |
| Several seats at once | One transaction, claiming seats in a deterministic order — sorted by seat identifier | Two overlapping groups deadlocking by locking in opposite orders |
| What to lock | Rows, not the parent | A blockbuster's opening night serialising through one mutex |
| Reading the seat map | A cache that may be a second or two stale, with the claim as the only authority | A lost sale: a stale seat is a mild annoyance, an unloadable map is not |
| Payment | A hold that outlives a slow gateway, and a `confirm` that is idempotent | A retried confirmation by the same user being treated as a conflict |

## The same design in Java

```java
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

public class ShowBookingDemo {

    enum SeatState { FREE, HELD, BOOKED }

    record Hold(String seat, String user, Instant expiresAt) {}

    static final class Show {
        final String showId;
        private final Map<String, SeatState> seats = new LinkedHashMap<>();
        private final Map<String, Hold> holds = new HashMap<>();
        private final Duration holdFor;

        Show(String showId, List<String> seats, Duration holdFor) {
            this.showId = showId;
            this.holdFor = holdFor;
            for (String seat : seats) { this.seats.put(seat, SeatState.FREE); }
        }

        private void expire(Instant now) {
            List<String> dead = new ArrayList<>();
            for (Hold hold : holds.values()) {
                if (!hold.expiresAt().isAfter(now)) { dead.add(hold.seat()); }
            }
            for (String seat : dead) {
                holds.remove(seat);
                seats.put(seat, SeatState.FREE);
            }
        }

        String hold(String user, List<String> wanted, Instant now) {
            expire(now);
            List<String> taken = wanted.stream()
                .filter(s -> seats.get(s) != SeatState.FREE).toList();
            if (!taken.isEmpty()) { return user + ": " + taken + " not available"; }

            Instant expires = now.plus(holdFor);
            for (String seat : wanted) {
                seats.put(seat, SeatState.HELD);
                holds.put(seat, new Hold(seat, user, expires));
            }
            return user + ": holding " + wanted + " until "
                + LocalTime.ofInstant(expires, ZoneOffset.UTC);
        }

        String confirm(String user, List<String> wanted, Instant now) {
            expire(now);
            List<String> mine = wanted.stream()
                .filter(s -> holds.containsKey(s) && holds.get(s).user().equals(user))
                .toList();
            if (mine.size() != wanted.size()) {
                TreeSet<String> lost = new TreeSet<>(wanted);
                lost.removeAll(mine);
                return user + ": hold expired for " + new ArrayList<>(lost) + ", start again";
            }
            for (String seat : wanted) {
                seats.put(seat, SeatState.BOOKED);
                holds.remove(seat);
            }
            return user + ": booked " + wanted;
        }

        List<String> freeSeats(Instant now) {
            expire(now);
            return seats.entrySet().stream()
                .filter(e -> e.getValue() == SeatState.FREE)
                .map(Map.Entry::getKey).toList();
        }
    }

    public static void main(String[] args) {
        Instant t0 = Instant.parse("2026-05-02T18:00:00Z");
        Show show = new Show("SHOW-1", List.of("A1", "A2", "A3"), Duration.ofSeconds(120));

        System.out.println(show.hold("ama", List.of("A1", "A2"), t0));
        System.out.println(show.hold("ravi", List.of("A2"), t0.plusSeconds(10)));
        System.out.println("free at +10s: " + show.freeSeats(t0.plusSeconds(10)));
        System.out.println(show.confirm("ama", List.of("A1", "A2"), t0.plusSeconds(30)));
        System.out.println();
        System.out.println(show.hold("ravi", List.of("A3"), t0.plusSeconds(40)));
        System.out.println("free at +3min: " + show.freeSeats(t0.plus(Duration.ofMinutes(3))));
        System.out.println(show.confirm("ravi", List.of("A3"), t0.plus(Duration.ofMinutes(3))));
    }
}
```

```output
ama: holding [A1, A2] until 18:02
ravi: [A2] not available
free at +10s: [A3]
ama: booked [A1, A2]

ravi: holding [A3] until 18:02:40
free at +3min: [A3]
ravi: hold expired for [A3], start again
```

Same behaviour, and one difference in the output that is worth a sentence
because it bites in real code: Java printed `18:02` where Python printed
`18:02:00`. `LocalTime.toString()` omits seconds when they are zero, so a log
line or a receipt built by string concatenation is not a fixed width. Use a
`DateTimeFormatter` with an explicit pattern anywhere the text is parsed or
compared.

`!hold.expiresAt().isAfter(now)` is the Java spelling of `expires_at <= now`.
Writing it as `isBefore(now)` is the off-by-one that makes a hold expiring exactly
on the boundary live one tick too long — the kind of thing that only shows up
under load, when the boundary is hit constantly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Making the movie the bookable unit | Two screenings of the same film share a seat map | The show — one film, one screen, one start time |
| Going straight from free to booked | Two customers both reach a payment page, and one is charged and then refunded | A held state with an expiry, between the two |
| Expiring holds with a background job only | If the job stops, seats stay held for nobody for ever | Compute expiry on read; keep the job for releasing rows and sending notifications |
| Check-then-set in application code | The last-parking-space race, on the busiest row in the system | One guarded `UPDATE`, acting only if a row changed |
| Locking the show | The whole screening is serialised through one mutex | Lock rows, not the parent |
| A non-idempotent `confirm` | A retry after a timeout is rejected as a conflict, for a seat that user already owns | Confirming an already-booked seat for the same user is a success |

## The extension question

**"Four friends want four seats together, all or nothing. What changes?"**

The claim becomes one transaction over four rows instead of one, with the seats
locked in sorted order — that is the easy half, and most candidates get there.

The half that distinguishes a complete answer is **what "together" means, because
it is not a property of the seats you hold but of the ones you ask for.** Finding
four adjacent free seats is a search over the row layout, and it has to happen
before the claim, against data that may already be stale. So the realistic flow
is: search the cached seat map for candidate blocks, try to claim the best one
atomically, and on failure retry with the next candidate rather than returning an
error. A booking site that says "those seats just went" and makes the customer
start over is implementing the easy half only.

Then the detail worth volunteering: holding four seats for a group is strictly
more damaging to a sold-out show than holding one, so group holds often get a
shorter lease than single-seat holds. That is a product decision the design has to
be able to express — which it can, because the lease length is a parameter rather
than a constant.

:::keypoints
- The bookable unit is a show: one film, one screen, one start time.
- A seat passes free → held → booked, and the hold is what gives a customer time to pay.
- A hold is a lease with a deadline, so an expired hold is claimable without anything having cleaned it up.
- One guarded `UPDATE` per seat makes the claim atomic, and the row count says whether you won.
- Claim multiple seats in sorted order inside one transaction — the cheapest deadlock prevention there is.
- Lock rows and not the show, and serve the seat map from a cache that is allowed to be slightly stale.
:::
