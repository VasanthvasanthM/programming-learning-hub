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
answer: A for loop keeps its counter, its condition and its step on one line, so use it whenever you are counting. The enhanced for drops the counter and hands you each element, but that element is a copy you cannot assign back through.
faq:
  - question: When should I use the enhanced for?
    answer: When you need every element and not its position. It cannot run off the end or step by the wrong amount. Use the indexed form when you need the index.
  - question: Why does assigning to the loop variable do nothing?
    answer: Because it holds a copy of the element, not the element's storage. To change an array you must assign through its index.
  - question: Is the loop variable visible after the loop?
    answer: No, when it is declared inside the for. Declare it before the loop if you need its final value.
  - question: Can I leave parts of a for loop out?
    answer: Yes, all three. for (;;) is a deliberate infinite loop. Leaving the step out by accident gives you a loop that never advances.
  - question: Does the condition run every pass?
    answer: Yes, before each pass. The step runs after each pass. That is why a loop counting to 5 leaves its counter at 5, not 4.
---

A `for` loop keeps the three parts of counting together: where to start, when to
keep going, and how to step.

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

In order:

- `int i = 0` runs once, before anything else
- `i < 3` is checked before every pass
- `i++` runs after every pass

The loop ends the first time the condition is false. Nothing in the body ran that
time.

Counting from zero is not a style choice. Array indexes start at zero, so
`i < length` visits every element once.

:::syntax
```java
for (int i = 0; i < items.length; i++) { ... }   // by index
for (String item : items) { ... }                 // enhanced for
```
:::

| Use | When |
| --- | --- |
| Enhanced `for` | You just need each element |
| Indexed `for` | You need the position, or an unusual step |
| `removeIf` | You are removing while iterating |

:::warning
The last valid index is `length - 1`. `i <= items.length` is one step too far.
:::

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

Note the three spellings of "how many":

| Type | Spelling |
|---|---|
| array | `readings.length` |
| String | `text.length()` |
| List | `names.size()` |

The compiler will tell you which one it wanted.

## The enhanced for

When you want every element and not its position, say that instead.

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

Read the colon as "in each".

There is no counter to get wrong and no way to run off the end. It works on
arrays and on any collection.

It cannot give you the index, walk backwards, or skip elements. Use the indexed
form for those.

## Why it works

The compiler rewrites the enhanced for into an indexed loop with a hidden
counter. The loop variable is **assigned a copy of each element** at the top of
every pass.

That copy explains the thing everyone hits first:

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

The first loop ran three times and did nothing. `n` is a copy, so assigning to it
changed the copy.

The second loop assigns through `numbers[i]`, which is the array's own storage,
so the change sticks.

With objects, the copy is a copy of the reference. So you cannot point the slot
at a different object, but you can change the object it already points at:

- `for (Order order : orders) order.markPaid();` works
- `for (Order order : orders) order = new Order();` does nothing

## Scope

A loop variable declared in the `for` belongs to the loop.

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

This is useful: the counter cannot be read by accident afterwards, and the next
loop can use `i` again.

If you need the final value, declare the variable before the loop.

## Stepping by something else

The step is an ordinary expression.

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

Both loops overshoot their bound and stop, because `>` and `<=` ask which side of
the bound the counter is on.

`i != 0` on the first loop would step straight past zero and keep going.

`System.out.print` adds no newline, which is why each loop needs the empty
`println` after it.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| `i <= items.length` | `ArrayIndexOutOfBoundsException` | `i < items.length` |
| A semicolon after the header | An empty body | Delete it |
| Assigning to the enhanced for's variable | It changes a copy | Use an indexed loop |
| Adding or removing during an enhanced for | `ConcurrentModificationException` | `removeIf`, or collect then change |
| Changing the counter in the body too | Nobody can tell how many passes there are | Keep stepping in the header |
| `!=` in the condition with a step above 1 | The counter can jump past the value | `<` or `>` |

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

`<=` instead of `<`.

The first three passes worked perfectly. The fourth asked for `values[3]`, which
does not exist.

A loop that works for most of its passes and fails on the last one is the usual
face of an off-by-one bug.

The `[exit status 1]` line is this site's runner reporting how the program ended,
not something Java printed.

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

No, for two separate reasons.

`word` holds a copy of the reference, so assigning to it changes the copy.

And `toUpperCase` returns a **new** string rather than changing the old one. So
the loop built three uppercase strings and threw all of them away.

To change the array you need the indexed form: `words[i] = words[i].toUpperCase();`

</details>

:::keypoints
- The enhanced `for` is the default; use an index only when you need the position.
- Valid indexes run `0` to `length - 1`.
- The loop variable declared in the header is scoped to the loop.
- Modifying a collection during an enhanced `for` throws `ConcurrentModificationException`.
- Keep the stepping in the header, so the pass count is readable.
:::
