---
title: Null object: a do-nothing that removes the checks
description: An implementation that does nothing, so no caller needs a null check. Where it genuinely helps, and the one use of it that hides real bugs.
kind: lesson
track: lld
block: Patterns
order: 27
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A null object implements an interface and does nothing useful, so callers can treat absent and present the same way and no method needs a null check. It is right for optional collaborators like a logger, and wrong for a missing record, where it hides a real error behind plausible-looking data.
faq:
  - question: When should I not use a null object?
    answer: When absence is an error. A missing user returned as a NullUser with an empty name turns a bad identifier into data that flows through the system and surfaces much later as an empty field on a page, with nothing pointing at the cause.
  - question: How is this different from returning None?
    answer: None forces every caller to check, and the one caller who forgets gets an AttributeError at run time. A null object cannot be forgotten, because it responds to the same calls. The trade is that a forgotten check becomes silence instead of a crash.
  - question: Is an empty list a null object?
    answer: Yes, and it is the one everybody already uses. Returning an empty list rather than None means callers can loop without checking, which is exactly the pattern applied to collections.
  - question: Should a null object be a singleton?
    answer: It can be, since it has no state. A module-level instance in Python or an enum constant in Java avoids allocating thousands of identical do-nothing objects in a hot path.
---

A null object implements an interface and does nothing useful, so callers can
treat absent and present the same way and no method needs a null check.

On this page you will learn:

- how absence gets handled once, at construction, instead of at every call site
- the one question that decides whether this pattern applies
- why a null object may do nothing but must never claim to have done something
- the standard-library null objects you already use

:::syntax
```python
class NullLogger:
    def log(self, message: str) -> None:
        pass                       # satisfies the interface, does nothing
```

The field then always holds a real object, so absence is handled at construction
and never again.
:::

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| A null check that must be written before every call to an optional collaborator, for ever — and the one that gets forgotten is the one that fails | Absence is normal and doing nothing is the correct behaviour | Absence is an error: a missing user, a missing order, an unreachable gateway |

The test, in one question: **if this object is used, has something gone wrong?**
Yes means do not use a null object.

| Right for | Wrong for |
| --- | --- |
| A logger that may be absent | A user that was not found |
| A discount that may not apply | An order that does not exist |
| A metrics recorder | A configuration file that is missing |
| An empty list instead of `None` | A payment gateway that is unreachable |

## A collaborator that is always present

```python
from typing import Protocol


class Logger(Protocol):
    def log(self, message: str) -> None: ...


class ListLogger:
    def __init__(self) -> None:
        self.lines: list[str] = []

    def log(self, message: str) -> None:
        self.lines.append(message)


class NullLogger:
    """Satisfies the interface. Does nothing. Is never None."""

    def log(self, message: str) -> None:
        pass


NULL_LOGGER = NullLogger()        # stateless, so one instance is enough


class Importer:
    def __init__(self, logger: Logger | None = None) -> None:
        self._logger = logger or NULL_LOGGER

    def run(self, rows: list[str]) -> int:
        self._logger.log(f"starting with {len(rows)} rows")
        kept = [row for row in rows if row]
        self._logger.log(f"kept {len(kept)}")
        return len(kept)


print("no logger:", Importer().run(["a", "", "b"]))

recorder = ListLogger()
print("with logger:", Importer(recorder).run(["a", "", "b"]))
print("recorded:", recorder.lines)
```

```output
no logger: 2
with logger: 2
recorded: ['starting with 3 rows', 'kept 2']
```

`run` contains no check. There is exactly one place in the whole design that
knows a logger might be absent, and it is the single `or NULL_LOGGER` in the
constructor.

## Why it works — the check moves from many places to one

Count the null checks the pattern removes. Without it, `run` needs one before
each `log` call, and so does every other method, and so does every future method
anybody adds. The check is not hard to write; the problem is that it must be
written **every time, for ever**, and the one that gets forgotten is the one that
fails.

So the mechanism is: **absence is handled once, at construction, and never
again.** That is the same move as the abstract factory page — not detecting a bad
state, but removing the place it could exist.

It also buys something less obvious. A null object is a **seam**. Because the
field always holds a real object, the behaviour can be swapped for a recording
one, a filtering one, or a decorated stack, without any method changing. With a
nullable field, half the code paths assume absence is possible and that assumption
is spread everywhere.

The honest cost, stated plainly: **a forgotten check becomes silence rather than a
crash.** With `None`, forgetting to supply a logger fails loudly the first time
you run it. With a null object it quietly logs nothing, possibly for months.
Which is worse depends entirely on whether absence is normal — and that is the
whole decision.

:::warning
The honest cost, stated plainly: **a forgotten check becomes silence rather than
a crash.** With `None`, forgetting to supply a logger fails loudly the first time
you run it. With a null object it quietly logs nothing, possibly for months.
Which is worse depends entirely on whether absence is normal — and that is the
whole decision.
:::

## Where it is the wrong answer

```text
  GOOD                                   BAD
  logger that may be absent              user that was not found
  discount that may not apply            order that does not exist
  metrics recorder                       configuration file that is missing
  empty list instead of None             payment gateway that is unreachable
```

The left column is **optional by design**: nothing is wrong when the thing is
missing, and doing nothing is the correct behaviour. The right column is
**absence as an error**: something has gone wrong, and a do-nothing object
converts a detectable fault into plausible data.

A `NullUser` with an empty name is the canonical disaster. A typo in an
identifier returns one, the empty name is rendered on a page, saved into a
report, and emailed to somebody — and the stack trace you need was never
produced. For those cases return `None` or an `Optional`, or raise, and make the
caller decide.

The test, in one question: **if this object is used, has something gone wrong?**
Yes means do not use a null object.

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.List;

public class NullObjects {

    interface Logger {
        void log(String message);

        /** The null object, right next to the interface it satisfies. */
        Logger NONE = message -> { };
    }

    static final class ListLogger implements Logger {
        final List<String> lines = new ArrayList<>();
        public void log(String message) { lines.add(message); }
    }

    interface Discount {
        int applyTo(int cents);

        Discount NONE = cents -> cents;
    }

    record PercentOff(int percent) implements Discount {
        public int applyTo(int cents) { return cents * (100 - percent) / 100; }
    }

    static final class Importer {
        private final Logger logger;

        Importer() { this(Logger.NONE); }
        Importer(Logger logger) { this.logger = logger; }

        int run(List<String> rows) {
            logger.log("starting with " + rows.size() + " rows");
            int kept = (int) rows.stream().filter(row -> !row.isEmpty()).count();
            logger.log("kept " + kept);
            return kept;
        }
    }

    static int price(int cents, Discount discount) {
        return discount.applyTo(cents);     // no null check, ever
    }

    public static void main(String[] args) {
        List<String> rows = List.of("a", "", "b");

        System.out.println("no logger: " + new Importer().run(rows));

        ListLogger recorder = new ListLogger();
        System.out.println("with logger: " + new Importer(recorder).run(rows));
        System.out.println("recorded: " + recorder.lines);

        System.out.println("full price: " + price(2000, Discount.NONE));
        System.out.println("discounted: " + price(2000, new PercentOff(25)));
    }
}
```

```output
no logger: 2
with logger: 2
recorded: [starting with 3 rows, kept 2]
full price: 2000
discounted: 1500
```

`Discount.NONE = cents -> cents` is the version of this pattern worth
remembering. The identity function is the null object for any transformation, and
it means the pricing code never asks whether a discount exists. Compare the
alternative — `if (discount != null) total = discount.applyTo(total);` — repeated
at every point where a price is computed.

Declaring `NONE` as a constant **inside the interface** puts the null object
where anyone reading the interface will find it. Java interfaces allow constants,
and this is one of the few genuinely good uses for them.

The standard library does the same thing in several places:
`Collections.emptyList()`, `OutputStream.nullOutputStream()`, and
`Comparator.naturalOrder()` are all null objects for their respective
interfaces.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using it for a missing record | A typo in an identifier becomes an empty name rendered on a page, saved to a report and emailed — with no stack trace anywhere | Absence that means "something is wrong" must stay visible: return `None`, or raise |
| A null object that lies | `NullAccount.balance()` returning `0` reads as a real balance of zero | If callers cannot tell the two apart, the pattern is hiding a fact rather than simplifying a check |
| Forgetting it in one constructor | Two constructors, one defaulting to the null object and one leaving the field unset | Route every construction path through the default |
| Allocating one per use | Thousands of identical do-nothing objects in a hot path | It is stateless, so share one: a module-level object, or an interface constant |
| Needing to know whether it is the null one | `if isinstance(logger, NullLogger)` means the caller cares about the difference after all | Make that difference explicit in the interface instead |

## Practice

A `PaymentGateway` is unavailable during local development. A colleague proposes
a `NullPaymentGateway` whose `charge` returns a successful fake transaction so
the checkout flow can be exercised. Good idea?

### Answer

It is a good idea with a dangerous name. As a *fake* used deliberately in
development it is exactly right, and every test suite needs one. As a *null
object* it is wrong, because it answers the question "did the payment succeed?"
with yes when no payment occurred — and the one thing that must never happen is
that configuration drift puts it in production, where orders would ship for free
with no error anywhere. So: build it, name it `FakePaymentGateway`, make it
obvious in logs, and wire it only in the development composition root. The useful
general rule is that a null object may do nothing, but it must never **claim to
have done something** — the moment its return value is indistinguishable from
real success, it has stopped being a null object and become a lie.

:::keypoints
- Absence is handled once, at construction, and never again — the same move as making a bad state unrepresentable.
- The deciding question: if this object is used, has something gone wrong? Yes means do not use one.
- The cost is that a forgotten check becomes silence instead of a crash, so only use it where absence is normal.
- A null object is also a seam: because the field always holds something, the behaviour can be swapped or decorated without touching any method.
- The identity function is the null object for any transformation — `Discount.NONE = cents -> cents`.
- A null object may do nothing, but it must never claim to have done something.
:::
