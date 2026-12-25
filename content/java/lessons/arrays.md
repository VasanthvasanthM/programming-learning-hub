---
title: Java arrays
description: How a fixed-length array is created and filled, what its elements start out as, and why printing one or comparing two needs the Arrays helper class.
kind: lesson
track: java
block: C · Data structures
order: 16
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: An array is a fixed run of slots, all of one type, with a length chosen when it is created and never changed. Its elements start at a default value, and both printing an array and comparing two of them need java.util.Arrays.
faq:
  - question: Can an array grow?
    answer: No. Adding means making a bigger array and copying, which is what Arrays.copyOf does and what ArrayList does for you.
  - question: Why does printing an array give me letters and numbers?
    answer: Because an array has no toString of its own. Use Arrays.toString, or Arrays.deepToString for an array of arrays.
  - question: What are the elements before I fill them?
    answer: Zero for whole numbers, 0.0 for decimals, false for boolean, and null for any object type.
  - question: Why does == say two identical arrays are different?
    answer: Because == compares references, and two arrays are two objects. Arrays.equals compares the contents.
  - question: When should I use an array rather than a List?
    answer: For a fixed-size run of numbers, and for varargs. Otherwise prefer List — it grows, prints and compares properly.
---

An array is a fixed number of slots, all of the same type. You either list the
contents or state the length.

```java Readings.java
public class Readings {
    public static void main(String[] args) {
        int[] listed = {12, 7, 19};
        int[] sized = new int[3];

        sized[0] = 12;
        sized[1] = 7;

        System.out.println(listed[0] + " " + listed.length);
        System.out.println(sized[0] + " " + sized[1] + " " + sized[2]);
    }
}
```

```output
12 3
12 7 0
```

`sized[2]` was never assigned and is `0`. Every slot of a new array starts at its
type's default value.

```java Defaults.java
public class Defaults {
    public static void main(String[] args) {
        int[] numbers = new int[2];
        double[] rates = new double[2];
        boolean[] flags = new boolean[2];
        String[] names = new String[2];

        System.out.println(numbers[0]);
        System.out.println(rates[0]);
        System.out.println(flags[0]);
        System.out.println(names[0]);
    }
}
```

```output
0
0.0
false
null
```

The last line is the one that bites. An array of objects is full of `null`, not of
empty objects. `new String[2]` has created no strings at all, and
`names[0].length()` would throw.

`length` is a field, with no brackets.

| | Array | `ArrayList` |
| --- | --- | --- |
| Size | **Fixed** at creation | Grows |
| Length | `arr.length` — a **field**, no brackets | `list.size()` |
| Printing | `Arrays.toString(arr)` | Prints readably already |
| Comparing | `Arrays.equals(a, b)` | `a.equals(b)` |
| Default contents | `0`, `false`, or **`null`** | Empty |

:::warning
`==` and `.equals()` on arrays compare **references**, not contents. Always use
`Arrays.equals`.
:::

## Printing and comparing

Two jobs that look like they should work and do not.

```java Printing.java
import java.util.Arrays;

public class Printing {
    public static void main(String[] args) {
        int[] a = {1, 2, 3};
        int[] b = {1, 2, 3};

        System.out.println(a.length);
        System.out.println(a == b);
        System.out.println(a.equals(b));
        System.out.println(Arrays.equals(a, b));
        System.out.println(Arrays.toString(a));
    }
}
```

```output
3
false
false
true
[1, 2, 3]
```

`a == b` is false because they are two objects.

`a.equals(b)` is false for the same reason. An array does not define `equals`, so
it inherits the one that compares references. The call that looks like a content
comparison is not one.

`Arrays.equals` is the content comparison.

Printing an array directly is not shown here on purpose. It gives you something
like `[I@1b6d3586` — a type tag and an identity that changes on every run. If you
have seen `[I@` in a log, that is what happened. `Arrays.toString` is the fix.

## Arrays of arrays

Java has no true two-dimensional array. It has arrays whose elements are arrays.

```java Grid.java
import java.util.Arrays;

public class Grid {
    public static void main(String[] args) {
        int[][] grid = {
            {1, 2, 3},
            {4, 5},
        };

        System.out.println(grid.length);
        System.out.println(grid[0].length);
        System.out.println(grid[1].length);
        System.out.println(Arrays.toString(grid[0]));
        System.out.println(Arrays.deepToString(grid));
    }
}
```

```output
2
3
2
[1, 2, 3]
[[1, 2, 3], [4, 5]]
```

The rows are independent arrays and need not be the same length. That is why a
nested loop asks `grid[row].length` per row.

`Arrays.toString` on a nested array would print the inner arrays' identities, so
nesting needs `deepToString`.

## The Arrays helpers

```java Helpers.java
import java.util.Arrays;

public class Helpers {
    public static void main(String[] args) {
        int[] values = {5, 3, 9, 1};

        int[] copy = Arrays.copyOf(values, values.length);
        Arrays.sort(copy);
        System.out.println(Arrays.toString(values));
        System.out.println(Arrays.toString(copy));

        int[] longer = Arrays.copyOf(values, 6);
        System.out.println(Arrays.toString(longer));

        System.out.println(Arrays.toString(Arrays.copyOfRange(values, 1, 3)));

        int[] filled = new int[4];
        Arrays.fill(filled, 7);
        System.out.println(Arrays.toString(filled));

        System.out.println(Arrays.stream(values).sum());
    }
}
```

```output
[5, 3, 9, 1]
[1, 3, 5, 9]
[5, 3, 9, 1, 0, 0]
[3, 9]
[7, 7, 7, 7]
18
```

`Arrays.sort` sorts **in place** and returns nothing. The original kept its order
only because the copy was sorted instead.

`copyOf` to a longer length pads with the default. `copyOfRange(values, 1, 3)`
takes index 1 up to but not including 3.

## Why it works

An array is one object holding its length and a run of slots side by side in
memory. The length is stored in the object, which is why it cannot change.

Reading `values[2]` is arithmetic: start address, plus two slot widths. It takes
the same time whether the array holds three elements or three million. That is why
arrays exist, and `ArrayList` is built on one.

The bounds check is part of the read.

```java Bounds.java
public class Bounds {
    public static void main(String[] args) {
        int[] values = {5, 3, 9};

        System.out.println(values[2]);
        System.out.println(values[3]);
    }
}
```

```output
9
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
	at Bounds.main(Bounds.java:6)
[exit status 1]
```

The valid indexes of a three-element array are 0, 1 and 2.

In C, reading index 3 would hand you whatever sat next to the array in memory, and
the bug would surface somewhere else. Java stops on the line that did it and names
both numbers. That check costs one comparison per access.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| `values.length()` | Does not compile | `length` is a field — no brackets |
| Printing an array directly | `[I@1b6d3586` | `Arrays.toString(values)` |
| Comparing arrays with `==` or `.equals` | Compares references | `Arrays.equals` |
| Expecting `new String[3]` to hold strings | It holds three `null`s | Fill it |
| `Arrays.sort` on an array you need unsorted | It sorts **in place** | `clone()` first |
| Looping to `<= length` | `ArrayIndexOutOfBoundsException` | The last index is `length - 1` |
| Trying to add | An array cannot grow | `ArrayList` |

## Practice

```java Practice.java
import java.util.Arrays;

public class Practice {
    public static void main(String[] args) {
        int[] original = {3, 1, 2};
        int[] alias = original;

        Arrays.sort(alias);

        System.out.println(Arrays.toString(original));
        System.out.println(original == alias);
    }
}
```

<details><summary>Only alias was sorted. What does original look like?</summary>

```output
[1, 2, 3]
true
```

There is one array. `int[] alias = original` copied the reference, not the
contents, so both names reach the same object.

For a second array, use `Arrays.copyOf(original, original.length)`.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String[] names = new String[3];
        names[0] = "ana";

        for (String name : names) {
            System.out.println(name.toUpperCase());
        }
    }
}
```

<details><summary>One slot was filled. How far does the loop get?</summary>

```output
ANA
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.toUpperCase()" because "<local5>" is null
	at Practice.main(Practice.java:7)
[exit status 1]
```

One line, then a crash on the second slot, which was never assigned.

The message names the method and the thing that was null. `<local5>` is the
enhanced for's hidden loop variable — it has no name in your source, so the
compiler supplies one.

A fresh array of objects is full of nulls, and a loop over it will find them.

</details>

:::keypoints
- An array has a fixed size, and `length` is a field, not a method.
- Print with `Arrays.toString`, and compare with `Arrays.equals`.
- `Arrays.deepToString` and `deepEquals` are for arrays of arrays.
- A new object array is full of `null`, not of objects.
- When you need to add or remove, you wanted an `ArrayList`.
:::
