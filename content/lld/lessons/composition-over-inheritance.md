---
title: Composition over inheritance, and when to still inherit
description: Inheritance binds you to a parent's implementation, for every instance, for ever. The fragile base class, the class explosion, and three tests for inheriting anyway.
kind: lesson
track: lld
block: Principles
order: 7
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Inheritance couples you to a parent's implementation, is fixed at class-definition time, and applies to every instance. Composition couples you to a published method only, can be chosen at run time, and combines without multiplying classes. Inherit when the subclass is a genuine subtype of a contract you own; compose otherwise.
faq:
  - question: What is the fragile base class problem?
    answer: A parent whose own methods call its other methods. A subclass overrides one, and the parent's internal call path either picks up the override or bypasses it, so the subclass breaks when the parent's internals change — even though the published signatures never did.
  - question: Why does composition avoid the class explosion?
    answer: Because behaviours that combine as wrappers add up, while behaviours that combine as subclasses multiply. Two channels and three optional behaviours are five composable classes, or sixteen subclasses if every combination needs a name.
  - question: Is inheritance ever the right answer?
    answer: Yes. An abstract base class with only abstract methods is an interface and is always fine. A shallow hierarchy you own entirely, where the subclass passes the Liskov test and genuinely shares a default implementation, is also fine.
  - question: Why should I not subclass list or dict?
    answer: Because their methods are implemented in C and do not call each other the way you expect. Overriding append does not affect extend, so your subclass is correct through one door and wrong through another, with no error anywhere.
---

## The bug that proves the parent is not yours

`list` looks like the easiest class in Python to extend. Here is a counting list,
written the way everybody writes it the first time.

```python
class CountingList(list):
    """Counts how many items were ever added."""

    def __init__(self) -> None:
        super().__init__()
        self.added = 0

    def append(self, item) -> None:
        self.added += 1
        super().append(item)


counter = CountingList()
counter.append("a")
counter.extend(["b", "c"])
print("len:", len(counter), "added:", counter.added)
```

```output
len: 3 added: 1
```

Three items in the list, and the counter says one. Nothing raised. The class is
correct when used through `append` and silently wrong when used through `extend`,
`+=`, `insert`, or a slice assignment — because `list.extend` is C code that
appends internally without going anywhere near your method.

The same class, written by holding a list instead of being one:

```python
from collections.abc import Iterable


class CountingBag:
    def __init__(self) -> None:
        self._items: list[str] = []
        self.added = 0

    def add(self, item: str) -> None:
        self.added += 1
        self._items.append(item)

    def add_all(self, items: Iterable[str]) -> None:
        for item in items:
            self.add(item)

    def __len__(self) -> int:
        return len(self._items)


bag = CountingBag()
bag.add("a")
bag.add_all(["b", "c"])
print("len:", len(bag), "added:", bag.added)
```

```output
len: 3 added: 3
```

The second version cannot have that bug, because there is no second door into the
data. Every path in goes through `add`, and it goes through `add` because the
class controls which methods exist at all.

## Why it works — three differences that are not matters of taste

**Inheritance couples you to the implementation; composition couples you to a
method.** A subclass can see protected state, is affected by the order the parent
calls its own methods, and breaks when the parent reorganises its internals. A
wrapper can only do what the published interface allows, so the only thing that
can break it is a change to that interface — which is a change the compiler, or
the type checker, can see.

**Inheritance is fixed when the class is defined; composition is chosen when the
object is built.** A `RetryingEmailSender` is a retrying email sender in every
program that imports it, for ever. `Retrying(Email(), attempts=3)` is a decision
made at one call site, and a different call site can decide differently — or the
same program can decide differently per customer, from configuration, at run
time.

**Inheritance multiplies; composition adds.** This is the one that shows up as a
file count. Two transports and three optional behaviours, as subclasses, need a
name for every combination that anyone uses — up to sixteen classes. As wrappers
they are five:

```python
from typing import Protocol


class Channel(Protocol):
    def send(self, text: str) -> str: ...


class Email:
    def send(self, text: str) -> str:
        return f"email: {text}"


class Sms:
    def send(self, text: str) -> str:
        return f"sms: {text}"


class Retrying:
    """Wraps any Channel. Subclass of none of them."""

    def __init__(self, inner: Channel, attempts: int) -> None:
        self.inner = inner
        self.attempts = attempts

    def send(self, text: str) -> str:
        return f"[retry x{self.attempts}] {self.inner.send(text)}"


class Logged:
    def __init__(self, inner: Channel) -> None:
        self.inner = inner
        self.log: list[str] = []

    def send(self, text: str) -> str:
        result = self.inner.send(text)
        self.log.append(result)
        return result


for channel in (Email(), Sms(), Retrying(Email(), 3), Logged(Retrying(Sms(), 2))):
    print(channel.send("disk full"))
```

```output
email: disk full
sms: disk full
[retry x3] email: disk full
[retry x2] sms: disk full
```

`Logged(Retrying(Sms(), 2))` is a combination nobody wrote a class for, and the
`Retrying` class has never heard of SMS. Add a third transport and you get every
existing behaviour on it for free; add a fourth behaviour and it applies to every
transport. Neither addition edits anything that exists, which is the open/closed
principle falling out of the structure rather than being enforced by review.

```text
  INHERITANCE: a name per combination      COMPOSITION: a wrapper per behaviour

          Sender                              Channel (interface)
         /      \                              ^    ^       ^
    Email        Sms                           |    |       |
      |  \        |  \                       Email Sms   Retrying --+
      |   \       |   \                                   Logged  --+
 RetryEmail  LoggedEmail ...                                        |
      |                                        (each wrapper holds a Channel,
 LoggedRetryEmail ...                           so any stack is legal)
```

## The same two programs in Java

The counting-list bug is not a Python quirk. `ArrayList.addAll` copies into the
backing array with `System.arraycopy` and never calls `add`, so the override is
bypassed for exactly the same reason:

```java
import java.util.ArrayList;
import java.util.List;

public class CountingCollections {

    static class CountingList<E> extends ArrayList<E> {
        int added = 0;

        @Override
        public boolean add(E item) {
            added++;
            return super.add(item);
        }
    }

    public interface Channel {
        String send(String text);
    }

    record Email() implements Channel {
        public String send(String text) { return "email: " + text; }
    }

    record Sms() implements Channel {
        public String send(String text) { return "sms: " + text; }
    }

    record Retrying(Channel inner, int attempts) implements Channel {
        public String send(String text) {
            return "[retry x" + attempts + "] " + inner.send(text);
        }
    }

    record Logged(Channel inner) implements Channel {
        public String send(String text) { return inner.send(text); }
    }

    public static void main(String[] args) {
        CountingList<String> counter = new CountingList<>();
        counter.add("a");
        counter.addAll(List.of("b", "c"));
        System.out.println("size: " + counter.size() + " added: " + counter.added);

        for (Channel channel : List.of(
                new Email(),
                new Sms(),
                new Retrying(new Email(), 3),
                new Logged(new Retrying(new Sms(), 2)))) {
            System.out.println(channel.send("disk full"));
        }
    }
}
```

```output
size: 3 added: 1
email: disk full
sms: disk full
[retry x3] email: disk full
[retry x2] sms: disk full
```

Three in the list, one counted — the identical failure, in a statically typed
language, with `@Override` present and the compiler satisfied. This is worth
holding on to, because "Python is dynamic, so this is a Python problem" is a
tempting and wrong conclusion. The problem is that `ArrayList` never promised
which of its own methods call which, and a subclass that depends on that
guess is depending on something that was never published.

Java also sharpens the class-explosion argument. Records cannot extend classes
at all, and a class can extend exactly one parent — so the moment you want
`Retrying` and `Logged` on the same channel, single inheritance has no answer
and composition is not a preference but the only option. Writing wrappers from
the start means the language never corners you.

## When inheritance is still the right call

Three tests. Inherit only if all three pass.

**Does it pass Liskov?** Every existing caller of the parent must accept the
child without being re-read. If you are overriding a method in order to take
something away, the answer is no.

**Do you own every subclass?** A hierarchy inside one module, where you can see
all of it in one place, has a much lower fragile-base-class risk than one other
teams extend. Extending a class from a library you do not control is the worst
case: its internal call order is not part of its documented contract, and it
changes in patch releases.

**Is there real shared implementation?** If the parent is only there to declare
method names, use an abstract base class or a Protocol — that is an interface,
not inheritance of behaviour, and it carries none of these costs. If the parent
genuinely holds an algorithm with a hole in it, that is the template method
pattern and inheritance is the natural fit.

A useful summary: **inherit a contract freely, inherit an implementation
reluctantly, and inherit from code you do not own almost never.**

## Common mistakes

**Inheriting to reuse a utility method.** The most frequent cause of a bad
hierarchy. You wanted one helper and you took a parent, its state, its lifecycle
and its future changes. Import the helper.

**Hierarchies more than two levels deep.** By the third level, understanding one
method means reading three files and working out which override wins. In Python
with multiple inheritance it means reading the method resolution order too, and
the resolution order depends on the class list at the bottom — so the same mixin
behaves differently in two subclasses.

**Treating protected fields as the subclass interface.** The moment subclasses
read `self._items`, the parent can never change how it stores anything. A
protected field is a published interface with a misleading name.

**Overriding a method to make it do nothing.** A no-op override is the quiet form
of `raise NotImplementedError` — same broken promise, and it fails later and
further away.

**Using composition and then exposing the inner object.** A wrapper with an
`inner` attribute that callers reach through has all the coupling of inheritance
and none of the convenience. Forward what you support; do not hand out the thing
you wrapped.

## Practice

You need an `AuditedRepository` that records every read and write of an existing
`UserRepository`. Subclass it, or wrap it?

### Answer

Wrap it. The audit behaviour is orthogonal to storage: you will want it on the
Postgres repository, the in-memory one used in tests, and the caching one. As a
subclass it exists once per storage type, and each copy has to be kept in step.
As a wrapper there is one audit class, and it also composes with the cache in
either order — and which order you choose is a real design decision (audit outside
the cache records intent, audit inside records actual reads) that inheritance
would not even let you express.
