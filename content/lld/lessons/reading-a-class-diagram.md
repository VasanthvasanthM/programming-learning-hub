---
title: Reading a class diagram, and drawing one fast
description: Six kinds of line, what each one is in real code, and the one thing a class diagram records that no type annotation can. Plus a whiteboard order that works.
kind: lesson
track: lld
block: Principles
order: 9
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A class diagram has six kinds of line: association, composition, aggregation, dependency, generalisation and realisation. Five of them you can read straight off the code. The sixth — whether a container owns what it holds — is a lifecycle decision no annotation records, and it is the reason the diagram is worth drawing.
faq:
  - question: What is the difference between composition and aggregation?
    answer: Lifecycle. Composition means the parts die with the whole, so a car owns its engine. Aggregation means the parts outlive it, so a car holds a driver. The code looks identical in both cases, which is exactly why the diagram carries information the code does not.
  - question: Which way does the arrow point?
    answer: Towards the thing that is known. If Order holds a Customer, the arrow goes from Order to Customer, because Order imports Customer and Customer has never heard of Order. The arrow is a dependency direction, not a data-flow direction.
  - question: Do I have to use correct UML in an interview?
    answer: No, and almost nobody does. What is graded is whether the boxes have the right names and whether the arrows point the right way. Label a line in words if the arrowhead is not coming out right — an ambiguous diagram you explain beats a precise one you do not.
  - question: What should I draw first on the whiteboard?
    answer: The nouns from the problem statement as empty boxes, then the arrows, and only then the fields and methods. Starting with method signatures is the usual mistake: you commit to detail before you know which objects exist.
---

A class diagram has six kinds of line. Five of them you can read straight off the
code; the sixth records a decision the code is silent about, and that is the
reason to draw one at all.

On this page you will learn:

- the six lines, and what each one is in real code
- how to tell a dependency from an association, and which way the arrowhead points
- why composition and aggregation are identical code and different decisions
- an order for reading one in ninety seconds, and for drawing one on a whiteboard

:::syntax
```python
@dataclass
class Car:
    engine: Engine              # a field      -> association, maybe a diamond
    wheels: list[Wheel]         # a list       -> multiplicity 0..*

    def drive(self, road: Road) -> None:   # a parameter -> dependency only
        ...
```

A field is an association and lasts as long as the object. A parameter, a local
or a return type is only a dependency, and is forgotten when the method returns.
:::

| Name | Arrow | What it is in code |
| --- | --- | --- |
| Association | `-->` | `B` is a field of `A` |
| Composition | `*--` | `A` owns `B`. Destroy `A` and its `B` objects go too |
| Aggregation | `o--` | `A` holds `B`, and `B` exists with or without `A` |
| Dependency | `..>` | `B` appears only in a parameter, a local variable or a return type |
| Generalisation | solid triangle | `A` is a kind of `B` — class inheritance |
| Realisation | dashed triangle | `A` implements the interface `B` |

The arrowhead points at the class that is **known**, never at the one that
matters more. `Order --> Customer` means the order imports the customer.

## The notation, in one block

These six are the whole vocabulary. The arrow spellings are the ones diagramming
tools use, so they are worth learning in this form — they are faster to write than
real arrowheads and unambiguous in plain text.

```text
  A --> B      association      A holds a reference to B, as a field
  A *-- B      composition      A owns B. Destroy A and its B objects go too.
  A o-- B      aggregation      A holds B, but B exists with or without A.
  A ..> B      dependency       A uses B only inside a method body or signature
  A --|> B     generalisation   A is a kind of B  (class inheritance)
  A ..|> B     realisation      A implements interface B

  Multiplicity, written at the far end of the line:
     1        exactly one            0..1    optional
     *        zero or more           1..*    at least one
     2..4     a bounded range (a car has 4 wheels; a parking spot has 0..1 cars)
```

Two of those deserve emphasis before anything else, because they are the two
people get wrong.

**Dependency versus association.** If B appears as a field, it is an association
and A holds B for as long as A lives. If B appears only as a parameter, a local
variable or a return type, it is a dependency and A forgets B as soon as the
method returns. A dependency is much weaker and much cheaper, which is why
"pass it in rather than store it" is good advice.

**The arrowhead direction.** It points at the class that is *known*, never at the
one that is "more important". `Order --> Customer` means the order imports the
customer. Draw it the other way and you have described a design where changing an
order forces a change to customers, which is almost never what you meant.

## What each line is in code

```python
import typing
from dataclasses import dataclass


@dataclass
class Engine:
    serial: str


@dataclass
class Wheel:
    position: str


@dataclass
class Driver:
    name: str


@dataclass
class Car:
    engine: Engine
    wheels: list[Wheel]
    driver: Driver


# The annotations give you the lines and the multiplicities. They do NOT give
# you the diamonds: ownership is a lifecycle decision no annotation records.
OWNED = {"engine", "wheels"}

for name, annotation in typing.get_type_hints(Car).items():
    if typing.get_origin(annotation) is list:
        target = typing.get_args(annotation)[0].__name__
        multiplicity = "0..*"
    else:
        target = annotation.__name__
        multiplicity = "1"
    arrow = "*--" if name in OWNED else "o--"
    print(f"Car {arrow} {multiplicity} {target}   (field: {name})")
```

```output
Car *-- 1 Engine   (field: engine)
Car *-- 0..* Wheel   (field: wheels)
Car o-- 1 Driver   (field: driver)
```

Read the last two lines of the program again. `OWNED` is hard-coded, because
there was nothing to derive it from. `self.engine` and `self.driver` are the same
kind of reference as far as Python is concerned.

## The same reading, in Java

Java records expose their components to reflection, so the same derivation works
— and lands in the same place, with ownership still hard-coded:

```java
import java.lang.reflect.RecordComponent;
import java.util.List;
import java.util.Set;

public class DiagramFromRecords {

    record Engine(String serial) {}
    record Wheel(String position) {}
    record Driver(String name) {}

    record Car(Engine engine, List<Wheel> wheels, Driver driver) {}

    static final Set<String> OWNED = Set.of("engine", "wheels");

    public static void main(String[] args) {
        for (RecordComponent component : Car.class.getRecordComponents()) {
            String target;
            String multiplicity;
            if (component.getType() == List.class) {
                String generic = component.getGenericType().getTypeName();
                target = generic.substring(generic.indexOf('<') + 1, generic.lastIndexOf('>'));
                target = target.substring(target.lastIndexOf('$') + 1);
                multiplicity = "0..*";
            } else {
                target = component.getType().getSimpleName();
                multiplicity = "1";
            }
            String arrow = OWNED.contains(component.getName()) ? "*--" : "o--";
            System.out.println("Car " + arrow + " " + multiplicity + " " + target
                + "   (field: " + component.getName() + ")");
        }
    }
}
```

```output
Car *-- 1 Engine   (field: engine)
Car *-- 0..* Wheel   (field: wheels)
Car o-- 1 Driver   (field: driver)
```

Line for line the same answer as the Python version, including the same gap:
`OWNED` is a constant in both, because neither language has anywhere to put
that fact. Two reflective type systems, two different decades of language
design, and neither records who deletes the engine.

## Why it works — the diagram records what the code cannot

A class diagram is often dismissed as a picture of code you could read instead.
For five of the six lines that is nearly true: a tool can extract generalisation,
realisation, association and dependency from the source, and the program above
just did.

The diamonds are different, and they are the reason to draw anything.
**Composition and aggregation are the same code and different decisions**, and
the decision has consequences you cannot see at the field:

| Question | Composition (`*--`) | Aggregation (`o--`) |
| --- | --- | --- |
| Who creates the part? | The whole, usually in its constructor | Someone else, passed in |
| What happens when the whole is deleted? | The part is deleted too | The part carries on |
| Can two wholes share one part? | No | Yes |
| Does the part need its own identity or store? | No | Yes — it has a life of its own |

Get that wrong and real bugs follow. Treat an aggregation as a composition and
deleting a car deletes the driver. Treat a composition as an aggregation and you
add a repository, an identifier and a cleanup job for an object that only ever
existed inside one parent.

So the diagram's job is not to restate the code. It is to record the decisions
the code is silent about — ownership, cardinality, and which direction the
knowledge flows — in a form someone can disagree with before it is built.

## Reading one in ninety seconds

A reliable order, when someone hands you a diagram:

| Step | Look at | What it tells you |
| --- | --- | --- |
| 1 | The boxes with no outgoing arrows | The leaves — value objects and entities. They hold the rules, depend on nothing, and define the vocabulary everything else uses |
| 2 | The box with the most outgoing arrows | Either the composition root, which is fine, or the god object, which is the first thing to ask about |
| 3 | Every diamond | Who deletes it. This is where the design either answers or does not |
| 4 | The multiplicity on every line | A `1` that should be `0..*` is the most common modelling error there is |
| 5 | The method names, last | The least informative part of the picture, and the part most likely to change |

:::warning
A `1` where the answer is `0..*` is worth hunting for specifically — a parking
spot with one vehicle type, an order with one address, a user with one session.
The `0` is where the bugs live.
:::

## Drawing one in an interview

Work in this order and you will not have to rub anything out.

**Nouns as empty boxes, no fields.** Take them from the problem statement
literally: a parking lot has a lot, a level, a spot, a vehicle, a ticket. Five
boxes, no lines yet.

**Arrows and multiplicities next.** `Lot *-- 1..* Level`, `Level *-- 1..* Spot`,
`Spot o-- 0..1 Vehicle`. The diamonds force the ownership conversation early,
which is where the design is actually decided.

**Then the two or three fields that are not obvious.** Identifiers, state enums,
money. Skip the rest; nobody is grading whether you remembered a timestamp.

**Methods last, and only on the classes with behaviour.** Interfaces get their
one method. Entities get the two or three that enforce a rule. Data classes get
none.

```text
  +--------+       +---------+        +--------+       +----------+
  |  Lot   |*--1..*|  Level  |*--1..* |  Spot  |o--0..1| Vehicle  |
  +--------+       +---------+        +--------+       +----------+
       |                                   ^                 |
       | *-- 0..*                          | 0..1            | 1
       v                                   |                 v
  +----------+                             |          +-------------+
  | Ticket   |-----------------------------+          | VehicleSize |
  +----------+       (the spot it is parked in)       |   <<enum>>  |
                                                      +-------------+
```

That is about the right level of detail for a first pass: five minutes to draw,
and every ownership question visible on it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Drawing data flow instead of dependency | An arrow from `Database` to `Service` because "the data comes back that way" inverts the only thing the arrow is for | The service imports the database interface, so the arrow goes that way |
| Boxes named for layers | `ServiceLayer`, `Manager`, `Controller` and `Helper` describe your folder structure, and will be true of every project you ever draw | Name the boxes after nouns from the problem statement |
| Multiplicity `1` everywhere | A sign nobody asked the question; almost every real association has a `0..1` or a `*` somewhere | Put the `0` in, because that is where the bugs live |
| Methods before boxes | `park(vehicle: Vehicle) -> Ticket` commits to whether a lot or a level owns the spots, in a signature, where it is hardest to change | Boxes, then arrows, then a few fields, then methods |
| Showing inheritance you have not justified | A generalisation arrow is a promise about substitutability you may not be able to defend | If you cannot name the caller that treats both classes identically, draw a plain association |

## Practice

You are shown: `Order --> Customer`, `Order *-- 1..* OrderLine`, and
`OrderLine ..> PriceCalculator`. What does the design say, and what is the one
suspicious thing on it?

### Answer

Orders know their customer and the customer knows nothing about orders — correct,
because customers outlive orders. Order lines are owned by the order: delete the
order and they go, they have no identity of their own, and they need no table of
their own beyond a foreign key. The suspicious line is the dotted one:
`OrderLine ..> PriceCalculator` says each line reaches out to a calculator
inside a method. That is a dependency from the innermost value object to a
service, which usually means the price is being fetched during rendering or
during a total. Either pass the price in when the line is created, or move the
calculation up to the order — otherwise the total of an order changes depending
on when you ask.

:::keypoints
- Six lines: association, composition, aggregation, dependency, generalisation and realisation.
- A field is an association; a parameter or a return type is only a dependency, which is much weaker and much cheaper.
- The arrowhead points at the class that is known, not at the one that matters more.
- Composition and aggregation are the same code and different decisions — which is the information the diagram carries and the code does not.
- Read it in this order: leaves, the busiest box, the diamonds, the multiplicities, and the methods last.
- Draw it in this order: nouns as empty boxes, then arrows and multiplicities, then the two or three non-obvious fields, then methods.
:::
