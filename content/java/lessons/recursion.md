---
title: Java recursion basics
description: The two parts every recursive method needs, what the call stack is really doing, and why Java will not optimise a tail call the way some languages do.
kind: lesson
track: java
block: D · Functions
order: 29
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A recursive method calls itself on a smaller version of the problem and stops at a base case. Every call takes a frame on the call stack, so recursion in Java is bounded by the stack size — around ten thousand frames by default, not millions.
faq:
  - question: What makes recursion stop?
    answer: A base case — a condition that returns without recursing. Every recursive method needs at least one, and every recursive call must make progress towards it, or the stack runs out instead.
  - question: Does Java optimise tail recursion?
    answer: No. A method whose last action is a recursive call still takes a new frame, so it will overflow at the same depth as any other. Languages that guarantee tail-call elimination let you recurse indefinitely; Java does not, and a loop is the answer.
  - question: How deep can recursion go?
    answer: Usually a few thousand to a few tens of thousands of frames, depending on the stack size and how much each frame holds. It is not a fixed number you should design against; if the depth grows with the input, use iteration.
  - question: Can I catch a StackOverflowError?
    answer: Technically yes — it is an Error rather than an Exception, but catch will take it. You should not: by the time it is thrown the state of your program is unclear, and the only real fix is to not recurse that deeply.
  - question: Is recursion slower than a loop?
    answer: Usually a little, because each call pushes and pops a frame. The real argument for it is clarity on naturally recursive data — trees, nested directories, parsers — where the loop version needs an explicit stack of its own.
---

A recursive method calls itself on a smaller version of the same problem, and
stops at a **base case**.

```java Factorial.java
public class Factorial {
    static long factorial(int n) {
        if (n <= 1) {
            return 1;
        }
        return n * factorial(n - 1);
    }

    public static void main(String[] args) {
        System.out.println(factorial(5));
        System.out.println(factorial(1));
        System.out.println(factorial(20));
    }
}
```

```output
120
1
2432902008176640000
```

Two parts, both required. `if (n <= 1) return 1;` is the base case — the
condition under which the method returns without calling itself. And
`factorial(n - 1)` makes progress towards that case, because the argument gets
smaller every time.

Leave out either one and the method never stops.

| Part | Job |
| --- | --- |
| Base case | An input answerable without recursing |
| Recursive case | Calls itself on something **closer** to the base case |

| | |
| --- | --- |
| One call costs | One stack frame |
| Too deep | `StackOverflowError` — thousands, not millions |
| Tail calls | **Not** optimised away in Java |
| Right for | Trees, nested data, divide and conquer |
| Wrong for | Depth that grows with the input size |

## Why it works — one frame per call

Tracing the calls makes the shape obvious:

```java Tracing.java
public class Tracing {
    static int sum(int n) {
        System.out.println("entering sum(" + n + ")");
        if (n == 0) {
            System.out.println("base case reached");
            return 0;
        }
        int result = n + sum(n - 1);
        System.out.println("leaving sum(" + n + ") with " + result);
        return result;
    }

    public static void main(String[] args) {
        System.out.println("answer " + sum(3));
    }
}
```

```output
entering sum(3)
entering sum(2)
entering sum(1)
entering sum(0)
base case reached
leaving sum(1) with 1
leaving sum(2) with 3
leaving sum(3) with 6
answer 6
```

Every call enters before any call leaves, and they leave in the reverse order.
That is the call stack from lesson 23 made visible: four frames were pushed, and
not one of them could finish until the one above it returned.

The additions happen on the way **out**. `n + sum(n - 1)` cannot compute until
the inner call has produced a value, so the work waits in the frame while the
recursion goes deeper — which is exactly why this uses memory proportional to
the depth.

## The stack is finite

```java Deep.java
public class Deep {
    static int depth(int n) {
        return depth(n + 1);
    }

    public static void main(String[] args) {
        try {
            depth(1);
        } catch (StackOverflowError error) {
            System.out.println("caught " + error.getClass().getName());
        }
    }
}
```

```output
caught java.lang.StackOverflowError
```

There is no base case here at all, so the recursion stops only when the stack
runs out. Note what it throws: a `StackOverflowError`, not an exception.

`Error` and `Exception` are siblings, and the distinction is one of intent — an
`Error` means something has gone wrong with the environment the program runs in,
rather than with the program's own logic, and is not meant to be caught. This
page catches it to show the name, and that is the only good reason to: by the
time it is thrown, an unknown number of frames have been abandoned part-way
through, and continuing is a guess.

The practical depth is a few thousand frames and depends on the stack size and
how much each frame holds, so it is not a number to design against. **If the
depth of the recursion grows with the size of the input, use a loop.**

## Why Java will not save you here

```java Tail.java
public class Tail {
    static long sumTo(int n, long accumulator) {
        if (n == 0) {
            return accumulator;
        }
        return sumTo(n - 1, accumulator + n);
    }

    public static void main(String[] args) {
        System.out.println(sumTo(1000, 0));

        try {
            System.out.println(sumTo(1_000_000, 0));
        } catch (StackOverflowError error) {
            System.out.println("overflowed at a million");
        }
    }
}
```

```output
500500
overflowed at a million
```

That method is **tail recursive**: the recursive call is the last thing it does,
and nothing waits in the frame for the result. In a language that guarantees
tail-call elimination the compiler would reuse the frame and this would run to a
billion without growing the stack.

Java makes no such guarantee and the JVM does not do it. A tail-recursive method
in Java costs exactly as many frames as a non-tail-recursive one, so writing an
accumulator version buys you nothing in depth — which is a genuine difference
between Java and Scala, Kotlin with `tailrec`, or most functional languages, and
worth knowing before you restructure a method hoping it will help.

The loop version has no depth at all:

```java Tail.java
public class Tail {
    static long sumTo(int n) {
        long total = 0;
        for (int i = 1; i <= n; i++) {
            total += i;
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sumTo(1000));
        System.out.println(sumTo(1_000_000));
    }
}
```

```output
500500
500000500000
```

## Where recursion is the right answer

Not on a list of numbers. On data that is itself recursive:

```java Tree.java
import java.util.List;

public class Tree {
    record Node(String name, List<Node> children) {}

    static int countAll(Node node) {
        int count = 1;
        for (Node child : node.children()) {
            count += countAll(child);
        }
        return count;
    }

    static void print(Node node, String indent) {
        System.out.println(indent + node.name());
        for (Node child : node.children()) {
            print(child, indent + "  ");
        }
    }

    public static void main(String[] args) {
        Node tree = new Node("root", List.of(
            new Node("docs", List.of(
                new Node("readme.md", List.of()))),
            new Node("src", List.of(
                new Node("app.java", List.of()),
                new Node("util.java", List.of())))));

        print(tree, "");
        System.out.println(countAll(tree) + " nodes");
    }
}
```

```output
root
  docs
    readme.md
  src
    app.java
    util.java
6 nodes
```

A folder contains folders; a node contains nodes. The recursion follows the
shape of the data, and the base case needs no `if` at all — a node with no
children simply runs the loop zero times.

Writing this as a loop means keeping your own stack of nodes still to visit,
which is the same algorithm with the bookkeeping moved from the JVM into your
code. That is worth doing when the depth could be large, and not before.

## Recomputing the same thing

The classic warning, and it is about arithmetic rather than about the stack:

```java Fibonacci.java
public class Fibonacci {
    static int calls = 0;

    static long fibonacci(int n) {
        calls++;
        if (n <= 1) {
            return n;
        }
        return fibonacci(n - 1) + fibonacci(n - 2);
    }

    public static void main(String[] args) {
        System.out.println(fibonacci(10) + " in " + calls + " calls");

        calls = 0;
        System.out.println(fibonacci(20) + " in " + calls + " calls");

        calls = 0;
        System.out.println(fibonacci(30) + " in " + calls + " calls");
    }
}
```

```output
55 in 177 calls
6765 in 21891 calls
832040 in 2692537 calls
```

Each step of ten in `n` multiplies the work by roughly fifteen. The method is
correct and recomputes `fibonacci(5)` thousands of times, because the two
branches of the recursion overlap and nothing remembers the earlier answer.

The depth here is only 30 — the stack is fine. The problem is the *breadth*, and
the fix is to remember results (memoisation) or to work upwards with a loop.
Recursion is not slow; recomputation is.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| No base case | `StackOverflowError` | Add one |
| A base case never reached | Subtracting 2 from an odd number never hits zero | Test with `<=`, not `==` |
| Recursing on the same value | No progress; the error looks identical | Check the argument changes |
| Expecting tail recursion to be free | Java does not eliminate tail calls | Write the loop |
| Catching `StackOverflowError` to carry on | The state is unclear | Recurse less deeply |
| Depth that grows with the input | The stack is not big enough to ignore | A loop, or an explicit stack |
| Naive recursion over overlapping subproblems | Correct and exponential | Memoise |

## Practice

```java Practice.java
public class Practice {
    static int countDown(int n) {
        System.out.print(n + " ");
        if (n <= 0) {
            return 0;
        }
        return countDown(n - 2);
    }

    public static void main(String[] args) {
        countDown(5);
        System.out.println();
    }
}
```

<details><summary>The step is minus 2 from an odd start. Where does it stop, and what would happen if the base case were n == 0?</summary>

```output
5 3 1 -1 
```

It stops at −1, having never once been zero: 5, 3, 1, then 1 − 2 = −1, which
satisfies `n <= 0`.

Change that base case to `if (n == 0)` and the method never stops. `n` steps
straight past zero and keeps going negative until the stack runs out and throws
`StackOverflowError`.

There is no output block for that version on this page, and the reason is the
same determinism rule the collections lessons ran into: the program prints
several thousand numbers and the exact count depends on the stack size and how
much each frame holds, so it differs between machines and between runs. An
example whose output cannot be reproduced cannot be published here as a checked
claim.

The habit that avoids the whole problem: write a base case as `<=` or `>=`
rather than `==` whenever the step could skip the exact value. It costs one
character and turns an infinite recursion into a terminating one.

</details>

```java Practice.java
public class Practice {
    static String reverse(String text) {
        if (text.isEmpty()) {
            return text;
        }
        return reverse(text.substring(1)) + text.charAt(0);
    }

    public static void main(String[] args) {
        System.out.println(reverse("recursion"));
        System.out.println(reverse(""));
    }
}
```

<details><summary>How does the reversal actually happen?</summary>

```output
noisrucer

```

The second line is empty, which is the base case returning the empty string it
was given.

Follow the first call: `reverse("recursion")` waits for `reverse("ecursion")`
and then appends `'r'` to whatever comes back. Each frame holds one character
and appends it *after* the result of the frames below, so the characters are
re-attached in reverse order on the way out.

It is a neat demonstration and a poor implementation: each `substring` copies
the rest of the string, so a long input does quadratic work and nine frames deep
for nine characters. `new StringBuilder(text).reverse()` is the real answer.

</details>

:::keypoints
- Each call is a stack frame, and the stack holds thousands — not millions.
- A base case plus arguments that move towards it are both required.
- Java has no tail-call optimisation, so deep recursion must become a loop.
- Recursion suits trees and nested data, where the structure is itself recursive.
- Overlapping subproblems need memoisation, or the cost is exponential.
:::
