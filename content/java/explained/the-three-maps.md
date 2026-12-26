---
title: "Java: HashMap vs LinkedHashMap vs TreeMap"
description: Three classes with one interface, differing only in iteration order and cost — and the two things TreeMap can do that neither of the others can.
kind: concept
track: java
slug: the-three-maps
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: HashMap promises no order, LinkedHashMap keeps insertion order, and TreeMap keeps keys sorted. Pick HashMap unless the output order matters, and TreeMap when you need ranges or the smallest and largest key.
related:
  - arraylist-vs-linkedlist
  - equals-vs-double-equals
faq:
  - question: What order does a HashMap really use?
    answer: One derived from the keys' hash codes and the current table size. It is neither insertion nor sorted order, and the contract promises nothing, so it may change when the map grows.
  - question: Is LinkedHashMap much slower?
    answer: No. It is a HashMap with a linked list threaded through the entries, so lookups cost the same and each entry carries two extra references.
  - question: When do I actually need TreeMap?
    answer: When you need the keys sorted, or a range of them — headMap, tailMap, firstKey, floorKey. Sorting a HashMap's keys once is cheaper if you only need it at the end.
  - question: Can they hold a null key?
    answer: HashMap and LinkedHashMap allow one. TreeMap does not, because sorting means comparing, and null cannot be compared.
  - question: What does a TreeMap require of its keys?
    answer: That they are comparable — either the key type implements Comparable, or you pass a Comparator to the constructor. A HashMap needs equals and hashCode instead.
---

Three classes, one `Map` interface, and the same methods. They differ in what
order they iterate in, and in what that costs.

```java Three.java
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Three {
    static void fill(Map<String, Integer> map) {
        for (String word : List.of("delta", "alpha", "charlie", "bravo")) {
            map.put(word, word.length());
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> linked = new LinkedHashMap<>();
        Map<String, Integer> sorted = new TreeMap<>();
        Map<String, Integer> hashed = new HashMap<>();

        fill(linked);
        fill(sorted);
        fill(hashed);

        System.out.println("LinkedHashMap " + linked);
        System.out.println("TreeMap       " + sorted);
        System.out.println("HashMap       " + hashed.size() + " entries, bravo is " + hashed.get("bravo"));
    }
}
```

```output
LinkedHashMap {delta=5, alpha=5, charlie=7, bravo=5}
TreeMap       {alpha=5, bravo=5, charlie=7, delta=5}
HashMap       4 entries, bravo is 5
```

`LinkedHashMap` gave back the order they went in. `TreeMap` sorted them.

The `HashMap` is printed through `size()` and `get()` rather than whole,
deliberately: its order is not promised, so publishing one would teach something
the contract does not guarantee.

## The comparison

| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Order | none promised | insertion | sorted by key |
| Lookup cost | constant | constant | grows with size |
| Extra memory | none | two references per entry | a tree node per entry |
| Null key | one allowed | one allowed | **not allowed** |
| Keys need | `equals`, `hashCode` | `equals`, `hashCode` | to be comparable |
| Range queries | no | no | **yes** |

## What HashMap order actually is

```java Ordering.java
import java.util.HashMap;
import java.util.Map;

public class Ordering {
    public static void main(String[] args) {
        Map<Integer, String> byId = new HashMap<>();

        for (int id : new int[]{5, 3, 1, 4, 2}) {
            byId.put(id, "user" + id);
        }

        System.out.println(byId);
    }
}
```

```output
{1=user1, 2=user2, 3=user3, 4=user4, 5=user5}
```

Inserted 5, 3, 1, 4, 2, and printed 1 to 5. Nothing sorted anything.

`Integer.hashCode()` returns the number itself, so each small key lands in the
bucket with its own index, and reading the buckets in order happens to read the
keys in order.

Change the keys to strings and the order looks arbitrary. Grow the map past a
resize and it changes again. That "happens to" is why the contract promises
nothing.

## What TreeMap can do that the others cannot

```java Ranges.java
import java.util.TreeMap;

public class Ranges {
    public static void main(String[] args) {
        TreeMap<Integer, String> events = new TreeMap<>();
        events.put(10, "opened");
        events.put(20, "paid");
        events.put(30, "packed");
        events.put(40, "shipped");

        System.out.println(events.firstKey() + " " + events.lastKey());
        System.out.println(events.floorKey(25) + " " + events.ceilingKey(25));
        System.out.println(events.headMap(30));
        System.out.println(events.tailMap(30));
        System.out.println(events.subMap(20, 40));
        System.out.println(events.descendingMap());
    }
}
```

```output
10 40
20 30
{10=opened, 20=paid}
{30=packed, 40=shipped}
{20=paid, 30=packed}
{40=shipped, 30=packed, 20=paid, 10=opened}
```

This is the real reason to reach for a `TreeMap`.

`floorKey(25)` is the largest key not above 25; `ceilingKey(25)` is the smallest
not below it. That pair answers "which event was in effect at time 25" in one
call, and a `HashMap` cannot answer it at all.

`headMap`, `tailMap` and `subMap` are views of a range, and they follow the same
half-open rule as everything else: `subMap(20, 40)` includes 20 and excludes 40.

## Sorting a HashMap instead

If you only need the order at the end, sorting once is cheaper than a `TreeMap`
throughout.

```java Sorting.java
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Sorting {
    public static void main(String[] args) {
        Map<String, Integer> counts = new HashMap<>();
        counts.put("delta", 5);
        counts.put("alpha", 12);
        counts.put("charlie", 7);

        System.out.println(new TreeMap<>(counts));

        Map<String, Integer> byValue = counts.entrySet().stream()
                .sorted(Map.Entry.comparingByValue())
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue,
                        (a, b) -> a, LinkedHashMap::new));

        System.out.println(byValue);
    }
}
```

```output
{alpha=12, charlie=7, delta=5}
{delta=5, charlie=7, alpha=12}
```

`new TreeMap<>(counts)` sorts by key in one line.

Sorting by **value** needs the stream, and the last two arguments to `toMap`
matter: `(a, b) -> a` says what to do with a duplicate key, and
`LinkedHashMap::new` keeps the sorted order. Without that fourth argument the
result would be a `HashMap` and the sorting would be thrown away.

## The null key

```java Nulls.java
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;

public class Nulls {
    public static void main(String[] args) {
        Map<String, Integer> hashed = new HashMap<>();
        hashed.put(null, 1);
        System.out.println("HashMap accepted a null key: " + hashed.get(null));

        Map<String, Integer> sorted = new TreeMap<>();
        try {
            sorted.put(null, 1);
        } catch (NullPointerException e) {
            System.out.println("TreeMap refused a null key");
        }

        sorted.put("ana", 1);
        System.out.println(sorted);
    }
}
```

```output
HashMap accepted a null key: 1
TreeMap refused a null key
{ana=1}
```

A `HashMap` stores a null key in bucket zero without calling `hashCode` on it. A
`TreeMap` has to compare the key against another to place it, and `null` cannot
be compared.

Using that freedom makes a map that cannot later be swapped for a `TreeMap`,
which is a small reason to avoid null keys regardless.

## Which to use

- **`HashMap`** unless you need an order. It is the default.
- **`LinkedHashMap`** when the output should match the input, or for a
  predictable order in a log or a report.
- **`TreeMap`** when the keys should be sorted, or when you need ranges,
  `firstKey`, `floorKey` and the rest.

:::keypoints
- All three implement `Map`; only order and cost differ.
- `HashMap` order comes from hash codes and is not promised.
- `LinkedHashMap` costs two references per entry and keeps insertion order.
- `TreeMap` adds ranges and nearest-key lookups, and refuses a null key.
- Sorting a `HashMap` once at the end is cheaper than a `TreeMap` throughout.
:::
