---
title: Java List and ArrayList
description: The list you will use for almost everything — how to add, read and remove, and the overload trap that removes the wrong element without any warning.
kind: lesson
track: java
block: C · Data structures
order: 17
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: An ArrayList is an array that grows, and it is the right default for a sequence of values. Declare the variable as List and create an ArrayList, so your code depends on what a list does rather than on how this one stores it.
faq:
  - question: Why write List rather than ArrayList on the left?
    answer: Because the variable then promises only what every list can do, so swapping the implementation later changes one line instead of many.
  - question: Why can a List not hold int?
    answer: Because generics work on objects, so a list of whole numbers is List<Integer>. Autoboxing converts for you on the way in and out.
  - question: How do I remove a value rather than a position?
    answer: With remove(Integer.valueOf(7)). Plain remove(7) is the other overload and removes index 7.
  - question: Why does removing inside a for-each sometimes throw and sometimes not?
    answer: The check lives in next(). Removing the second-to-last element ends the loop before next() runs again, so it passes silently and skips an element. Use removeIf.
  - question: Is ArrayList fast enough?
    answer: For almost everything, yes. Reading by index is instant and appending is cheap. Inserting near the front has to shift everything after it.
---

An `ArrayList` is an array that grows. It is the collection you will reach for
most.

```java Names.java
import java.util.ArrayList;
import java.util.List;

public class Names {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();

        names.add("ana");
        names.add("bo");
        names.add("cy");

        System.out.println(names);
        System.out.println(names.size());
        System.out.println(names.get(1));
        System.out.println(names.contains("cy"));
        System.out.println(names.indexOf("cy"));
    }
}
```

```output
[ana, bo, cy]
3
bo
true
2
```

Printing a list prints its contents, unlike an array. `size()` has brackets,
unlike an array's `length`. And `get(1)` is the second element, because lists
index from zero.

Note the two types on the first line. The variable is a `List`, the object is an
`ArrayList`. The `<>` on the right is empty because the compiler already knows
from the left.

Declaring the variable as `List` keeps your code honest: it can only use what
every list offers.

:::syntax
```java
List<String> names = new ArrayList<>();   // declare the interface
names.add("ana");
names.get(0);
names.size();
```
:::

:::warning
`remove(int)` means the **index**; `remove(Object)` means the value. On a
`List<Integer>`, `remove(2)` removes position 2 — not the number 2. Use
`remove(Integer.valueOf(2))`.
:::

## Changing a list

```java Names.java
import java.util.ArrayList;
import java.util.List;

public class Names {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        names.set(0, "ANA");
        names.add(1, "inserted");
        names.remove("cy");

        System.out.println(names);
        System.out.println(names.isEmpty());

        names.clear();
        System.out.println(names + " " + names.isEmpty());
    }
}
```

```output
[ANA, inserted, bo]
false
[] true
```

`set` replaces. `add` with an index inserts and shifts the rest along. `remove`
with a `String` removes the first element equal to it.

`new ArrayList<>(List.of(...))` is the shortest way to make a list with contents.
`List.of` on its own gives an immutable list, which lesson 18 covers.

## The remove trap

This is the sharpest edge in the collections library.

```java Removing.java
import java.util.ArrayList;
import java.util.List;

public class Removing {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>(List.of(10, 20, 30, 40));

        numbers.remove(1);
        System.out.println(numbers);

        numbers.remove(Integer.valueOf(30));
        System.out.println(numbers);
    }
}
```

```output
[10, 30, 40]
[10, 40]
```

Both lines say `remove`.

The first removed the element **at index 1**, which was 20. The second removed
**the value 30**, wherever it was.

`List` has both `remove(int index)` and `remove(Object o)`. With a list of
`Integer` you cannot tell them apart by eye, and Java picks the `int` version for
a plain number.

So `numbers.remove(30)` does not remove 30. On this list it throws
`IndexOutOfBoundsException`; on a longer list it quietly removes the wrong
element.

Write `remove(Integer.valueOf(30))` when you mean the value.

## Looping

```java Looping.java
import java.util.ArrayList;
import java.util.List;

public class Looping {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        for (String name : names) {
            System.out.println(name);
        }

        for (int i = 0; i < names.size(); i++) {
            System.out.println(i + ": " + names.get(i));
        }

        names.forEach(name -> System.out.println("-> " + name));
    }
}
```

```output
ana
bo
cy
0: ana
1: bo
2: cy
-> ana
-> bo
-> cy
```

Three spellings of the same walk. Use the first unless you need the index.

## Removing while looping

What you cannot reliably do is change the list while a loop is reading it. Start
with the version that looks harmless:

```java Looping.java
import java.util.ArrayList;
import java.util.List;

public class Looping {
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

No error, the right answer, and a loop that never visited `cy`.

Change one name — remove `ana` instead — and the same code throws:

```java Looping.java
import java.util.ArrayList;
import java.util.List;

public class Looping {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        for (String name : names) {
            System.out.println("visiting " + name);
            if (name.equals("ana")) {
                names.remove(name);
            }
        }

        System.out.println(names);
    }
}
```

```output
visiting ana
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1095)
	at java.base/java.util.ArrayList$Itr.next(ArrayList.java:1049)
	at Looping.main(Looping.java:8)
[exit status 1]
```

The name mentions concurrency and there is not a thread in sight. It means
"modified while being read", which one thread can do to itself.

So why did the first version get away with it?

Because the check lives in `next()`, and `next()` was never called again. The
loop asks whether its position has reached the size. After visiting `bo` the
position was 2, and removing an element had just brought the size down to 2 as
well. The loop decided it had finished, and `cy` was never looked at.

Removing the **second-to-last** element is the one case that passes silently, and
it is the worst case to be the exception: no error, a plausible answer, and one
element skipped.

Say what you want removed instead:

```java Looping.java
import java.util.ArrayList;
import java.util.List;

public class Looping {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy"));

        names.removeIf(name -> name.equals("bo"));
        System.out.println(names);
    }
}
```

```output
[ana, cy]
```

## Why it works

An `ArrayList` holds an ordinary array plus a count of the slots in use. Reading
by index is that array's arithmetic, so `get(i)` is instant.

Adding puts the value in a spare slot. When there are none left, it allocates a
bigger array — half again as large — and copies everything across. So nearly every
`add` is instant, and one in a while does more work.

The cost shows up at the front. `add(0, x)` and `remove(0)` shift every remaining
element by one slot. A list used as a queue does far more work than it looks like.

`List<int>` does not exist, because generics hold objects. `List<Integer>` does,
and autoboxing converts quietly:

```java Boxing.java
import java.util.ArrayList;
import java.util.List;

public class Boxing {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();

        numbers.add(1);
        numbers.add(2);

        int total = 0;
        for (int n : numbers) {
            total += n;
        }

        System.out.println(numbers + " total " + total);
    }
}
```

```output
[1, 2] total 3
```

Every `int` going in became an `Integer`, and every one coming out was unwrapped.
It reads like a list of numbers and is a list of references.

That is also why the `remove` overload above is ambiguous at all.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `remove(someInt)` meaning the value | It removes that **index** | `remove(Integer.valueOf(n))` |
| Removing inside a for-each | `ConcurrentModificationException` | `removeIf` |
| `names.length` or `names.length()` | Does not compile | `size()` |
| Declaring the variable as `ArrayList` | Ties every later line to that class | Declare it as `List` |
| `add` on `List.of(...)` | `UnsupportedOperationException` — it is immutable | `new ArrayList<>(List.of(...))` |
| `get(size())` | `IndexOutOfBoundsException` | The last index is `size() - 1` |

## Practice

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>(List.of(10, 20, 30));

        numbers.remove(2);
        System.out.println(numbers);

        numbers.remove(2);
        System.out.println(numbers);
    }
}
```

<details><summary>The same call twice. Does the second one work?</summary>

```output
[10, 20]
Exception in thread "main" java.lang.IndexOutOfBoundsException: Index 2 out of bounds for length 2
	at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:100)
	at java.base/jdk.internal.util.Preconditions.outOfBoundsCheckIndex(Preconditions.java:106)
	at java.base/jdk.internal.util.Preconditions.checkIndex(Preconditions.java:302)
	at java.base/java.util.Objects.checkIndex(Objects.java:385)
	at java.base/java.util.ArrayList.remove(ArrayList.java:551)
	at Practice.main(Practice.java:11)
[exit status 1]
```

No. The first `remove(2)` left two elements, so the valid indexes are now 0 and 1.

Removing by index inside a loop has the same problem one step at a time: every
removal shifts the rest down. Loop backwards, or use `removeIf`.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<String> first = new ArrayList<>(List.of("ana"));
        List<String> second = new ArrayList<>(List.of("ana"));
        List<String> alias = first;

        System.out.println(first == second);
        System.out.println(first.equals(second));
        System.out.println(first == alias);

        alias.add("bo");
        System.out.println(first);
    }
}
```

<details><summary>Three comparisons and one append. What prints?</summary>

```output
false
true
true
[ana, bo]
```

`first` and `second` are two objects with equal contents, so `==` is false and
`equals` is true.

`alias` is a second name for the first object, so `==` is true and appending
through either name shows in both.

`ArrayList` defines `equals` to compare element by element — which arrays do not.
That difference is why `Arrays.equals` exists.

</details>

:::keypoints
- Declare the variable as `List`, and choose `ArrayList` only on the right-hand side.
- `size()`, not `length` — that one is for arrays.
- `remove(int)` is by index and `remove(Object)` is by value; on integers that matters.
- `List.of(...)` is immutable, so adding to it throws.
- Use `removeIf` rather than removing inside a loop.
:::
