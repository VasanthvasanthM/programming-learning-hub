---
title: DRY, KISS and YAGNI, and when each one is wrong
description: DRY is about knowledge, not text. Why merging two identical blocks can be the worse bug, what a flag parameter is telling you, and the real price of a spare layer.
kind: lesson
track: lld
block: Principles
order: 6
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: DRY says every piece of knowledge has one home — not that identical text must be merged. Two blocks that look the same but change for different reasons are not duplication, and merging them produces a function with flags. KISS and YAGNI are the brakes: a layer is paid for on every read, and an unused abstraction is paid for three times.
faq:
  - question: What is the rule of three?
    answer: Wait for the third occurrence before extracting. One is no pattern. Two cannot tell you which parts of the similarity are essential and which are accidental. Three shows you the actual intersection instead of a guess at it.
  - question: Why is duplication cheaper than a wrong abstraction?
    answer: Because removing duplication is a local edit you can make later, while removing a wrong abstraction means inlining it at every call site first, and by then it has callers who have bent their own code to fit it.
  - question: Does a boolean parameter always mean the abstraction is wrong?
    answer: Not always, but it is the strongest single signal there is. A flag that selects between two behaviours means the function is two functions sharing a name, and the caller already knows which one it wants.
  - question: Does YAGNI mean I should never plan ahead?
    answer: No. Plan the seams, build the thing. Knowing where you would add a second payment provider costs nothing; building the provider registry before the second provider exists costs the build, every future read, and the removal.
---

DRY is about knowledge, not about text. KISS and YAGNI are the brakes that stop
you applying it to text.

On this page you will learn:

- the test that separates duplicated knowledge from duplicated text
- why a wrong abstraction costs more than the duplication it removed
- what a boolean flag parameter is telling you
- the three separate bills a feature you do not need yet is invoiced

:::syntax
```python
def total_cents(lines, *, apply_tax=False, free_shipping=False, staff_discount=False):
    ...
```

The shape to recognise: one function, three flags, eight possible paths and
three of them nonsense. Nobody chooses this — it is what a shared function
becomes when the two things sharing it were never the same thing.
:::

| Principle | The slogan | The sharper version |
| --- | --- | --- |
| DRY | "Don't repeat yourself" | Every piece of *knowledge* has one home |
| KISS | "Keep it simple" | Count the files a reader must open to answer "what happens when this is called?" |
| YAGNI | "You aren't gonna need it" | Prepare the seam, not the mechanism |

## DRY is about knowledge, not about text

Two totals looked identical, so somebody merged them. Here is the result, a
little way down the road:

```python
def total_cents(lines, *, apply_tax=False, free_shipping=False, staff_discount=False):
    total = sum(quantity * price for quantity, price in lines)
    if apply_tax:
        total = total * 120 // 100
    if not free_shipping:
        total += 500
    if staff_discount:
        total = total * 90 // 100
    return total


lines = [(2, 450), (1, 1200)]
print("invoice:", total_cents(lines, apply_tax=True, free_shipping=True))
print("cart:", total_cents(lines))
print("staff cart:", total_cents(lines, staff_discount=True))
```

```output
invoice: 2520
cart: 2600
staff cart: 2340
```

Every call site now has to know which flags describe it, the function has eight
possible paths and three are nonsense, and the next rule adds a fourth flag and
sixteen paths. Nobody chose this. It is what a shared function becomes when the
two things sharing it were never the same thing.

## Why it works — two different bugs wear the same costume

There are two kinds of repetition and they need opposite treatments.

**Duplicated knowledge.** The tax rate written in four files. The session timeout
written in three. One fact, several homes — so a change has to find all of them,
and the day it misses one you get a bug that is invisible in review because each
file looks internally consistent. This is what DRY was written about, and here
merging is always right.

**Duplicated text.** Two blocks that currently read the same because the
requirements currently agree. An invoice total and a cart total both start by
summing lines, and that is a coincidence of today's rules, not one fact.

The reliable test is the one from the first principle on this track: **would a
single change have to edit both copies, or could one change ever need to edit
only one?** If one can move alone, they are two pieces of knowledge, and a shared
function is now a place where a change to one is forced through code the other
depends on.

The repair is to extract only the intersection — the part that really is one
fact — and leave the policies apart:

```python
TAX_PERCENT = 20
SHIPPING_CENTS = 500


def line_subtotal(lines: list[tuple[int, int]]) -> int:
    """The one piece of knowledge that genuinely is shared."""
    return sum(quantity * price for quantity, price in lines)


def invoice_total(lines: list[tuple[int, int]]) -> int:
    return line_subtotal(lines) * (100 + TAX_PERCENT) // 100


def cart_total(lines: list[tuple[int, int]], staff: bool = False) -> int:
    total = line_subtotal(lines) + SHIPPING_CENTS
    return total * 90 // 100 if staff else total


lines = [(2, 450), (1, 1200)]
print("invoice:", invoice_total(lines))
print("cart:", cart_total(lines))
print("staff cart:", cart_total(lines, staff=True))
```

```output
invoice: 2520
cart: 2600
staff cart: 2340
```

Identical answers. The arithmetic that was one fact is in one place; the two
policies are in two places and can move independently. The total line count is
about the same, and the number of branches a reader has to hold in their head
went from eight to two.

This is also why the rule of three exists. With two examples you cannot see which
parts of the similarity are essential, so you guess — and a wrong guess is more
expensive than the duplication was, because **duplication is a local problem and
an abstraction is a shared one.** You can delete a duplicate whenever you like.
You cannot delete an abstraction until you have inlined it at every call site,
and by then other people have shaped their code to fit it.

The same test, applied to the repetitions people argue about:

| The repetition | One fact? | What to do |
| --- | --- | --- |
| The tax rate written in four files | Yes | One home — a change must not be able to miss a copy |
| An invoice total and a cart total both summing lines | Only the sum is | Extract the sum; leave the two policies apart |
| Two six-line retry loops tuned by two different teams | No | Leave them; merging produces a configuration language for six lines |
| `0` appearing in four places | No | `MAX_RETRIES = 0` and an empty-list check are not one concept |

:::warning
Duplication is a local problem; an abstraction is a shared one. You can delete a
duplicate whenever you like. You cannot delete an abstraction until you have
inlined it at every call site — and by then its callers have bent their own code
to fit it.
:::

## KISS: a layer is paid for on every read

```python
from typing import Callable


class AbstractHandlerFactoryRegistry:
    def __init__(self) -> None:
        self._factories: dict[str, Callable[[], Callable[[str], str]]] = {}

    def register(self, key: str, factory: Callable[[], Callable[[str], str]]) -> None:
        self._factories[key] = factory

    def handle(self, key: str, payload: str) -> str:
        return self._factories[key]()(payload)


registry = AbstractHandlerFactoryRegistry()
registry.register("greet", lambda: lambda name: f"hello {name}")
print(registry.handle("greet", "ada"))


def greet(name: str) -> str:
    return f"hello {name}"


print(greet("ada"))
```

```output
hello ada
hello ada
```

Same output, and with one handler and one caller the first version has bought
nothing. The word "simple" is slippery, so use a sharper measure: **how many
files must a reader open to answer "what happens when this is called?"** The
registry answers in three hops; the function answers in none. That number is paid
by every person who reads the code afterwards, which over a year is a much larger
number than the one person who wrote it.

The registry is not wrong in general — it is exactly the pattern the open/closed
page recommends. It is wrong *here*, with one implementation, and the difference
between those two situations is the whole skill.

## YAGNI: the three bills

A feature you do not need yet is invoiced three times, and only the first is
usually counted.

**Building it.** The visible cost, and the smallest one.

**Reading it, for ever.** Every future reader must understand why the plugin
system exists, look for the other plugins, and find there is one. Every change
nearby must keep it working.

**Removing it.** The expensive bill. By the time you admit it was not needed, it
has callers, tests, and documentation, and deleting it is a riskier change than
writing it was.

The useful form of the principle is not "never prepare". It is **prepare the seam,
not the mechanism.** Knowing that a second payment provider would slot in behind
a `PaymentGateway` interface costs nothing today and makes the change cheap when
it arrives. Building the registry, the configuration format and the plugin loader
for one provider costs all three bills, starting now.

## The same split in Java, where flags cost more

Java has no keyword arguments, so a flag parameter is strictly worse there than
in Python: the call site becomes a row of bare booleans that cannot be read at
all without opening the signature.

```java
import java.util.List;

public class TotalFlags {

    record Line(int quantity, int priceCents) {}

    static int lineSubtotal(List<Line> lines) {
        return lines.stream().mapToInt(l -> l.quantity() * l.priceCents()).sum();
    }

    /** The merged version. Read the call sites below and say what they do. */
    static int totalCents(List<Line> lines, boolean applyTax,
                          boolean freeShipping, boolean staffDiscount) {
        int total = lineSubtotal(lines);
        if (applyTax) total = total * 120 / 100;
        if (!freeShipping) total += 500;
        if (staffDiscount) total = total * 90 / 100;
        return total;
    }

    static final int TAX_PERCENT = 20;
    static final int SHIPPING_CENTS = 500;

    static int invoiceTotal(List<Line> lines) {
        return lineSubtotal(lines) * (100 + TAX_PERCENT) / 100;
    }

    static int cartTotal(List<Line> lines, boolean staff) {
        int total = lineSubtotal(lines) + SHIPPING_CENTS;
        return staff ? total * 90 / 100 : total;
    }

    public static void main(String[] args) {
        List<Line> lines = List.of(new Line(2, 450), new Line(1, 1200));

        System.out.println("flags, invoice: " + totalCents(lines, true, true, false));
        System.out.println("flags, cart: " + totalCents(lines, false, false, false));
        System.out.println("flags, staff cart: " + totalCents(lines, false, false, true));

        System.out.println("named, invoice: " + invoiceTotal(lines));
        System.out.println("named, cart: " + cartTotal(lines, false));
        System.out.println("named, staff cart: " + cartTotal(lines, true));
    }
}
```

```output
flags, invoice: 2520
flags, cart: 2600
flags, staff cart: 2340
named, invoice: 2520
named, cart: 2600
named, staff cart: 2340
```

Same six answers, and `totalCents(lines, false, false, true)` is unreadable
while `cartTotal(lines, true)` is nearly readable. Python at least lets you
write `apply_tax=True` at the call site, which hides the problem for a while;
Java shows it immediately. That is a small mercy, because the underlying
problem — one function serving two policies — is identical and it is the thing
that has to be fixed.

Note that `lineSubtotal` is shared by both versions. That extraction was never
in question: it is one fact with one home. Only the policy around it was.

## When each one is wrong

| Principle | Taken too far, it produces |
| --- | --- |
| DRY | One function with six flags; two unrelated features that cannot be changed independently |
| KISS | A copy-pasted branch per case, because a real abstraction felt clever |
| YAGNI | A design with no seams at all, where the second case means rewriting the first |

They pull against each other on purpose, and that is not a flaw in the advice.
DRY pushes towards abstraction, YAGNI pushes away from it, KISS asks what the
reader pays. A design that satisfies all three is usually one where the shared
*facts* are extracted and the shared *shapes* are not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Extracting at the second occurrence | Two samples cannot tell the essential from the incidental, so you guess — and guess wrong | Wait for the third; it shows the actual intersection instead of a guess at it |
| Adding a flag instead of admitting the split | Eight paths, three of them nonsense, and the next rule makes sixteen | Split the function back apart — every flag you add makes that harder |
| Treating constants as duplication | A shared `ZERO` constant, because `MAX_RETRIES = 0` and an empty-list check looked alike | Merge facts, not characters |
| Using KISS to argue against any structure | One 400-line function with nine responsibilities: simple to write, impossible to read | "Simple" is what the reader pays, not what the writer types |
| Applying YAGNI to the seam rather than the mechanism | One payment provider hard-coded *inside* the order rules | Hard-code the provider, not its place in the design |

## Practice

You find the same six-line retry loop in the payment client and in the email
client. Extract it or leave it?

### Answer

Look at what would change each copy. If payments need to retry three times with
growing delays because the provider rate-limits, and email needs to retry once
because a second message is worse than none, then the loops are not one fact and
merging them produces `retry(attempts, backoff, retry_on, give_up_after)` — a
configuration language for a six-line loop. If both copies exist only to survive
a dropped connection and would always be tuned together, that is one fact, and it
belongs in one place. Same code, opposite answers, and the deciding question is
never how similar the text is.

:::keypoints
- DRY is about knowledge. Two blocks that look alike but change for different reasons are not duplication.
- The test: could one change ever need to edit only one copy? Then they are two facts.
- A wrong abstraction costs more than the duplication it removed, because removing it is no longer a local edit.
- A boolean that selects between behaviours means one function is serving two policies.
- KISS is measured in files a reader must open, not in classes avoided.
- YAGNI means preparing the seam and not the mechanism: building, reading and removing are three separate bills.
:::
