---
title: Design an elevator bank
description: The dispatcher is the whole problem. Hall calls versus car calls, why LOOK beats running to the end, and the cost function that picks which car answers.
kind: lesson
track: lld
block: Design problems
order: 30
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An elevator bank is a scheduling problem, not a modelling one. The entities are small and obvious; what is graded is the difference between a hall call and a car call, the cost function that assigns a car, and the rule that stops a lift running to the top floor for nobody.
faq:
  - question: What is the difference between a hall call and a car call?
    answer: A hall call comes from a floor and carries a direction — someone wants to go up. A car call comes from inside and carries only a floor. The direction is what lets the dispatcher pick a car that is already heading that way.
  - question: What is the LOOK algorithm?
    answer: Keep going in the current direction while any stop remains ahead, then reverse. The simpler SCAN runs to the end of the shaft first. LOOK is strictly better and is two lines of difference.
  - question: Should each elevator be a state machine?
    answer: Yes, with a small set of states and one direction. The common mistake is to put the scheduling inside the elevator too, which couples the car to the bank and makes any change to assignment a change to the car.
  - question: What is the usual extension question?
    answer: Express zoning, or a fire alarm. Both test whether assignment is behind an interface, because both change only which car answers, and nothing about how a car moves.
---

## Clarify first

**How many cars and how many floors?** Decides whether the dispatcher can afford
to score every car on every call. With eight cars it can.

**Hall calls with direction, or just a single button?** The direction button is
the whole reason modern dispatch works. Confirm it exists.

**Is there a capacity limit?** If yes, a full car must skip a hall call it was
assigned, which means assignment can be revoked and the design needs a
reassignment path.

**Are there zones or express cars?** Not yet, almost certainly — but ask, because
it is the extension question and it is good to have named it first.

**What is being optimised: average wait, longest wait, or energy?** They give
different cost functions. Say that you are optimising average wait and that the
function is replaceable.

## Entities and relationships

```text
  +-----------------+ 1     1..* +------------------+
  |   ElevatorBank  |*----------*|     Elevator     |
  +-----------------+            +------------------+
  | hall_call(f,dir)|            | id, floor        |
  +-----------------+            | direction        |
          |  ..>                 | stops: set[int]  |
          v                      +------------------+
  +--------------------+         | request_stop(f)  |
  |  <<Protocol>>      |         | step()           |
  |   Dispatcher       |         +------------------+
  | pick(cars, call)   |                  |  o-- 1
  +--------------------+                  v
          ^                        +---------------+
          |                        |   Direction   |
   NearestCar, SameDirection,      |   <<enum>>    |
   ZonedDispatcher ...             | UP DOWN IDLE  |
                                   +---------------+
```

The important line is the dotted one. The bank *uses* a dispatcher and the
elevator has never heard of it. An elevator knows how to move and where it has
been asked to stop; it does not know why it was asked, and it does not know
there are other cars.

## Why it works — direction turns a distance into a cost

The naive dispatcher sends the nearest car. It is wrong in the case that matters
most: a car two floors below you travelling down is further from you, in time,
than a car five floors below travelling up.

So the cost function scores **distance plus a penalty for having to turn round**:

```python
from dataclasses import dataclass, field
from enum import Enum


class Direction(Enum):
    UP = 1
    DOWN = -1
    IDLE = 0


@dataclass
class Elevator:
    id: str
    floor: int = 0
    direction: Direction = Direction.IDLE
    stops: set[int] = field(default_factory=set)

    def request_stop(self, floor: int) -> None:
        """A car call, or a hall call the bank assigned to this car."""
        self.stops.add(floor)
        if self.direction is Direction.IDLE and floor != self.floor:
            self.direction = Direction.UP if floor > self.floor else Direction.DOWN

    def step(self) -> str:
        """One tick: open here if asked, else move one floor the LOOK way."""
        if self.floor in self.stops:
            self.stops.discard(self.floor)
            if not self.stops:
                self.direction = Direction.IDLE
            return f"{self.id} doors open at {self.floor}"

        if self.direction is Direction.IDLE:
            return f"{self.id} idle at {self.floor}"

        ahead = [f for f in self.stops if (f - self.floor) * self.direction.value > 0]
        if not ahead:
            # LOOK: nothing left this way, so reverse now rather than run to
            # the end of the shaft, which is what the simpler SCAN would do.
            self.direction = Direction.UP if self.direction is Direction.DOWN else Direction.DOWN
        self.floor += self.direction.value
        return f"{self.id} -> {self.floor} going {self.direction.name}"


def cost(elevator: Elevator, floor: int, direction: Direction) -> int:
    """Lower is better. Already heading your way and approaching is cheapest."""
    distance = abs(elevator.floor - floor)
    if elevator.direction is Direction.IDLE:
        return distance + 1                      # must start moving
    approaching = (floor - elevator.floor) * elevator.direction.value > 0
    if approaching and elevator.direction is direction:
        return distance                          # picks you up on the way
    return distance + 10                         # has to finish and turn round


class ElevatorBank:
    def __init__(self, elevators: list[Elevator]) -> None:
        self.elevators = elevators

    def hall_call(self, floor: int, direction: Direction) -> Elevator:
        best = min(self.elevators, key=lambda e: (cost(e, floor, direction), e.id))
        best.request_stop(floor)
        return best


a = Elevator("A", floor=0)
b = Elevator("B", floor=8)
bank = ElevatorBank([a, b])

print("call UP at 2 ->", bank.hall_call(2, Direction.UP).id)
print("call DOWN at 7 ->", bank.hall_call(7, Direction.DOWN).id)
for _ in range(4):
    print(a.step(), "|", b.step())
```

```output
call UP at 2 -> A
call DOWN at 7 -> B
A -> 1 going UP | B -> 7 going DOWN
A -> 2 going UP | B doors open at 7
A doors open at 2 | B idle at 7
A idle at 2 | B idle at 7
```

The assignment is the interesting half. `A` was at floor 0 and `B` at floor 8.
The up-call at floor 2 went to `A` — nearest and able to serve it going up. The
down-call at floor 7 went to `B`, even though by then `A` had a stop at 2 and
would pass floor 7 later: `A` is travelling **up** and the caller wants to go
**down**, so the turn-round penalty of 10 made it the expensive choice.

Change that single `+ 10` and you change the behaviour of the whole building
without touching the elevator. That is why the cost function is worth naming as
a replaceable piece — it is the thing a building manager actually wants tuned.

## Key method signatures

```text
  ElevatorBank.hall_call(floor: int, direction: Direction) -> Elevator
  Elevator.request_stop(floor: int) -> None          # car call, or assigned hall call
  Elevator.step() -> str                             # one tick of the simulation
  Dispatcher.pick(cars: list[Elevator], floor: int, direction: Direction) -> Elevator
```

`step()` returning a description is a simulation convenience. In a real
controller it returns nothing and emits an event, which is worth saying out loud
— an interviewer will want to know you can tell the model from the test harness.

## Concurrency concerns

Elevators are the problem where candidates reach for threads and should not.

**One control loop, not a thread per car.** Cars are a handful of state machines
ticked on a timer. A thread per car buys nothing and makes the stop sets shared
mutable state for no reason. Say this early; it is a design judgement, not an
evasion.

**Hall calls arrive from outside that loop.** Buttons are pressed by people, so
calls land on a queue the control loop drains once per tick. That makes the
assignment single-threaded by construction, which is the real answer to "how do
you avoid two cars being assigned the same call".

**The one genuine race is assign-then-revoke.** A car assigned a hall call can
arrive full. The call must go back to the queue rather than be silently dropped,
so a hall call needs a state — `waiting`, `assigned`, `served` — and reassignment
has to be idempotent, because the same call may be reassigned several times.

**Doors are the only hard real-time part.** Everything else can be late by a tick
with no consequence; a door that closes late is a safety issue. In an interview,
note that door timing belongs in the controller and not in this model.

## The same design in Java

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class ElevatorBankDemo {

    enum Direction {
        UP(1), DOWN(-1), IDLE(0);

        final int step;
        Direction(int step) { this.step = step; }
    }

    static final class Elevator {
        final String id;
        int floor;
        Direction direction = Direction.IDLE;
        final Set<Integer> stops = new HashSet<>();

        Elevator(String id, int floor) {
            this.id = id;
            this.floor = floor;
        }

        void requestStop(int target) {
            stops.add(target);
            if (direction == Direction.IDLE && target != floor) {
                direction = target > floor ? Direction.UP : Direction.DOWN;
            }
        }

        String step() {
            if (stops.remove(floor)) {
                if (stops.isEmpty()) { direction = Direction.IDLE; }
                return id + " doors open at " + floor;
            }
            if (direction == Direction.IDLE) { return id + " idle at " + floor; }

            boolean ahead = stops.stream().anyMatch(f -> (f - floor) * direction.step > 0);
            if (!ahead) {
                direction = direction == Direction.DOWN ? Direction.UP : Direction.DOWN;
            }
            floor += direction.step;
            return id + " -> " + floor + " going " + direction;
        }
    }

    static int cost(Elevator car, int floor, Direction wanted) {
        int distance = Math.abs(car.floor - floor);
        if (car.direction == Direction.IDLE) { return distance + 1; }
        boolean approaching = (floor - car.floor) * car.direction.step > 0;
        if (approaching && car.direction == wanted) { return distance; }
        return distance + 10;
    }

    static final class ElevatorBank {
        final List<Elevator> cars;
        ElevatorBank(List<Elevator> cars) { this.cars = cars; }

        Elevator hallCall(int floor, Direction wanted) {
            Elevator best = cars.stream()
                .min(Comparator.<Elevator>comparingInt(c -> cost(c, floor, wanted))
                    .thenComparing(c -> c.id))
                .orElseThrow();
            best.requestStop(floor);
            return best;
        }
    }

    public static void main(String[] args) {
        Elevator a = new Elevator("A", 0);
        Elevator b = new Elevator("B", 8);
        ElevatorBank bank = new ElevatorBank(new ArrayList<>(List.of(a, b)));

        System.out.println("call UP at 2 -> " + bank.hallCall(2, Direction.UP).id);
        System.out.println("call DOWN at 7 -> " + bank.hallCall(7, Direction.DOWN).id);
        for (int tick = 0; tick < 4; tick++) {
            System.out.println(a.step() + " | " + b.step());
        }
    }
}
```

```output
call UP at 2 -> A
call DOWN at 7 -> B
A -> 1 going UP | B -> 7 going DOWN
A -> 2 going UP | B doors open at 7
A doors open at 2 | B idle at 7
A idle at 2 | B idle at 7
```

Identical behaviour. One Java detail is a genuine improvement on the Python:
`stops.remove(floor)` returns whether anything was removed, so the check and the
removal are one call rather than a `contains` followed by a `discard`. That is
the same check-then-act collapse the parking lot needed, here for free.

Watch the enum. Giving `Direction` an `int step` field and reading
`direction.step` is how Java expresses what Python got from `IntEnum`, and it is
better: `UP`, `DOWN` and `IDLE` keep their names in output while still carrying
arithmetic.

## Common mistakes

**Putting the dispatcher inside the elevator.** The car starts asking "should I
take this call", which needs it to know about every other car. Assignment belongs
to the bank.

**Ignoring direction on hall calls.** Reduces the design to nearest-car, which is
the answer that gets followed up with "and what if that car is going the other
way?"

**Modelling SCAN instead of LOOK.** Running to the top floor with no stops above
is a visible waste and a two-line fix, so it is a cheap point to score.

**A thread per elevator.** Adds shared mutable state and real races to a problem
that has neither.

**Forgetting that an assigned call can be refused.** A full car arriving at a
hall call has to hand it back, which means a hall call is an entity with a state,
not a transient message.

**Modelling the motor, the cable and the counterweight.** They exist and they
change no decision in this design.

## The extension question

**"Rush hour: every morning everyone travels from the lobby upwards. What
changes?"**

Nothing in the entities, and that is the answer's first half again. What changes
is the dispatcher, and the clean statement is that **rush hour is a different
cost function, not different code**: during the morning peak, idle cars return to
the lobby instead of staying where they last stopped, and the turn-round penalty
rises so that a car already climbing is strongly preferred.

If the design has `Dispatcher` as an interface, that is a new implementation and
a schedule that selects it. If scheduling lives inside `Elevator`, it is a rewrite
of the car. That difference is the entire point of the dotted arrow on the class
diagram, and this question is how an interviewer finds out whether you drew it.

Then the follow-up worth pre-empting: parking idle cars at the lobby is only
right if the prediction is right. Say that you would measure it — the honest
version is that lobby parking is a heuristic with a cost when it is wrong, not a
free win.
