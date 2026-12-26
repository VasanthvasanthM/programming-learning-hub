---
title: "Java: array vs ArrayList"
description: Why one of them prints readably and the other does not, what fixed length really costs, and the two places an array is still the right answer.
kind: concept
track: java
slug: array-vs-arraylist
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: An array has a fixed length and almost no methods. An ArrayList grows, prints its contents, compares by content and has the methods you want. Use the list unless you need primitives in bulk or varargs.
related:
  - arraylist-vs-linkedlist
  - int-vs-integer
faq:
  - question: Why does printing an array give me letters and numbers?
    answer: Because an array has no toString of its own, so it prints a type tag and an identity. Arrays.toString prints the contents.
  - question: Can I resize an array?
    answer: No. Arrays.copyOf makes a bigger one and copies across, which is what ArrayList does for you each time it runs out of room.
  - question: When is an array still better?
    answer: For large volumes of primitives, where an int[] avoids a wrapper object per element, and for varargs, which is an array by definition.
  - question: Why does length have no brackets?
    answer: Because it is a field on the array object, not a method. A String uses length() and a List uses size() — three spellings for one idea.
  - question: How do I convert between them?
    answer: List.of(array) or Arrays.asList(array) for a view, new ArrayList<>(Arrays.asList(array)) for a copy, and list.toArray(new String[0]) going back.
---

An array has a fixed length and almost no methods. An `ArrayList` grows and has
the methods you expect.

```java Side.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class Side {
    public static void main(String[] args) {
        String[] array = {"ana", "bo"};
        List<String> list = new ArrayList<>(List.of("ana", "bo"));

        System.out.println(array.length + " " + list.size());
        System.out.println(array[0] + " " + list.get(0));

        System.out.println(Arrays.toString(array));
        System.out.println(list);

        list.add("cy");
        System.out.println(list);
    }
}
```

```output
2 2
ana ana
[ana, bo]
[ana, bo]
[ana, bo, cy]
```

The third and fourth lines look the same and were produced differently: the array
needed `Arrays.toString`, and the list printed itself.

The last line is the one an array cannot do at all.

## The comparison

| | Array | `ArrayList` |
| --- | --- | --- |
| Length | **fixed** at creation | grows |
| How many | `array.length` — a field | `list.size()` |
| Read | `array[0]` | `list.get(0)` |
| Write | `array[0] = x` | `list.set(0, x)` |
| Add | not possible | `list.add(x)` |
| Print | `Arrays.toString(array)` | prints itself |
| Compare | `Arrays.equals(a, b)` | `a.equals(b)` |
| Holds primitives | **yes** — `int[]` | no, only `Integer` |
| Starting contents | `0`, `false` or `null` | empty |

## Printing and comparing

```java Printing.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class Printing {
    public static void main(String[] args) {
        int[] a = {1, 2, 3};
        int[] b = {1, 2, 3};

        System.out.println(a == b);
        System.out.println(a.equals(b));
        System.out.println(Arrays.equals(a, b));

        List<Integer> x = new ArrayList<>(List.of(1, 2, 3));
        List<Integer> y = new ArrayList<>(List.of(1, 2, 3));

        System.out.println(x == y);
        System.out.println(x.equals(y));
    }
}
```

```output
false
false
true
false
true
```

The second line is the trap. `a.equals(b)` on two arrays compares **references**,
because an array does not override `equals` — so the call that looks like a
content comparison is not one.

`ArrayList` does override it, which is why `x.equals(y)` is true.

That inconsistency is the reason `Arrays.equals` and `Arrays.toString` exist at
all.

## Fixed length, in practice

```java Growing.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class Growing {
    public static void main(String[] args) {
        int[] array = {1, 2, 3};

        int[] bigger = Arrays.copyOf(array, 5);
        bigger[3] = 4;

        System.out.println(Arrays.toString(array));
        System.out.println(Arrays.toString(bigger));

        List<Integer> list = new ArrayList<>(List.of(1, 2, 3));
        list.add(4);
        System.out.println(list);
    }
}
```

```output
[1, 2, 3]
[1, 2, 3, 4, 0]
[1, 2, 3, 4]
```

`Arrays.copyOf` is how you "grow" an array: make a bigger one and copy across.
The spare slots hold the type's default, which is the `0` on the end.

That is exactly what an `ArrayList` does internally when it runs out of room —
and it does it for you, keeps a count of the slots in use, and never shows you a
trailing zero.

## Converting between them

```java Converting.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class Converting {
    public static void main(String[] args) {
        String[] array = {"ana", "bo"};

        List<String> view = Arrays.asList(array);
        List<String> copy = new ArrayList<>(Arrays.asList(array));
        List<String> immutable = List.of(array);

        copy.add("cy");
        System.out.println(view + " " + copy + " " + immutable);

        String[] back = copy.toArray(new String[0]);
        System.out.println(Arrays.toString(back));

        int[] primitives = {1, 2, 3};
        List<Integer> boxed = Arrays.stream(primitives).boxed().toList();
        System.out.println(boxed);
    }
}
```

```output
[ana, bo] [ana, bo, cy] [ana, bo]
[ana, bo, cy]
[1, 2, 3]
```

Three ways into a list, and they differ:

- `Arrays.asList(array)` is a **fixed-size view** — `set` writes through to the
  array, `add` throws
- `new ArrayList<>(Arrays.asList(array))` is a growable **copy**
- `List.of(array)` is an immutable copy

Going back is `toArray(new String[0])`. The zero-length array is a type token,
not a size — the method allocates the right size itself.

The last line is the one people look for most: an `int[]` cannot go straight to a
`List<Integer>`, because `Arrays.asList(intArray)` would give a `List<int[]>` of
one element. `Arrays.stream(...).boxed()` is the conversion.

## Where an array is still right

```java Still.java
public class Still {
    static int sum(int... values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sum(1, 2, 3));
        System.out.println(sum());

        int[] large = new int[1_000_000];
        for (int i = 0; i < large.length; i++) {
            large[i] = i;
        }

        long total = 0;
        for (int value : large) {
            total += value;
        }
        System.out.println(total);
    }
}
```

```output
6
0
499999500000
```

Two cases.

**Varargs is an array**, by definition — `int... values` is an `int[]` inside the
method, so arrays are unavoidable there.

**A million primitives** in an `int[]` is a million numbers side by side. The
same data as a `List<Integer>` is a million references to a million objects,
which costs several times the memory.

For anything smaller, the list wins on everything except that.

:::keypoints
- An array's length is fixed; an `ArrayList` grows for you.
- An array has no useful `toString` or `equals` — use the `Arrays` helpers.
- `Arrays.asList` is a fixed-size view; wrap it in `new ArrayList<>` for a copy.
- `toArray(new String[0])` goes back, and the zero length is a type token.
- Keep arrays for bulk primitives and for varargs; otherwise use a `List`.
:::
