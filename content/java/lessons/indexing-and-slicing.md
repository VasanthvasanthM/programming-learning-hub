---
title: Java indexing, substrings and subList
description: One counting rule shared by strings, arrays and lists, the half-open range every slicing method uses, and why subList hands back a window rather than a copy.
kind: lesson
track: java
block: C · Data structures
order: 21
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Everything in Java is indexed from zero, and every range runs from a start index up to but not including an end index. So the last valid index is one less than the length, and the length of a range is end minus start.
faq:
  - question: Why is the end index excluded?
    answer: Because the arithmetic comes out right — the length of a range is end minus start, and neighbouring ranges meet without overlapping.
  - question: Does Java have negative indexing?
    answer: No. There is no equivalent of Python's s[-1]. Take the length and subtract.
  - question: Is subList a copy?
    answer: No, it is a window onto the same list. Changing an element through it changes the original. Wrap it in new ArrayList<>(...) for a copy.
  - question: Which out-of-bounds exception will I get?
    answer: Arrays throw ArrayIndexOutOfBoundsException, lists throw IndexOutOfBoundsException, strings throw StringIndexOutOfBoundsException. All three name the index and the length.
  - question: How do I take the last n elements of a list?
    answer: list.subList(list.size() - n, list.size()), copied if you intend to keep it. Java 21 also adds getFirst and getLast.
---

Strings, arrays and lists all count from zero.

```java Indexing.java
import java.util.List;

public class Indexing {
    public static void main(String[] args) {
        String text = "orders";
        int[] numbers = {10, 20, 30, 40};
        List<String> names = List.of("ana", "bo", "cy");

        System.out.println(text.charAt(0) + " " + text.charAt(text.length() - 1));
        System.out.println(numbers[0] + " " + numbers[numbers.length - 1]);
        System.out.println(names.get(0) + " " + names.get(names.size() - 1));
    }
}
```

```output
o s
10 40
ana cy
```

Three containers, one rule. The first element is at 0 and the last is at
`length - 1`.

So `length` itself is never a valid index. That is where the most common bug in
this area comes from.

Java has no negative indexing. Subtract from the length instead.

| Written | Means |
| --- | --- |
| `s.charAt(i)` | One character at position `i` |
| `s.substring(a, b)` | From `a`, **up to but not including** `b` |
| `list.get(i)` | One element |
| `list.subList(a, b)` | A **live window**, not a copy |

:::warning
`substring`'s second argument is a **position**, not a count. So
`substring(3, 4)` is one character. And there are no negative indexes in Java —
`charAt(-1)` throws.
:::

## Ranges

A range runs from a start index **up to but not including** an end index.

```java Ranges.java
import java.util.Arrays;
import java.util.List;

public class Ranges {
    public static void main(String[] args) {
        String code = "GB-2026-0417";
        int[] numbers = {10, 20, 30, 40, 50};
        List<String> names = List.of("ana", "bo", "cy", "dee");

        System.out.println(code.substring(3, 7));
        System.out.println(Arrays.toString(Arrays.copyOfRange(numbers, 1, 3)));
        System.out.println(names.subList(1, 3));

        System.out.println(code.substring(3, 7).length() + " = 7 - 3");
    }
}
```

```output
2026
[20, 30]
[bo, cy]
4 = 7 - 3
```

`substring`, `copyOfRange` and `subList` all take the same shape of argument.

The last line is why the convention is worth liking: **the length of a range is
`end - start`**, with nothing added or subtracted.

Two more things fall out of it:

- `substring(n, n)` is empty rather than an error
- `(0, 3)` and `(3, 6)` fit together exactly, with no overlap and no gap

## subList is a window, not a copy

```java Views.java
import java.util.ArrayList;
import java.util.List;

public class Views {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee"));

        List<String> middle = names.subList(1, 3);
        System.out.println(middle);

        middle.set(0, "CHANGED");

        System.out.println(names);
        System.out.println(middle);
    }
}
```

```output
[bo, cy]
[ana, CHANGED, cy, dee]
[CHANGED, cy]
```

One write, visible through both names.

`middle` stores a start offset and a length, not elements of its own. So
`middle.set(0, ...)` wrote into `names` at index 1.

Nothing was copied. `middle.set` is a differently spelled `names.set`.

Changes pass both ways, so keeping a window while the list grows is asking for
trouble:

```java Views.java
import java.util.ArrayList;
import java.util.List;

public class Views {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee"));
        List<String> middle = names.subList(1, 3);

        names.add("eve");

        System.out.println(middle);
    }
}
```

```output
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.ArrayList$SubList.checkForComodification(ArrayList.java:1497)
	at java.base/java.util.ArrayList$SubList.listIterator(ArrayList.java:1366)
	at java.base/java.util.AbstractList.listIterator(AbstractList.java:313)
	at java.base/java.util.ArrayList$SubList.iterator(ArrayList.java:1362)
	at java.base/java.util.AbstractCollection.toString(AbstractCollection.java:451)
	at java.base/java.lang.String.valueOf(String.java:4454)
	at java.base/java.io.PrintStream.println(PrintStream.java:1187)
	at Views.main(Views.java:11)
[exit status 1]
```

Adding to `names` invalidated the window. The failure arrives at the `println`,
the first moment the window was asked anything.

When you want the elements rather than the window, copy:
`new ArrayList<>(names.subList(1, 3))`.

## Part of a list

```java Partial.java
import java.util.ArrayList;
import java.util.List;

public class Partial {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "cy", "dee", "eve"));

        for (int i = 1; i < 4; i++) {
            System.out.println(i + ": " + names.get(i));
        }

        System.out.println(new ArrayList<>(names.subList(names.size() - 2, names.size())));

        System.out.println(names.getFirst() + " " + names.getLast());
    }
}
```

```output
1: bo
2: cy
3: dee
[dee, eve]
ana eve
```

`getFirst` and `getLast` arrived in Java 21. On an older release, write `get(0)`
and `get(size() - 1)`.

## Why it works

An index is an **offset** from the start. The first element is zero elements
along, so the address arithmetic is `start + index × width` with nothing added or
subtracted. Counting from one would put a correction into every access.

The half-open range follows from the same idea. `[3, 7)` means "from offset 3,
for 4 elements", so the end index is where the next range begins. Every loop over
a range is then `for (int i = start; i < end; i++)`.

The bounds are checked on every access.

```java Bounds.java
import java.util.List;

public class Bounds {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo");

        System.out.println(names.get(1));
        System.out.println(names.get(2));
    }
}
```

```output
bo
Exception in thread "main" java.lang.IndexOutOfBoundsException: Index: 2 Size: 2
	at java.base/java.util.ImmutableCollections$AbstractImmutableList.outOfBounds(ImmutableCollections.java:340)
	at java.base/java.util.ImmutableCollections$List12.get(ImmutableCollections.java:592)
	at Bounds.main(Bounds.java:8)
[exit status 1]
```

The message gives the index and the size, which answers the only question worth
asking.

Note that it words it as `Index: 2 Size: 2`, while the array and string versions
say `Index 2 out of bounds for length 2`. The wording is not uniform across the
library, so match on the exception type and never on its message text.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Looping to `<= length` | `IndexOutOfBoundsException` | The last index is `length - 1` |
| Expecting negative indexes | `charAt(-1)` throws | `s.charAt(s.length() - 1)` |
| Reading `substring(start, end)` as a count | You get fewer characters than expected | The second argument is a position |
| Keeping a `subList` then changing the backing list | The window throws | Copy it: `List.copyOf(view)` |
| Assuming `subList` copied | Writes land in the original | It is a view |
| `"".split(",")` | Length 1 holding an empty string | `parts[1]` is not safe — check the length |

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String word = "java";

        for (int i = 0; i <= word.length(); i++) {
            System.out.println(i + ": " + word.charAt(i));
        }
    }
}
```

<details><summary>How many lines print before it fails?</summary>

```output
0: j
1: a
2: v
3: a
Exception in thread "main" java.lang.StringIndexOutOfBoundsException: Index 4 out of bounds for length 4
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:55)
	at java.base/jdk.internal.util.Preconditions$1.apply(Preconditions.java:52)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:213)
	at java.base/jdk.internal.util.Preconditions$4.apply(Preconditions.java:210)
	at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:98)
	at java.base/jdk.internal.util.Preconditions.outOfBoundsCheckIndex(Preconditions.java:106)
	at java.base/jdk.internal.util.Preconditions.checkIndex(Preconditions.java:302)
	at java.base/java.lang.String.checkIndex(String.java:4822)
	at java.base/java.lang.StringLatin1.charAt(StringLatin1.java:46)
	at java.base/java.lang.String.charAt(String.java:1544)
	at Practice.main(Practice.java:6)
[exit status 1]
```

Four lines, all correct, then the fifth pass asks for index 4 of a
four-character string.

`StringLatin1.charAt` in the trace is worth a glance: a string whose characters
all fit in one byte is stored compactly, and that is the class reading it. A
string containing an em dash would show `StringUTF16.charAt` instead.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>(List.of(1, 2, 3, 4, 5));

        numbers.subList(1, 3).clear();

        System.out.println(numbers);
    }
}
```

<details><summary>clear() on a subList. What is left?</summary>

```output
[1, 4, 5]
```

The window was emptied, and because it is a window, those elements left
`numbers` itself.

This is the normal way to remove a range from a list. There is no `removeRange`
on `List`, and `subList(from, to).clear()` is the documented replacement.

</details>

:::keypoints
- Indexes start at 0 and end at `length - 1`; negatives always throw.
- `substring(a, b)` and `subList(a, b)` both **exclude** the end position.
- `subList` is a live window over the original — writes go through, and structural changes break it.
- Splitting an empty string gives one empty element, not zero.
- Copy a `subList` with `List.copyOf` when you need it to stand alone.
:::
