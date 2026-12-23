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
answer: An array is a fixed run of slots, all of one type, with a length chosen when it is created and never changed. Its elements start at a default value rather than empty, and both printing an array and comparing two of them need the java.util.Arrays helpers.
faq:
  - question: Can an array grow?
    answer: No. Its length is fixed when it is created, so adding means making a bigger array and copying — which is what Arrays.copyOf does, and what ArrayList does for you in lesson 17.
  - question: Why does printing an array give me letters and numbers?
    answer: Because an array has no toString of its own, so it falls back to the default, which prints a type tag and an identity hash. Arrays.toString(array) prints the contents, and Arrays.deepToString for an array of arrays.
  - question: What are the elements before I fill them?
    answer: Zero for the integer types, 0.0 for the floating-point ones, false for boolean, the null character for char, and null for any object type. An array is never uninitialised the way a local variable is.
  - question: Why does == say two identical arrays are different?
    answer: Because == compares references and two arrays are two objects. Arrays.equals compares contents element by element, and Arrays.deepEquals does it recursively for nested arrays.
  - question: When should I use an array rather than a List?
    answer: For a fixed-size run of primitives where the size is known and performance is being measured, and for varargs. Otherwise prefer List — it grows, it prints, it compares, and it has the methods you actually want.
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

`sized[2]` was never assigned and is `0`, not empty and not an error. Every slot
of a new array starts at its type's default value, which is the one place in Java
where you get a value you did not write.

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

The last line is the one that bites. An array of objects is full of `null`
references, not of empty objects — `names[0].length()` on a fresh array throws a
`NullPointerException`, and `new String[2]` has created no strings whatsoever.

`length` is a field, with no brackets. A `String` uses `length()` and a `List`
uses `size()`; the inconsistency is historical and the compiler will correct you.

## Printing and comparing

Two jobs that look like they should work and do not:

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

`a == b` is false because they are two objects. `a.equals(b)` is false for the
same reason — an array does not override `equals`, so it inherits the version
that compares references, and the call that looks like a content comparison is
not one. `Arrays.equals` is the content comparison.

There is no output line for a plain `System.out.println(a)` here, deliberately:
an array has no `toString` of its own, so it prints something like
`[I@1b6d3586` — a type tag followed by an identity that **changes on every run**.
That is a value this site cannot publish as a checked claim, which is itself the
most useful thing to know about it. If you have ever seen `[I@` in a log, this is
what happened, and `Arrays.toString` is the fix.

## Arrays of arrays

Java has no true two-dimensional array. It has arrays whose elements are arrays,
which is more flexible and occasionally surprising.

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

The rows are independent arrays and need not be the same length, which is why a
nested loop asks `grid[row].length` per row rather than once. `Arrays.toString`
on a nested array would print the inner arrays' identities, so nesting needs
`deepToString`.

## The Arrays helpers worth knowing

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

`Arrays.sort` sorts **in place** and returns nothing, which is why the copy was
taken first — the original is untouched only because it was not the array passed
in. `copyOf` to a longer length pads with the type's default. `copyOfRange` uses
the same half-open range as `substring`: index 1 up to but not including 3.

## Why it works

An array is one object holding its length and a contiguous run of slots. The
length is stored in the object, which is why it cannot change: growing would mean
moving every element somewhere else, and that is a different object.

Reading `values[2]` is therefore arithmetic — start address, plus two slot widths
— and takes the same time whether the array holds three elements or three
million. That is the whole reason arrays exist, and what every other indexed
structure in Java is built on, `ArrayList` included.

The bounds check is part of the read. Java will not let you walk past the end the
way C will:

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

The valid indexes of a three-element array are 0, 1 and 2. Reading index 3 in C
would hand you whatever happened to sit next to the array in memory, and the bug
would surface somewhere else entirely; Java stops at the line that did it and
names both numbers. That check costs a comparison per access, and it is the best
value for money in the language.

## Common mistakes

**`values.length()`**, with brackets. An array's length is a field.

**Printing an array directly.** You get a type tag and an identity. Use
`Arrays.toString`, or `Arrays.deepToString` when it is nested.

**Comparing arrays with `==` or `.equals`.** Both compare references.
`Arrays.equals` compares contents.

**Expecting `new String[3]` to hold three strings.** It holds three nulls.

**`Arrays.sort` on the array you still need unsorted.** It sorts in place; copy
first if the original order matters.

**Looping to `<= length`.** The last index is `length - 1`.

**Trying to add.** An array cannot grow. `Arrays.copyOf` makes a bigger one, and
`ArrayList` does that for you.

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
contents, so both names reach the same object and sorting through either one
sorts it for both.

This is lesson 3's rule applied to arrays, and it is why `Arrays.copyOf` exists:
`int[] copy = Arrays.copyOf(original, original.length)` is a second array, and
sorting it leaves the first alone. Lesson 22 is about how far that copying goes
when the elements are objects rather than numbers.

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

One line, then a crash on the second slot, which was never assigned and is
therefore `null`.

The message is worth the price of admission: *cannot invoke
`String.toUpperCase()` because `<local3>` is null* names the method and the thing
that was null, which older Java versions did not. `<local5>` is the enhanced
for's hidden loop variable — it has no name in your source, so the compiler
supplies one.

A fresh array of objects is full of nulls, and a loop over it will find them. Fill
it, or filter them out, or use a `List` which simply has no empty slots.

</details>
