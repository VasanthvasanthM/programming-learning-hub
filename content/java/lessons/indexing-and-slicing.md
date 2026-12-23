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
answer: Everything in Java is indexed from zero, and every range runs from a start index up to but not including an end index. The last valid index is therefore always one less than the length, and the length of a range is simply end minus start.
faq:
  - question: Why is the end index excluded?
    answer: Because it makes the arithmetic come out right — the length of a range is end minus start, and adjacent ranges meet without overlapping or leaving a gap. Once you have written range code both ways, the half-open convention stops feeling arbitrary.
  - question: Does Java have negative indexing?
    answer: No. There is no equivalent of Python's s[-1]; take the length and subtract. For the last character it is charAt(length() - 1), and for the last few it is substring(length() - n).
  - question: Is subList a copy?
    answer: No, it is a view onto the same list. Changing an element through the view changes the original, and structurally modifying the original makes the view throw. Wrap it in new ArrayList<>(...) when you want a copy.
  - question: What is the difference between the two out-of-bounds exceptions?
    answer: Only where they come from. Arrays throw ArrayIndexOutOfBoundsException, lists throw IndexOutOfBoundsException and strings throw StringIndexOutOfBoundsException, and all three carry the offending index and the length in the message.
  - question: How do I take the last n elements of a list?
    answer: list.subList(list.size() - n, list.size()), wrapped in a copy if you intend to keep it. Java 21 also adds getFirst and getLast for the single-element cases.
---

Strings, arrays and lists all count from zero, and all slice the same way: from a
start index **up to but not including** an end index.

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
`length - 1`, which is why `length` itself is never a valid index and why the
most common bug in this area is a loop that goes one step too far.

Java has no negative indexing. There is no `text.charAt(-1)` meaning the last
character; subtract from the length instead.

## Ranges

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

`substring`, `copyOfRange` and `subList` take the same shape of argument, and the
last line is the reason the convention is worth liking: **the length of a range is
`end - start`**, with no adjustment. Two further consequences fall out of it —
`substring(n, n)` is empty rather than an error, and adjacent ranges such as
`(0, 3)` and `(3, 6)` fit together exactly, covering everything once with no
overlap.

## subList is a window, not a copy

This is the one that surprises people, and it is worth seeing rather than being
told:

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

One write, visible through both names. `middle` is a window onto `names` that
stores a start offset and a length rather than any elements of its own, so
`middle.set(0, ...)` wrote into `names` at index 1 — and reading either of them
afterwards reads the same storage.

If you expected `middle` to be a snapshot taken at the moment `subList` was
called, this is the correction: nothing was copied, and `middle.set` is just a
differently spelled `names.set`.

Changes pass both ways, which also means keeping a window alive while the
backing list changes structurally is asking for trouble:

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

Appending to `names` invalidated the window, and the failure arrives at the
`println` — the first moment the window was asked anything. When you want the
elements rather than the window, copy: `new ArrayList<>(names.subList(1, 3))`.

## Walking part of something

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

`getFirst` and `getLast` arrived in Java 21 and say what `get(0)` and
`get(size() - 1)` meant. On an older release they are not available, and the
subtraction is what you write.

## Why it works

Indexing from zero is not a convention chosen for its own sake. An index is an
**offset** from the start of the data: the first element is zero elements along,
which is why the address arithmetic is `start + index × width` with nothing added
or subtracted. Counting from one would put a correction into every single access.

The half-open range follows from the same idea. `[3, 7)` means "from offset 3,
for 4 elements", so the end index is the position where the next range begins.
Any loop over a range is then `for (int i = start; i < end; i++)` with the same
`<` you use everywhere else.

Both choices move the one-off cost to a single place: the last index is `length -
1`, and that subtraction is the only arithmetic you have to remember.

The bounds themselves are checked on every access, and the three containers each
throw their own named exception:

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

The exception names the index and the size, which answers the only question worth
asking — but notice that it words it as `Index: 2 Size: 2`, while the array and
string versions earlier on this page said `Index 2 out of bounds for length 2`.
The message format is not uniform across the library: the newer checks in
`jdk.internal.util.Preconditions` produce the longer sentence, and older code
paths such as this one keep their original wording. Match on the exception type,
never on the text of its message.

`List12` in the trace is the class that backs a `List.of` of one or two elements —
the immutable collections have separate implementations for the small sizes, so
even the frames differ depending on how many elements you handed them.

## Common mistakes

**Looping to `<= length`.** One step too far, every time.

**Expecting negative indexes to work.** `charAt(-1)` throws; subtract from the
length.

**Reading `substring(start, end)` as a count.** The second argument is a
position, not a length, so `substring(3, 4)` is one character.

**Keeping a `subList` and then changing the backing list.** The window throws the
next time it is touched.

**Assuming `subList` copied.** Writes through it land in the original.

**`split` indexes on empty input.** `"".split(",")` gives an array of length 1
holding an empty string, so `parts[0]` is safe and `parts[1]` is not.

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

Four lines — all of them correct — and then the fifth pass asks for index 4 of a
four-character string.

`StringLatin1.charAt` in the trace is worth a moment: a string whose characters
all fit in one byte is stored compactly, and that is the class doing the reading.
A string containing, say, an em dash would be stored differently and the frame
would read `StringUTF16.charAt` instead. Same bug, same message, different
storage underneath.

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

The window was emptied, and because it is a window, the elements it covered were
removed from `numbers` itself.

This is the idiomatic way to remove a range from a list — there is no
`removeRange` on the `List` interface, and `subList(from, to).clear()` is the
documented replacement for it. It is the one case where the view's behaviour is
exactly what you want, and it reads strangely until you remember that the window
and the list are the same storage.

</details>
