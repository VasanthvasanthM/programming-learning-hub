---
title: "Java: int vs Integer"
description: What autoboxing does behind the scenes, why == is true for 127 and false for 128, and the two places a wrapper type costs you more than convenience.
kind: concept
track: java
slug: int-vs-integer
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: int is a plain number. Integer is an object wrapping one, which collections require because generics hold objects. Java converts between them automatically, and that convenience hides a null, a cache and a comparison trap.
related:
  - equals-vs-double-equals
  - why-0-1-plus-0-2-is-not-0-3
faq:
  - question: Why does == work for small numbers and not large ones?
    answer: Because Integer.valueOf caches −128 to 127 and returns the same object for those. Larger values get a new object each time, so == compares two different objects.
  - question: Which should I use?
    answer: int for ordinary arithmetic and local variables. Integer only where an object is required — in a collection, as a generic type argument, or when the value may be absent.
  - question: Can an Integer be null?
    answer: Yes, and that is the main difference. Unwrapping a null Integer into an int throws a NullPointerException on a line that does not mention null.
  - question: Is boxing slow?
    answer: Each box is an object allocation, so a loop over millions of Integers does far more work than one over an int array. For ordinary code it is not measurable.
  - question: How do I compare two Integers safely?
    answer: With equals, or Integer.compare for ordering, or by unwrapping to int first. Never with == unless you genuinely mean identity.
---

`int` is a plain number. `Integer` is an object that wraps one.

```java Both.java
public class Both {
    public static void main(String[] args) {
        int plain = 42;
        Integer wrapped = 42;

        int unwrapped = wrapped;
        Integer rewrapped = plain;

        System.out.println(plain + " " + wrapped + " " + unwrapped + " " + rewrapped);
        System.out.println(plain + wrapped);
        System.out.println(wrapped.getClass().getSimpleName());
    }
}
```

```output
42 42 42 42
84
Integer
```

The conversions happened on their own. `Integer wrapped = 42` is **boxing** and
`int unwrapped = wrapped` is **unboxing**, both inserted by the compiler.

That convenience is why the two types feel interchangeable, and why the three
traps below are surprising.

## Why Integer exists at all

```java Why.java
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class Why {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();
        numbers.add(1);
        numbers.add(2);

        Map<String, Integer> counts = Map.of("ana", 3);

        System.out.println(numbers + " " + counts);
        System.out.println(Integer.MAX_VALUE + " " + Integer.MIN_VALUE);
        System.out.println(Integer.parseInt("42") + 1);
        System.out.println(Integer.toBinaryString(10));
    }
}
```

```output
[1, 2] {ana=3}
2147483647 -2147483648
43
1010
```

Generics hold objects, so `List<int>` does not exist and `List<Integer>` does.
That is the main reason the wrapper is there.

The class also carries the useful statics: the limits, `parseInt`, and the
conversions to other bases.

## Trap 1 · the cache, and ==

```java Cache.java
public class Cache {
    public static void main(String[] args) {
        Integer a = 127;
        Integer b = 127;
        Integer c = 128;
        Integer d = 128;

        System.out.println(a == b);
        System.out.println(c == d);
        System.out.println(c.equals(d));
        System.out.println(a.intValue() == b.intValue());
    }
}
```

```output
true
false
true
true
```

The same comparison, true for 127 and false for 128.

`Integer.valueOf` keeps a cache of the values from **−128 to 127** and returns
the same object for those. Anything outside that range is a new object each time,
so `==` compares two different objects and is false.

The range is specified by the language, so this is not an implementation
accident — but relying on it is still wrong. Compare with `equals`, or unwrap to
`int` first.

:::warning
This is the sharpest edge in the two types. Code tested with small numbers passes
and the same code fails on real values above 127.
:::

## Trap 2 · null

```java Nulls.java
import java.util.HashMap;
import java.util.Map;

public class Nulls {
    public static void main(String[] args) {
        Integer absent = null;
        System.out.println("an Integer can be null: " + absent);

        Map<String, Integer> stock = new HashMap<>();
        stock.put("apples", 3);

        System.out.println(stock.get("plums"));

        int count = stock.get("plums");
        System.out.println(count);
    }
}
```

```output
an Integer can be null: null
null
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null
	at Nulls.main(Nulls.java:14)
[exit status 1]
```

An `int` cannot be null. An `Integer` can, and that is the real difference
between them.

Assigning a null `Integer` to an `int` has to unwrap it, so the failure is a
`NullPointerException` on a line with no null in sight. The message names the
hidden `intValue()` call.

`getOrDefault` is the fix for the map case.

## Trap 3 · the overload that is not the one you wanted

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

`remove(1)` removed the element **at index 1**. `remove(Integer.valueOf(30))`
removed the **value** 30.

`List` declares both `remove(int)` and `remove(Object)`, and a plain number
matches the index version first. With a list of `Integer` the two are impossible
to tell apart by eye.

## The cost

```java Cost.java
import java.util.ArrayList;
import java.util.List;

public class Cost {
    public static void main(String[] args) {
        int size = 100_000;

        int[] primitives = new int[size];
        List<Integer> boxed = new ArrayList<>(size);

        long primitiveTotal = 0;
        for (int i = 0; i < size; i++) {
            primitives[i] = i;
            boxed.add(i);
            primitiveTotal += primitives[i];
        }

        long boxedTotal = 0;
        for (int value : boxed) {
            boxedTotal += value;
        }

        System.out.println(primitiveTotal + " " + boxedTotal);
        System.out.println(primitiveTotal == boxedTotal);
    }
}
```

```output
4999950000 4999950000
true
```

Same answer, and very different work. The `int[]` holds a hundred thousand
numbers side by side; the `List<Integer>` holds a hundred thousand references to
a hundred thousand objects.

No timing is printed here, because a measured duration differs on every machine
and run. The rule is enough: for ordinary code the difference is invisible, and
for millions of values in a hot loop, use the primitive array or an `IntStream`.

## Which to use

| Use | For |
| --- | --- |
| `int` | arithmetic, loop counters, fields, method parameters |
| `Integer` | collections, generic type arguments, a value that may be absent |
| `OptionalInt` | a value that may be absent, without null |
| `int[]` / `IntStream` | large volumes of numbers |

:::keypoints
- `int` is a number; `Integer` is an object wrapping one, needed by collections.
- Boxing and unboxing are inserted by the compiler, which hides three traps.
- `Integer.valueOf` caches −128 to 127, so `==` is true for small values only.
- An `Integer` can be null, and unwrapping one throws.
- Compare with `equals`, never `==`.
:::
