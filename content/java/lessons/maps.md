---
title: Java Map and HashMap
description: Looking values up by key, why a missing key gives you null rather than an error, and the three map types that differ only in what order they iterate in.
kind: lesson
track: java
block: C · Data structures
order: 19
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A Map stores values under keys and finds one again without searching. A missing key returns null rather than throwing, which is fine in a condition and dangerous in arithmetic.
faq:
  - question: What order does a HashMap iterate in?
    answer: An order that comes from the keys' hash codes. It is neither insertion order nor sorted order, and it is not promised. Use LinkedHashMap or TreeMap instead.
  - question: Why did my lookup return null when the key is there?
    answer: Most often because the key object was changed after being put in. The map filed it by the hash code it had at the time.
  - question: What can be a key?
    answer: Anything with sensible equals and hashCode. String, Integer, enum constants and records all work. Your own class works once you have written both.
  - question: How do I count things with a map?
    answer: With merge — counts.merge(word, 1, Integer::sum). It inserts 1 the first time and adds afterwards, in one line.
  - question: Can a map hold a null key?
    answer: A HashMap allows one null key and any number of null values. TreeMap rejects it, and Map.of rejects nulls entirely.
---

A `Map` stores values under keys, and looks one up again without searching.

```java Stock.java
import java.util.HashMap;
import java.util.Map;

public class Stock {
    public static void main(String[] args) {
        Map<String, Integer> stock = new HashMap<>();

        stock.put("apples", 3);
        stock.put("pears", 12);
        stock.put("apples", 5);

        System.out.println(stock.get("apples"));
        System.out.println(stock.size());
        System.out.println(stock.containsKey("pears"));
        System.out.println(stock.containsKey("plums"));
    }
}
```

```output
5
2
true
false
```

`put` with an existing key **replaces**. That is why the size is 2 after three
calls — a map holds each key once.

`Map<String, Integer>` names both types: keyed by `String`, holding `Integer`.
The values must be objects, so a count is an `Integer`.

:::syntax
```java
Map<String, Integer> ages = new HashMap<>();
ages.put("ana", 31);
ages.get("mei");                  // null if absent — not an error
ages.getOrDefault("mei", 0);      // your own default
ages.merge(k, 1, Integer::sum);   // counting, in one line
```
:::

**Which map?**

| Implementation | Order | Use when |
| --- | --- | --- |
| `HashMap` | **None** | The default |
| `LinkedHashMap` | Insertion | You need the order back |
| `TreeMap` | Sorted by key | You need sorted keys |

## A missing key is null, not an error

```java Stock.java
import java.util.HashMap;
import java.util.Map;

public class Stock {
    public static void main(String[] args) {
        Map<String, Integer> stock = new HashMap<>();
        stock.put("apples", 3);

        System.out.println(stock.get("plums"));
        System.out.println(stock.getOrDefault("plums", 0));

        int count = stock.get("plums");
        System.out.println(count);
    }
}
```

```output
null
0
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null
	at Stock.main(Stock.java:12)
[exit status 1]
```

`get` returns `null` for a key that is not there.

Assigning that to an `int` has to unwrap it, so `null` becomes a
`NullPointerException` on a line that does not mention null.

Read the message. It names the unwrapping call the compiler inserted
(`Integer.intValue()`) and the map lookup it came from. Java 14 and later
generate these, which is why they are so specific.

`getOrDefault` is the fix, and usually what you meant.

## Counting, the short way

```java Counting.java
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class Counting {
    public static void main(String[] args) {
        Map<String, Integer> counts = new LinkedHashMap<>();

        for (String word : List.of("red", "blue", "red", "green", "red")) {
            counts.merge(word, 1, Integer::sum);
        }

        System.out.println(counts);
    }
}
```

```output
{red=3, blue=1, green=1}
```

`merge(key, 1, Integer::sum)` means: put 1 if the key is absent, otherwise add 1
to what is there.

It replaces the old `containsKey` / `get` / `put` dance, and cannot get the
absent case wrong.

`computeIfAbsent` does the same job for maps of lists:

```java Grouping.java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class Grouping {
    public static void main(String[] args) {
        Map<Integer, List<String>> byLength = new LinkedHashMap<>();

        for (String word : List.of("red", "blue", "cyan", "jade")) {
            byLength.computeIfAbsent(word.length(), key -> new ArrayList<>()).add(word);
        }

        System.out.println(byLength);
    }
}
```

```output
{3=[red], 4=[blue, cyan, jade]}
```

The lambda runs only when the key is missing, so each list is created once.

## Walking a map

```java Walking.java
import java.util.LinkedHashMap;
import java.util.Map;

public class Walking {
    public static void main(String[] args) {
        Map<String, Integer> stock = new LinkedHashMap<>();
        stock.put("apples", 5);
        stock.put("pears", 12);

        for (Map.Entry<String, Integer> entry : stock.entrySet()) {
            System.out.println(entry.getKey() + " -> " + entry.getValue());
        }

        System.out.println(stock.keySet());
        System.out.println(stock.values());

        stock.forEach((name, count) -> System.out.println(name + " x" + count));
    }
}
```

```output
apples -> 5
pears -> 12
[apples, pears]
[5, 12]
apples x5
pears x12
```

Use `entrySet` when you need both halves. Asking for the keys and then calling
`get` on each does two lookups per entry instead of none.

## Why it works

A `HashMap` keeps an array of buckets. To store a key it calls the key's
`hashCode()`, mixes the result, and uses part of it as an index into that array.

Finding an entry again is therefore arithmetic plus a short scan of one bucket,
not a search. The cost does not grow with the number of entries.

Two things follow, and both surprise people.

**The order comes from the hash codes, not from you.**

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

Inserted 5, 3, 1, 4, 2 and printed 1 to 5. Nothing sorted anything:
`Integer.hashCode()` returns the number itself, so each small key lands in the
bucket with its own index, and reading the buckets in order reads the keys in
order.

Change the keys to strings and the order looks arbitrary. Grow the map past a
resize and it changes again. The order is not promised, so do not rely on it.

**A key must not change after it goes in.**

```java Keys.java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Keys {
    public static void main(String[] args) {
        List<String> key = new ArrayList<>(List.of("a"));
        Map<List<String>, String> byKey = new HashMap<>();

        byKey.put(key, "found me");
        System.out.println(byKey.get(key));

        key.add("b");

        System.out.println(byKey.get(key));
        System.out.println(byKey.containsKey(key) + ", size " + byKey.size());
    }
}
```

```output
found me
null
false, size 1
```

The entry is still there — the size says so — and is now unreachable through the
very object used to store it.

Adding `"b"` changed the list's hash code, so the map looks in a different bucket
and finds nothing. Nothing throws and nothing warns.

That is why `String`, `Integer`, enum constants and records make good keys: they
cannot change.

## Choosing the map

Three classes, one interface, different order.

| Class | Order |
|---|---|
| `HashMap` | none promised |
| `LinkedHashMap` | insertion order |
| `TreeMap` | sorted by key |

```java Kinds.java
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Kinds {
    static void fill(Map<String, Integer> map) {
        for (String word : List.of("delta", "alpha", "charlie", "bravo")) {
            map.put(word, word.length());
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> linked = new LinkedHashMap<>();
        Map<String, Integer> sorted = new TreeMap<>();

        fill(linked);
        fill(sorted);

        System.out.println(linked);
        System.out.println(sorted);

        Map<String, Integer> hashed = new HashMap<>();
        fill(hashed);
        System.out.println(hashed.size() + " entries, bravo is " + hashed.get("bravo"));
    }
}
```

```output
{delta=5, alpha=5, charlie=7, bravo=5}
{alpha=5, bravo=5, charlie=7, delta=5}
4 entries, bravo is 5
```

The `HashMap` is printed only through `size()` and `get()`, because printing it
whole would show an order you must not depend on.

Pick `HashMap` unless you need an order.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Unwrapping a missing key | `int n = map.get(k)` throws `NullPointerException` | `getOrDefault(k, 0)` |
| Relying on `HashMap` order | There is none, and it can change | `LinkedHashMap` or `TreeMap` |
| Changing a key after inserting it | The entry stays and becomes unfindable | Use immutable keys |
| A key class without `equals`/`hashCode` | Every instance is a different key, so lookups always miss | Implement both, or use a `record` |
| `get` inside a `keySet` loop | Two lookups per entry | `entrySet()` |
| `put` into a `Map.of(...)` | `UnsupportedOperationException` | `new HashMap<>(Map.of(...))` |

## Practice

```java Practice.java
import java.util.HashMap;
import java.util.Map;

public class Practice {
    public static void main(String[] args) {
        Map<String, Integer> votes = new HashMap<>();

        for (String name : new String[]{"ana", "bo", "ana"}) {
            votes.put(name, votes.getOrDefault(name, 0) + 1);
        }

        System.out.println(votes.get("ana") + " " + votes.get("bo") + " " + votes.size());
    }
}
```

<details><summary>What are the two counts, and how big is the map?</summary>

```output
2 1 2
```

`ana` was counted twice and `bo` once. The map holds two entries, not three,
because the second `ana` replaced the first.

`merge(name, 1, Integer::sum)` does the same job in one call.

</details>

```java Practice.java
import java.util.HashMap;
import java.util.Map;

public class Practice {
    public static void main(String[] args) {
        Map<String, Integer> stock = new HashMap<>();
        stock.put("apples", 3);
        stock.put(null, 99);

        System.out.println(stock.get(null));
        System.out.println(stock.containsKey(null));
        System.out.println(stock.size());
    }
}
```

<details><summary>Can a HashMap really hold a null key?</summary>

```output
99
true
2
```

Yes — one of them. A `HashMap` puts a null key in bucket zero without calling
`hashCode` on it.

`TreeMap` cannot, because sorting means comparing, and `null` has nothing to
compare. `Map.of` rejects nulls too.

So this freedom belongs to `HashMap` alone, and using it makes a map that cannot
later be swapped for either of the others.

</details>

:::keypoints
- A missing key gives `null`, not an error — which throws later when unboxed.
- `getOrDefault` and `merge` remove most of the null handling.
- A key must be immutable and must implement `equals` and `hashCode`.
- `HashMap` has no order; `LinkedHashMap` keeps insertion, `TreeMap` sorts.
- Walk with `entrySet()`, not `keySet()` plus `get`.
:::
