---
title: "Java: StackOverflowError"
description: What runs out when the stack overflows, the four shapes of runaway recursion, and why this is an Error you should not catch.
kind: error
track: java
slug: stackoverflowerror
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: Too many method calls were nested, so the call stack ran out of room. It is nearly always recursion with no reachable base case — the repeated frames in the trace name the method that calls itself.
related:
  - nullpointerexception
  - missing-return-statement
faq:
  - question: Why is it an Error and not an Exception?
    answer: Because it reports a problem with the environment the program runs in rather than with the program's logic. By the time it is thrown, frames have been abandoned part-way through.
  - question: Can I catch it?
    answer: Technically yes, and you should not. The state of the program is unclear afterwards, and the only real fix is to stop recursing that deeply.
  - question: How deep can recursion go?
    answer: A few thousand to a few tens of thousands of frames, depending on the stack size and how much each frame holds. It is not a number to design against.
  - question: Will making it tail recursive help?
    answer: No. Java does not eliminate tail calls, so an accumulator version takes the same number of frames. Use a loop instead.
  - question: Can it happen without recursion?
    answer: Rarely, through very deep call chains or a toString that prints a field whose toString prints back. Two objects referring to each other is the usual version of that.
---

```java App.java
public class App {
    static int countDown(int n) {
        return countDown(n - 1);
    }

    public static void main(String[] args) {
        System.out.println(countDown(10));
    }
}
```

The output of that program is not published here, and the reason is the error
itself: it prints thousands of identical frames, and the exact number depends on
the stack size and how much each frame holds. It differs between machines and
between runs.

What it looks like is this, repeated until the stack is exhausted:

```text
Exception in thread "main" java.lang.StackOverflowError
	at App.countDown(App.java:3)
	at App.countDown(App.java:3)
	at App.countDown(App.java:3)
	... thousands more
```

**The repeated line is the diagnosis.** One method name and one line number,
over and over, names the call that never stops.

## Why it happens

Every call takes a **frame** on the call stack, holding that call's arguments,
locals and return address. The frame is released when the method returns.

A method that never returns never releases its frame, so the stack grows until
there is no room for another. That limit is a few thousand frames — small
compared with the heap, because each thread has its own stack.

## Cause 1 · no base case

The example above. `countDown(n - 1)` has nothing that stops it, so it carries on
into negative numbers for ever.

```java App.java
public class App {
    static int countDown(int n) {
        if (n <= 0) {
            return 0;
        }
        return countDown(n - 1);
    }

    public static void main(String[] args) {
        System.out.println(countDown(10));
        System.out.println(countDown(10_000));
    }
}
```

```output
0
0
```

A base case, and a step that moves towards it.

## Cause 2 · a base case that cannot be reached

```java App.java
public class App {
    static String describe(int n) {
        if (n == 0) {
            return "done at zero";
        }
        return describe(n - 2);
    }

    public static void main(String[] args) {
        System.out.println(describe(10));

        try {
            System.out.println(describe(9));
        } catch (StackOverflowError error) {
            System.out.println("odd start never reaches zero");
        }
    }
}
```

```output
done at zero
odd start never reaches zero
```

`== 0` with a step of 2 works from an even number and runs for ever from an odd
one. The bug is in the **condition**, not the recursion.

Write `<= 0` whenever the step could skip the exact value. It costs one character.

## Cause 3 · a getter that calls itself

```java App.java
public class App {
    static class Person {
        private String name;

        public String getName() {
            return getName();
        }
    }

    public static void main(String[] args) {
        Person person = new Person();

        try {
            System.out.println(person.getName());
        } catch (StackOverflowError error) {
            System.out.println("the getter called itself");
        }
    }
}
```

```output
the getter called itself
```

`return getName();` instead of `return name;`. The field and the getter differ by
three characters, and an editor's completion happily writes the wrong one.

The same shape appears in a setter — `setName(name)` instead of
`this.name = name` — and in an overridden method that calls itself rather than
`super`.

## Cause 4 · two objects printing each other

```java App.java
public class App {
    static class Parent {
        Child child;

        @Override
        public String toString() {
            return "Parent with " + child;
        }
    }

    static class Child {
        Parent parent;

        @Override
        public String toString() {
            return "Child of " + parent;
        }
    }

    public static void main(String[] args) {
        Parent parent = new Parent();
        Child child = new Child();
        parent.child = child;
        child.parent = parent;

        try {
            System.out.println(parent);
        } catch (StackOverflowError error) {
            System.out.println("each toString printed the other");
        }
    }
}
```

```output
each toString printed the other
```

No recursion was written. `Parent.toString` prints the child, which prints the
parent, and so on.

This is the version that appears in real code, usually in logging, and usually
only once two objects point at each other. Print an identifier rather than the
whole object: `"Parent with child " + child.id`.

## Why not to catch it

```java App.java
public class App {
    static int depth = 0;

    static void recurse() {
        depth++;
        recurse();
    }

    public static void main(String[] args) {
        try {
            recurse();
        } catch (StackOverflowError error) {
            System.out.println("caught " + error.getClass().getName());
            System.out.println("frames before failure: more than 1000: " + (depth > 1000));
        }
    }
}
```

```output
caught java.lang.StackOverflowError
frames before failure: more than 1000: true
```

It is catchable, and this page catches it to show the name and to prove the depth
without printing a number that differs per run.

Do not do it in real code. `Error` and `Exception` are siblings, and the
distinction is intent: an `Error` means something has gone wrong with the
environment rather than with your logic. When it is thrown, an unknown number of
frames were abandoned part-way through, and carrying on is a guess.

## When the depth is the input

If the recursion depth grows with the size of the input, recursion is the wrong
tool regardless of base cases.

```java App.java
public class App {
    static long sumIterative(int n) {
        long total = 0;
        for (int i = 1; i <= n; i++) {
            total += i;
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sumIterative(1000));
        System.out.println(sumIterative(1_000_000));
        System.out.println(sumIterative(100_000_000));
    }
}
```

```output
500500
500000500000
5000000050000000
```

A hundred million iterations and no stack growth at all.

Java does not eliminate tail calls, so rewriting the recursion with an
accumulator buys nothing in depth. A loop is the fix.

## How to fix it, in 20 seconds

1. Find the method name repeated in the trace.
2. Does it have a base case? Add one.
3. Does the step reach that base case from every input? Use `<=` rather than
   `==`.
4. Is it a getter returning itself, or a `toString` printing a field that prints
   back?
5. Does the depth grow with the input? Use a loop.

:::keypoints
- The repeated frame in the trace names the method that never stops.
- A base case tested with `==` can be stepped straight over.
- A getter that returns itself, and two objects printing each other, both
  produce this without any recursion being written.
- Do not catch it; by then frames have been abandoned mid-way.
:::
