---
title: Liskov substitution: when a subclass lies
description: A subclass must keep every promise its base class made to callers. The four contract rules, why the English is-a test is wrong, and how to repair a violation.
kind: lesson
track: lld
block: Principles
order: 3
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Liskov substitution says any caller written against a base class must keep working when handed a subclass, without being re-read. Inheritance is a promise to the caller, not to the subclass — so a subclass may not demand more, deliver less, or break an invariant the base class advertised.
faq:
  - question: Is the square and rectangle example not artificial?
    answer: The shapes are, the shape of the bug is not. Every real violation has the same form: a caller relies on something the base class allowed, and a subclass quietly stops allowing it. Shapes make that visible in ten lines.
  - question: Will a type checker catch a Liskov violation?
    answer: Almost never. The square below has exactly the same method signatures as the rectangle, so it type-checks perfectly. What changed is behaviour, and types do not describe behaviour.
  - question: Is raising NotImplementedError in an override acceptable?
    answer: It is a violation in the clearest possible form: the base class said the method could be called and the subclass says it cannot. If one subclass genuinely has no sensible implementation, the method belongs on a narrower interface instead.
  - question: What do I say about this in an interview?
    answer: Say which caller breaks. "A square violates Liskov" is a label; "any function that sets width and then reads height is wrong for a square, and that function will never be re-read" is the answer that shows you understand it.
---

## A subclass with identical signatures and different behaviour

```python
class Rectangle:
    def __init__(self, width: int, height: int) -> None:
        self._width = width
        self._height = height

    def set_width(self, width: int) -> None:
        self._width = width

    def set_height(self, height: int) -> None:
        self._height = height

    @property
    def area(self) -> int:
        return self._width * self._height


class Square(Rectangle):
    """A square is a rectangle in geometry. It is not one in code."""

    def set_width(self, width: int) -> None:
        self._width = width
        self._height = width

    def set_height(self, height: int) -> None:
        self._width = height
        self._height = height


def widen_to(shape: Rectangle, width: int) -> int:
    """Written against Rectangle, where changing width leaves height alone."""
    before = shape.area
    shape.set_width(width)
    return shape.area - before


print("rectangle 2x3, widen to 10:", widen_to(Rectangle(2, 3), 10))
print("square    3x3, widen to 10:", widen_to(Square(3, 3), 10))
```

```output
rectangle 2x3, widen to 10: 24
square    3x3, widen to 10: 91
```

Every signature matches. A type checker is happy. `widen_to` is still correct
code. It is simply wrong now, for one of its inputs, and nobody edited it.

## Why it works — inheritance is a promise to the caller

The reason this is a principle and not a preference is the direction the promise
points.

When you write `def widen_to(shape: Rectangle, ...)`, you are reading the
`Rectangle` contract and relying on it. You rely on more than the signatures:
you rely on "setting the width changes the width", which is behaviour, not type.
`Square` keeps the signatures and breaks the behaviour, so `widen_to` breaks —
and `widen_to` is the one piece of code nobody will think to look at, because it
was not changed.

That gives the practical test, which is nothing like the English "is a" test:

> Could I hand this subclass to every existing caller of the base class, today,
> without reading any of them?

A square is a rectangle in geometry because geometry has no setters. Once you add
`set_width`, the type is no longer "a four-sided shape" — it is "a thing whose
width and height move independently", and a square is not one of those.

Formally there are four rules, and each one is a thing a caller was allowed to
assume:

**Preconditions may not be strengthened.** The subclass may not demand more of
its caller than the base class did.

**Postconditions may not be weakened.** It may not deliver less than the base
class promised.

**Invariants must be preserved.** Anything the base class guaranteed stays true
of the object must still be true.

**History must be preserved.** The subclass may not allow a state change the base
class forbade. An immutable base class with a mutable subclass breaks this even
though every signature matches.

## A violation you will actually meet: a narrower precondition

```python
class Buffer:
    """Contract: append always succeeds."""

    def __init__(self) -> None:
        self._items: list[str] = []

    def append(self, item: str) -> None:
        self._items.append(item)

    def __len__(self) -> int:
        return len(self._items)


class BoundedBuffer(Buffer):
    def __init__(self, capacity: int) -> None:
        super().__init__()
        self.capacity = capacity

    def append(self, item: str) -> None:
        if len(self) >= self.capacity:
            raise OverflowError(f"buffer is full at {self.capacity}")
        super().append(item)


def fill(buffer: Buffer, count: int) -> int:
    for index in range(count):
        buffer.append(f"item-{index}")
    return len(buffer)


print("plain:", fill(Buffer(), 5))
try:
    print("bounded:", fill(BoundedBuffer(3), 5))
except OverflowError as error:
    print("bounded exploded:", error)
```

```output
plain: 5
bounded exploded: buffer is full at 3
```

`BoundedBuffer` demands something `Buffer` never demanded — that there be room.
That is a strengthened precondition, and `fill` pays for it.

Notice what is *not* the problem. A bounded buffer is a perfectly reasonable
thing to want. The mistake is claiming it is a `Buffer`, because `Buffer` told
its callers that appending always works.

## The fix is almost always to stop inheriting

Make the two classes siblings under an interface whose contract admits failure,
so the caller is forced to handle the case at compile time rather than discover
it at run time:

```python
from typing import Protocol


class Sink(Protocol):
    """Contract: try_append may refuse, and says so by returning False."""

    def try_append(self, item: str) -> bool: ...


class GrowingSink:
    def __init__(self) -> None:
        self._items: list[str] = []

    def try_append(self, item: str) -> bool:
        self._items.append(item)
        return True


class BoundedSink:
    def __init__(self, capacity: int) -> None:
        self._items: list[str] = []
        self.capacity = capacity

    def try_append(self, item: str) -> bool:
        if len(self._items) >= self.capacity:
            return False
        self._items.append(item)
        return True


def fill(sink: Sink, count: int) -> int:
    accepted = 0
    for index in range(count):
        if sink.try_append(f"item-{index}"):
            accepted += 1
    return accepted


print("growing accepted:", fill(GrowingSink(), 5))
print("bounded accepted:", fill(BoundedSink(3), 5))
```

```output
growing accepted: 5
bounded accepted: 3
```

Nothing is hidden now. The weaker promise — "may refuse" — is in the interface
where every caller can see it, so both implementations keep it. Moving a promise
up to the weakest level that all implementations can honour is the general repair
for a Liskov violation.

```text
  BROKEN                              FIXED

  +-------------+                     +------------------+
  |   Buffer    |                     |  <<Protocol>>    |
  | append()    |  "always works"     |      Sink        |
  +-------------+                     | try_append():bool|  "may refuse"
         ^                            +------------------+
         | extends, then refuses          ^            ^
  +---------------+                       |            |
  | BoundedBuffer |              +----------------+  +--------------+
  | append() may  |              |  GrowingSink   |  | BoundedSink  |
  |   raise       |              +----------------+  +--------------+
  +---------------+
```

## The same violation in Java, plus one the JDK ships

```java
import java.util.ArrayList;
import java.util.List;

public class LiskovShapes {

    static class Rectangle {
        protected int width;
        protected int height;

        Rectangle(int width, int height) {
            this.width = width;
            this.height = height;
        }

        void setWidth(int width) { this.width = width; }
        void setHeight(int height) { this.height = height; }
        int area() { return width * height; }
    }

    static class Square extends Rectangle {
        Square(int side) { super(side, side); }

        @Override
        void setWidth(int width) { this.width = width; this.height = width; }

        @Override
        void setHeight(int height) { this.width = height; this.height = height; }
    }

    /** Written against Rectangle, where changing width leaves height alone. */
    static int widenTo(Rectangle shape, int width) {
        int before = shape.area();
        shape.setWidth(width);
        return shape.area() - before;
    }

    public static void main(String[] args) {
        System.out.println("rectangle 2x3, widen to 10: " + widenTo(new Rectangle(2, 3), 10));
        System.out.println("square    3x3, widen to 10: " + widenTo(new Square(3), 10));

        // The standard library ships a violation of its own.
        for (List<String> list : List.<List<String>>of(new ArrayList<>(), List.of("fixed"))) {
            String kind = list.getClass().getSimpleName();
            try {
                list.add("another");
                System.out.println(kind + ": add worked");
            } catch (UnsupportedOperationException e) {
                System.out.println(kind + ": add threw " + e.getClass().getSimpleName());
            }
        }
    }
}
```

```output
rectangle 2x3, widen to 10: 24
square    3x3, widen to 10: 91
ArrayList: add worked
List12: add threw UnsupportedOperationException
```

The `@Override` annotations compile without complaint. Java's type system is
stronger than Python's and it still cannot see this, because what `Square`
broke is behaviour and annotations describe shape.

The last two lines are the more useful half. `List.of(...)` returns something
that **is** a `java.util.List` and throws on `add`, so any method written
against `List` can be handed a value that refuses half of its interface. That
is the `BoundedBuffer` mistake, in the standard library of the language this is
usually taught in — which is worth remembering when an interviewer asks you to
defend the principle. The accepted answer is that `List` should have been split
into a read-only interface and a mutable one, which is interface segregation
arriving to clean up after Liskov.

## Common mistakes

**Using the English "is a" test.** A penguin is a bird; `Penguin.fly()` still has
nowhere to go. The test is about callers, not about taxonomy.

**Overriding a method so it raises.** `def save(self): raise
NotImplementedError` turns a method the base class published into one no caller
may use. If some subclasses cannot save, `save` belongs on a separate, narrower
interface — which is the next principle.

**Returning `None` where the base returns a value.** Callers chain on the result;
the failure surfaces three frames away as an `AttributeError` on `NoneType`.

**Inheriting from a built-in container to restrict it.** A subclass of `dict`
that rejects some keys breaks every piece of code that does `dict(other)`,
`copy()`, or `update()`, because those paths bypass your override. Wrap a `dict`
instead of inheriting from one.

**Assuming tests catch it.** The subclass has its own test file and passes.
`widen_to` has its own test file and passes, with a `Rectangle`. Nothing fails
until production hands the two to each other. Test the contract against every
implementation, not each implementation against itself.

## Practice

`class CachedUserRepo(UserRepo)` overrides `get(user_id)` to return a cached copy
of the user, and the cache may be up to sixty seconds old. `UserRepo.get` is
documented as "returns the current user". Is this a Liskov violation?

### Answer

Yes — a weakened postcondition. The base promised current, the subclass delivers
"recent", and any caller that reads a user straight after writing one now sees
the old value. The repair is the same as above: either the base contract is
honestly weakened to "returns the user as of some recent point", so that every
caller is written to tolerate it, or the cache becomes a separate decorator the
caller chooses on purpose. What you must not do is weaken the promise silently
and keep the same name.
