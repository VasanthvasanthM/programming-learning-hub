---
title: Java for loops and the enhanced for
description: The three parts of a for loop, when the enhanced for is the better choice, and why assigning to its loop variable changes nothing at all.
kind: lesson
track: java
block: B · Control flow
order: 11
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A for loop keeps its counter, its condition and its step on one line, which is why it is the right loop whenever you are counting. The enhanced for drops the counter entirely and hands you each element in turn, but the element is a copy you cannot assign back through.
faq:
  - question: When should I use the enhanced for?
    answer: Whenever you need every element and do not need its position. It cannot run off the end, cannot step by the wrong amount and reads as what it is. Use the indexed form when you need the index, when you are writing into the collection, or when you are not going from start to finish.
  - question: Why does assigning to the loop variable do nothing?
    answer: Because the loop variable is a fresh copy of the element on every pass, not the element's storage. Writing to it changes the copy. To change an array you must assign through its index; to change a list, use set or a ListIterator.
  - question: Is the loop variable visible after the loop?
    answer: No, when it is declared inside the for. Its scope is the loop, so a later line referring to it fails with "cannot find symbol". Declare it before the loop if you need its final value afterwards.
  - question: Can I leave parts of a for loop out?
    answer: Yes, all three. for (;;) is a deliberate infinite loop that some codebases prefer to while (true). Leaving a part out by accident is a different matter, especially the step, which produces a loop that never advances.
  - question: Does the condition run every pass?
    answer: Yes, before each pass including the first, and the step runs after each pass including the last one that ends the loop. That ordering is why a loop counting to 5 leaves its counter at 5 rather than 4.
---

A `for` loop puts the three parts of counting in one place: where to start, when
to keep going, and how to step.

```java Counting.java
public class Counting {
    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) {
            System.out.println("pass " + i);
        }
    }
}
```

```output
pass 0
pass 1
pass 2
```

Read it in that order. `int i = 0` runs once, before anything. `i < 3` is checked
before every pass. `i++` runs after every pass. The loop ends the first time the
condition is false, and nothing in the body ran that time.

Counting from zero is not a style choice: array indexes start at zero, so
`i < length` visits every element exactly once and reads naturally. Counting
`1` to `length` and then writing `array[i - 1]` is how off-by-one bugs are made.

## Walking an array by index

```java Counting.java
public class Counting {
    public static void main(String[] args) {
        int[] readings = {12, 7, 19};
        int total = 0;

        for (int i = 0; i < readings.length; i++) {
            System.out.println("readings[" + i + "] = " + readings[i]);
            total += readings[i];
        }

        System.out.println("total " + total);
    }
}
```

```output
readings[0] = 12
readings[1] = 7
readings[2] = 19
total 38
```

`readings.length` is a field on the array, with no brackets. A `String` uses
`.length()` with brackets, and an `ArrayList` uses `.size()`. Three spellings for
one idea is a genuine wart in the language, and the compiler will tell you which
one you wanted.

## The enhanced for

When you want every element and do not care where it sits, say that instead:

```java Counting.java
public class Counting {
    public static void main(String[] args) {
        String[] names = {"ana", "bo", "cy"};

        for (String name : names) {
            System.out.println(name);
        }
    }
}
```

```output
ana
bo
cy
```

Read the colon as "in each". There is no counter to get wrong, no bound to
mis-type and no way to run off the end — the three ways an indexed loop fails are
simply absent. It works on arrays and on anything iterable, which includes every
collection in lesson 17 onwards.

What it cannot do is tell you the index, walk backwards, skip every other
element, or stop part-way without a `break`. For those, use the indexed form.

## Why it works

The enhanced for is not a different kind of loop; the compiler rewrites it. Over
an array it becomes an indexed loop with a hidden counter, and the loop variable
is **assigned a copy of each element** at the top of every pass.

That copy is the whole explanation for the thing people hit first:

```java Doubling.java
import java.util.Arrays;

public class Doubling {
    public static void main(String[] args) {
        int[] numbers = {1, 2, 3};

        for (int n : numbers) {
            n = n * 2;
        }
        System.out.println(Arrays.toString(numbers));

        for (int i = 0; i < numbers.length; i++) {
            numbers[i] = numbers[i] * 2;
        }
        System.out.println(Arrays.toString(numbers));
    }
}
```

```output
[1, 2, 3]
[2, 4, 6]
```

The first loop ran three times and did nothing. `n` is a local variable holding a
copy of the element; assigning to it overwrites the copy and the array never
hears about it. The second loop assigns through `numbers[i]`, which is the
array's own storage, so the change sticks.

The same rule explains the half of this that trips people the other way. With an
array of objects the copy is a copy of the **reference**, so you cannot point the
slot at a different object — but you can absolutely change the object it already
points at. `for (Order order : orders) order.markPaid();` works; `for (Order
order : orders) order = new Order();` does nothing.

## Scope

A loop variable declared in the `for` belongs to the loop:

```java Counting.java
public class Counting {
    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) {
            System.out.println(i);
        }

        System.out.println("after the loop i is " + i);
    }
}
```

```output
Counting.java:7: error: cannot find symbol
        System.out.println("after the loop i is " + i);
                                                    ^
  symbol:   variable i
  location: class Counting
1 error
```

This is a feature. The counter exists for the loop and vanishes with it, so it
cannot be read by accident afterwards or collide with the next loop's `i`. If you
genuinely need the final value — the index where something was found, say —
declare the variable before the loop.

## Stepping by something other than one

The step is an ordinary expression, so it can do anything:

```java Stepping.java
public class Stepping {
    public static void main(String[] args) {
        for (int i = 10; i > 0; i -= 3) {
            System.out.print(i + " ");
        }
        System.out.println();

        for (int i = 1; i <= 64; i *= 2) {
            System.out.print(i + " ");
        }
        System.out.println();
    }
}
```

```output
10 7 4 1 
1 2 4 8 16 32 64 
```

Both loops overshoot and stop, because `>` and `<=` ask which side of a bound the
counter is on rather than whether it hit the bound exactly. A condition written
`i != 0` on the first loop would step straight past zero to −2 and run until the
`int` wrapped around.

`System.out.print` has no newline, which is why each loop needs the empty
`println` after it. Note the trailing space on each line of output — the loop
prints a space after every number including the last, and the captured output
shows that honestly rather than tidying it.

## Common mistakes

**`<=` with `.length`.** `i <= readings.length` reads one past the end and throws
`ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3`. The last
valid index is `length - 1`.

**A semicolon after the header.** `for (int i = 0; i < 3; i++);` is a complete
loop with an empty body, and the block below it runs once.

**Assigning to the enhanced for's variable** and expecting the collection to
change. It cannot.

**Modifying a list while an enhanced for walks it.** Adding or removing during
the loop throws `ConcurrentModificationException`. Collect what you want to
remove and do it after the loop, or use `removeIf`.

**Changing the counter inside the body as well as in the step.** The loop then
advances by two different amounts in two different places, and nobody reading the
header can tell how many passes there are.

**Comparing with `!=` when the step is not one.** The counter can jump over the
value the condition is watching for.

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int[] values = {5, 10, 15};

        for (int i = 0; i <= values.length; i++) {
            System.out.println(values[i]);
        }
    }
}
```

<details><summary>Spot the bug before you read the output.</summary>

```output
5
10
15
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
	at Practice.main(Practice.java:6)
[exit status 1]
```

`<=` instead of `<`. Note that the first three lines printed perfectly well:
the loop did its job three times and then asked for `values[3]`, which does not
exist. A loop that works for most of its passes and throws on the last one is
the usual face of an off-by-one bug.

The `[exit status 1]` line is this site's runner reporting how the program
ended, not something Java printed. It is there because an uncaught exception
stops the program and makes it fail, which is what a build or a test run would
see.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String[] words = {"one", "two", "three"};

        for (String word : words) {
            word = word.toUpperCase();
        }

        for (String word : words) {
            System.out.print(word + " ");
        }
        System.out.println();
    }
}
```

<details><summary>Does the first loop change anything?</summary>

```output
one two three 
```

No. `word` holds a copy of the reference, and `toUpperCase` returns a **new**
string rather than changing the old one — so the loop builds three uppercase
strings and immediately discards all of them.

Two separate reasons, either of which alone would be enough. To actually change
the array you need the indexed form and an assignment back into it:
`words[i] = words[i].toUpperCase();`.

</details>
