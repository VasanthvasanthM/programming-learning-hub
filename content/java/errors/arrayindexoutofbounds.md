---
title: "Java: ArrayIndexOutOfBoundsException"
description: Why the last index is one less than the length, the four loops that get it wrong, and how the list and string versions of the same error differ.
kind: error
track: java
slug: arrayindexoutofbounds
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You asked for an index the array does not have. The message gives the index and the length, and the valid range is always 0 to length minus 1. Nearly every case is a loop using <= instead of <.
related:
  - nullpointerexception
  - stringindexoutofbounds
faq:
  - question: What is the valid range?
    answer: 0 to length minus 1. An array of three elements has indexes 0, 1 and 2, so length itself is never valid.
  - question: Why does it say "Index 3 out of bounds for length 3"?
    answer: Because index 3 would be the fourth element and there are only three. The two numbers being equal is the signature of a loop that ran one pass too many.
  - question: Is the List version a different exception?
    answer: IndexOutOfBoundsException is the parent; the array version extends it. One catch of the parent handles both, and the wording of the message differs between them.
  - question: Why is a negative index this error too?
    answer: Because any index outside the range is out of bounds. A negative one usually comes from a subtraction such as length minus a count that was too big.
  - question: Can I make the check cheaper?
    answer: No, and you should not want to. The bounds check costs one comparison and is what stops Java reading memory that belongs to something else.
---

```java App.java
public class App {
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
	at App.main(App.java:6)
[exit status 1]
```

The message gives you both numbers. The valid indexes of a three-element array
are 0, 1 and 2 — so `length` itself is never a valid index.

When the index equals the length, the cause is almost always a loop.

## Cause 1 · `<=` in the loop condition

```java App.java
public class App {
    public static void main(String[] args) {
        int[] values = {5, 10, 15};

        for (int i = 0; i <= values.length; i++) {
            System.out.println(values[i]);
        }
    }
}
```

```output
5
10
15
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
	at App.main(App.java:6)
[exit status 1]
```

Three correct passes and then a fourth. Use `i < values.length`.

That is the whole fix, and it is why the enhanced for loop exists:
`for (int value : values)` cannot make this mistake.

## Cause 2 · counting from one

```java App.java
public class App {
    public static void main(String[] args) {
        String[] names = {"ana", "bo", "cy"};

        for (int i = 1; i <= names.length; i++) {
            System.out.println(i + ": " + names[i]);
        }
    }
}
```

```output
1: bo
2: cy
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
	at App.main(App.java:6)
[exit status 1]
```

Two bugs for the price of one: `ana` was skipped and the loop still ran off the
end. Printing a 1-based position is fine — index with `i`, display `i + 1`.

## Cause 3 · an empty array

```java App.java
public class App {
    public static void main(String[] args) {
        int[] values = {};

        System.out.println("length " + values.length);
        System.out.println(values[0]);
    }
}
```

```output
length 0
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0
	at App.main(App.java:6)
[exit status 1]
```

`Index 0 out of bounds for length 0` means the array is empty. There is no
"first element" to take, so check the length before reaching for one.

This is the usual form when `args` is empty: `args[0]` throws rather than
returning null.

## Cause 4 · a negative index

```java App.java
public class App {
    public static void main(String[] args) {
        int[] values = {5, 10, 15};
        int wanted = 5;

        System.out.println(values[values.length - wanted]);
    }
}
```

```output
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index -2 out of bounds for length 3
	at App.main(App.java:6)
[exit status 1]
```

`3 - 5` is `-2`. Any subtraction used as an index needs the result checked, not
the inputs.

Java has no negative indexing, so `-1` does not mean the last element.

## The three versions of this error

```java App.java
import java.util.List;

public class App {
    public static void main(String[] args) {
        try {
            int[] array = {1, 2};
            System.out.println(array[5]);
        } catch (IndexOutOfBoundsException e) {
            System.out.println(e.getClass().getSimpleName() + ": " + e.getMessage());
        }

        try {
            List<String> list = List.of("a", "b");
            System.out.println(list.get(5));
        } catch (IndexOutOfBoundsException e) {
            System.out.println(e.getClass().getSimpleName() + ": " + e.getMessage());
        }

        try {
            System.out.println("ab".charAt(5));
        } catch (IndexOutOfBoundsException e) {
            System.out.println(e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }
}
```

```output
ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 2
IndexOutOfBoundsException: Index: 5 Size: 2
StringIndexOutOfBoundsException: Index 5 out of bounds for length 2
```

Three different class names, one shared parent, and one `catch` of
`IndexOutOfBoundsException` caught all three.

Catch the parent rather than the specific one, and never match on the message
text — the wording differs between the three and has changed between Java
versions.

## How to fix it, in 20 seconds

1. Read the two numbers. Index equal to length means a loop ran once too often.
2. Index 0 with length 0 means the array is empty.
3. A negative index means a subtraction produced it.
4. Change `<=` to `<`, or use the enhanced for loop.

:::keypoints
- Valid indexes are 0 to `length - 1`; `length` is never one of them.
- Index equal to length is the signature of `<=` in a loop.
- Index 0 of length 0 means empty — check before taking the first element.
- The array, list and string versions share a parent; catch
  `IndexOutOfBoundsException`.
:::
