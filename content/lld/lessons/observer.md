---
title: Observer: telling others without knowing who
description: The subject keeps a list and notifies it. The two bugs that list causes — a silently skipped subscriber, and one failure stopping the rest — shown and fixed.
kind: lesson
track: lld
block: Patterns
order: 16
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Observer lets one object tell many others that something happened without knowing who they are. The pattern is six lines; the difficulty is the subscriber list — a subscriber that unsubscribes during a notification silently skips the next one, and one that raises stops every subscriber after it.
faq:
  - question: Why does a subscriber get skipped?
    answer: Because the notification loop is iterating the same list the unsubscribe removes from. Once an element is removed, every later element shifts down one position while the loop index has already moved past it. Iterate a copy and the problem disappears.
  - question: Should notification be synchronous or asynchronous?
    answer: Synchronous is simpler and keeps ordering and error handling obvious, so start there. Go asynchronous when a slow subscriber must not delay the publisher — and accept that you have then taken on delivery guarantees, retries and duplicates.
  - question: Can subscribers rely on the order they are called in?
    answer: They should not, and a design that needs them to has a hidden dependency between subscribers. If one genuinely must run before another, that ordering is a rule, and a rule belongs in code the subject calls, not in the order of a list.
  - question: What is the listener leak?
    answer: A subject holding a reference to a subscriber keeps it alive. Register a short-lived object with a long-lived subject and never unsubscribe, and it is never collected. This is the most common memory leak in event-driven code.
---

The subject keeps a list and notifies it. The pattern is six lines — the
subscriber list is the hard part.

On this page you will learn:

- why a subscriber that unsubscribes during a notification silently skips the next one
- why Java's `ConcurrentModificationException` does **not** fire in exactly this case
- the shape of the repair: iterate a snapshot, and isolate each subscriber
- what the listener leak is, and where notification ordering should live

:::syntax
```python
def publish(self, event: str) -> list[str]:
    failures: list[str] = []
    for handler in list(self._subscribers):   # a snapshot, so edits are safe
        try:
            handler(event)
        except Exception as error:            # one bad subscriber must not stop the rest
            failures.append(f"{handler.__name__}: {error}")
    return failures
```

Two lines carry the whole pattern: snapshot the list, and isolate each
subscriber.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Subject | `Subject`, `SafeSubject` | Holds the list, and knows only the interface |
| Subscriber interface | `Callable[[str], None]` | The one method the subject is allowed to call |
| Concrete subscribers | `audit`, `email`, `once` | Register themselves, and may unsubscribe mid-notification |

| Hazard | What you see | The repair |
| --- | --- | --- |
| Mutation during iteration | A subscriber silently never receives the event | Iterate `list(self._subscribers)`, or use a `CopyOnWriteArrayList` |
| One subscriber raising | Every later subscriber is skipped, and the publisher's own call fails too | `try`/`except` per subscriber, and return the failures |
| Lifetime | A per-request object is kept alive by an application-lifetime subject | Have `subscribe` return a handle that undoes itself |

## The subscriber that is silently skipped

```python
from typing import Callable


class Subject:
    """Deliberately naive: publish iterates its own live list."""

    def __init__(self) -> None:
        self._subscribers: list[Callable[[str], None]] = []

    def subscribe(self, handler: Callable[[str], None]) -> None:
        self._subscribers.append(handler)

    def unsubscribe(self, handler: Callable[[str], None]) -> None:
        self._subscribers.remove(handler)

    def publish(self, event: str) -> None:
        for handler in self._subscribers:
            handler(event)


ran: list[str] = []
subject = Subject()


def audit(event: str) -> None:
    ran.append("audit")


def once(event: str) -> None:
    ran.append("once")
    subject.unsubscribe(once)        # removes itself while publish() is iterating


def email(event: str) -> None:
    ran.append("email")


for handler in (audit, once, email):
    subject.subscribe(handler)

subject.publish("order.paid")
print("ran:", ran)
print("still subscribed:", [h.__name__ for h in subject._subscribers])
```

```output
ran: ['audit', 'once']
still subscribed: ['audit', 'email']
```

`email` is still subscribed and never received the event. No exception, no
warning, and the list afterwards looks entirely correct — which is why this
survives review and shows up weeks later as "some confirmation emails are
missing".

## Why it works — and why the list is the hard part

The pattern itself is trivial: hold a list, loop over it. What makes observer
worth a page is that the list is being modified by the very thing iterating it,
and three separate hazards come out of that.

**Mutation during iteration.** Python's `for` over a list walks by index. After
`once` removes itself, `email` shifts from position 2 to position 1, while the
loop has already finished position 1 and moves to position 2 — which is now past
the end. One element is skipped for every element removed.

**One subscriber failing takes out the rest.** If `once` had raised instead of
unsubscribing, `email` would be skipped for a different reason and the
publisher's own call would fail too — so an unrelated downstream system becomes
able to break order processing.

**Lifetime.** The subject holds a reference to every subscriber, so no
subscriber can be garbage collected while the subject lives. Register a
per-request object with an application-lifetime subject and you have a leak that
grows with traffic.

The repair for the first two is three lines, and the shape is worth memorising:
**iterate a snapshot, and isolate each subscriber.**

```python
from typing import Callable


class SafeSubject:
    def __init__(self) -> None:
        self._subscribers: list[Callable[[str], None]] = []

    def subscribe(self, handler: Callable[[str], None]) -> None:
        self._subscribers.append(handler)

    def unsubscribe(self, handler: Callable[[str], None]) -> None:
        if handler in self._subscribers:          # idempotent: removing twice is fine
            self._subscribers.remove(handler)

    def publish(self, event: str) -> list[str]:
        failures: list[str] = []
        for handler in list(self._subscribers):   # a snapshot, so edits are safe
            try:
                handler(event)
            except Exception as error:            # one bad subscriber must not stop the rest
                failures.append(f"{handler.__name__}: {error}")
        return failures


ran: list[str] = []
subject = SafeSubject()


def audit(event: str) -> None:
    ran.append("audit")


def once(event: str) -> None:
    ran.append("once")
    subject.unsubscribe(once)


def broken(event: str) -> None:
    raise RuntimeError("downstream is down")


def email(event: str) -> None:
    ran.append("email")


for handler in (audit, once, broken, email):
    subject.subscribe(handler)

failures = subject.publish("order.paid")
print("ran:", ran)
print("failures:", failures)
print("still subscribed:", [h.__name__ for h in subject._subscribers])
```

```output
ran: ['audit', 'once', 'email']
failures: ['broken: downstream is down']
still subscribed: ['audit', 'broken', 'email']
```

Every healthy subscriber ran, the broken one was reported rather than thrown, and
`once` removed itself without harming anyone. The failures are returned instead
of swallowed, which matters: a subject that catches and ignores is just as wrong
as one that lets the first failure through.

```text
   +-------------+   notify()    +------------------+
   |   Subject   |-------------->|  <<interface>>   |
   +-------------+   (one by one)|    Subscriber    |
   | subscribe   |               +------------------+
   | unsubscribe |               | handle(event)    |
   | publish     |               +------------------+
   +-------------+                 ^      ^      ^
         |                          |      |      |
         | holds a list of  --------+------+------+
         |                       Audit  Email  Metrics
         v
   [ Audit, Email, Metrics ]      the Subject knows the interface
                                   and never the implementations
```

## The same pattern in Java, and a trap that hides itself

```java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

public class ObserverDemo {

    static final List<String> ran = new ArrayList<>();

    /** Naive: iterates its own live list. */
    static final class Subject {
        private final List<Consumer<String>> subscribers = new ArrayList<>();
        void subscribe(Consumer<String> h) { subscribers.add(h); }
        void unsubscribe(Consumer<String> h) { subscribers.remove(h); }
        void publish(String event) {
            for (Consumer<String> h : subscribers) { h.accept(event); }
        }
        int size() { return subscribers.size(); }
    }

    /** Safe: a copy-on-write list, plus isolation per subscriber. */
    static final class SafeSubject {
        private final List<Consumer<String>> subscribers = new CopyOnWriteArrayList<>();
        void subscribe(Consumer<String> h) { subscribers.add(h); }
        void unsubscribe(Consumer<String> h) { subscribers.remove(h); }
        List<String> publish(String event) {
            List<String> failures = new ArrayList<>();
            for (Consumer<String> h : subscribers) {
                try {
                    h.accept(event);
                } catch (RuntimeException e) {
                    failures.add(e.getMessage());
                }
            }
            return failures;
        }
    }

    static final Subject naive = new Subject();
    static final SafeSubject safe = new SafeSubject();

    static final class NaiveOnce implements Consumer<String> {
        public void accept(String event) {
            ran.add("once");
            naive.unsubscribe(this);
        }
    }

    static final class SafeOnce implements Consumer<String> {
        public void accept(String event) {
            ran.add("once");
            safe.unsubscribe(this);
        }
    }

    public static void main(String[] args) {
        naive.subscribe(e -> ran.add("audit"));
        naive.subscribe(new NaiveOnce());
        naive.subscribe(e -> ran.add("email"));
        try {
            naive.publish("order.paid");
            System.out.println("naive ran: " + ran + " (no exception)");
        } catch (RuntimeException e) {
            System.out.println("naive threw " + e.getClass().getSimpleName() + ", ran: " + ran);
        }

        ran.clear();
        safe.subscribe(e -> ran.add("audit"));
        safe.subscribe(new SafeOnce());
        safe.subscribe(e -> { throw new IllegalStateException("downstream is down"); });
        safe.subscribe(e -> ran.add("email"));
        System.out.println("safe failures: " + safe.publish("order.paid"));
        System.out.println("safe ran: " + ran);
    }
}
```

```output
naive ran: [audit, once] (no exception)
safe failures: [downstream is down]
safe ran: [audit, once, email]
```

The first line is the trap, and it is worth more than the rest of the page.

Java *usually* throws `ConcurrentModificationException` when a collection is
modified during iteration — that is the whole point of the modification counter.
It did not throw here. `ArrayList`'s iterator decides whether to continue with
`cursor != size`, and that check runs **before** the one that compares
modification counts. Removing the second-to-last element drops `size` to exactly
the current cursor, so `hasNext()` returns false, the loop exits normally, and
the guard never runs.

So the language's safety net has a hole in precisely the case the observer
pattern creates most often: a subscriber near the end of the list removing
itself. Java and Python produce the identical silent skip, by different
mechanisms.

`CopyOnWriteArrayList` is the JDK's purpose-built answer. Its iterator walks a
snapshot taken when iteration began, so subscribing or unsubscribing during a
notification is always safe. It is expensive to write to and cheap to read,
which is exactly the right trade for a subscriber list.

Which to start with:

| Question | Synchronous notification | Asynchronous notification |
| --- | --- | --- |
| Ordering | Obvious — the list order | Not guaranteed |
| Error handling | In the loop, per subscriber | Becomes retries, dead letters and duplicates |
| A slow subscriber | Delays the publisher | Does not |
| Reach for it | First, always | Only when a slow subscriber must not block the publisher |

:::warning
Never notify while holding the subject's lock. Arbitrary subscriber code then
runs inside your critical section, and a subscriber that takes another lock
gives you a deadlock that depends on who happened to register. Copy the list
under the lock, release it, then notify.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Iterating the live list | A subscriber is silently skipped for every subscriber removed | Snapshot it, or use a collection designed for this |
| Letting one subscriber's exception escape | The publisher's own operation fails because an unrelated listener had a bad day | Catch per subscriber, and report what failed |
| Swallowing the exception silently | The opposite error, and the more common one: a subscriber can be broken for months with no signal | Return or log the failures — never `except: pass` |
| Never unsubscribing | The listener leak: a short-lived object kept alive by a long-lived subject | Make `subscribe` return a handle that undoes itself, so the caller cannot forget |
| Relying on notification order | A hidden dependency between subscribers, enforced by the accident of list order | Sequencing is a rule — put it in a method the subject calls |
| Notifying while holding a lock | A deadlock that depends on which subscriber happened to register | Copy under the lock, release, then notify |

## Practice

An order service publishes `order.paid`, and three subscribers exist: write to
the audit log, send a receipt, and update the daily revenue counter. The receipt
service is down. What should the customer see, and what does that tell you about
the design?

### Answer

The customer should see a successful payment, because the money was taken and
the order is paid — the receipt is a consequence, not a precondition. That tells
you the notification must be isolated per subscriber, as above, and that a
failed receipt needs somewhere to go: a retry queue or a dead-letter list, not a
caught-and-ignored exception. It also exposes the real question behind this
pattern in interviews, which is whether the subscribers are *notifications* or
*steps in the transaction*. If the revenue counter must be exactly right, it is a
step, and it does not belong behind an observer at all — it belongs in the same
transaction as the payment.

:::keypoints
- The pattern is a list and a loop. Every real difficulty comes from the list being edited while the loop runs.
- A subscriber that removes itself causes the next one to be skipped — silently, in Python and in Java alike.
- Java's `ConcurrentModificationException` does not fire when the second-to-last element is removed, which is the commonest case here.
- Iterate a snapshot, isolate each subscriber in a `try`, and report the failures rather than swallowing them.
- The subject holds a reference to every subscriber, so never unsubscribing is a leak that grows with traffic.
- Ordering between subscribers is a rule: put it in code the subject calls, not in the order of a list.
:::
