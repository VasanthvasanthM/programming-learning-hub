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
answer: List.of, Set.of and Map.of build collections that cannot be changed. Every method that would modify one throws UnsupportedOperationException. Use them for anything you only read, and for anything you hand to code you do not control.
faq:
  - question: Why does add throw instead of failing to compile?
    answer: Because an immutable list is still a List, and List declares add. Splitting the interface in two would change every method that accepts a list.
  - question: Does Set.of really change order between runs?
    answer: Yes, on purpose. These collections mix in a random value chosen when the JVM starts, so nobody can depend on an order they were never promised.
  - question: What is the difference between unmodifiable and immutable?
    answer: An unmodifiable view wraps a collection you can still change through the original, so the view changes too. A copy cannot be affected by anything afterwards.
  - question: Can List.of hold null?
    answer: No. It throws when you build it, which is easier to diagnose than a null discovered later.
  - question: How do I make a mutable list from an immutable one?
    answer: Pass it to a constructor — new ArrayList<>(List.of("a", "b")). That copies the contents into a growable list.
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

Reading works exactly as on an `ArrayList`. Writing does not:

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

The exception carries no message, so the trace is the diagnosis. The class name
in the middle, `ImmutableCollections`, tells you which kind of list you hold.

This fails at **run time**, not compile time. An immutable list is still a
`List`, and `List` declares `add`.

| Created by | Can be changed | Order |
| --- | --- | --- |
| `List.of(...)`, `Map.of(...)`, `Set.of(...)` | **No** — throws | Unspecified for `Set`/`Map` |
| `Collections.unmodifiableList(x)` | Not by the holder — **yes by you** | As the original |
| `Arrays.asList(arr)` | A **view** over the array | As the array |
| `new ArrayList<>(...)` | Yes | Insertion |

:::warning
Immutable means the **collection** is fixed. The objects inside it are not.
:::

## The order is not yours to rely on

A `List` keeps the order you gave it. A `Set` and a `Map` promise no order at
all — and the immutable ones go further:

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

There is no output block for that example, because the output changes every time
you run it. Four runs here gave `[d, e, a, b, c]`, then `[e, d, c, b, a]`, then
`[b, c, d, e, a]`, then `[c, d, e, a, b]`.

These classes mix in a random value chosen when the JVM starts. The order is not
stable even between two runs of the same program, so no code can come to depend
on it.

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

Sorting is a decision you made, so it is stable. `size()` and `get()` never
depended on order anyway.

## Why it works

An immutable collection is a different class, not a flag on the usual one.
`List.of` returns a small private class inside `java.util.ImmutableCollections`,
whose modifying methods all call the same `uoe()` helper you saw in the trace.

Because the contents can never change, these classes can:

- store exactly as many slots as needed, with no spare capacity
- skip the modification counter that `ArrayList` keeps for its loops
- be shared between any number of threads with no locking

They also refuse `null` outright:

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

It fails when the list is **built**, not when the null is later used. A trace
pointing at the line that put it there is easier to act on than one thrown an
hour later.

## Unmodifiable is not immutable

This distinction causes real bugs.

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

The view changed.

`Collections.unmodifiableList` copies nothing. It wraps the original and refuses
writes *through the wrapper*, while anyone holding the original can still change
what the wrapper shows.

It protects you from the caller. It does not protect the caller from you.

`List.copyOf` took the contents once. That is the one to hand out.

`Arrays.asList` has the same shape of surprise:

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

Three behaviours in one object:

- `set` writes through to the array
- a change to the array shows up in the list
- `add` throws, because the array's length cannot change

`Arrays.asList` is a bridge, not a collection of its own. That is why
`new ArrayList<>(Arrays.asList(...))` is such a common sight — that version
copies.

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

The constructor copies the contents. The two lists then have nothing to do with
each other.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `add` on `List.of(...)` | Compiles, then throws | Start with an `ArrayList` |
| Depending on the order of `Set.of` or `Map.of` | It changes between runs | `LinkedHashSet`, `TreeMap` |
| Calling `unmodifiableList(internal)` immutable | The caller cannot change it; **you** still can | `List.copyOf(internal)` |
| Expecting `Arrays.asList` to be a copy | It is a view over the array | `new ArrayList<>(Arrays.asList(arr))` |
| `null` in a `List.of` | Throws when built | Filter first |
| Assuming immutable is deep | The elements can still change | Store immutable elements |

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

Yes. The list is immutable; the object inside it is not.

`List.of` guarantees the list always holds that one `StringBuilder`. It says
nothing about what the builder contains.

This is called shallow immutability, and it is the default everywhere in Java. A
list of strings or records is safe all the way down, because those cannot change
either. A list of mutable objects is a fixed set of doors into things that can.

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

Only you. The caller cannot add to `published`, and the moment you add to
`internal` their list changed under them.

To hand out something safe, use `List.copyOf(internal)`.

Use the unmodifiable wrapper only when you want a cheap read-only window onto
data that is *expected* to change, and say so in the method's name.

</details>

:::keypoints
- `List.of`, `Map.of` and `Set.of` are genuinely immutable and throw on change.
- Unmodifiable is a read-only **view**: whoever holds the original can still change it.
- `List.copyOf` snapshots, which is what you want when handing state out.
- The order of `Set.of` and `Map.of` is deliberately unspecified and varies per run.
- Immutability stops at the collection — the objects inside are still mutable.
:::
