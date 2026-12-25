---
title: Proxy: standing in for the real object
description: Four kinds of proxy, the one line that separates it from a decorator, and a demonstration that a refused call never builds the expensive object at all.
kind: lesson
track: lld
block: Patterns
order: 24
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A proxy implements the same interface as the real object and controls access to it — deciding whether, when and how often the call reaches the thing behind. A decorator adds to the result; a proxy decides whether the call happens at all, which is why a refused call can avoid building the object entirely.
faq:
  - question: What is the difference between a proxy and a decorator?
    answer: Intent, with the same structure. A decorator adds behaviour around a call that will definitely happen. A proxy decides whether and when the call happens — it may defer it, refuse it, or answer from a cache without touching the real object.
  - question: What are the four kinds?
    answer: Virtual, which creates the real object lazily; protection, which checks permission; remote, which hides that the object is on another machine; and caching or smart, which remembers results or counts references.
  - question: Is a remote proxy a good idea?
    answer: It is honest about the interface and dishonest about the cost. A method call that crosses a network can fail and can take a second, and a proxy that hides that leads callers to use it in a loop. Prefer an interface that admits it is remote.
  - question: Can I write one without boilerplate?
    answer: Yes. Python can intercept unknown attributes with __getattr__, and Java has java.lang.reflect.Proxy for interfaces. Both are how frameworks add transactions and caching without writing a proxy class per service.
---

A proxy implements the same interface as the real object and controls access to
it — deciding whether, when and how often the call reaches the thing behind.

On this page you will learn:

- the one sentence that separates a proxy from a decorator
- the four kinds, and what each one controls
- why a refused call can avoid building the expensive object entirely
- the stacking order that turns a protection proxy into a denial of service

:::syntax
```python
class LazyReport:
    def render(self) -> str:
        if self._real is None:          # decides WHEN the real object exists
            self._real = RealReport(self._name)
        return self._real.render()
```

Same interface as the real object, and a decision in front of the call. A
decorator forwards; a proxy may not.
:::

> A decorator adds to a call that will happen. A proxy decides whether the call
> happens.

| Participant | Here | Its job |
| --- | --- | --- |
| Subject interface | `Report` | What the caller depends on, and what every proxy publishes |
| Real subject | `RealReport` | Does the work, and is expensive to build |
| Proxies | `LazyReport`, `RoleChecked` | Decide when, and whether, the real subject is reached |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| A caller that should not know whether the object exists yet, is permitted, is cached, or is on another machine | Access itself is the varying concern: lifetime, permission, locality or frequency | The behaviour must always reach through — that is a decorator |

## Lazy, and guarded

```python
from typing import Protocol


class Report(Protocol):
    def render(self) -> str: ...


class RealReport:
    """Expensive to construct. The class counts how often that happens."""

    built = 0

    def __init__(self, name: str) -> None:
        RealReport.built += 1
        self._name = name

    def render(self) -> str:
        return f"report:{self._name}"


class LazyReport:
    """Virtual proxy: constructs the real object on first use."""

    def __init__(self, name: str) -> None:
        self._name = name
        self._real: RealReport | None = None

    def render(self) -> str:
        if self._real is None:
            self._real = RealReport(self._name)
        return self._real.render()


class RoleChecked:
    """Protection proxy: same interface, decides whether the call happens."""

    def __init__(self, inner: Report, role: str) -> None:
        self._inner = inner
        self._role = role

    def render(self) -> str:
        if self._role != "analyst":
            raise PermissionError(f"role {self._role} may not read reports")
        return self._inner.render()


pending = [LazyReport(f"q{index}") for index in range(3)]
print("built after constructing 3 proxies:", RealReport.built)

print(pending[0].render())
print("built after rendering one:", RealReport.built)
print(pending[0].render())
print("built after rendering it twice:", RealReport.built)

guarded = RoleChecked(LazyReport("payroll"), role="intern")
try:
    guarded.render()
except PermissionError as error:
    print("refused:", error)
print("built after a refused render:", RealReport.built)
```

```output
built after constructing 3 proxies: 0
report:q0
built after rendering one: 1
report:q0
built after rendering it twice: 1
refused: role intern may not read reports
built after a refused render: 1
```

The last two lines are the ones that matter. The refused call did not merely
return an error — **the expensive object was never constructed**, because the
protection proxy sits in front of the virtual proxy and the call never reached
it. A decorator could not do that, because a decorator forwards.

## Why it works — the proxy owns the decision to call

Proxy and decorator have the same drawing: one object, the same interface,
holding another. The difference is a single sentence, and it is the answer to
the interview question:

> A decorator adds to a call that will happen. A proxy decides whether the call
> happens.

From that one difference, four well-known uses follow:

| Kind | What it controls | Typical reason |
| --- | --- | --- |
| Virtual | *When* the real object is built | Construction is expensive and often unnecessary |
| Protection | *Whether* the call is allowed | Permission depends on the caller, not the object |
| Remote | *Where* the call runs | The real object is in another process or machine |
| Caching / smart | *How often* the call reaches through | Results are reusable, or references must be counted |

The virtual proxy deserves a second look, because its value is not the lazy
construction itself but **what laziness composes with**. Three reports were
listed, one was read. Had the list been built eagerly, the cost would be three
constructions regardless of use — and in a real system those are three database
queries, so the page is three times slower than it needs to be, for reasons no
profiler will attribute to the list. Every object-relational mapper's lazy
relationship is this proxy, and every "N+1 query" problem is this proxy used
without thinking about the loop around it.

```text
   caller --> Report (interface)
                 |
       +---------+-----------+
       |                     |
  +------------+      +-------------+        +-------------+
  | RoleChecked|----->| LazyReport  |- - - ->| RealReport  |
  +------------+      +-------------+ builds +-------------+
   decides IF          decides WHEN           does the work
   the call happens    it is built
```

Stacked this way the order is deliberate: permission outside, laziness inside.
Reverse them and an unauthorised request still pays for construction before being
told no, which is a denial-of-service waiting to be found.

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.List;

public class ReportProxies {

    interface Report {
        String render();
    }

    static final class RealReport implements Report {
        static int built = 0;
        private final String name;

        RealReport(String name) {
            built++;
            this.name = name;
        }

        public String render() { return "report:" + name; }
    }

    /** Virtual proxy. */
    static final class LazyReport implements Report {
        private final String name;
        private RealReport real;

        LazyReport(String name) { this.name = name; }

        public String render() {
            if (real == null) { real = new RealReport(name); }
            return real.render();
        }
    }

    /** Protection proxy. */
    record RoleChecked(Report inner, String role) implements Report {
        public String render() {
            if (!"analyst".equals(role)) {
                throw new SecurityException("role " + role + " may not read reports");
            }
            return inner.render();
        }
    }

    public static void main(String[] args) {
        List<Report> pending = new ArrayList<>();
        for (int index = 0; index < 3; index++) { pending.add(new LazyReport("q" + index)); }
        System.out.println("built after constructing 3 proxies: " + RealReport.built);

        System.out.println(pending.get(0).render());
        System.out.println("built after rendering one: " + RealReport.built);
        System.out.println(pending.get(0).render());
        System.out.println("built after rendering it twice: " + RealReport.built);

        Report guarded = new RoleChecked(new LazyReport("payroll"), "intern");
        try {
            guarded.render();
        } catch (SecurityException e) {
            System.out.println("refused: " + e.getMessage());
        }
        System.out.println("built after a refused render: " + RealReport.built);
    }
}
```

```output
built after constructing 3 proxies: 0
report:q0
built after rendering one: 1
report:q0
built after rendering it twice: 1
refused: role intern may not read reports
built after a refused render: 1
```

Note `"analyst".equals(role)` with the literal first. If `role` is `null`, the
other spelling throws a `NullPointerException` and the request fails with a 500
rather than a 403 — a real difference, because one of those pages an engineer at
night and the other does not.

Java's framework-level answer is `java.lang.reflect.Proxy`, which the sequence
diagram page already used as a tracer. Spring's `@Transactional` and `@Cacheable`
are proxies generated at run time: your service is wrapped by an object
implementing the same interface, which decides whether to begin a transaction or
answer from a cache before calling you. That is also why calling an annotated
method from *inside* the same class does nothing — the call never leaves the
object, so it never passes through the proxy. It is one of the most common
surprises in Java codebases and it is this pattern, visible.

Stacking order is not cosmetic:

| Stack | What an unauthorised request costs | Verdict |
| --- | --- | --- |
| `RoleChecked(LazyReport(...))` | Nothing — the refusal happens before anything is built | Right |
| `LazyReport(RoleChecked(...))` | A full construction, then a refusal | A denial of service waiting to be found |
| Cache outside the permission check | One user's authorised result served to the next user | Always wrong |

:::warning
`if self._real is None` is the singleton race in a new costume. Under
concurrency, a virtual proxy needs the same double-checked locking that page
described.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Hiding a network call behind a plain method | `for item in items: proxy.get(item)` — a thousand round trips written as a loop | Make remoteness visible: a batch method, or an explicitly asynchronous return |
| Lazy loading inside a loop | The N+1 problem: each item looks cheap and the aggregate is not | If the collection will be fully used, load it eagerly in one query |
| A protection proxy that checks the wrong thing | A proxy holding only a role string cannot answer "may *this user* read *this report*" | Pass the subject and the resource, or the check is decoration |
| Stacking the cache outside the permission check | One user's authorised result is served to the next user | Permission outermost, always |
| Ignoring thread safety in the virtual proxy | Two threads both find `real is None` and build two objects | The same double-checked locking as the singleton page |

## Practice

A caching proxy sits in front of a `UserRepository`. A colleague reports that
after an administrator changes a user's permissions, the old permissions are
still enforced for up to five minutes. What is the design error?

### Answer

The proxy is caching a thing whose freshness is a correctness requirement, not a
performance preference — and it was almost certainly added for a read path
without anyone checking what else reads the same object. There are two honest
repairs and they are different decisions. Either the write path invalidates the
cache entry, which makes the proxy a participant in writes and therefore no
longer transparent — so it must sit where writes can reach it. Or permissions
stop being read through this repository at all, because they have different
freshness requirements from the rest of the user record. The thing not to do is
shorten the time to live and call it fixed: that reduces the window without
changing the fact that the system enforces stale permissions, which is the part
a security reviewer will object to.

:::keypoints
- A decorator adds to a call that will happen; a proxy decides whether the call happens at all.
- Four kinds: virtual controls *when*, protection controls *whether*, remote controls *where*, caching controls *how often*.
- Because a proxy may refuse, a rejected call can avoid constructing the expensive object entirely — which a decorator cannot do.
- Permission goes outermost. Laziness or caching outside it means paying for, or leaking, work the caller was not entitled to.
- Every lazy ORM relationship is a virtual proxy, and every N+1 query is one used without thinking about the loop around it.
- The virtual proxy's null check is the singleton race again, and needs the same treatment under concurrency.
:::
