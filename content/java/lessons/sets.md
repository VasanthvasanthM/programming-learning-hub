---
title: Java Set and HashSet
description: The collection that refuses duplicates, how it decides two things are the same, and why it answers "have I seen this" far faster than a list can.
kind: lesson
track: java
block: C · Data structures
order: 20
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A Set holds each distinct value once and silently ignores an attempt to add a duplicate. Membership is answered in effectively constant time, which turns the quadratic "compare everything with everything" loop into a single pass.
faq:
  - question: How does a Set know two things are the same?
    answer: By hashCode and equals, in that order — the hash code picks the bucket and equals confirms the match. For String, Integer, enums and records that works out of the box; for your own classes it works only once you have overridden both.
  - question: Does add tell me whether it worked?
    answer: Yes. add returns true when the element was new and false when it was already present, which is a convenient way to detect the first duplicate without a separate contains call.
  - question: What order does a HashSet iterate in?
    answer: One derived from hash codes, which is neither insertion order nor sorted order and is not promised. LinkedHashSet keeps insertion order and TreeSet keeps them sorted, and either is better than relying on what you observed.
  - question: When is a Set better than a List?
    answer: Whenever the question is membership rather than position. contains on a list scans every element; on a set it is one hash lookup, so the difference grows with the data from unnoticeable to the whole runtime.
  - question: Can a Set hold null?
    answer: A HashSet and a LinkedHashSet allow one null. TreeSet rejects it because sorting means comparing, and Set.of rejects nulls outright.
---

A `Set` holds each distinct value once. Adding something already there does
nothing at all.

```java Unique.java
import java.util.HashSet;
import java.util.Set;

public class Unique {
    public static void main(String[] args) {
        Set<String> seen = new HashSet<>();

        System.out.println(seen.add("ana"));
        System.out.println(seen.add("bo"));
        System.out.println(seen.add("ana"));

        System.out.println(seen.size());
        System.out.println(seen.contains("bo"));
        System.out.println(seen.contains("cy"));
    }
}
```

```output
true
true
false
2
true
false
```

Three calls to `add` and two elements. The third returned `false` rather than
throwing or replacing: `add` reports whether the element was new, which is the
shortest way to spot a first duplicate.

## Finding duplicates

"Have I seen this before" is what a set is for:

```java Duplicates.java
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Duplicates {
    public static void main(String[] args) {
        List<String> entries = List.of("ana", "bo", "ana", "cy", "bo");

        Set<String> seen = new HashSet<>();
        List<String> duplicates = new ArrayList<>();

        for (String entry : entries) {
            if (!seen.add(entry)) {
                duplicates.add(entry);
            }
        }

        System.out.println(duplicates);
        System.out.println(seen.size() + " distinct of " + entries.size());
    }
}
```

```output
[ana, bo]
3 distinct of 5
```

The duplicates are collected into a `List` rather than printed from the set,
because a list keeps the order they were found in and can therefore be published
as a checked claim. That choice is made on every page of this site that touches a
hash-based collection, and the next section is why.

## Order, and what you may rely on

```java Ordering.java
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class Ordering {
    public static void main(String[] args) {
        List<String> words = List.of("delta", "alpha", "charlie", "bravo");

        Set<String> insertion = new LinkedHashSet<>(words);
        TreeSet<String> sorted = new TreeSet<>(words);

        System.out.println(insertion);
        System.out.println(sorted);
        System.out.println(sorted.first() + " ... " + sorted.last());
    }
}
```

```output
[delta, alpha, charlie, bravo]
[alpha, bravo, charlie, delta]
alpha ... delta
```

`LinkedHashSet` keeps the order things were added in, for almost no extra cost.
`TreeSet` keeps them sorted and gains `first`, `last`, `headSet` and `tailSet` in
the bargain — note that those live on `TreeSet` rather than on `Set`, so the
variable has to be declared as the concrete type to reach them.

A plain `HashSet` promises no order. With small integers its order comes out
ascending, because `Integer.hashCode()` returns the number itself:

```java Ordering.java
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Ordering {
    public static void main(String[] args) {
        Set<Integer> numbers = new HashSet<>(List.of(9, 4, 7, 4));

        System.out.println(numbers);
        System.out.println(numbers.size());
    }
}
```

```output
[4, 7, 9]
3
```

Inserted 9, 4, 7, 4 and printed 4, 7, 9 — not insertion order, and sorted only
by coincidence of how the buckets are indexed. Use strings as the elements and
the order looks arbitrary; add enough elements to force a resize and it changes
again. Print a `HashSet` into a log by all means; do not write a test — or a
page — that depends on what came out.

## Set arithmetic

```java Arithmetic.java
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class Arithmetic {
    public static void main(String[] args) {
        Set<String> monday = new TreeSet<>(List.of("ana", "bo", "cy"));
        Set<String> tuesday = new TreeSet<>(List.of("bo", "cy", "dee"));

        Set<String> both = new TreeSet<>(monday);
        both.retainAll(tuesday);

        Set<String> either = new TreeSet<>(monday);
        either.addAll(tuesday);

        Set<String> mondayOnly = new TreeSet<>(monday);
        mondayOnly.removeAll(tuesday);

        System.out.println("intersection " + both);
        System.out.println("union        " + either);
        System.out.println("difference   " + mondayOnly);
        System.out.println("monday still " + monday);
    }
}
```

```output
intersection [bo, cy]
union        [ana, bo, cy, dee]
difference   [ana]
monday still [ana, bo, cy]
```

`retainAll` is intersection, `addAll` is union, `removeAll` is difference. All
three modify the set they are called on and return only a boolean saying whether
anything changed — so the copy on each line above is not decoration, it is the
only reason `monday` survived. A `TreeSet` is used throughout so that the printed
results have a defined order.

## Why it works

A `HashSet` is a `HashMap` with the values thrown away: each element is a key,
and the map's bucket arithmetic answers `contains` without a search.

That is the whole performance argument, and it is a large one:

```java Speed.java
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Speed {
    public static void main(String[] args) {
        int size = 20000;

        List<Integer> list = new ArrayList<>();
        Set<Integer> set = new HashSet<>();
        for (int i = 0; i < size; i++) {
            list.add(i);
            set.add(i);
        }

        int listHits = 0;
        for (int i = 0; i < size; i++) {
            if (list.contains(i)) listHits++;
        }

        int setHits = 0;
        for (int i = 0; i < size; i++) {
            if (set.contains(i)) setHits++;
        }

        System.out.println(listHits + " " + setHits);
    }
}
```

```output
20000 20000
```

Identical answers, and that is all the output can honestly show. What it cannot
show is that the first loop performed on the order of two hundred million
comparisons while the second performed twenty thousand hash lookups — a
difference you feel as a pause rather than read as a number.

There is no timing printed here on purpose. A measured duration differs on every
machine and every run, so it could not be executed and compared on each build the
way every other block on this site is, and an unverifiable number is exactly what
this site refuses to publish.

The rule is simpler than the arithmetic anyway: **`contains` on a `List` scans,
and `contains` on a `Set` does not.** Any loop containing `list.contains(...)`
over data that grows is quadratic, and moving that data into a set usually makes
it linear with no other change.

Membership rests on `hashCode` and `equals` agreeing: two objects that are
`equals` must return the same hash code, or the set files them in different
buckets and never notices they are the same. Strings, boxed numbers, enum
constants and records all satisfy that already. A class of your own satisfies it
once lesson 40 has been applied to it, and not before.

## Common mistakes

**Using a `List` to answer membership.** `contains` scans. Use a `Set`.

**Relying on `HashSet` order.** It is not insertion order and not sorted.
`LinkedHashSet` or `TreeSet` says what you meant.

**Expecting `add` to replace.** Adding an equal element leaves the one already
there and returns `false`.

**Elements without `equals` and `hashCode`.** Every instance is distinct, so the
set happily holds duplicates that look identical.

**Changing an element after adding it.** As with a map key, it was filed by the
hash code it had at the time and is now unreachable.

**Calling `retainAll` expecting a new set.** It modifies the receiver. Copy
first.

**Putting a null in a `TreeSet`.** It throws, because sorting means comparing.

## Practice

```java Practice.java
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Practice {
    public static void main(String[] args) {
        Set<String> tags = new HashSet<>(List.of("java", "jvm", "java"));

        boolean added = tags.add("jvm");

        System.out.println(tags.size());
        System.out.println(added);
        System.out.println(tags.contains("JAVA"));
    }
}
```

<details><summary>Three values went in and one more was added. What are the three lines?</summary>

```output
2
false
false
```

Two elements, because the duplicate `java` was dropped on the way in — a set
built from a list with repeats simply holds fewer things than the list did.

`added` is `false` because `jvm` was already present.

And `contains("JAVA")` is `false` because `equals` on a `String` is
case-sensitive. A set has no notion of "nearly the same", so if case should not
matter, normalise it before adding rather than hoping the set will.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

public class Practice {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "ana"));

        Set<String> unique = Set.copyOf(names);
        System.out.println(unique.size());

        names.add("cy");
        System.out.println(unique.size());
        System.out.println(names.size());
    }
}
```

<details><summary>Set.copyOf took three names with one repeat. Then the list grew.</summary>

```output
2
2
4
```

`Set.copyOf` did two things at once: it dropped the duplicate, leaving two
elements, and it copied rather than wrapped — so adding to the list afterwards
left the set untouched.

That second property is the one worth remembering from lesson 18: a copy is
unaffected by later changes to its source, whereas a view would have reported 3.
Note also that the set's size is printed rather than the set itself, because
`Set.copyOf` returns one of the immutable sets whose iteration order changes
between runs.

</details>
