---
title: Dependency injection: three ways to pass a collaborator
description: Constructor, setter and method injection, when each is right, and a side-by-side showing why a service locator looks like injection and is not.
kind: lesson
track: lld
block: Patterns
order: 26
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Dependency injection means a class receives its collaborators instead of finding them. Constructor injection is the default because the constructor then lists everything the class needs; setter injection suits genuinely optional parts, and method injection suits something that differs per call.
faq:
  - question: Do I need a framework for this?
    answer: No. Passing an argument is the entire technique. A container only automates the wiring once there are many objects, and a design is injected or not injected regardless of whether one is present.
  - question: Why is a service locator worse?
    answer: Because the dependency disappears from the signature. You cannot tell what a class needs by reading it, the compiler cannot check that the thing is registered, and the failure arrives at run time as a missing key rather than at the call site.
  - question: What is a composition root?
    answer: The one place allowed to know every concrete class and wire them together, usually the program entry point. Concentrating that knowledge is the point: every other module stays ignorant, and there is one file to read to see what is plugged in.
  - question: When is setter injection right?
    answer: When the collaborator is genuinely optional and has a working default, such as a logger or a metrics recorder. If the object cannot function without it, it belongs in the constructor where it cannot be forgotten.
---

Dependency injection means a class **receives** its collaborators instead of
finding them.

On this page you will learn:

- why the constructor becomes a specification you cannot avoid reading
- the three styles, and when each one is right
- why a service locator looks like injection and is not
- why a long constructor is the messenger rather than the problem

:::syntax
```python
class InjectedReport:
    def __init__(self, clock: Clock) -> None:   # received
        self._clock = clock

class LocatedReport:
    def __init__(self) -> None:                 # found — this is NOT injection
        self._clock = Registry.get("clock")
```

The first tells you what it needs without being opened. The second tells you
nothing, and the dependency has become undiscoverable.
:::

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| A class that constructs or looks up its own collaborators, so nothing can be substituted and nobody can see what it depends on | Always, for anything volatile or unpredictable — the network, the clock, storage | The collaborator is a stable, pure value such as `math` or `json`, where indirection buys nothing |

:::warning
A service locator is not injection with extra steps — it is the opposite. The
dependency disappears from the signature, the compiler cannot check that the
thing is registered, and the failure arrives at run time as a missing key rather
than at the call site.
:::

## Injected, and located

```python
from dataclasses import dataclass
from datetime import date
from typing import Protocol


class Clock(Protocol):
    def today(self) -> date: ...


class SystemClock:
    def today(self) -> date:
        return date.today()


@dataclass(frozen=True)
class FixedClock:
    value: date

    def today(self) -> date:
        return self.value


class Registry:
    """A service locator. The dependency is real, and invisible."""

    _things: dict[str, object] = {}

    @classmethod
    def set(cls, name: str, value: object) -> None:
        cls._things[name] = value

    @classmethod
    def get(cls, name: str) -> object:
        return cls._things[name]


class LocatedReport:
    """Read the constructor. What does this class need? You cannot tell."""

    def title(self) -> str:
        clock: Clock = Registry.get("clock")  # type: ignore[assignment]
        return f"report for {clock.today().isoformat()}"


class InjectedReport:
    """The constructor is the list of everything it needs."""

    def __init__(self, clock: Clock) -> None:
        self._clock = clock

    def title(self) -> str:
        return f"report for {self._clock.today().isoformat()}"


# Injected: testable in one line, with no setup anywhere.
print(InjectedReport(FixedClock(date(2026, 3, 1))).title())

# Located: fails at run time, far from the mistake, with an unhelpful error.
try:
    LocatedReport().title()
except KeyError as error:
    print("located failed with:", type(error).__name__, error)

Registry.set("clock", FixedClock(date(2026, 3, 1)))
print(LocatedReport().title())
```

```output
report for 2026-03-01
located failed with: KeyError 'clock'
report for 2026-03-01
```

Both produce the same report. The difference is everything around them: one is
usable from a test with no preparation, and the other requires global state to be
arranged first and fails with `KeyError: 'clock'` when it is not.

## Why it works — the constructor becomes the specification

The deepest argument for injection has nothing to do with testing, though that is
the benefit people notice first. It is this: **a constructor that lists its
collaborators is a specification you cannot avoid reading.**

`InjectedReport(clock)` tells you, without opening the class, that it depends on
time and on nothing else. That single fact answers a surprising number of
questions. Can it be run in a batch job? Yes. Does it touch the network? No. Will
it behave differently tomorrow? Only through the clock you gave it.

`LocatedReport()` tells you nothing, and finding out means reading every line of
every method it calls, transitively. The dependency has not gone away — it has
become undiscoverable. That is also why "we will just register everything at
start-up" does not fix it: the problem is not that the lookup fails, it is that
nobody can see the lookup exists.

Three further consequences follow, in rough order of how much they matter:

**Substitution becomes possible at all.** `FixedClock` is not a mock library
trick, it is four lines of ordinary class. Anything with a `today` method works.

**Construction order is forced to be correct.** An object that receives everything
it needs cannot exist in a half-wired state, which is the same argument the
builder page makes about half-built objects.

**Cycles become visible.** If A needs B and B needs A, constructor injection
cannot be satisfied and you find out immediately. A locator lets the cycle exist
and fail later, at a random depth.

## The three styles, and when each is right

```text
  CONSTRUCTOR         def __init__(self, clock: Clock)
     required, immutable, cannot be forgotten          <-- the default

  SETTER              report.logger = ListLogger()
     optional, has a working default, may change later

  METHOD              def title(self, clock: Clock)
     differs per call, or the caller already holds it
```

| Style | Use it when | Cost |
| --- | --- | --- |
| Constructor | The object cannot work without it | A long parameter list signals too many dependencies — which is useful information |
| Setter | It is genuinely optional (logger, metrics) | The object has a period before it is set; needs a null object as the default |
| Method | It varies per call, or is request-scoped | Every caller must have it, so it spreads |

The long-parameter-list "cost" is worth re-reading as a benefit. A constructor
with nine collaborators is telling you the class has too many responsibilities,
and that message is delivered every time somebody constructs it. A locator
silences that signal completely, which is the real reason classes using one tend
to grow without limit.

:::tip
Setter injection needs a **null object** as the starting value, not `None`. Then
the object is usable from the moment it is constructed and no method needs an
`if logger is not None`. A setter-injected field left unset is the half-built
object problem — which the next page is about.
:::

## The composition root

```text
  main()                       <-- the ONE place that names concrete classes
    clock   = SystemClock()
    orders  = SqlOrders(dsn)
    report  = InjectedReport(clock)
    app     = Web(report, orders)

  everything else receives what it needs and names nothing
```

A framework replaces those four lines with annotations and a scan. That is a
labour-saving device, not the principle — and it is worth knowing which is which,
because an interviewer asking "how would you do dependency injection without
Spring" is checking exactly this.

## The same design in Java

```java
import java.time.LocalDate;

public class Injection {

    interface Clock {
        LocalDate today();
    }

    record FixedClock(LocalDate value) implements Clock {
        public LocalDate today() { return value; }
    }

    static final class SystemClock implements Clock {
        public LocalDate today() { return LocalDate.now(); }
    }

    /** Constructor injection: the signature is the specification. */
    static final class InjectedReport {
        private final Clock clock;

        InjectedReport(Clock clock) { this.clock = clock; }

        String title() { return "report for " + clock.today(); }
    }

    /** Setter injection, with a null object so it is never unset. */
    interface Auditor {
        void record(String line);
    }

    static final class NullAuditor implements Auditor {
        public void record(String line) { }
    }

    static final class AuditedReport {
        private final Clock clock;
        private Auditor auditor = new NullAuditor();   // optional, already safe

        AuditedReport(Clock clock) { this.clock = clock; }

        void setAuditor(Auditor auditor) { this.auditor = auditor; }

        String title() {
            auditor.record("title requested");
            return "report for " + clock.today();
        }
    }

    public static void main(String[] args) {
        Clock clock = new FixedClock(LocalDate.of(2026, 3, 1));

        System.out.println(new InjectedReport(clock).title());

        AuditedReport audited = new AuditedReport(clock);
        System.out.println(audited.title() + "  (no auditor set, nothing breaks)");

        StringBuilder log = new StringBuilder();
        audited.setAuditor(log::append);
        audited.title();
        System.out.println("audited: " + log);
    }
}
```

```output
report for 2026-03-01
report for 2026-03-01  (no auditor set, nothing breaks)
audited: title requested
```

`AuditedReport` shows setter injection done correctly: the field starts as a null
object, so the object is usable from the moment it is constructed and no method
needs `if (auditor != null)`. A setter-injected field left as `null` is the
half-built object problem, and the null object is what prevents it — which is the
next page.

`log::append` as an `Auditor` works because the interface has one method. Worth
knowing for interviews: in Java any single-method interface can be satisfied by a
lambda or a method reference, so a test double is often a one-liner rather than a
mocking framework call.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Injecting a container | A service locator with an injected locator — the dependency list is hidden again | Inject the collaborators, not the thing that holds them |
| Constructing collaborators inside the constructor | `self._clock = SystemClock()` looks like a default and is a hard dependency: the class can never be given another one | Take it as a parameter, with a default supplied at the composition root |
| Using a framework and still calling `new` for the interesting parts | Half the graph wired, half hard-coded, and no single place to read | One composition root, wiring everything |
| Injecting values that are not dependencies | The constructor grows by five integers for retry counts and timeouts | Group configuration into a settings object |
| Treating a long constructor as the problem | A locator is added to hide the list, and the class grows without limit | The constructor is the messenger: nine collaborators means too many responsibilities, so split the class |

## Practice

A class needs the current user's identity, which is different for every request.
Constructor, setter or method injection?

### Answer

Method injection, or a constructor-injected *provider* rather than the value
itself. The identity is request-scoped and the object is usually longer-lived, so
putting it in the constructor means constructing one of these per request —
workable, and the reason many frameworks have request-scoped beans — while a
setter means there is a window where the object has the wrong user, which is a
security bug rather than a design preference. Passing it as a method parameter is
the honest version: it says the operation is performed *on behalf of* somebody,
which is true. If threading it through many calls becomes painful, inject a
`CurrentUser` provider with a `get()` method and let the framework scope it —
but note that this is a locator in miniature, so keep it to one narrow interface
rather than letting it become a general lookup.

:::keypoints
- A constructor that lists its collaborators is a specification you cannot avoid reading.
- Constructor injection is the default: required, immutable, and impossible to forget.
- Setter injection is for genuinely optional parts with a working default — and that default should be a null object.
- Method injection is for something that differs per call, such as the current user.
- Constructor injection makes dependency cycles fail immediately; a locator lets them fail later, at a random depth.
- A framework only automates the wiring. Passing an argument is the entire technique.
:::
