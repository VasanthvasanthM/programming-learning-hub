---
title: Java immutable collections
description: What List.of really gives you, why its iteration order changes between runs on purpose, and the difference between an unmodifiable view and a real copy.
kind: lesson
track: java
block: C · Data structures
order: 18
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: List.of, Set.of and Map.of build collections that cannot be changed at all — every method that would modify one throws UnsupportedOperationException. They are the right default for anything you only read, and for anything you hand to code you do not control.
faq:
  - question: Why does add throw instead of failing to compile?
    answer: Because an immutable list is still a List, and List declares add. The type system cannot express "a list without add" without splitting the interface in two, so the library chose one interface and a run-time refusal. It is a known trade-off, not an oversight.
  - question: Does Set.of really change order between runs?
    answer: Yes, deliberately. The immutable collections mix a per-JVM random value into their layout so that nobody can depend on an order they were never promised. Two runs of the same program can print the same set differently.
  - question: What is the difference between unmodifiable and immutable?
    answer: An unmodifiable view wraps a collection you can still change through the original reference, so the view changes too. An immutable copy took the contents once and cannot be affected by anything afterwards. Only the second is safe to hand out.
  - question: Can List.of hold null?
    answer: No. It rejects null elements with a NullPointerException when you build it, which is deliberate — a null in a collection is almost always a bug, and failing at construction is easier to diagnose than failing at use.
  - question: How do I make a mutable list from an immutable one?
    answer: Pass it to a constructor — new ArrayList<>(List.of("a", "b")). That copies the contents into a new growable list, which is what you want whenever you need to build something up before sharing it.
---

`List.of`, `Set.of` and `Map.of` build collections that cannot be changed. Not
"should not" — cannot.

```java Fixed.java
import java.util.List;

public class Fixed {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "cy");

        System.out.println(names);
        System.out.println(names.size());
        System.out.println(names.get(1));
        System.out.println(names.contains("cy"));
    }
}
```

```output
[ana, bo, cy]
3
bo
true
```

Reading works exactly as it does on an `ArrayList`. Writing does not:

```java Fixed.java
import java.util.List;

public class Fixed {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "cy");

        names.add("dee");
    }
}
```

```output
Exception in thread "main" java.lang.UnsupportedOperationException
	at java.base/java.util.ImmutableCollections.uoe(ImmutableCollections.java:142)
	at java.base/java.util.ImmutableCollections$AbstractImmutableCollection.add(ImmutableCollections.java:147)
	at Fixed.main(Fixed.java:7)
[exit status 1]
```

The exception carries no message at all — `uoe()` in the trace is the library's
one-line helper for throwing it — so the trace is the whole diagnosis. The useful
frame is the bottom one, and the class name in the middle, `ImmutableCollections`,
tells you which kind of list you are holding.

This fails at **run time**, not compile time, and that is a deliberate trade-off
rather than an oversight. An immutable list is still a `List`, and `List` declares
`add`; expressing "a list without `add`" in the type system would mean splitting
the interface in two and rewriting every method signature that accepts a list.
The library chose one interface and a run-time refusal.

## The order is not yours to rely on

A `List` keeps the order you gave it. A `Set` and a `Map` do not promise any
order at all — and the immutable ones go further than that:

```java Unordered.java
import java.util.Map;
import java.util.Set;

public class Unordered {
    public static void main(String[] args) {
        System.out.println(Set.of("a", "b", "c", "d", "e"));
        System.out.println(Map.of("one", 1, "two", 2, "three", 3));
    }
}
```

There is no output block under that example, and the reason is the lesson.

Run it four times and you get four different orders — `[d, e, a, b, c]`, then
`[e, d, c, b, a]`, then `[b, c, d, e, a]`, and so on. The immutable collections
mix a random value, chosen once when the JVM starts, into the layout they use.
Nobody can therefore write code that depends on an order they were never
promised, because the order is not even stable between two runs of the same
program on the same machine.

Every example on this site is executed on every build and compared with the
output printed on the page, so an example whose output changes on every run cannot be
published with one. Rather than quietly leave the example out, the page shows it
and says why there is nothing to compare: this is the single most useful thing to
know about `Set.of` and `Map.of`.

When you need a stable order, ask for one:

```java Unordered.java
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

public class Unordered {
    public static void main(String[] args) {
        Set<String> letters = Set.of("c", "a", "e", "b", "d");
        Map<String, Integer> counts = Map.of("one", 1, "two", 2, "three", 3);

        System.out.println(new TreeSet<>(letters));
        System.out.println(new TreeMap<>(counts));
        System.out.println(letters.size() + " letters, " + counts.get("two"));
    }
}
```

```output
[a, b, c, d, e]
{one=1, three=3, two=2}
5 letters, 2
```

Sorting is a decision you made, so it is stable and checkable. `size()` and
`get()` never depended on order in the first place.

## Why it works

An immutable collection is a different class, not a flag on the usual one.
`List.of` returns an instance of a small private class inside
`java.util.ImmutableCollections` whose mutating methods all call the same
`uoe()` helper you saw in the trace above.

Because the contents can never change, these classes can do things `ArrayList`
cannot: store exactly as many slots as needed with no spare capacity, skip the
modification counter that `ArrayList` keeps for fail-fast iteration, and be
shared between any number of threads with no synchronisation at all.

It also refuses `null` outright:

```java Nulls.java
import java.util.List;

public class Nulls {
    public static void main(String[] args) {
        List<String> ok = List.of("ana", "bo");
        System.out.println(ok);

        List<String> bad = List.of("ana", null);
        System.out.println(bad);
    }
}
```

```output
[ana, bo]
Exception in thread "main" java.lang.NullPointerException
	at java.base/java.util.Objects.requireNonNull(Objects.java:233)
	at java.base/java.util.ImmutableCollections$List12.<init>(ImmutableCollections.java:571)
	at java.base/java.util.List.of(List.java:954)
	at Nulls.main(Nulls.java:8)
[exit status 1]
```

It fails when the list is **built**, not when the null is later used. A null
sitting in a collection is almost always a bug, and a stack trace pointing at the
line that put it there is far easier to act on than a `NullPointerException`
thrown an hour later in unrelated code.

## Unmodifiable is not immutable

This distinction matters more than the words suggest, and it is the one that
causes real bugs:

```java Views.java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Views {
    public static void main(String[] args) {
        List<String> original = new ArrayList<>(List.of("ana", "bo"));

        List<String> view = Collections.unmodifiableList(original);
        List<String> copy = List.copyOf(original);

        original.add("cy");

        System.out.println("original " + original);
        System.out.println("view     " + view);
        System.out.println("copy     " + copy);
    }
}
```

```output
original [ana, bo, cy]
view     [ana, bo, cy]
copy     [ana, bo]
```

The view changed. `Collections.unmodifiableList` does not copy anything — it
wraps the original and refuses writes *through the wrapper*, while anyone holding
the original can still change what the wrapper shows. It protects you from the
caller; it does not protect the caller from you.

`List.copyOf` took the contents once and is unaffected by anything that happens
to `original` afterwards. That is the one to hand out.

The same trap appears with `Arrays.asList`, which is a fixed-size view over the
array rather than a copy of it:

```java Views.java
import java.util.Arrays;
import java.util.List;

public class Views {
    public static void main(String[] args) {
        String[] array = {"x", "y"};
        List<String> list = Arrays.asList(array);

        list.set(0, "written through");
        System.out.println(Arrays.toString(array));

        array[1] = "and back again";
        System.out.println(list);

        list.add("z");
    }
}
```

```output
[written through, y]
[written through, and back again]
Exception in thread "main" java.lang.UnsupportedOperationException
	at java.base/java.util.AbstractList.add(AbstractList.java:155)
	at java.base/java.util.AbstractList.add(AbstractList.java:113)
	at Views.main(Views.java:15)
[exit status 1]
```

Three behaviours in one object: `set` writes through to the array, a change to the
array shows up in the list, and `add` throws because the array's length cannot
change. `Arrays.asList` is a bridge between the two worlds rather than a
collection in its own right, and it is why `new ArrayList<>(Arrays.asList(...))`
is such a common sight — that is the version that copies.

## Getting a mutable list back

```java Growing.java
import java.util.ArrayList;
import java.util.List;

public class Growing {
    public static void main(String[] args) {
        List<String> fixed = List.of("ana", "bo");
        List<String> growable = new ArrayList<>(fixed);

        growable.add("cy");

        System.out.println(fixed);
        System.out.println(growable);
    }
}
```

```output
[ana, bo]
[ana, bo, cy]
```

The constructor copies the contents, and the two lists then have nothing to do
with each other.

## Common mistakes

**Calling `add` on `List.of(...)`.** It compiles and throws. If you need to build
something up, start with an `ArrayList`.

**Printing a `Set.of` or `Map.of` and depending on the order.** It changes between
runs on purpose. Sort it, or use `LinkedHashMap` when insertion order is part of
the result.

**Handing out `Collections.unmodifiableList(internal)` and calling it immutable.**
The caller cannot change it; you still can, and they will see it.

**Expecting `Arrays.asList` to be a copy.** It is a view over the array, and
writes go both ways.

**Putting `null` in a `List.of`.** It throws when built. `Arrays.asList` and
`ArrayList` both accept nulls, which is sometimes why code is written that way.

**Assuming immutable means deeply immutable.** `List.of(order)` cannot be
re-pointed at a different order, and the `Order` object inside it can still be
changed by anyone holding it.

## Practice

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<StringBuilder> parts = List.of(new StringBuilder("ana"));

        parts.get(0).append(" and bo");

        System.out.println(parts);
    }
}
```

<details><summary>The list is immutable. Does the append work?</summary>

```output
[ana and bo]
```

Yes. The list is immutable; the objects inside it are not.

`List.of` guarantees that the list always holds that one `StringBuilder` and
will never hold a different one. It says nothing whatsoever about what that
builder contains, because it is a separate object with its own mutable state.

This is called shallow immutability, and it is the default everywhere in Java. A
collection of records or strings is effectively deeply immutable because those
elements cannot change either; a collection of mutable objects is a fixed set of
doors into things that can.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<String> internal = new ArrayList<>(List.of("ana"));
        List<String> published = Collections.unmodifiableList(internal);

        try {
            published.add("bo");
        } catch (UnsupportedOperationException e) {
            System.out.println("caller cannot add");
        }

        internal.add("bo");
        System.out.println("published is now " + published);
    }
}
```

<details><summary>Who is actually protected here?</summary>

```output
caller cannot add
published is now [ana, bo]
```

Only you. The caller holding `published` cannot add to it, and the moment you add
to `internal` their list changed under them — with no event, no copy and no way
for them to have noticed.

If the point is to hand out something safe, `List.copyOf(internal)` is the call
you wanted. Use the unmodifiable wrapper when you want a cheap read-only window
onto data that is *expected* to change, and say so in the method's name.

</details>
