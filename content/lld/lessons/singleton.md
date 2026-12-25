---
title: Singleton, and why interviewers dislike it
description: The race in the naive version, demonstrated. Why one instance and globally reachable are two separate decisions, and the answer that gets you the point.
kind: lesson
track: lld
block: Patterns
order: 15
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Singleton guarantees one instance and makes it globally reachable. Those are two separate decisions, and the second is the one that causes the damage — a hidden dependency, state shared between tests, and a lazy initialiser that needs a lock. Create one instance at the composition root and pass it in.
faq:
  - question: Why do interviewers dislike singleton?
    answer: Because it hides a dependency. A class that calls Config.instance() has a collaborator that does not appear in its constructor, so you cannot tell what it needs by reading its signature, and you cannot substitute anything in a test.
  - question: What should I say instead in an interview?
    answer: That you want exactly one instance, created once at start-up and injected wherever it is needed. That keeps the guarantee and drops the global access. If asked to implement the classic pattern anyway, write it and mention the locking.
  - question: Is a module-level object in Python a singleton?
    answer: Yes, and it is the idiomatic one. A module's body runs once however many times it is imported, so any object defined there is shared. No class, no lock, no instance method required.
  - question: Why does Java need volatile in double-checked locking?
    answer: Without it, another thread can see a non-null reference to an object whose constructor has not finished, because the write of the reference may be reordered before the writes of the fields. The thread then uses a half-initialised object.
---

Singleton guarantees one instance **and** makes it globally reachable. Those are
two separate decisions, and the second one causes all the damage.

On this page you will learn:

- the race in the naive version, and why Python's global interpreter lock does not save you
- the three costs that the locking does not fix
- why `volatile` is the whole answer to the classic follow-up question
- what to say instead, and still get the point

:::syntax
```python
@classmethod
def instance(cls) -> "Locked":
    if cls._instance is None:              # fast path, no lock taken
        with cls._lock:
            if cls._instance is None:      # checked again, holding the lock
                cls._instance = Locked()
    return cls._instance
```

Double-checked locking: check without the lock for speed, take the lock, then
check again — because the answer may have changed while you waited.
:::

| What the pattern gives you | Is it what you wanted? |
| --- | --- |
| Exactly one instance | Almost always yes |
| Reachable from anywhere, by name | Almost never |

| Cost the locking does not fix | What it looks like |
| --- | --- |
| The dependency becomes invisible | `Config.instance()` inside a method, with nothing in the constructor to show it |
| Tests stop being independent | The suite passes, then fails in a different order or in parallel |
| Nothing can be substituted | No regional override, no dry run, no in-memory fake |

## The race, demonstrated

Both threads are released at the same instant, and both pass the `is None` check
before either has finished constructing.

```python
import threading
import time

barrier = threading.Barrier(2)


class Naive:
    """Three lines, one race."""

    _instance = None

    def __init__(self) -> None:
        time.sleep(0.05)          # pretend this reads a configuration file

    @classmethod
    def instance(cls) -> "Naive":
        if cls._instance is None:          # two threads can both be here
            cls._instance = Naive()
        return cls._instance


class Locked:
    _instance = None
    _lock = threading.Lock()

    def __init__(self) -> None:
        time.sleep(0.05)

    @classmethod
    def instance(cls) -> "Locked":
        if cls._instance is None:              # fast path, no lock taken
            with cls._lock:
                if cls._instance is None:      # checked again, holding the lock
                    cls._instance = Locked()
        return cls._instance


def race(target: type) -> int:
    seen: list[object] = []

    def worker() -> None:
        barrier.wait()
        seen.append(target.instance())

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return len({id(item) for item in seen})


print("naive distinct instances:", race(Naive))
print("locked distinct instances:", race(Locked))
```

```output
naive distinct instances: 2
locked distinct instances: 1
```

Two instances of a class whose entire purpose is to have one. Note that this
happens in Python, where the global interpreter lock is often assumed to make
such things safe: it does not, because `time.sleep` releases it and because the
check and the assignment are separate bytecodes with a switch possible between
them.

The repair is double-checked locking: check without the lock for speed, take the
lock, then check again because the answer may have changed while you waited.

## Why it works — and why it is still the wrong tool

The locking fixes the only bug most people look for. It leaves three that
matter more, and they are the reason this pattern has the reputation it has.

**The dependency becomes invisible.** A class that calls `Config.instance()`
somewhere in a method has a collaborator that appears nowhere in its
constructor. You cannot learn what a class needs by reading its signature any
more, which is the property that made the dependency-inversion page's version
testable.

**Tests stop being independent.** The instance survives between tests in the
same process, so a test that changes a setting changes the next test's world.
The symptom is the classic one: the suite passes, and then fails when run in a
different order or in parallel. That is not a flaky test, it is shared mutable
state, and the singleton is where it lives.

**It cannot be substituted.** There is no way to hand a different configuration
to one part of the system, which is exactly what you want for a regional
override, a dry run, or a test.

The useful insight is that **"exactly one instance" and "reachable from
anywhere" are two separate decisions**, and the pattern welds them together. You
almost always want the first and almost never want the second:

```text
  Singleton                        One instance, injected

  Service ---> Config.instance()   main() creates Config once
     (hidden, global, untestable)       |
                                        +--> Service(config)
                                        +--> Report(config)
                                   (one instance, visible, substitutable)
```

The right-hand version keeps the guarantee — there is one `Config`, created in
one place — and gives up nothing. Saying this is what earns the point in an
interview. The pattern is still worth knowing, because you will meet it, and
because the locking question is a standard follow-up.

## In Python, a module is already a singleton

A module's body runs once no matter how many times it is imported, so anything
defined there is shared. No class, no lock, no `instance()`:

```python
from pathlib import Path

Path("settings.py").write_text(
    "import itertools\n"
    "_counter = itertools.count(1)\n"
    "LOADED = next(_counter)\n"
    "REGION = 'eu-west'\n",
    encoding="utf-8",
)

import settings as first
import settings as second
import settings as third

print("module body ran:", first.LOADED, second.LOADED, third.LOADED)
print("same module object:", first is second is third)
print("region:", third.REGION)
```

```output
module body ran: 1 1 1
same module object: True
region: eu-west
```

The counter advanced once, so the module body executed once across three
imports. This is the idiomatic Python answer, and it has the same testing
problem as any singleton — which is why configuration is better passed as an
argument even here. What it does not have is the locking problem: module import
is serialised by the interpreter, so the object is fully built before any second
importer can see it.

## The same three variants in Java

```java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;

public class SingletonVariants {

    static final class Naive {
        private static Naive instance;

        private Naive() throws InterruptedException { Thread.sleep(50); }

        static Naive instance() throws InterruptedException {
            if (instance == null) {
                instance = new Naive();
            }
            return instance;
        }
    }

    static final class Locked {
        /** volatile is not optional -- see the note below. */
        private static volatile Locked instance;

        private Locked() throws InterruptedException { Thread.sleep(50); }

        static Locked instance() throws InterruptedException {
            Locked local = instance;
            if (local == null) {
                synchronized (Locked.class) {
                    local = instance;
                    if (local == null) {
                        instance = local = new Locked();
                    }
                }
            }
            return local;
        }
    }

    /** What Effective Java recommends: an enum with one constant. */
    enum Settings {
        INSTANCE;
        final String region = "eu-west";
    }

    static int distinct(List<Object> seen) {
        List<Object> unique = new ArrayList<>();
        for (Object item : seen) {
            boolean found = false;
            for (Object known : unique) {
                if (known == item) { found = true; break; }
            }
            if (!found) { unique.add(item); }
        }
        return unique.size();
    }

    static int race(Callable<Object> factory) throws Exception {
        List<Object> seen = Collections.synchronizedList(new ArrayList<>());
        CountDownLatch start = new CountDownLatch(1);
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            Thread thread = new Thread(() -> {
                try {
                    start.await();
                    seen.add(factory.call());
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
            threads.add(thread);
            thread.start();
        }
        start.countDown();
        for (Thread thread : threads) { thread.join(); }
        return distinct(seen);
    }

    public static void main(String[] args) throws Exception {
        System.out.println("naive distinct instances: " + race(Naive::instance));
        System.out.println("locked distinct instances: " + race(Locked::instance));
        System.out.println("enum is one instance: " + (Settings.INSTANCE == Settings.valueOf("INSTANCE")));
        System.out.println("enum region: " + Settings.INSTANCE.region);
    }
}
```

```output
naive distinct instances: 2
locked distinct instances: 1
enum is one instance: true
enum region: eu-west
```

Three details worth carrying into an interview.

**`volatile` is the whole answer to the classic follow-up.** Without it, the
assignment `instance = new Locked()` may be reordered so the reference becomes
visible before the constructor's writes are. Another thread then takes the fast
path, finds a non-null reference, and uses an object whose fields are still
zero. The bug appears only on some processors, only under load, and never in a
test.

**The local variable is not decoration.** Reading a `volatile` field is cheap but
not free; copying it into `local` once means one read on the fast path instead of
two.

**The enum is the version to prefer.** The JVM guarantees that enum constants are
created once, safely, with no locking, and it is the only form that stays a
singleton through serialisation and reflection. It carries all the design costs
listed above — it is still global, still hidden, still shared by tests — so it is
the best implementation of a thing you should usually avoid.

The implementations, and what each one actually guarantees:

| Implementation | Safe under threads? | What to know |
| --- | --- | --- |
| Lazy, no lock | No | Two threads can both pass the `is None` check |
| Double-checked locking | Yes, with `volatile` in Java | Without `volatile`, a thread can see a reference to an object whose constructor has not finished |
| Eager, at import or class-load time | Yes | The simplest fix whenever the instance is cheap to build |
| A Python module-level object | Yes | Import is serialised, so the object is fully built before any second importer sees it |
| A Java `enum` with one constant | Yes | Survives serialisation and reflection — the best implementation of a thing you should usually avoid |

:::tip
In an interview, say you want exactly one instance, created once at the
composition root and injected where it is needed. That keeps the guarantee and
drops the global access. Then write the classic version if asked, and mention
the locking.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Lazy initialisation with no lock | Two instances of a class whose entire purpose is to have one | Build it eagerly at import or class-load time when it is cheap, or double-check with a lock |
| Making it a singleton to avoid passing an argument | The real reason most singletons exist, and why they are hard to remove: by then forty classes reach for it | Pass the argument |
| Holding mutable state in it | Shared mutable state reachable from everywhere, with no lock discipline anybody can see | Make the state immutable, or guard it explicitly |
| Resetting it between tests | A `reset()` that exists only for tests is an admission the design is wrong — and it does not work under parallel tests anyway | Inject the instance so each test builds its own |
| Confusing it with a single instance | One object created in `main` and passed down is not a singleton | …and it is almost always what was wanted |

## Practice

A database connection pool must exist exactly once. Is that a legitimate
singleton?

### Answer

The requirement is legitimate; the pattern is still not needed. Create the pool
once in the composition root and pass it to whatever opens connections. You keep
the single instance, and you gain three things the singleton would deny you: a
test can use an in-memory pool, an administrative task can open a second pool
against a replica, and the pool can be closed deterministically at shutdown
rather than living until the process dies. The useful phrase is that singleton
is a *lifecycle* decision being enforced by a *naming* mechanism — and the
composition root is where lifecycle decisions actually belong.

:::keypoints
- "Exactly one instance" and "reachable from anywhere" are two decisions, and the pattern welds them together.
- Lazy initialisation without a lock races in Python too: the check and the assignment are separate steps.
- `volatile` is the whole answer to the double-checked-locking follow-up — without it, a thread can use a half-constructed object.
- The locking fixes the only bug most people look for and leaves the three that matter: a hidden dependency, shared test state, and nothing substitutable.
- A module-level object is Python's idiomatic singleton; an `enum` constant is Java's safest.
- One object created at the composition root and passed down is not a singleton, and is almost always what was wanted.
:::
