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

An elevator bank is a scheduling problem, not a modelling one. The entities are
small and obvious; the dispatcher is the whole exercise.

On this page you will learn:

- the five questions to ask before drawing anything
- the difference between a hall call and a car call, and why the direction is what matters
- why LOOK beats SCAN by two lines, and why a lift must not run to the top for nobody
- why threads are the wrong answer here, and where the one genuine race is

:::syntax
```python
class Direction(Enum):
    UP = 1
    DOWN = -1
    IDLE = 0

# cost = distance + a penalty for having to turn round
```

A car two floors below you travelling *down* is further away, in time, than a
car five floors below travelling *up*. That sentence is the design.
:::

| Call type | Comes from | Carries | Why it matters |
| --- | --- | --- | --- |
| Hall call | A floor | A floor **and a direction** | The direction is what lets the dispatcher prefer a car already heading that way |
| Car call | Inside a car | A floor only | It goes straight onto that car's stop set; nothing to dispatch |

| What is actually graded | The answer |
| --- | --- |
| Hall call versus car call | Only the hall call needs dispatching, and only it carries a direction |
| Which car answers | A cost function — distance plus a turn-round penalty — behind a `Dispatcher` interface |
| When a car reverses | LOOK: keep going while any stop remains ahead, then turn. Never run to the end of the shaft |
| Whether threads are needed | No. One control loop ticking a handful of state machines |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| How many cars and how many floors? | Decides whether the dispatcher can afford to score every car on every call. With eight cars, it can |
| Hall calls with direction, or a single button? | The direction button is the whole reason modern dispatch works. Confirm it exists |
| Is there a capacity limit? | If yes, a full car must skip a call it was assigned — so assignment can be revoked, and the design needs a reassignment path |
| Are there zones or express cars? | Not yet, almost certainly. Ask anyway: it is the extension question, and it is good to have named it first |
| What is being optimised — average wait, longest wait, or energy? | They give different cost functions. Say you are optimising average wait, and that the function is replaceable |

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

| The concern | The answer |
| --- | --- |
| A thread per car | No. Cars are a handful of state machines ticked on a timer; threads only turn the stop sets into shared mutable state |
| Two cars assigned the same hall call | Calls land on a queue the control loop drains once per tick, so assignment is single-threaded by construction |
| A car arriving full | The genuine race. A hall call needs a state — `waiting`, `assigned`, `served` — and reassignment must be idempotent, because the same call may be reassigned several times |
| Door timing | The only hard real-time part. Everything else may be a tick late; a door that closes late is a safety issue. Say it belongs in the controller, not in this model |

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

| Mistake | What happens | The fix |
| --- | --- | --- |
| Putting the dispatcher inside the elevator | The car starts asking "should I take this?", so every change to assignment is a change to the car | `Dispatcher` is an interface the bank holds — that dotted arrow is the point of the diagram |
| Ignoring direction on hall calls | The design collapses to nearest-car, which sends a descending car to someone going up | Score distance *plus* a turn-round penalty |
| Modelling SCAN instead of LOOK | The lift runs to the top floor with no stops above it, for nobody | Keep going while any stop remains ahead, then reverse. Two lines of difference |
| A thread per elevator | Real races added to a problem that had none | One control loop, ticking every car |
| Forgetting that an assigned call can be refused | A full car arrives, the call is silently dropped, and the person waits for ever | Give the hall call a state, and make reassignment idempotent |
| Modelling the motor, cable and counterweight | They exist, they change nothing, and they cost interview time | Name them and move on |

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

:::keypoints
- The entities are trivial; the dispatcher is the whole problem, and it belongs behind an interface.
- A hall call carries a direction and a car call does not — that direction is what makes good dispatch possible.
- Cost is distance plus a turn-round penalty, so a nearer car heading the wrong way loses.
- LOOK reverses when nothing remains ahead; SCAN runs to the end of the shaft for nobody.
- One control loop, not a thread per car: hall calls land on a queue the loop drains each tick.
- An assigned call can be refused by a full car, so hall calls need a state and reassignment must be idempotent.
:::
