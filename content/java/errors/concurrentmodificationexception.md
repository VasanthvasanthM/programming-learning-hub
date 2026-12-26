---
title: "Java: ConcurrentModificationException"
description: Why removing from a list while looping over it throws, the one position where it silently does not, and the three correct ways to remove.
kind: error
track: java
slug: concurrentmodificationexception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A collection changed while a loop was reading it. No threads are involved — one thread can do this to itself. Use removeIf, an explicit Iterator, or collect the changes and apply them after the loop.
related:
  - arrayindexoutofbounds
  - unsupportedoperationexception
faq:
  - question: Why does the name mention concurrency?
    answer: It means "modified while being iterated", which one thread can do to itself. Actual threads are a separate problem with the same cure.
  - question: Why did my removal not throw?
    answer: Because removing the second-to-last element ends the loop before the check runs. It passes silently and skips an element, which is worse.
  - question: Is removeIf always the answer?
    answer: For removals by a condition, yes. If you need to add or replace during the walk, use a ListIterator, which supports both safely.
  - question: Does it happen with a Map?
    answer: Yes — changing a map while iterating its keySet or entrySet throws the same exception. Use entrySet with an iterator, or values().removeIf.
  - question: Can I just copy the list first?
    answer: Yes, looping over a copy and changing the original works. It costs a copy, and removeIf is clearer for the common case.
---

```java App.java
import java.util.ArrayList;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        for (String name : names) {
            if (name.equals("ana")) {
                names.remove(name);
            }
        }

        System.out.println(names);
    }
}
```

```output
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1095)
	at java.base/java.util.ArrayList$Itr.next(ArrayList.java:1049)
	at App.main(App.java:8)
[exit status 1]
```

The name mentions concurrency and there is not a thread in sight. It means
**modified while being iterated**, which one thread can perfectly well do to
itself.

The exception carries no message. The trace is the diagnosis: `Itr.next` is the
loop asking for the next element, and `checkForComodification` is the check that
refused.

## Why it happens

An enhanced for loop is an iterator underneath. The iterator remembers how many
structural changes the list had when it started, and compares that count on every
`next()`.

A change it did not make means the positions it is holding are no longer
trustworthy, so it refuses to continue rather than silently skipping or repeating
an element.

## The case that does not throw

This is the part worth knowing, because it is the dangerous one.

```java App.java
import java.util.ArrayList;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        for (String name : names) {
            System.out.println("visiting " + name);
            if (name.equals("bo")) {
                names.remove(name);
            }
        }

        System.out.println(names);
    }
}
```

```output
visiting ana
visiting bo
[ana, cy]
```

No exception, the right answer, and `cy` was never visited.

The check lives in `next()`, and `next()` was never called again. The loop asks
whether its position has reached the size: after visiting `bo` the position was
2, and the removal had just brought the size down to 2 as well. The loop
concluded it had finished.

So removing the **second-to-last** element passes silently and skips one. Code
that relies on getting this exception is relying on where the element happened to
sit.

## Fix 1 · removeIf

```java App.java
import java.util.ArrayList;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee"));

        names.removeIf(name -> name.length() == 2);

        System.out.println(names);
    }
}
```

```output
[ana, dee]
```

One line, no loop, and it removes every match rather than the first. This is the
answer for the common case.

## Fix 2 · an explicit Iterator

```java App.java
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee"));

        Iterator<String> iterator = names.iterator();
        while (iterator.hasNext()) {
            String name = iterator.next();
            if (name.startsWith("c")) {
                iterator.remove();
            }
        }

        System.out.println(names);
    }
}
```

```output
[ana, bo, dee]
```

`iterator.remove()` removes through the iterator, so the iterator knows about the
change and its count stays correct.

A `ListIterator` goes further and can `add` and `set` during the walk, which is
the answer when you need to replace rather than remove.

## Fix 3 · collect, then apply

```java App.java
import java.util.ArrayList;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee"));
        List<String> toRemove = new ArrayList<>();

        for (String name : names) {
            if (name.contains("e")) {
                toRemove.add(name);
            }
        }

        names.removeAll(toRemove);
        System.out.println(names);
    }
}
```

```output
[ana, bo, cy]
```

Two passes, and nothing changes during the first. This is the shape to use when
deciding what to remove needs more than a one-line condition.

## Maps throw it too

```java App.java
import java.util.LinkedHashMap;
import java.util.Map;

public class App {
    public static void main(String[] args) {
        Map<String, Integer> stock = new LinkedHashMap<>();
        stock.put("apples", 3);
        stock.put("pears", 0);
        stock.put("plums", 7);

        try {
            for (String key : stock.keySet()) {
                if (stock.get(key) == 0) {
                    stock.remove(key);
                }
            }
        } catch (java.util.ConcurrentModificationException e) {
            System.out.println("threw: " + e.getClass().getSimpleName());
        }

        stock.values().removeIf(count -> count == 0);
        System.out.println(stock);

        stock.entrySet().removeIf(entry -> entry.getValue() > 5);
        System.out.println(stock);
    }
}
```

```output
threw: ConcurrentModificationException
{apples=3, plums=7}
{apples=3}
```

`keySet()`, `values()` and `entrySet()` are all views onto the map, so iterating
one while changing the map throws.

`values().removeIf(...)` and `entrySet().removeIf(...)` both remove **entries**
from the map, which is the neat way to filter one in place.

## How to fix it, in 20 seconds

1. Find the loop that changes the collection it is walking.
2. Removing by a condition? Use `removeIf`.
3. Need the index or to replace? Use a `ListIterator`.
4. Complicated decision? Collect into a second list and `removeAll` afterwards.
5. A map? Use `values().removeIf` or `entrySet().removeIf`.

:::keypoints
- It means modified while being iterated, not threads.
- The exception has no message — the trace tells you it came from `Itr.next`.
- Removing the second-to-last element passes silently and skips one.
- `removeIf` for conditions, `ListIterator` for replacing, two passes for
  anything complicated.
:::
