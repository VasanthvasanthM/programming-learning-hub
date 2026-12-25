---
title: Decorator: adding behaviour by wrapping
description: Same interface in, same interface out, so wrappers stack. Why the order of the stack changes what the code means, proved with a cache and a log.
kind: lesson
track: lld
block: Patterns
order: 17
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A decorator implements the same interface as the thing it wraps and adds behaviour around it, so any number of decorators can be stacked in any order. The order is a real design decision — a log outside a cache records what callers asked for, and inside it records what was actually fetched.
faq:
  - question: How is a decorator different from a subclass?
    answer: A decorator is chosen when the object is built and can be applied to any implementation; a subclass is fixed when the class is written and applies to one parent. Two decorators compose, two subclasses do not.
  - question: Is this the same as a Python @decorator?
    answer: The same idea applied to functions rather than objects. Python's syntax wraps a function in another function; this pattern wraps an object in another object. Both preserve the thing's interface so callers cannot tell.
  - question: Does the order of decorators really matter?
    answer: Almost always. Caching inside retrying retries the cache lookup; retrying inside caching caches the result of a successful retry. Both are reasonable and they are not the same, so the stack order belongs in the composition root where it can be read.
  - question: What stops a decorator from being a bad idea?
    answer: Keeping the contract. A decorator that changes what the interface promises — returning stale data where the method said current — is a Liskov violation that callers cannot see. Add behaviour around the call, do not weaken what it guarantees.
---

A decorator implements the same interface as the thing it wraps and adds
behaviour around it — so any number of them stack, in any order.

On this page you will learn:

- why "same interface in, same interface out" is what makes wrappers compose
- how the stack order changes what the code means, proved with a cache and a log
- the one constraint that keeps a decorator honest
- how to tell decorator from adapter, facade and proxy on sight

:::syntax
```python
class Caching:
    def __init__(self, inner: Fetcher) -> None:    # takes a Fetcher
        self._inner = inner

    def get(self, key: str) -> str:                # and IS a Fetcher
        ...
```

That single requirement — consume the interface, publish the interface — is the
whole pattern.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Component interface | `Fetcher` | What every box in the stack is |
| Concrete component | `Origin` | The real work, at the bottom of the stack |
| Decorators | `Caching`, `Logging` | Hold a `Fetcher`, are a `Fetcher`, add behaviour around the call |
| Composition root | The call site | Chooses the stack **and its order** |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| Behaviour orthogonal to the thing it applies to — caching, logging, retrying, auditing — which as subclasses needs a class per combination | The added behaviour is independent of the implementation, and callers must not be able to tell | The extra behaviour needs new methods on the interface, or the thing wrapped is a concrete class with no interface |

## Two wrappers, two orders, two meanings

```python
from typing import Protocol


class Fetcher(Protocol):
    def get(self, key: str) -> str: ...


class Origin:
    """The wrapped object. It counts how often it is really reached."""

    def __init__(self) -> None:
        self.calls = 0

    def get(self, key: str) -> str:
        self.calls += 1
        return f"value-for-{key}"


class Caching:
    def __init__(self, inner: Fetcher) -> None:
        self._inner = inner
        self._cache: dict[str, str] = {}

    def get(self, key: str) -> str:
        if key not in self._cache:
            self._cache[key] = self._inner.get(key)
        return self._cache[key]


class Logging:
    def __init__(self, inner: Fetcher, log: list[str]) -> None:
        self._inner = inner
        self._log = log

    def get(self, key: str) -> str:
        self._log.append(key)
        return self._inner.get(key)


# Logging OUTSIDE the cache: records what callers asked for.
origin_a = Origin()
log_a: list[str] = []
outside = Logging(Caching(origin_a), log_a)
print([outside.get(key) for key in ("a", "b", "a")])
print("origin calls:", origin_a.calls, "| logged:", log_a)

# Logging INSIDE the cache: records what was actually fetched.
origin_b = Origin()
log_b: list[str] = []
inside = Caching(Logging(origin_b, log_b))
print([inside.get(key) for key in ("a", "b", "a")])
print("origin calls:", origin_b.calls, "| logged:", log_b)
```

```output
['value-for-a', 'value-for-b', 'value-for-a']
origin calls: 2 | logged: ['a', 'b', 'a']
['value-for-a', 'value-for-b', 'value-for-a']
origin calls: 2 | logged: ['a', 'b']
```

Same classes, same calls, same answers, two different logs. Neither is wrong —
they answer different questions, and the stack order is how you choose which
question gets answered. "Our request log does not match our upstream bill" is
this, in production.

## Why it works — the interface is the contract that lets things stack

A decorator must implement the same interface it consumes. That single
requirement produces the pattern's whole value:

**Any decorator works with any implementation.** `Caching` has never heard of
`Origin`. Point it at a database reader, an HTTP client or a test double and it
behaves identically, because all it knows is `get`.

**Decorators compose without knowing about each other.** `Logging` wraps
`Caching` with no code anywhere saying those two can be combined. The number of
reachable behaviours is every ordering of every subset — from a number of classes
that grows by one each time.

**Callers cannot tell.** The type is still `Fetcher`. Nothing downstream changes
when a cache is added, which is what makes it safe to add one late.

And the constraint that keeps it honest: **a decorator may add behaviour around
the call but must not weaken what the interface promised.** `Caching` is already
on the edge of this. If `Fetcher.get` is documented as "returns the current
value", a cache makes that false, and every caller that reads after a write is
now wrong — the exact violation the Liskov page ends on. The fix is to say so in
the contract: `get` returns "the value as of some recent point", and then the
cache keeps the promise rather than breaking it.

```text
   caller --> Fetcher ---+
                         |  every box below IS a Fetcher
     +-------------------+-------------------+
     |                   |                   |
  +--------+      +-------------+      +-------------+
  | Origin |      |  Caching    |      |  Logging    |
  +--------+      +-------------+      +-------------+
                  | inner:Fetcher|     | inner:Fetcher|
                  +-------------+      +-------------+
                         |                   |
                         +---- wraps --------+----> any Fetcher,
                                                     including each other
```

:::warning
A decorator may add behaviour **around** a call but must not weaken what the
interface promised. If `get` is documented as "returns the current value", a
cache makes that false, and every caller that reads after a write is now wrong.
Fix the contract — "the value as of some recent point" — rather than the callers.
:::

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class DecoratorDemo {

    interface Fetcher {
        String get(String key);
    }

    static final class Origin implements Fetcher {
        int calls = 0;
        public String get(String key) {
            calls++;
            return "value-for-" + key;
        }
    }

    record Caching(Fetcher inner, Map<String, String> cache) implements Fetcher {
        Caching(Fetcher inner) { this(inner, new HashMap<>()); }
        public String get(String key) {
            return cache.computeIfAbsent(key, inner::get);
        }
    }

    record Logging(Fetcher inner, List<String> log) implements Fetcher {
        public String get(String key) {
            log.add(key);
            return inner.get(key);
        }
    }

    static List<String> fetchAll(Fetcher fetcher, String... keys) {
        List<String> out = new ArrayList<>();
        for (String key : keys) { out.add(fetcher.get(key)); }
        return out;
    }

    public static void main(String[] args) {
        Origin originA = new Origin();
        List<String> logA = new ArrayList<>();
        Fetcher outside = new Logging(new Caching(originA), logA);
        System.out.println(fetchAll(outside, "a", "b", "a"));
        System.out.println("origin calls: " + originA.calls + " | logged: " + logA);

        Origin originB = new Origin();
        List<String> logB = new ArrayList<>();
        Fetcher inside = new Caching(new Logging(originB, logB));
        System.out.println(fetchAll(inside, "a", "b", "a"));
        System.out.println("origin calls: " + originB.calls + " | logged: " + logB);
    }
}
```

```output
[value-for-a, value-for-b, value-for-a]
origin calls: 2 | logged: [a, b, a]
[value-for-a, value-for-b, value-for-a]
origin calls: 2 | logged: [a, b]
```

Java's own standard library is the best-known decorator stack there is:

```text
  new BufferedReader(new InputStreamReader(new FileInputStream(path), UTF_8))
       |                    |                      |
       adds buffering       adds decoding          reads bytes
```

Three objects, each a `Reader` or an `InputStream`, each wrapping the next. It is
also a good illustration of the cost: the stack is verbose, and getting the order
wrong — buffering outside decoding rather than inside — changes performance
without changing behaviour, so nothing tells you.

`computeIfAbsent` with a method reference is worth copying: it is the whole
caching decorator in one line, and it does the check and the store atomically for
a concurrent map.

## Decorator, or one of its three relatives?

All four wrap another object, and interviewers ask the difference.

| Pattern | Interface of the wrapper | Purpose |
| --- | --- | --- |
| Decorator | Same as the wrapped object | Add behaviour, stay substitutable |
| Adapter | Different from the wrapped object | Make a foreign interface fit |
| Facade | New and simpler | Hide a multi-step subsystem |
| Proxy | Same as the wrapped object | Control access to it |

Decorator and proxy are the pair that confuse people, because both keep the
interface. The difference is intent: a decorator adds something to the result, a
proxy decides whether and when the call happens at all.

The two stacks from the first example, and what each one is actually for:

| Stack | What the log records | What that answers |
| --- | --- | --- |
| `Logging(Caching(origin))` | Every key a caller asked for | What our callers did |
| `Caching(Logging(origin))` | Only the keys actually fetched | What our upstream bill should say |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Changing the interface | A `Caching` that adds `invalidate()` and expects callers to use it is no longer substitutable — it is an adapter with extra steps | Keep extra operations off the shared interface, or put them on a separate one |
| Exposing the wrapped object | A public `inner` lets callers bypass the decorator, so the cache is sometimes used and sometimes not | Forward what you support, and hand out nothing |
| Stacking in the wrong order and not noticing | Both orders usually work, which is exactly the problem | Decide deliberately in the composition root, and write the reason down beside it |
| Deep stacks | Six wrappers mean six frames per call and no single place that describes the behaviour | Past three, ask whether some of them belong in one object |
| Decorating a class instead of an interface | Every new method on the concrete class silently bypasses the wrapper | Decorate an interface, or introduce one |

## Practice

You need retrying and rate limiting on an API client. Which goes outside, and
why?

### Answer

Rate limiting outside, retrying inside — usually. With retrying outside, a retry
is not rate limited, so a failing upstream produces a burst of retries that
breaks the very limit you were respecting, which is how a brief outage becomes a
ban. With rate limiting outside, every attempt including every retry passes
through the limiter, which is what the limiter was for. The useful general rule
is that the wrapper enforcing a *global* constraint goes outside the wrapper
generating *extra* calls — and being able to derive that at the whiteboard is
worth more than remembering it.

:::keypoints
- A decorator takes the component interface and *is* the component interface, which is what lets any number stack in any order.
- Any decorator works with any implementation, and decorators compose without knowing about each other.
- The stack order is a real design decision: a log outside a cache records what was asked for; inside, what was fetched.
- A decorator may add behaviour around the call but must not weaken what the interface promised.
- Never expose the wrapped object — a public `inner` produces a bug nobody can reproduce.
- Decorator and proxy both keep the interface: a decorator adds to the result, a proxy decides whether the call happens at all.
:::
