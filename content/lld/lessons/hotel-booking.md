---
title: Design a hotel booking system
description: Identical rooms make this a counting problem, not an assignment one. Availability per night, and why the fullest night caps the whole stay.
kind: lesson
track: lld
block: Design problems
order: 41
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Rooms of one type are interchangeable, so do not track which room a guest gets — track how many of that type are taken on each night. Availability for a stay is then the minimum free count across its nights, and the night with the fewest free rooms caps the whole booking.
faq:
  - question: Why count per night instead of assigning rooms?
    answer: Because guests book a room type, not room 412. Counting per night makes availability a few additions regardless of how many bookings exist, and it lets the front desk assign the actual room on arrival.
  - question: Why is availability the minimum across nights?
    answer: Because a guest occupies the room on every night of the stay. If one night in the middle has only one room free, only one room can be booked for the whole range, however empty the other nights are.
  - question: How does this differ from car rental?
    answer: A car is unique, so availability is an interval-overlap question per vehicle. Hotel rooms of a type are interchangeable, so it collapses to a count per night. Same booking problem, two different data structures.
  - question: What is the usual extension question?
    answer: Overbooking on purpose. Hotels deliberately sell more rooms than they have, which turns the hard availability limit into a policy and needs a rule for who gets moved.
---

Rooms of one type are interchangeable, so do not track *which* room a guest gets —
track **how many** of that type are taken on each night.

On this page you will learn:

- why availability for a stay is the minimum free count across its nights
- why one night with one room free caps the whole booking, however empty the rest
- why this is a count per night where car rental was an interval per vehicle
- why a non-idempotent cancel is worse than a double booking

:::syntax
```python
def availability(room_type, check_in, check_out) -> int:
    return min(free_on(room_type, night) for night in nights(check_in, check_out))
```

The guest occupies the room on every night, so the bottleneck night caps the
stay.
:::

| The question | Car rental | Hotel booking |
| --- | --- | --- |
| Is the unit unique? | Yes — this plate, this car | No — rooms of a type are interchangeable |
| So availability is | Interval overlap, per vehicle | A count of rooms taken, per night |
| And a conflict is | Two ranges overlapping on one plate | A night whose free count has reached zero |

| What is actually graded | The answer |
| --- | --- |
| Whether rooms are assigned at booking | No. Count per night, and let the front desk assign room 412 on arrival |
| How a stay's availability is computed | The minimum free count across its nights, not the first night or an average |
| Whether check-out is a night | It is not. Check-in to the night before check-out — the same half-open range as a car rental |
| What `availability` returns | A count, so "we have one, you asked for two" is expressible — worth far more to a guest than "not available" |

:::note
`RateRule` takes a single **night**, not a range. Hotel rates vary by night, so
the total is a sum over nights — a `rate(days)` signature cannot express a
weekend surcharge.
:::

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Are rooms of a type interchangeable? | The question that decides the data structure. If guests book "a double" rather than "room 412", this is counting |
| Can a guest book several rooms at once? | Yes, usually — and it must be all or nothing across every night |
| Is check-out day a night? | No. The stay covers check-in to the night before check-out, the same half-open range as a car rental |
| Does the hotel overbook? | Ask. It is the extension question, and hotels really do it |
| Are rates per night and variable? | Then pricing is a strategy, and the total is a sum over nights rather than one multiplication |

## Entities and relationships

```text
  +----------------------+          +--------------------+
  |        Hotel         |          |     RoomType       |
  +----------------------+          |     <<enum>>       |
  | inventory: {type:int}|o-- 1..*  | SINGLE DOUBLE SUITE|
  | booked: {(type,night)|--------->+--------------------+
  |           : int}     |
  | availability(t,in,out)|         +--------------------+
  | book(t, in, out, n)  |*-- 0..* |     Booking        |
  | cancel(ref)          |-------->+--------------------+
  +----------------------+          | ref, room_type     |
                                    | check_in (INCL)    |
  +--------------------+            | check_out (EXCL)   |
  |   <<Protocol>>     |            | rooms: int         |
  |     RateRule       |            +--------------------+
  | rate(night, type)  |
  +--------------------+          NOTE: no Room entity, and no room number.
```

The note is the design. There is no `Room` class, because nothing in the booking
flow needs one — room 412 is chosen at check-in by the front desk, and modelling
it earlier creates assignment contention that the business does not have.

## Why it works — the bottleneck night caps the stay

```python
from collections import defaultdict
from datetime import date, timedelta
from enum import Enum


class RoomType(Enum):
    SINGLE = "single"
    DOUBLE = "double"
    SUITE = "suite"


def nights(check_in: date, check_out: date) -> list[date]:
    """The nights actually slept: check-in inclusive, check-out exclusive."""
    return [check_in + timedelta(days=i) for i in range((check_out - check_in).days)]


class Hotel:
    def __init__(self, inventory: dict[RoomType, int]) -> None:
        self.inventory = inventory
        self.booked: dict[tuple[RoomType, date], int] = defaultdict(int)
        self.bookings: dict[str, tuple[RoomType, date, date, int]] = {}
        self._issued = 0

    def free_on(self, room_type: RoomType, night: date) -> int:
        return self.inventory[room_type] - self.booked[(room_type, night)]

    def availability(self, room_type: RoomType, check_in: date, check_out: date) -> int:
        stay = nights(check_in, check_out)
        if not stay:
            raise ValueError("check-out must be after check-in")
        # The emptiest night does not matter; the fullest one does.
        return min(self.free_on(room_type, night) for night in stay)

    def book(self, room_type: RoomType, check_in: date, check_out: date,
             rooms: int = 1) -> str:
        free = self.availability(room_type, check_in, check_out)
        if free < rooms:
            return (f"refused: {rooms} {room_type.value} wanted, {free} free "
                    f"across {check_in.isoformat()} to {check_out.isoformat()}")
        for night in nights(check_in, check_out):
            self.booked[(room_type, night)] += rooms
        self._issued += 1
        ref = f"B-{self._issued}"
        self.bookings[ref] = (room_type, check_in, check_out, rooms)
        return (f"{ref}: {rooms} x {room_type.value}, "
                f"{check_in.isoformat()} to {check_out.isoformat()}")

    def cancel(self, ref: str) -> str:
        room_type, check_in, check_out, rooms = self.bookings.pop(ref)
        for night in nights(check_in, check_out):
            self.booked[(room_type, night)] -= rooms
        return f"{ref} cancelled"


day = date.fromisoformat
hotel = Hotel({RoomType.SINGLE: 5, RoomType.DOUBLE: 3, RoomType.SUITE: 1})

print(hotel.book(RoomType.DOUBLE, day("2026-06-10"), day("2026-06-13"), rooms=2))
print(hotel.book(RoomType.DOUBLE, day("2026-06-12"), day("2026-06-15"), rooms=2))
print(hotel.book(RoomType.DOUBLE, day("2026-06-12"), day("2026-06-15"), rooms=1))
print("doubles free the night of 12 June:",
      hotel.availability(RoomType.DOUBLE, day("2026-06-12"), day("2026-06-13")))
print(hotel.cancel("B-1"))
print("doubles free the night of 12 June:",
      hotel.availability(RoomType.DOUBLE, day("2026-06-12"), day("2026-06-13")))
print(hotel.book(RoomType.DOUBLE, day("2026-06-12"), day("2026-06-15"), rooms=2))

try:
    hotel.availability(RoomType.SUITE, day("2026-06-12"), day("2026-06-12"))
except ValueError as error:
    print("rejected:", error)
```

```output
B-1: 2 x double, 2026-06-10 to 2026-06-13
refused: 2 double wanted, 1 free across 2026-06-12 to 2026-06-15
B-2: 1 x double, 2026-06-12 to 2026-06-15
doubles free the night of 12 June: 0
B-1 cancelled
doubles free the night of 12 June: 2
B-3: 2 x double, 2026-06-12 to 2026-06-15
rejected: check-out must be after check-in
```

The second line is the mechanism. The hotel has three doubles. The request was
for two, from 12 to 15 June — and two of the three nights requested were
completely empty. It was still refused, because on the night of 12 June the
earlier booking already held two rooms, leaving one. **The fullest night in the
range caps the entire stay**, and a design that checks only the first night, or
averages across the range, accepts that booking and then cannot house the guest.

The pair of availability lines either side of the cancellation shows the counts
being restored exactly: 0 free, cancel a two-room booking, 2 free. Because the
count is incremented per night on booking and decremented per night on
cancellation, those operations are symmetric by construction — there is no
separate "recompute availability" step that could drift.

And notice what `availability` costs: one lookup per night of the stay. A hotel
with fifty thousand historical bookings answers a three-night query in three
additions, because nothing in the calculation depends on how many bookings exist.
Car rental could not do this — a car is unique, so each vehicle's intervals must
be examined — and that difference between unique and interchangeable inventory is
the thing worth being able to articulate.

## Key method signatures

```text
  Hotel.availability(room_type, check_in, check_out) -> int   # min free across nights
  Hotel.book(room_type, check_in, check_out, rooms) -> Booking | Refusal
  Hotel.cancel(ref: str) -> None
  Hotel.free_on(room_type, night) -> int
  RateRule.rate_cents(night: date, room_type: RoomType) -> int
```

`availability` returning a count rather than a boolean is what makes "we have one,
you asked for two" expressible — and that refusal message is worth far more to a
guest than "not available".

`RateRule` taking a single night, rather than a range, is deliberate: hotel rates
vary by night, so the total is a sum over nights. A `rate(days)` signature cannot
express a weekend surcharge.

## Concurrency concerns

**The count is the contended resource, and it is a read-then-write.** Two agents
both read one double free on 12 June and both book it. Within a database the fix
is to make the increment conditional per night:

```text
  UPDATE night_inventory SET booked = booked + :rooms
   WHERE room_type = :type AND night = :night AND booked + :rooms <= :total
```

and require that it affects exactly one row for **every** night of the stay,
inside one transaction, or the whole booking rolls back.

**Lock the nights in date order.** Two overlapping multi-night bookings that lock
their nights in opposite orders will deadlock. Sorting the nights before updating
costs nothing and removes the possibility — the same rule as claiming cinema seats
in sorted order.

**All or nothing across nights is not optional.** A booking that succeeds for two
nights of three has sold a stay the hotel cannot honour, and the guest finds out
at the front desk.

**Reads can be stale, writes cannot.** A search page showing availability from a
cache that is a few seconds old is fine. The booking itself must go to the
authoritative counter.

**Cancellation must be idempotent.** A cancel processed twice decrements the count
twice and the hotel starts selling rooms it does not have — which is a far worse
failure than the double-booking it looks like. Remove the booking and decrement in
the same transaction, keyed on the booking still existing.

Collected:

| The concern | The answer |
| --- | --- |
| The count is a read-then-write | Make the increment conditional *per night* — `... WHERE booked + :rooms <= :total` — and require that it affects exactly one row for **every** night of the stay, inside one transaction |
| Deadlock between overlapping stays | Lock the nights in date order. Sorting costs nothing and removes the possibility — the same rule as claiming cinema seats in sorted order |
| All or nothing | Not optional. A booking that succeeds for two nights of three has sold a stay the hotel cannot honour, and the guest finds out at the front desk |
| Stale reads | Fine. A search page may show availability from a cache that is a few seconds old; the booking itself must go to the authoritative counter |
| Cancellation | Must be idempotent. A cancel processed twice decrements the count twice and the hotel oversells silently — a worse failure than the double booking it resembles |

## The same design in Java

```java
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class HotelBookingDemo {

    enum RoomType {
        SINGLE("single"), DOUBLE("double"), SUITE("suite");

        private final String label;
        RoomType(String label) { this.label = label; }
        @Override public String toString() { return label; }
    }

    record NightKey(RoomType roomType, LocalDate night) {}

    record Booking(String ref, RoomType roomType, LocalDate checkIn,
                   LocalDate checkOut, int rooms) {}

    static final class Hotel {
        private final Map<RoomType, Integer> inventory = new EnumMap<>(RoomType.class);
        private final Map<NightKey, Integer> booked = new HashMap<>();
        private final Map<String, Booking> bookings = new HashMap<>();
        private int issued = 0;

        Hotel(Map<RoomType, Integer> inventory) { this.inventory.putAll(inventory); }

        /** Check-in inclusive, check-out exclusive. */
        static List<LocalDate> nights(LocalDate checkIn, LocalDate checkOut) {
            List<LocalDate> out = new ArrayList<>();
            for (LocalDate n = checkIn; n.isBefore(checkOut); n = n.plusDays(1)) {
                out.add(n);
            }
            return out;
        }

        int freeOn(RoomType roomType, LocalDate night) {
            return inventory.get(roomType)
                - booked.getOrDefault(new NightKey(roomType, night), 0);
        }

        int availability(RoomType roomType, LocalDate checkIn, LocalDate checkOut) {
            List<LocalDate> stay = nights(checkIn, checkOut);
            if (stay.isEmpty()) {
                throw new IllegalArgumentException("check-out must be after check-in");
            }
            return stay.stream().mapToInt(n -> freeOn(roomType, n)).min().orElseThrow();
        }

        String book(RoomType roomType, LocalDate checkIn, LocalDate checkOut, int rooms) {
            int free = availability(roomType, checkIn, checkOut);
            if (free < rooms) {
                return "refused: " + rooms + " " + roomType + " wanted, " + free
                    + " free across " + checkIn + " to " + checkOut;
            }
            for (LocalDate night : nights(checkIn, checkOut)) {
                booked.merge(new NightKey(roomType, night), rooms, Integer::sum);
            }
            issued++;
            String ref = "B-" + issued;
            bookings.put(ref, new Booking(ref, roomType, checkIn, checkOut, rooms));
            return ref + ": " + rooms + " x " + roomType + ", " + checkIn + " to " + checkOut;
        }

        String cancel(String ref) {
            Booking booking = bookings.remove(ref);
            for (LocalDate night : nights(booking.checkIn(), booking.checkOut())) {
                booked.merge(new NightKey(booking.roomType(), night), -booking.rooms(),
                    Integer::sum);
            }
            return ref + " cancelled";
        }
    }

    public static void main(String[] args) {
        Hotel hotel = new Hotel(Map.of(RoomType.SINGLE, 5, RoomType.DOUBLE, 3,
                                       RoomType.SUITE, 1));
        LocalDate in10 = LocalDate.parse("2026-06-10");
        LocalDate in12 = LocalDate.parse("2026-06-12");
        LocalDate out13 = LocalDate.parse("2026-06-13");
        LocalDate out15 = LocalDate.parse("2026-06-15");

        System.out.println(hotel.book(RoomType.DOUBLE, in10, out13, 2));
        System.out.println(hotel.book(RoomType.DOUBLE, in12, out15, 2));
        System.out.println(hotel.book(RoomType.DOUBLE, in12, out15, 1));
        System.out.println("doubles free the night of 12 June: "
            + hotel.availability(RoomType.DOUBLE, in12, out13));
        System.out.println(hotel.cancel("B-1"));
        System.out.println("doubles free the night of 12 June: "
            + hotel.availability(RoomType.DOUBLE, in12, out13));
        System.out.println(hotel.book(RoomType.DOUBLE, in12, out15, 2));

        try {
            hotel.availability(RoomType.SUITE, in12, in12);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
B-1: 2 x double, 2026-06-10 to 2026-06-13
refused: 2 double wanted, 1 free across 2026-06-12 to 2026-06-15
B-2: 1 x double, 2026-06-12 to 2026-06-15
doubles free the night of 12 June: 0
B-1 cancelled
doubles free the night of 12 June: 2
B-3: 2 x double, 2026-06-12 to 2026-06-15
rejected: check-out must be after check-in
```

`booked.merge(key, rooms, Integer::sum)` and `merge(key, -rooms, Integer::sum)`
are the booking and the cancellation, and their being the same call with opposite
signs is what makes them provably symmetric. Hand-written `get`, add, `put`
sequences are where the asymmetry creeps in — typically a cancellation that
forgets the room count and decrements by one.

`NightKey` as a record is the composite map key again. `EnumMap` for the inventory
and `HashMap` for the counts is the right pairing: the inventory is keyed by a
small fixed enum, the counts by an unbounded set of dates.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Modelling individual rooms and assigning one at booking | Contention the business does not have, and the front desk can no longer reorganise on the day | Count per night; assign the room on arrival |
| Checking only the first or last night | Stays are accepted that the hotel cannot honour | The minimum free count across every night |
| Treating check-out as a night | Charges and blocks one night too many, on every booking | Half-open: check-in to the night before check-out |
| A single availability number per room type | It cannot express "full on Tuesday, empty on Wednesday" — the normal state of a hotel | One count per room type per night |
| A non-idempotent cancel | It decrements twice and the hotel oversells silently | Remove the booking and decrement in one transaction, keyed on the booking still existing |
| Recomputing availability from the booking list on every search | Correct and needlessly slow | The per-night counter exists precisely so search is cheap |

## The extension question

**"The hotel wants to overbook by ten per cent. What changes?"**

Almost nothing structural, and that is the point worth making: the hard limit
`booked + rooms <= total` becomes `booked + rooms <= total * (1 + overbook)`, so
the only change is that the ceiling is a policy value rather than a physical count.
Putting it behind an `OverbookingPolicy` lets it vary by room type, by season and
by day of week, which is what hotels actually do.

The part that shows you understand the consequence: **overbooking means the
system must be able to fail at check-in, and that path has to be designed, not
discovered.** A guest who arrives to a sold-out hotel is walked — moved to another
hotel at the first hotel's expense — so the design needs a rule for who gets
chosen. The usual answer is the guest with the shortest remaining stay and the
lowest rate, arriving latest, which means the booking needs enough information to
rank it. If the booking record is only a room type and a date range, that ranking
is impossible and the choice falls to whoever is on the desk.

Worth adding that overbooking is only rational because cancellations are
predictable in aggregate. That makes the overbooking percentage a measured
quantity rather than a guess, and it is the kind of number that should be
configurable per property rather than compiled in.

:::keypoints
- Rooms of a type are interchangeable, so count how many are taken per night rather than tracking which room is whose.
- Availability for a stay is the minimum free count across its nights — the bottleneck night caps the booking.
- Check-out is not a night: the stay is half-open, exactly like a car rental's range.
- A multi-night booking is all or nothing, in one transaction, with the nights locked in date order.
- Return a count rather than a boolean, so "we have one, you asked for two" can be said.
- Make cancellation idempotent: decrementing twice oversells the hotel, which is worse than a double booking.
:::
