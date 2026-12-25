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
answer: A Set holds each distinct value once and ignores an attempt to add a duplicate. It answers membership without searching, which turns a "compare everything with everything" loop into a single pass.
faq:
  - question: How does a Set know two things are the same?
    answer: By hashCode and equals. The hash code picks the bucket and equals confirms the match. String, Integer, enums and records all work already.
  - question: Does add tell me whether it worked?
    answer: Yes. It returns true when the element was new and false when it was already there, which is a neat way to spot a first duplicate.
  - question: What order does a HashSet iterate in?
    answer: One that comes from hash codes, and it is not promised. LinkedHashSet keeps insertion order and TreeSet keeps them sorted.
  - question: When is a Set better than a List?
    answer: Whenever the question is membership rather than position. contains on a list checks every element; on a set it is one lookup.
  - question: Can a Set hold null?
    answer: A HashSet and a LinkedHashSet allow one. TreeSet rejects it, because sorting means comparing.
---

A `Set` holds each distinct value once. Adding something already there does
nothing.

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

Three calls to `add`, two elements. The third returned `false` rather than
throwing or replacing.

| | `List` | `Set` |
| --- | --- | --- |
| `contains` | Searches every element | **One step** |
| Duplicates | Allowed | Dropped |
| Positions | Yes | No |

**Which set?**

| Implementation | Order | Allows null |
| --- | --- | --- |
| `HashSet` | **None** | Yes |
| `LinkedHashSet` | Insertion | Yes |
| `TreeSet` | Sorted | **No** — throws |

## Finding duplicates

"Have I seen this before" is what a set is for.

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

The duplicates go into a `List` rather than a set, so they keep the order they
were found in.

## Order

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

`TreeSet` keeps them sorted and adds `first`, `last`, `headSet` and `tailSet`.
Those live on `TreeSet` rather than on `Set`, so the variable has to be declared
as the concrete type to reach them.

A plain `HashSet` promises no order. With small whole numbers it comes out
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

Inserted 9, 4, 7, 4 and printed 4, 7, 9. Not insertion order, and sorted only by
coincidence of how the buckets are numbered.

Use strings and the order looks arbitrary. Add enough elements to force a resize
and it changes again.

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

- `retainAll` is intersection
- `addAll` is union
- `removeAll` is difference

All three modify the set they are called on and return only a boolean. So the
copy on each line is not decoration — it is the only reason `monday` survived.

## Why it works

A `HashSet` is a `HashMap` with the values thrown away. Each element is a key, so
the bucket arithmetic answers `contains` without a search.

That is the whole performance argument, and it is a big one.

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

Identical answers. What the output cannot show is that the first loop did about
two hundred million comparisons and the second did twenty thousand lookups. You
feel that as a pause rather than read it as a number.

The rule is simpler than the arithmetic: **`contains` on a `List` searches, and
`contains` on a `Set` does not.** Any loop containing `list.contains(...)` over
growing data is quadratic, and moving the data into a set usually fixes it.

Membership needs `hashCode` and `equals` to agree: two equal objects must return
the same hash code, or the set files them in different buckets and never notices.
Strings, boxed numbers, enums and records satisfy that already.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `List` to answer membership | `contains` searches every element | A `Set` |
| Relying on `HashSet` order | There is none | `LinkedHashSet` or `TreeSet` |
| Expecting `add` to replace | It keeps the existing element and returns `false` | Remove, then add |
| Elements without `equals`/`hashCode` | The set holds duplicates that look identical | Implement both, or use a `record` |
| Changing an element after adding it | It becomes unreachable | Use immutable elements |
| `retainAll` expecting a new set | It modifies the receiver | Copy first |
| A null in a `TreeSet` | `NullPointerException` | `HashSet`, or filter nulls |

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

Two elements, because the duplicate `java` was dropped on the way in.

`added` is `false` because `jvm` was already there.

`contains("JAVA")` is `false` because `equals` on a `String` is case-sensitive. A
set has no notion of "nearly the same", so normalise the case before adding.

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

`Set.copyOf` did two things: it dropped the duplicate, and it copied rather than
wrapped. So adding to the list afterwards left the set alone.

A view would have reported 3.

Note that the size is printed rather than the set itself, because `Set.copyOf`
returns one of the immutable sets whose order changes between runs.

</details>

:::keypoints
- The reason to pick a `Set` is `contains` — one step instead of a scan.
- `add` returns `false` when the element was already there, and changes nothing.
- Elements must implement `equals` and `hashCode`, and should be immutable.
- `retainAll`, `removeAll` and `addAll` modify the receiver in place.
- `TreeSet` sorts and rejects null; `HashSet` has no order at all.
:::
