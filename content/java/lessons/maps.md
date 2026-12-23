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
answer: A Map stores values under keys and finds one again in effectively constant time. A missing key returns null rather than throwing, which is convenient until the value is a number and unboxing it throws a NullPointerException instead.
faq:
  - question: What order does a HashMap iterate in?
    answer: An order derived from the keys' hash codes, which is neither insertion order nor sorted order and is not promised by the contract. Use LinkedHashMap for insertion order or TreeMap for sorted order; never depend on what a HashMap happens to do.
  - question: Why did my map lookup return null when the key is there?
    answer: Most often because the key object was changed after being put in. A map files an entry by the hash code the key had at the time, so changing the key moves it out from under its own filing position and it can no longer be found.
  - question: What can be a key?
    answer: Anything with sensible equals and hashCode methods. String, Integer, enum constants and records all qualify out of the box. A class you wrote qualifies only once you have overridden both, which lesson 40 covers.
  - question: How do I count things with a map?
    answer: With merge — counts.merge(word, 1, Integer::sum) — which inserts 1 the first time and adds to the existing value afterwards. It replaces the usual containsKey, get, put dance with one line.
  - question: Can a map hold a null key?
    answer: A HashMap allows one null key and any number of null values. TreeMap rejects a null key because it has to compare keys to sort them, and Map.of rejects nulls entirely.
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

`put` with an existing key **replaces** rather than adding, which is why the size
is 2 after three calls. A map holds each key once.

The angle brackets name both types: `Map<String, Integer>` is keyed by `String`
and holds `Integer`. As with lists, the values must be objects, so a count is an
`Integer` and autoboxing hides the difference most of the time.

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

`get` returns `null` for a key that is not there. That is pleasant in a condition
and dangerous in arithmetic: assigning the result to an `int` has to unbox it, so
`null` becomes a `NullPointerException` on a line that does not mention null at
all.

Read the message — it is doing a lot of work. *Cannot invoke
`java.lang.Integer.intValue()` because the return value of
`java.util.Map.get(Object)` is null* names the unboxing call the compiler
inserted, and names the map lookup as the source. Java 14 and later generate
these from the bytecode, which is why the explanation is so specific.

`getOrDefault` is the fix, and it is almost always what you meant.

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

`merge(key, 1, Integer::sum)` means "put 1 if absent, otherwise combine the old
value with 1 using sum". It replaces the `containsKey` / `get` / `put` sequence
that this problem used to need, and cannot get the absent case wrong.

`computeIfAbsent` does the same job for maps of collections:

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

The lambda runs only when the key is missing, so each list is created exactly
once and `add` is called on whichever list is now there.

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

`entrySet` is the one to use when you need both halves: asking for the keys and
then calling `get` on each is two lookups per entry instead of none.

## Why it works

A `HashMap` keeps an array of buckets. To store a key it calls the key's
`hashCode()`, mixes the result, and uses the low bits as an index into that
array — so finding an entry again is arithmetic plus a short scan of one bucket,
rather than a search. That is what "effectively constant time" means here: the
cost does not grow with the number of entries.

Two consequences follow directly, and both surprise people.

**The iteration order comes from the hash codes**, not from you:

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

Inserted 5, 3, 1, 4, 2 and printed 1, 2, 3, 4, 5. Nothing sorted anything:
`Integer.hashCode()` returns the number itself, so the bucket index of each small
key is the key, and reading the buckets in order happens to read the keys in
order.

That "happens to" is the entire point. The order is a side effect of this
implementation and these keys — change the keys to strings and it looks random,
grow the map past a resize and it changes again. The `Map` contract promises no
order whatsoever, so an order you observed is not an order you may rely on.

**A key must not change after it goes in.** The entry is filed by the hash code
the key had at the time:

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

The entry is still in the map — the size says so — and is now unreachable through
the very object that was used to store it. Adding `"b"` changed the list's hash
code, so the map looks in a different bucket and finds nothing. Nothing throws,
nothing warns.

This is why `String`, `Integer`, enum constants and records make good keys: they
cannot change. Use a mutable object as a key only if you never modify it
afterwards, and prefer not to.

## Choosing the map

Three implementations, same interface, different order:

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

`LinkedHashMap` keeps insertion order by threading a linked list through the
entries. `TreeMap` keeps keys sorted by comparing them, which costs a comparison
per step instead of a hash. The `HashMap` is printed only through `size()` and
`get()` — deliberately, because printing it whole would publish an order the
contract does not promise, and this page is not willing to teach that.

Pick `HashMap` unless you need an order. Pick `LinkedHashMap` when the output
should match the input. Pick `TreeMap` when it should be sorted.

## Common mistakes

**Unboxing a missing key.** `int n = map.get(k)` throws when `k` is absent. Use
`getOrDefault`.

**Relying on `HashMap` order.** It is not insertion order, not sorted, and not
promised. Use `LinkedHashMap` or `TreeMap` and say what you meant.

**Changing a key after inserting it.** The entry stays and becomes unfindable.

**Using a class without `equals` and `hashCode` as a key.** Every instance is
then a different key, even two that look identical, so lookups with a freshly
built key always miss.

**Calling `get` inside a `keySet` loop.** Use `entrySet` and read both halves at
once.

**Putting into a `Map.of(...)`.** It is immutable and throws
`UnsupportedOperationException`.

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

`ana` was counted twice and `bo` once, and the map holds two entries rather than
three, because the second `ana` replaced the first entry instead of adding one.

Note that this version is printed through `get` and `size` rather than by
printing the map, so the claim does not depend on iteration order. `merge(name,
1, Integer::sum)` does the same job in one call.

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

Yes — one of them. A `HashMap` stores a null key in bucket zero without calling
`hashCode` on it, and allows any number of null values besides.

`TreeMap` cannot, because sorting means comparing the key against another, and
`null` has nothing to compare. `Map.of` rejects nulls on principle. So this
particular freedom belongs to `HashMap` alone, and leaning on it makes a map that
cannot later be swapped for either of the others.

</details>
