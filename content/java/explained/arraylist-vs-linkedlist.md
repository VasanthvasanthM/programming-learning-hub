---
title: "Java: ArrayList vs LinkedList"
description: What each one actually stores, which operations differ and by how much, and why the answer is almost always ArrayList even where the theory says otherwise.
kind: concept
track: java
slug: arraylist-vs-linkedlist
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: An ArrayList holds one array and reads by index instantly. A LinkedList holds separate nodes and has to walk to reach a position. Use ArrayList unless you are adding and removing at the ends, and then use ArrayDeque.
related:
  - array-vs-arraylist
  - the-three-maps
faq:
  - question: Is LinkedList faster at inserting?
    answer: Only once you already hold the position. Inserting at an index means walking there first, which usually costs more than the shift an ArrayList would have done.
  - question: Why is ArrayList faster in practice?
    answer: Because its elements sit together in memory, so a processor reads several at once. A linked list follows a reference per element, and each one can be anywhere.
  - question: When should I use LinkedList?
    answer: Almost never. If you want a queue or a stack, ArrayDeque is faster and clearer. LinkedList is mostly of interest as a Deque implementation.
  - question: What about get(0) on a LinkedList?
    answer: That is fast — it holds references to both ends. It is the middle that is slow, because reaching index n means following n references.
  - question: Do they behave the same?
    answer: Yes. Both implement List, so the methods and results are identical. Only the cost of each operation differs.
---

An `ArrayList` holds **one array**. A `LinkedList` holds **separate nodes**, each
pointing at the next and previous.

```java Same.java
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;

public class Same {
    static void use(List<String> list) {
        list.add("ana");
        list.add("bo");
        list.add(1, "inserted");
        list.remove("ana");

        System.out.println(list.getClass().getSimpleName() + ": " + list
                + " size " + list.size() + " get(0) " + list.get(0));
    }

    public static void main(String[] args) {
        use(new ArrayList<>());
        use(new LinkedList<>());
    }
}
```

```output
ArrayList: [inserted, bo] size 2 get(0) inserted
LinkedList: [inserted, bo] size 2 get(0) inserted
```

Identical behaviour. Both implement `List`, so every method and every result is
the same.

Only the **cost** of each operation differs, which is the whole of this page.

## What each one costs

| Operation | `ArrayList` | `LinkedList` |
| --- | --- | --- |
| `get(i)` | instant | walks to `i` |
| `add(x)` at the end | instant, amortised | instant |
| `add(0, x)` at the front | shifts everything | instant |
| `remove(0)` | shifts everything | instant |
| `add(i, x)` in the middle | walk-free, then shifts | walks to `i`, then instant |
| memory per element | one reference | three references plus an object |

The last row is the one that decides most real cases. Every `LinkedList` element
is a separate object holding the value, the next node and the previous node.

## Walking costs more than shifting

The theory says a linked list inserts in constant time. The catch is in the two
words before it: **once you hold the position**.

```java Walking.java
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;

public class Walking {
    static int sumByIndex(List<Integer> list) {
        int total = 0;
        for (int i = 0; i < list.size(); i++) {
            total += list.get(i);
        }
        return total;
    }

    static int sumByIterator(List<Integer> list) {
        int total = 0;
        for (int value : list) {
            total += value;
        }
        return total;
    }

    public static void main(String[] args) {
        List<Integer> arrayList = new ArrayList<>();
        List<Integer> linkedList = new LinkedList<>();
        for (int i = 0; i < 2000; i++) {
            arrayList.add(i);
            linkedList.add(i);
        }

        System.out.println(sumByIndex(arrayList));
        System.out.println(sumByIndex(linkedList));
        System.out.println(sumByIterator(linkedList));
        System.out.println(sumByIndex(arrayList) == sumByIterator(linkedList));
    }
}
```

```output
1999000
1999000
1999000
true
```

All four lines agree, and that is the honest limit of what output can show here.

What it cannot show is that `sumByIndex(linkedList)` walked from the start for
**every** index — about two million steps for two thousand elements — while
`sumByIterator` walked once.

No timing is printed, because a measured duration differs on every machine and
run. The rule is what matters: **never index into a `LinkedList` in a loop.** Use
the enhanced for, which uses the iterator.

## Why the array wins in practice

```java Memory.java
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;

public class Memory {
    public static void main(String[] args) {
        List<Integer> arrayList = new ArrayList<>();
        List<Integer> linkedList = new LinkedList<>();

        for (int i = 0; i < 5; i++) {
            arrayList.add(i);
            linkedList.add(i);
        }

        System.out.println("per element, roughly:");
        System.out.println("  ArrayList  : 1 reference in a shared array");
        System.out.println("  LinkedList : 1 node object + 3 references");
        System.out.println();
        System.out.println(arrayList + " " + linkedList);
        System.out.println(arrayList.equals(linkedList));
    }
}
```

```output
per element, roughly:
  ArrayList  : 1 reference in a shared array
  LinkedList : 1 node object + 3 references

[0, 1, 2, 3, 4] [0, 1, 2, 3, 4]
true
```

`equals` is true across the two types, because `List.equals` compares contents
element by element rather than classes.

The memory difference is the reason `ArrayList` usually wins even where the
theory favours the linked list. An array's elements sit side by side, so reading
one brings its neighbours into the processor's cache. A linked list follows a
reference per element, and each node can be anywhere in memory.

That effect is large enough that shifting ten thousand array elements is often
faster than following ten thousand references.

## If you want a queue, use neither

```java Queues.java
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedList;

public class Queues {
    public static void main(String[] args) {
        Deque<String> deque = new ArrayDeque<>();

        deque.addLast("first in");
        deque.addLast("second in");
        deque.addFirst("pushed to front");

        System.out.println(deque);
        System.out.println(deque.pollFirst());
        System.out.println(deque.pollLast());
        System.out.println(deque);

        Deque<String> alsoADeque = new LinkedList<>();
        alsoADeque.addFirst("LinkedList is a Deque too");
        System.out.println(alsoADeque.peekFirst());
    }
}
```

```output
[pushed to front, first in, second in]
pushed to front
second in
[first in]
LinkedList is a Deque too
```

`ArrayDeque` is the right choice for a queue or a stack. It uses an array with
two moving ends, so adding and removing at either end is instant, with none of
the per-node cost.

`addFirst`, `addLast`, `pollFirst` and `pollLast` are the four methods that
matter. `poll` removes and returns; `peek` returns without removing.

`LinkedList` does implement `Deque`, which is most of what it is still used for —
and `ArrayDeque` is faster at the same job.

## Which to use

| Need | Use |
| --- | --- |
| A list, by default | `ArrayList` |
| Reading by index | `ArrayList` |
| A queue or a stack | `ArrayDeque` |
| Adding and removing at both ends | `ArrayDeque` |
| A linked list specifically | `LinkedList`, and have a reason |

:::keypoints
- Both implement `List`, so behaviour is identical and only cost differs.
- `ArrayList` reads by index instantly; `LinkedList` walks to the position.
- Never index into a `LinkedList` in a loop — use the enhanced for.
- Array elements share a cache line, which is why `ArrayList` usually wins
  anyway.
- For a queue or stack use `ArrayDeque`, not either of these.
:::
