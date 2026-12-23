---
title: Java while and do-while loops
description: When to reach for while instead of for, what makes a loop run for ever, and the one real difference between while and do-while — shown by running both.
kind: lesson
track: java
block: B · Control flow
order: 10
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A while loop tests its condition before each pass and may run zero times. A do-while runs its body once and tests afterwards, so it always runs at least once. Use while when you do not know how many passes there will be, and for when you do.
faq:
  - question: When should I use while rather than for?
    answer: When the number of passes is not known in advance — reading until the end of a file, retrying until something succeeds, halving a number until it reaches one. If you are counting, a for loop keeps the counter, the test and the step on one line where you can see all three.
  - question: Why does my loop never stop?
    answer: Because nothing inside the body changes what the condition tests. A while loop has no built-in step: if the condition reads i and the body never writes i, the answer can never change.
  - question: Is do-while actually used?
    answer: Rarely, and that is fine. It fits when the body must run before there is anything to test — prompting for input, then checking it. Everywhere else a plain while reads better because the condition is the first thing you see.
  - question: What is the difference between break and a false condition?
    answer: None, as far as the loop is concerned; both end it. A condition says why the loop continues, which is easier to reason about, so prefer it. A break is for leaving early from the middle of a pass.
  - question: Can a while loop have an empty body?
    answer: It can, and it is almost always a mistake — usually a stray semicolon after the condition, which turns the real body into an unrelated block below it and makes the loop spin with nothing to change the condition.
---

A `while` loop repeats as long as its condition stays true. The condition is
checked **before** every pass, including the first.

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

Three things have to line up: something the condition tests, a condition that can
become false, and a body that moves it in that direction. A `for` loop puts all
three on one line (lesson 11); a `while` loop trusts you to keep them in sight.

## Zero passes is normal

If the condition is already false, the body never runs at all. That is a feature,
not an edge case — "process everything still waiting" should do nothing when
nothing is waiting.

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

## do-while runs first and asks later

`do { ... } while (condition);` puts the test at the bottom, so the body always
runs at least once. Note the semicolon after the condition: it is required, and
leaving it out is a compile error.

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

That is the whole difference, and it is worth being deliberate about: the same
condition that produced zero passes above produced one pass here, and left the
counter below zero on the way out.

Reach for `do-while` when there is nothing to test until the body has run — ask
for input, then check whether it was valid. Everywhere else, `while` reads better
because the condition is the first thing on the screen rather than the last.

## Why it works

A loop is a condition and a jump. Each pass, Java evaluates the condition; if it
is `true` the body runs and control returns to the condition; if it is `false`
control continues after the loop. `do-while` is the same machine with the test
moved after the body.

Nothing in that machine changes your variables. A `for` loop has a slot for the
step, so forgetting it looks wrong; a `while` loop has no such slot, so a loop
that never advances looks perfectly ordinary:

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

There is no output block on that example, and the omission is the point: it
prints `3 to go` for ever. Nothing in the body touches `remaining`, so the
condition it tests can never change, and the loop has no reason to stop. This
page's examples are executed on every build with a time limit, and a program that
never finishes has no output to compare — so rather than claim one, the page says
plainly what it does.

When a loop hangs, the question to ask is therefore not "is my condition right"
but **"what inside the body changes what the condition reads"**. If the answer is
nothing, you have found it.

## A loop whose end you cannot count

This is where `while` earns its place. Halving a number until it reaches one
takes a number of passes nobody wants to work out in advance:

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

Integer division does the rounding here, as lesson 6 showed: 125 / 2 is 62, not
62.5. The loop terminates because the value shrinks every pass, which is the
argument you want to be able to make about any `while` loop you write.

## Reading until a sentinel

The other classic shape: keep going until a value says stop. Here the data stands
in for input, so the example is reproducible.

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

Both halves of that condition matter. `readings[index] != -1` stops at the
sentinel; `index < readings.length` stops at the end of the array when there is
no sentinel at all. Written in the other order, an array with no `-1` in it would
read past the end and throw `ArrayIndexOutOfBoundsException` — short-circuiting
means the bounds test must come first.

## Common mistakes

**A body that never changes the condition.** The loop runs for ever. Ask what the
condition reads, then search the body for a line that writes it.

**A semicolon after the condition.** `while (remaining > 0);` is a complete loop
with an empty body. It spins for ever, and the block below it — which looks like
the body — never gets a chance to run.

**Using `while` where `for` says it better.** If you are counting from one number
to another, a `for` keeps the counter, the test and the step together instead of
scattering them over three lines.

**Declaring the counter inside the loop.** `while (...) { int i = 0; ... i++; }`
resets it to zero on every pass. A `for` loop cannot make this mistake.

**Testing bounds after indexing.** `readings[index] != -1 && index <
readings.length` throws before the bounds check runs, because `&&` evaluates left
to right.

**Decrementing with `remaining - 1` and discarding it.** `remaining - 1` computes
a value and throws it away; `remaining--` or `remaining -= 1` stores it.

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
and decremented the counter before the condition was looked at even once.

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

<details><summary>The loop tests n &lt; 5. What is n after it?</summary>

```output
6
```

Not 5. The condition is checked between passes, not during one: at `n == 4` the
test passes, the body adds 2, and the loop exits with 6.

A loop variable that steps by more than one will usually overshoot the bound, so
a condition written as `n != 5` would miss it completely and run for ever. Prefer
`<` and `>` over `==` and `!=` in a loop condition for exactly that reason.

</details>
