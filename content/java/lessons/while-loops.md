---
title: Java while and do-while loops
description: When to use while instead of for, what makes a loop run for ever, and the one real difference between while and do-while, shown by running both.
kind: lesson
track: java
block: B · Control flow
order: 10
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A while loop tests its condition before each pass, so it may run zero times. A do-while tests afterwards, so it always runs at least once. Use while when you do not know how many passes there will be.
faq:
  - question: When should I use while rather than for?
    answer: When you do not know the number of passes in advance. If you are counting, use a for loop — it keeps the counter, the test and the step on one line.
  - question: Why does my loop never stop?
    answer: Because nothing in the body changes what the condition tests. A while loop has no built-in step, so you have to write one.
  - question: Is do-while actually used?
    answer: Rarely. It fits when the body must run before there is anything to test, such as asking for input and then checking it.
  - question: Should I end a loop with break or with the condition?
    answer: Prefer the condition. It says why the loop continues, in one place. Use break only to leave early from the middle of a pass.
  - question: Can a while loop have an empty body?
    answer: Yes, and it is almost always a stray semicolon after the condition. The loop then spins with nothing to change the condition.
---

A `while` loop repeats while its condition is true. The condition is checked
**before** every pass, including the first.

```java Countdown.java
public class Countdown {
    public static void main(String[] args) {
        int remaining = 3;

        while (remaining > 0) {
            System.out.println(remaining + " to go");
            remaining = remaining - 1;
        }

        System.out.println("done");
    }
}
```

```output
3 to go
2 to go
1 to go
done
```

Three things have to line up:

- something the condition tests (`remaining`)
- a condition that can become false (`remaining > 0`)
- a body that moves it that way (`remaining = remaining - 1`)

A `for` loop puts all three on one line. A `while` loop leaves them to you.

:::syntax
```java
while (condition) { ... }      // test, then run — zero passes is normal
do { ... } while (condition);  // run once, then test
```
:::

| Use | When |
| --- | --- |
| `for` | You are counting, or walking a collection |
| `while` | The number of passes is unknown |
| `do-while` | The body must run at least once |

## Zero passes is normal

If the condition starts out false, the body never runs.

```java Countdown.java
public class Countdown {
    public static void main(String[] args) {
        int remaining = 0;

        while (remaining > 0) {
            System.out.println("this never prints");
            remaining--;
        }

        System.out.println("the loop ran " + remaining + " times");
    }
}
```

```output
the loop ran 0 times
```

That is usually what you want. "Process everything still waiting" should do
nothing when nothing is waiting.

## do-while runs first, asks later

`do { ... } while (condition);` puts the test at the bottom. The body always runs
at least once.

```java Countdown.java
public class Countdown {
    public static void main(String[] args) {
        int remaining = 0;

        do {
            System.out.println("the body ran once regardless");
            remaining--;
        } while (remaining > 0);

        System.out.println("remaining is now " + remaining);
    }
}
```

```output
the body ran once regardless
remaining is now -1
```

Same condition as the example above, and one pass instead of none.

The semicolon after the condition is required. Leaving it out is a compile
error.

Use `do-while` when there is nothing to test until the body has run. Everywhere
else `while` reads better, because you see the condition first.

## Why it works

A loop is a condition and a jump. Java checks the condition; if it is true the
body runs and control goes back to the condition; if it is false the loop ends.
`do-while` is the same thing with the test moved to the bottom.

Nothing in that machine changes your variables. A `for` loop has a slot for the
step, so a missing step looks wrong. A `while` loop has no such slot:

```java Countdown.java
public class Countdown {
    public static void main(String[] args) {
        int remaining = 3;

        while (remaining > 0) {
            System.out.println(remaining + " to go");
        }

        System.out.println("never reached");
    }
}
```

That example has no output block, because it has no output to show. It prints
`3 to go` for ever. Nothing in the body touches `remaining`, so the condition can
never change.

When a loop hangs, ask: **what inside the body changes what the condition
reads?** If the answer is nothing, you have found it.

## A loop you cannot count in advance

Halving a number until it reaches 1 takes a number of passes nobody wants to work
out first.

```java Halving.java
public class Halving {
    public static void main(String[] args) {
        int value = 1000;
        int steps = 0;

        while (value > 1) {
            value = value / 2;
            steps++;
        }

        System.out.println("reached " + value + " in " + steps + " steps");
    }
}
```

```output
reached 1 in 9 steps
```

Integer division rounds down, so 125 / 2 is 62. The loop ends because the value
shrinks every pass.

## Reading until a stop value

```java Totals.java
public class Totals {
    public static void main(String[] args) {
        int[] readings = {12, 7, 19, -1, 5};
        int index = 0;
        int total = 0;

        while (index < readings.length && readings[index] != -1) {
            total += readings[index];
            index++;
        }

        System.out.println("summed " + index + " readings, total " + total);
    }
}
```

```output
summed 3 readings, total 38
```

Both halves of the condition matter. `readings[index] != -1` stops at the marker.
`index < readings.length` stops at the end of the array when there is no marker.

The bounds test must come first. Written the other way round, an array with no
`-1` in it reads past the end and throws.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A body that never changes the condition | The loop runs for ever | Change what the condition reads |
| A semicolon after the condition | An empty-bodied infinite loop | Delete it |
| `while` where `for` says it better | Harder to read | Use `for` when counting |
| Declaring the counter inside the loop | It resets on every pass | Declare it above |
| Testing the bounds after indexing | `&&` runs left to right | Bounds test on the **left** |
| `remaining - 1` on its own line | Computes a value and discards it | `remaining--` |

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int countdown = 3;

        do {
            System.out.println(countdown);
            countdown--;
        } while (countdown > 3);

        System.out.println("finished at " + countdown);
    }
}
```

<details><summary>The condition is false from the start. What prints?</summary>

```output
3
finished at 2
```

One pass, then out. `do-while` tests at the bottom, so the body had already run
and decremented the counter.

Written as a `while` loop with the same condition, nothing would print and
`countdown` would still be 3.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int n = 0;

        while (n < 5) {
            n += 2;
        }

        System.out.println(n);
    }
}
```

<details><summary>The loop tests n &lt; 5. What is n afterwards?</summary>

```output
6
```

Not 5. The condition is checked between passes, not during one. At `n == 4` the
test passes, the body adds 2, and the loop exits with 6.

A loop that steps by more than one usually overshoots. So `n != 5` would miss the
value completely and run for ever.

Use `<` and `>` in loop conditions, not `==` and `!=`.

</details>

:::keypoints
- `while` tests before each pass, so zero passes is a normal outcome.
- `do-while` runs the body once before testing.
- Something in the body must change what the condition reads.
- `&&` short-circuits left to right, so put the bounds check first.
- A semicolon after the condition creates an empty body and an infinite loop.
:::
