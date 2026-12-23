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
answer: An ArrayList is a growable array that prints, compares and iterates properly, and it is the right default for a sequence of values. Declare the variable as List and create an ArrayList, so the code depends on what a list does rather than on how this one stores it.
faq:
  - question: Why write List rather than ArrayList on the left?
    answer: Because the variable then promises only what every list can do, and swapping in a LinkedList or an immutable list later changes one line instead of many. It is the most useful habit in Java collection code.
  - question: Why can a List not hold int?
    answer: Because generics work on objects only, so a list of whole numbers is List<Integer>. Autoboxing converts between the two for you on the way in and out, which is convenient and is also the cause of the remove overload trap on this page.
  - question: How do I remove a value rather than a position?
    answer: With remove(Integer.valueOf(7)) or remove((Integer) 7). Plain remove(7) is the other overload and removes index 7, which is a different element entirely and often an exception.
  - question: Why does removing inside a for-each sometimes throw and sometimes not?
    answer: The check lives in next(), so removing the second-to-last element ends the loop before next() is called again and passes silently while skipping an element. Every other position throws ConcurrentModificationException. Use removeIf instead.
  - question: Is ArrayList fast enough?
    answer: For almost everything, yes. Reading by index is constant time and appending is amortised constant time. Inserting or removing near the front has to shift everything after it, which is the one case where another structure might be better.
---

An `ArrayList` is an array that grows. It is the default choice for a sequence of
values, and the one collection you will reach for most.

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
index from zero exactly as arrays do.

Note the two types on the first line. The variable is a `List`, the object is an
`ArrayList`, and the `<>` on the right is empty because the compiler already
knows from the left what goes in it. Declaring the variable as `List` keeps the
rest of your code honest: it can only use what every list offers, so replacing
the implementation later is a one-line change.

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

`set` replaces, `add` with an index inserts and shifts everything after it along,
and `remove` with a `String` removes the first element equal to it.

`new ArrayList<>(List.of(...))` is the shortest way to make a mutable list with
contents. `List.of` on its own gives an immutable list, which lesson 18 is about
— calling `add` on one throws rather than failing to compile.

## The remove overload

This is the sharpest edge in the whole collections library:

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

Both lines say `remove`. The first removed the element **at index 1** — the value
20. The second removed **the value 30**, wherever it was.

`List` declares both `remove(int index)` and `remove(Object o)`, and when the list
holds `Integer` the two become impossible to tell apart by eye. Java picks the
`int` version for a plain number, because choosing an exact match over one
requiring autoboxing is the older rule and changing it would break existing code.

The consequence is a bug with no symptom: `numbers.remove(30)` on a four-element
list does not remove 30, it throws `IndexOutOfBoundsException` for index 30 — and
on a longer list it would quietly remove the wrong element instead. Write
`remove(Integer.valueOf(30))` when you mean the value.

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

What you cannot reliably do is change the list while one of those loops is
reading it. Start with the version that looks harmless:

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

No exception, the right answer, and a loop that never visited `cy`. Change one
character — remove `ana` instead — and the same code throws:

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

The name of the exception mentions concurrency, and there is not a thread in
sight. It means "modified while being iterated", which one thread can perfectly
well do to itself. The iterator counts the structural changes it expects and
compares that count on every `next()`; a change it did not make means the
positions it is holding are no longer trustworthy, so it refuses to continue.

Which leaves the real question: why did the first version get away with it?

Because the check lives in `next()`, and `next()` was never called again. The
iterator decides whether to continue by asking whether its cursor has reached the
size: after visiting `bo` the cursor was 2, and removing an element had just
brought the size down to 2 as well. The loop concluded it had finished, and
`cy` — which had not been visited — was simply never looked at.

So removing the **second-to-last** element is the one case that passes silently,
and it is the worst possible case to be the exception: no error, a plausible
result, and one element quietly skipped. Fail-fast is a debugging aid, not a
guarantee, and code that relies on getting the exception is relying on where the
element happened to sit.

The fix is to say what you want removed, rather than walking and removing at the
same time:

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

An `ArrayList` holds an ordinary array plus a count of how many slots are in use.
Reading by index is that array's arithmetic, so `get(i)` is constant time.

Adding appends into a spare slot. When there are none left it allocates a bigger
array — half again as large — and copies everything across. That copy is why
`add` is "amortised" constant time: nearly every call is instant, and
occasionally one call does work proportional to the size, which averages out to a
constant per element over the life of the list.

The cost shows up at the front. `add(0, x)` and `remove(0)` have to shift every
remaining element by one slot, so both are proportional to the size. A list used
as a queue — appending at one end and removing from the other — therefore does
much more work than it looks like, and is the one common case where
`ArrayDeque` or `LinkedList` is the better structure.

`List<int>` does not exist, because generics hold objects. `List<Integer>` does,
and autoboxing converts quietly in both directions:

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

Every `int` going in became an `Integer` object, and every one coming out was
unwrapped again. It reads like a list of numbers and is a list of references,
which is convenient, slower than an `int[]` for large volumes, and the reason the
`remove` overload above is ambiguous at all.

## Common mistakes

**`remove(someInt)` meaning the value.** It means the index. Wrap it:
`remove(Integer.valueOf(n))`.

**Removing inside a for-each.** `ConcurrentModificationException`. Use
`removeIf`.

**`names.length()` or `names.length`.** A list uses `size()`.

**Declaring the variable as `ArrayList`.** It works, and it ties every later line
to that one implementation.

**Calling `add` on `List.of(...)`.** That list is immutable and throws
`UnsupportedOperationException` at run time, not at compile time.

**`get(size())`.** The last index is `size() - 1`.

**Assuming `==` compares contents.** Two lists with equal contents are equal
under `equals` and are not the same object.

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

No. The first `remove(2)` took index 2 away, leaving two elements and valid
indexes 0 and 1 — so the identical second call is now out of bounds.

Removing by index inside a loop has the same problem one step at a time: every
removal shifts the elements after it down, so the indexes you planned against are
wrong from that point on. Loop backwards, or use `removeIf`.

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

`first` and `second` are two objects with equal contents: `==` is false,
`equals` is true. `alias` is a second name for the first object, so `==` is true
and appending through either name is visible through both.

`ArrayList` overrides `equals` to compare element by element — which arrays do
not, as lesson 16 showed. That inconsistency between arrays and lists is worth
holding on to, because it is the reason `Arrays.equals` exists at all.

</details>
