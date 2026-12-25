---
title: Design a parking lot
description: The classic opener. Clarifying questions, the entities, why spot allocation must not be a scan, and the race two cars cause over the last space.
kind: lesson
track: lld
block: Design problems
order: 29
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A parking lot is a spot-allocation problem wearing a domain costume. The decisions that are graded are how a free spot is found without scanning, how a small vehicle is kept out of a large bay, and what happens when two cars claim the last space at once.
faq:
  - question: What should I ask before designing?
    answer: Whether there are multiple levels and entrances, whether vehicle sizes exist, how pricing works, and whether payment happens on exit or at a machine. The size question matters most, because it decides the allocation algorithm.
  - question: Why not just scan the spots for a free one?
    answer: Because it is linear in the size of the lot on every arrival, and a lot with several thousand spaces and a busy morning does that scan constantly. Keeping a free list per size makes a claim constant time.
  - question: Should a motorcycle be allowed into a large bay?
    answer: Yes when nothing smaller is free, no while something smaller is free. Always allocating the smallest spot that fits is one line and it is the difference between filling the lot and turning away vans at eighty per cent capacity.
  - question: What is the usual extension question?
    answer: Multiple entrances. It turns a single-threaded allocator into a contended one, and the answer has to say where the lock is or how the claim is made atomic.
---

A parking lot is a spot-allocation problem wearing a domain costume. Almost
nothing is graded except how a free spot is found, how a small vehicle is kept
out of a large bay, and what happens when two cars claim the last space.

On this page you will learn:

- the five questions to ask before drawing a single class
- why the free list is the design, and a scan is the wrong answer
- where the last-spot race lives, and three repairs in order of seriousness
- what to say when the interviewer adds a second entrance

:::syntax
```python
class Size(IntEnum):
    MOTORCYCLE = 1
    COMPACT = 2
    LARGE = 3                      # ordered on purpose: a vehicle fits its size or larger

free: dict[Size, list[str]]        # a free list PER SIZE, not a flag per spot
```

Allocation is the whole problem, and that is the data structure that solves it.
:::

| What is actually graded | The answer |
| --- | --- |
| How a free spot is found | A free list per size, so a claim is constant time — never a scan |
| How a small vehicle is kept out of a large bay | Always allocate the smallest spot that fits |
| What happens when two cars claim the last space | One lock, or a conditional update — and say which scales where |
| Where pricing lives | Behind an interface, from the first minute |
| What `park` returns when the lot is full | `None`, not an exception: being full is an expected outcome |

## Clarify first, design second

The sentence you are given is "design a parking lot". Starting to draw classes
from that is the single most common way to lose the interview. Ask these, in
this order — the answers decide most of the design.

| Ask | Why it matters |
| --- | --- |
| Are there vehicle sizes? | It turns allocation from a queue into a fitting problem. This is the question that changes the most code |
| Multiple levels, multiple entrances? | Levels are mostly a label on a spot. Multiple entrances are the real question, because they make the allocator concurrent |
| How is the fee computed? | Per hour, per started hour, daily maximum, free first fifteen minutes, different by size — whatever the answer, it goes behind an interface, because it is the part most likely to change |
| Is payment on exit, or at a machine? | Decides whether a ticket is only a claim on a spot or also a payment token. It affects nothing else, so confirm it and move on |
| Who tracks whether a spot is free — a sensor, or the ticket? | The honest answer is the ticket. Sensors disagree with the database, and reconciliation is a separate problem |

## Entities and relationships

```text
  +--------------+ 1      1..* +-----------+ 1     1..* +----------+
  |  ParkingLot  |*-----------*|   Level   |*----------*|   Spot   |
  +--------------+             +-----------+            +----------+
  | park()       |             | number    |            | id       |
  | leave()      |             +-----------+            | size     |
  +--------------+                                      | taken_by |
        |  *-- 0..*                                     +----------+
        v                                                   ^ 0..1
  +--------------+                                          | occupies
  |   Ticket     |------------------------------------------+
  +--------------+        +---------------+        +------------------+
  | id           |        |   Vehicle     |        |  <<Protocol>>    |
  | plate        |o-- 1   | plate         |        |     FeeRule      |
  | spot_id      |        | size          |        | fee_cents(stay)  |
  | issued_at    |        +---------------+        +------------------+
  +--------------+                                          ^
                                                            |
                                                      HourlyFee, DailyCapFee...
```

Two decisions are visible in that drawing and both are deliberate.

**`Spot` holds `taken_by`, and `Ticket` holds `spot_id`.** The spot knows it is
occupied, and the ticket knows where. One of those is redundant, and keeping both
is how a real system detects disagreement — but it also means both must change
together, which is why the claim has to be atomic.

**`FeeRule` is a strategy.** Pricing is the requirement that changes weekly.
Everything else here changes when the building changes.

## Why it works — allocation is the whole problem

The lot keeps a free list **per size**, not a flag on each spot, and takes the
smallest spot that fits:

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import IntEnum
from typing import Protocol


class Size(IntEnum):
    """Ordered on purpose: a vehicle fits any spot of its size or larger."""

    MOTORCYCLE = 1
    COMPACT = 2
    LARGE = 3


@dataclass(frozen=True)
class Vehicle:
    plate: str
    size: Size


@dataclass
class Spot:
    id: str
    level: int
    size: Size
    taken_by: str | None = None


@dataclass(frozen=True)
class Ticket:
    id: str
    plate: str
    spot_id: str
    issued_at: datetime


class FeeRule(Protocol):
    def fee_cents(self, stay: timedelta, size: Size) -> int: ...


@dataclass(frozen=True)
class HourlyFee:
    first_hour_cents: int
    per_extra_hour_cents: int

    def fee_cents(self, stay: timedelta, size: Size) -> int:
        seconds = int(stay.total_seconds())
        hours = max(1, (seconds + 3599) // 3600)      # every started hour counts
        return self.first_hour_cents + (hours - 1) * self.per_extra_hour_cents


class ParkingLot:
    def __init__(self, spots: list[Spot], fee_rule: FeeRule) -> None:
        self._spots = {spot.id: spot for spot in spots}
        self._free: dict[Size, list[str]] = {size: [] for size in Size}
        for spot in spots:
            self._free[spot.size].append(spot.id)
        self._tickets: dict[str, Ticket] = {}
        self._fee_rule = fee_rule
        self._issued = 0

    def _claim(self, size: Size) -> str | None:
        """Smallest spot that fits, so a motorcycle does not block a van."""
        for candidate in Size:                        # ascending by definition
            if candidate >= size and self._free[candidate]:
                return self._free[candidate].pop()
        return None

    def park(self, vehicle: Vehicle, now: datetime) -> Ticket | None:
        spot_id = self._claim(vehicle.size)
        if spot_id is None:
            return None                               # full, for this size
        self._issued += 1
        ticket = Ticket(f"T-{self._issued}", vehicle.plate, spot_id, now)
        self._tickets[ticket.id] = ticket
        self._spots[spot_id].taken_by = vehicle.plate
        return ticket

    def leave(self, ticket_id: str, now: datetime) -> int:
        ticket = self._tickets.pop(ticket_id)
        spot = self._spots[ticket.spot_id]
        spot.taken_by = None
        self._free[spot.size].append(spot.id)
        return self._fee_rule.fee_cents(now - ticket.issued_at, spot.size)

    def free_counts(self) -> dict[str, int]:
        return {size.name: len(ids) for size, ids in self._free.items()}


START = datetime(2026, 3, 1, 9, 0, tzinfo=timezone.utc)

lot = ParkingLot(
    spots=[
        Spot("M1", 0, Size.MOTORCYCLE),
        Spot("C1", 0, Size.COMPACT),
        Spot("C2", 0, Size.COMPACT),
        Spot("L1", 1, Size.LARGE),
    ],
    fee_rule=HourlyFee(first_hour_cents=300, per_extra_hour_cents=200),
)

print("free at open:", lot.free_counts())

bike = lot.park(Vehicle("BIKE-1", Size.MOTORCYCLE), START)
car = lot.park(Vehicle("CAR-1", Size.COMPACT), START)
van = lot.park(Vehicle("VAN-1", Size.LARGE), START)
print("bike ->", bike.spot_id, "car ->", car.spot_id, "van ->", van.spot_id)
print("free after three:", lot.free_counts())

print("a second van:", lot.park(Vehicle("VAN-2", Size.LARGE), START))

owed = lot.leave(car.id, START + timedelta(hours=2, minutes=30))
print("car leaves after 2h30:", owed, "cents")
print("free after the car leaves:", lot.free_counts())
```

```output
free at open: {'MOTORCYCLE': 1, 'COMPACT': 2, 'LARGE': 1}
bike -> M1 car -> C2 van -> L1
free after three: {'MOTORCYCLE': 0, 'COMPACT': 1, 'LARGE': 0}
a second van: None
car leaves after 2h30: 700 cents
free after the car leaves: {'MOTORCYCLE': 0, 'COMPACT': 2, 'LARGE': 0}
```

Three things in that output are the design being tested.

**`_claim` is constant time.** It checks at most three lists regardless of how
many thousand spaces exist. The naive version — loop over spots looking for one
that is free and fits — is linear per arrival, which is the answer most candidates
give and the first thing an interviewer probes.

**The second van got `None`, not a compact spot.** Allocation refuses to lie about
fit. Going the other way, a motorcycle arriving with no motorcycle bays left
*would* take a compact one, because `candidate >= size` allows it — the smallest
that fits, never smaller.

**2h30 cost three hours.** Every started hour counts, which is what car parks
actually do, and writing `stay.total_seconds() / 3600` instead would have charged
two and a half. That rounding rule belongs in the fee strategy where a product
manager can change it.

## Key method signatures

```text
  ParkingLot.park(vehicle: Vehicle, now: datetime) -> Ticket | None
  ParkingLot.leave(ticket_id: str, now: datetime) -> int          # cents owed
  ParkingLot.free_counts() -> dict[str, int]                      # the sign at the gate
  FeeRule.fee_cents(stay: timedelta, size: Size) -> int
```

`park` returning `None` rather than raising is deliberate: the lot being full is
an expected outcome, not an error, and a gate barrier has to render it as a
message. Reserve exceptions for a ticket that does not exist.

Returning cents as an `int` rather than a float is the money rule from the
open/closed page, and it is worth saying out loud in an interview.

## Concurrency concerns

Two entrances means two threads in `park` at the same moment. The sequence

```text
  thread A: _claim(LARGE) -> sees ["L1"]
  thread B: _claim(LARGE) -> sees ["L1"]        <-- both passed the check
  thread A: pop() -> "L1", issues T-1
  thread B: pop() -> IndexError, or in a database: a second ticket for L1
```

is the last-spot race, and it is the same shape as the singleton race: a check and
an act that are not one operation. Three repairs, in increasing order of how
seriously an interviewer takes them:

**One lock around `_claim` plus the ticket write.** Correct, simple, and fine for
a single building — a car park does tens of arrivals a minute, not thousands.
Say this first.

**A conditional update in the database.** `UPDATE spots SET taken_by = :plate
WHERE id = :id AND taken_by IS NULL` and check the affected row count. If it is
zero, somebody else won; claim another spot. This scales across processes and
needs no lock you have to remember to take.

**A queue per entrance with one allocator.** Removes contention entirely at the
cost of a single point of failure. Mention it as the design you would reach for
only if arrival rates genuinely justified it.

The detail that distinguishes a good answer: **the free list is a cache of the
spots table, so it must be rebuilt from the table on start-up, not persisted
separately.** Two sources of truth that can disagree is how a lot ends up selling
a space twice after a restart.

The three repairs, collected:

| Repair | Scales to | When to say it |
| --- | --- | --- |
| One lock around `_claim` plus the ticket write | A single building — tens of arrivals a minute, not thousands | First. It is correct and simple |
| A conditional `UPDATE ... WHERE taken_by IS NULL`, checking the affected row count | Several application servers, with no lock anyone has to remember to take | Second. This is the one that scales |
| A queue per entrance with one allocator | Very high arrival rates, at the cost of a single point of failure | Only if the arrival rate genuinely justifies it |

:::warning
The free list is a **cache** of the spots table, so rebuild it from the table on
start-up rather than persisting it separately. Two sources of truth that can
disagree is how a lot sells one space twice after a restart.
:::

## The same design in Java, with the race

```java
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;

public class ParkingLotDemo {

    enum Size { MOTORCYCLE, COMPACT, LARGE }

    record Vehicle(String plate, Size size) {}

    record Ticket(String id, String plate, String spotId, Instant issuedAt) {}

    interface FeeRule {
        int feeCents(Duration stay, Size size);
    }

    record HourlyFee(int firstHourCents, int perExtraHourCents) implements FeeRule {
        public int feeCents(Duration stay, Size size) {
            long hours = Math.max(1, (stay.toSeconds() + 3599) / 3600);
            return firstHourCents + (int) (hours - 1) * perExtraHourCents;
        }
    }

    static final class ParkingLot {
        private final Map<Size, Deque<String>> free = new EnumMap<>(Size.class);
        private final Map<String, Size> sizeOf = new HashMap<>();
        private final Map<String, Ticket> tickets = new HashMap<>();
        private final FeeRule feeRule;
        private int issued = 0;

        ParkingLot(Map<Size, List<String>> spots, FeeRule feeRule) {
            this.feeRule = feeRule;
            for (Size size : Size.values()) {
                List<String> ids = spots.getOrDefault(size, List.of());
                free.put(size, new ArrayDeque<>(ids));
                for (String id : ids) { sizeOf.put(id, size); }
            }
        }

        private String claim(Size size) {
            for (Size candidate : Size.values()) {
                // pollLast, not pop: ArrayDeque.pop() takes the HEAD while
                // Python list.pop() takes the tail, and a page showing both
                // must not hand the same arrival two different spots.
                if (candidate.ordinal() >= size.ordinal() && !free.get(candidate).isEmpty()) {
                    return free.get(candidate).pollLast();
                }
            }
            return null;
        }

        synchronized Ticket park(Vehicle vehicle, Instant now) {
            String spotId = claim(vehicle.size());
            if (spotId == null) { return null; }
            issued++;
            Ticket ticket = new Ticket("T-" + issued, vehicle.plate(), spotId, now);
            tickets.put(ticket.id(), ticket);
            return ticket;
        }

        synchronized int leave(String ticketId, Instant now) {
            Ticket ticket = tickets.remove(ticketId);
            Size size = sizeOf.get(ticket.spotId());
            free.get(size).addLast(ticket.spotId());
            return feeRule.feeCents(Duration.between(ticket.issuedAt(), now), size);
        }
    }

    /**
     * The claim as a database performs it: SELECT a free row, then UPDATE it.
     * The sleep widens a gap that is real and only microseconds wide in
     * production. It does not create the bug, it makes it reproducible.
     */
    static final class SpotTable {
        final List<String> spots;
        private final Map<String, String> takenBy = new HashMap<>();
        private final boolean locked;

        SpotTable(List<String> spots, boolean locked) {
            this.spots = spots;
            this.locked = locked;
            for (String spot : spots) { takenBy.put(spot, null); }
        }

        String claim(String plate) throws InterruptedException {
            if (locked) {
                synchronized (this) { return claimUnsafe(plate); }
            }
            return claimUnsafe(plate);
        }

        private String claimUnsafe(String plate) throws InterruptedException {
            for (String spot : spots) {
                if (takenBy.get(spot) == null) {   // SELECT ... WHERE taken_by IS NULL
                    Thread.sleep(20);              // <-- the gap between check and act
                    takenBy.put(spot, plate);      // UPDATE spots SET taken_by = ?
                    return spot;
                }
            }
            return null;
        }
    }

    /** Two vans, one remaining spot, released at the same instant. */
    static String raceForTheLastSpot(boolean locked) throws Exception {
        SpotTable table = new SpotTable(List.of("L1"), locked);
        List<String> handedOut = new ArrayList<>();
        CountDownLatch start = new CountDownLatch(1);
        List<Thread> threads = new ArrayList<>();

        for (int index = 0; index < 2; index++) {
            String plate = "VAN-" + index;
            Thread thread = new Thread(() -> {
                try {
                    start.await();
                    String spot = table.claim(plate);
                    if (spot != null) {
                        synchronized (handedOut) { handedOut.add(spot); }
                    }
                } catch (InterruptedException e) {
                    throw new RuntimeException(e);
                }
            });
            threads.add(thread);
            thread.start();
        }
        start.countDown();
        for (Thread thread : threads) { thread.join(); }
        return handedOut.size() + " van(s) given a spot, for "
            + table.spots.size() + " space";
    }

    public static void main(String[] args) throws Exception {
        ParkingLot lot = new ParkingLot(
            Map.of(Size.MOTORCYCLE, List.of("M1"),
                   Size.COMPACT, List.of("C1", "C2"),
                   Size.LARGE, List.of("L1")),
            new HourlyFee(300, 200));

        Instant start = Instant.parse("2026-03-01T09:00:00Z");
        Ticket bike = lot.park(new Vehicle("BIKE-1", Size.MOTORCYCLE), start);
        Ticket car = lot.park(new Vehicle("CAR-1", Size.COMPACT), start);
        Ticket van = lot.park(new Vehicle("VAN-1", Size.LARGE), start);
        System.out.println("bike -> " + bike.spotId()
            + " car -> " + car.spotId() + " van -> " + van.spotId());
        System.out.println("a second van: " + lot.park(new Vehicle("VAN-2", Size.LARGE), start));
        System.out.println("car leaves after 2h30: "
            + lot.leave(car.id(), start.plus(Duration.ofMinutes(150))) + " cents");

        System.out.println("unsynchronised: " + raceForTheLastSpot(false));
        System.out.println("synchronised:   " + raceForTheLastSpot(true));
    }
}
```

```output
bike -> M1 car -> C2 van -> L1
a second van: null
car leaves after 2h30: 700 cents
unsynchronised: 2 van(s) given a spot, for 1 space
synchronised:   1 van(s) given a spot, for 1 space
```

Two vans given the same space, printed. Both threads ran the equivalent of
`SELECT ... WHERE taken_by IS NULL`, both saw `L1` free, and both then wrote
their own plate into it, so the lot sold one space twice and the table now
records only whichever plate wrote last. That is the bug exactly as a
database-backed implementation produces it, and no amount of care in the
application code prevents it: the check and the write have to become one
operation.

The repair in the demonstration is a `synchronized` block, which is the
single-process answer. Across several application servers the lock has to live
where the data lives, which is the conditional update described above.

Two smaller Java details worth copying. `pollLast()` rather than `pop()`, since
`ArrayDeque.pop()` removes from the head while Python's `list.pop()` removes from
the tail. And `sizeOf` as an explicit map rather than inferring a spot's size
from its identifier, because parsing meaning out of an id string survives right
up until somebody renames a spot.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Scanning the spots to find a free one | Linear work on every arrival, constantly, in a lot with thousands of spaces | A free list per size — and say it is a cache rebuilt from the spots table on start-up |
| One `Spot` class per size | `MotorcycleSpot`, `CompactSpot` and `LargeSpot` add no behaviour and turn the free list into a type switch | Size is data, not a type |
| Pricing inside the lot | The requirement most likely to change is welded to the thing least likely to | Put it behind a `FeeRule` interface from the first minute |
| Issuing a ticket without marking the spot | The next arrival is given the same space | The ticket and the spot must change together, atomically |
| Modelling the barrier, sensor, camera and receipt printer | None of them change the design, and all of them burn interview time | Mention they exist, and move on |
| Floats for money | `2.5 hours * 3.00` produces `7.499999999999999` in front of an interviewer | Whole cents, as an `int` |

## The extension question

**"Now there are four entrances and four exits. What changes?"**

Nothing in the entities, and that is the first half of the answer — levels and
entrances are labels, so no class is added. What changes is that `park` is now
called concurrently, so the claim must become atomic: one lock for a single
process, or the conditional `UPDATE ... WHERE taken_by IS NULL` once there is a
database and more than one application server.

Then the part that separates a good answer from a complete one: **the gate sign
showing free spaces cannot be read under that lock**. If every arrival locks the
allocator and every display refreshes by locking it too, the displays become the
contention. Serve counts from a value updated after each claim and accept that it
is a few seconds stale — a sign that says "7 free" when there are 6 is fine, and
a lot that stalls at the barrier is not.

:::keypoints
- Ask about vehicle sizes first: it decides whether allocation is a queue or a fitting problem.
- Keep a free list per size and take the smallest spot that fits — never scan, and never turn away a van at eighty per cent full.
- Size is data on a spot, not a subclass of it.
- The ticket and the spot must change together, or the lot sells one space twice.
- Fee rules go behind an interface, because pricing is the requirement most likely to change.
- Multiple entrances add no entities and one hard problem: the claim must become atomic, and the gate sign must not be read under that lock.
:::
