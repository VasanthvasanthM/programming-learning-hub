---
title: How to debug Java — reading a stack trace
description: Which line of a stack trace actually matters, how to follow a Caused by chain, and the three checks that find most bugs before you reach for a debugger.
kind: lesson
track: java
block: E · Errors, files, debugging
order: 34
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: The first line of a stack trace says what went wrong. The frames below say how the program got there, most recent first. The frame to read first is the topmost one in code you wrote.
faq:
 - question: Which line of the trace should I read first?
  answer: The first line, for the exception type and message. Then scan down to the first frame naming one of your own classes — that is where to start looking.
 - question: What does "Caused by" mean?
  answer: One exception was wrapped in another. The last Caused by in the chain is the original failure, so read the bottom one first.
 - question: What is "... 23 more"?
  answer: The remaining frames are identical to the ones already printed above, so Java does not repeat them. Nothing is hidden.
 - question: Why is my line number wrong?
  answer: Usually because the compiled class is older than the source. Rebuild. A long chained line also reports as one line, so split it to find out which call failed.
 - question: Do I need a debugger?
  answer: Often not. Printing the values just before the failing line finds most bugs faster. Use a debugger when the state is large, or the failure is deep inside a loop.
---

A stack trace is not noise. It is a report with a fixed shape, and reading it in
the right order finds most bugs in under a minute.

```java Orders.java
public class Orders {
  static int priceOf(String item) {
    return item.length() * 10;
  }

  static int totalFor(String[] items) {
    int total = 0;
    for (String item : items) {
      total += priceOf(item);
    }
    return total;
  }

  public static void main(String[] args) {
    String[] items = {"cable", null, "adapter"};
    System.out.println(totalFor(items));
  }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<parameter1>" is null
	at Orders.priceOf(Orders.java:3)
	at Orders.totalFor(Orders.java:9)
	at Orders.main(Orders.java:16)
[exit status 1]
```

Read it in three steps.

**1. The first line: what happened.** A `NullPointerException`, and the message
says `Cannot invoke "String.length()" because ... is null`. Something was null
when `length()` was called on it.

**2. The top frame: where it happened.** `Orders.priceOf(Orders.java:3)` — line 3,
inside `priceOf`.

**3. The frames below: how it got there.** `main` called `totalFor` at line 17,
which called `priceOf` at line 9.

Now the fix is obvious: `priceOf` was handed a null, and line 17 shows the array
with a `null` in it.

:::keypoints
- line 1 = what
- top frame = where
- lower frames = how it got there
:::

## Find your own frame

Real traces are mostly library code. The useful frame is the topmost one that
names a class **you** wrote.

```java Parsing.java
import java.util.List;

public class Parsing {
  static int sum(List<String> values) {
    return values.stream().mapToInt(Integer::parseInt).sum();
  }

  public static void main(String[] args) {
    System.out.println(sum(List.of("1", "2", "three")));
  }
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "three"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at java.base/java.util.stream.ReferencePipeline$4$1.accept(ReferencePipeline.java:214)
	at java.base/java.util.AbstractList$RandomAccessSpliterator.forEachRemaining(AbstractList.java:722)
	at java.base/java.util.stream.AbstractPipeline.copyInto(AbstractPipeline.java:509)
	at java.base/java.util.stream.AbstractPipeline.wrapAndCopyInto(AbstractPipeline.java:499)
	at java.base/java.util.stream.ReduceOps$ReduceOp.evaluateSequential(ReduceOps.java:921)
	at java.base/java.util.stream.AbstractPipeline.evaluate(AbstractPipeline.java:234)
	at java.base/java.util.stream.IntPipeline.reduce(IntPipeline.java:515)
	at java.base/java.util.stream.IntPipeline.sum(IntPipeline.java:473)
	at Parsing.sum(Parsing.java:5)
	at Parsing.main(Parsing.java:9)
[exit status 1]
```

Fourteen frames, twelve of them `java.base`. Skip them.

`Parsing.sum(Parsing.java:5)` is the first frame in your code, and the message
already names the culprit: `For input string: "three"`.

A long trace is not a worse bug than a short one. It just has more library
between your mistake and the complaint.

## Caused by

When one exception is wrapped in another, the trace has sections.

```java Loading.java
public class Loading {
  static int parsePort(String text) {
    try {
      return Integer.parseInt(text);
    } catch (NumberFormatException e) {
      throw new IllegalStateException("bad port setting: " + text, e);
    }
  }

  static void start() {
    parsePort("eighty");
  }

  public static void main(String[] args) {
    start();
  }
}
```

```output
Exception in thread "main" java.lang.IllegalStateException: bad port setting: eighty
	at Loading.parsePort(Loading.java:6)
	at Loading.start(Loading.java:11)
	at Loading.main(Loading.java:15)
Caused by: java.lang.NumberFormatException: For input string: "eighty"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at Loading.parsePort(Loading.java:4)
	... 2 more
[exit status 1]
```

**Read the bottom section first.** The top says what the program was doing; the
last `Caused by` says what actually went wrong. In a real application there may
be four of these, and the original is always at the end.

`... 2 more` means the remaining frames are the same as the ones above, so they
are not repeated. Nothing is hidden.

## When the message is not enough

Java 14 and later generate the detailed `NullPointerException` messages. They are
good enough to replace most debugging:

```java Chained.java
import java.util.List;
import java.util.Map;

public class Chained {
  record Address(String city) {}
  record Customer(Address address) {}

  public static void main(String[] args) {
    Map<String, Customer> customers = Map.of("ana", new Customer(null));

    System.out.println(customers.get("ana").address().city().toUpperCase());
  }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "Chained$Address.city()" because the return value of "Chained$Customer.address()" is null
	at Chained.main(Chained.java:11)
[exit status 1]
```

One line of code with four calls on it, and the message names exactly which call
returned null: `Chained$Customer.address()`.

That is worth checking against the code. The customer was built as `new Customer(null)`, so `address()` is the null one — and the failure is the
`city()` call that followed it, not the `toUpperCase()` at the end.

Before Java 14 this said only `NullPointerException`, and you had to split the
line into four statements to find out which call it was. If that is what you are
seeing, you are on an old JDK.

## Why it works — where a trace comes from

Every method call pushes a frame onto the call stack (lesson 23). When an
exception is created, Java walks that stack and records one entry per frame.

So the trace is a snapshot of the call stack at the moment the exception was
**created**, not where it was caught. That explains its shape:

- the top frame is the most recent call, because it is the top of the stack
- the bottom frame is `main`, because that is the bottom of the stack
- `Caused by` is a second trace, taken when the original exception was created

The line numbers come from a table the compiler writes into the class file. That
table is the reason for the one case where a trace lies to you: if the `.class`
file is older than the `.java` file, the numbers point at the old lines. If a
trace names a line that cannot possibly throw, rebuild before investigating.

## The three checks that find most bugs

Before reaching for a debugger:

| Check | How |
| --- | --- |
| What is the value just before the failing line? | Print it |
| Does the method get what you think it gets? | Print the arguments at the top |
| Does the failure still happen with less input? | Cut the input in half, twice |

```java Narrowing.java
import java.util.List;

public class Narrowing {
  static int longest(List<String> names) {
    System.out.println("longest() received: " + names);

    int best = 0;
    for (String name : names) {
      System.out.println(" checking " + name + " (" + name.length() + ")");
      best = Math.max(best, name.length());
    }
    return best;
  }

  public static void main(String[] args) {
    System.out.println(longest(List.of("ana", "charlie", "bo")));
  }
}
```

```output
longest() received: [ana, charlie, bo]
 checking ana (3)
 checking charlie (7)
 checking bo (2)
7
```

Four lines of output for one call, and together they answer three questions:
what the method received, what it looked at, and in what order.

That last one matters more than it sounds. A loop can produce the right answer
while visiting things in the wrong order, and a total or a maximum will hide
it. Only a "first match" or "last wins" rule brings it out.

A debugger shows you one step at a time. Printing shows you the whole
sequence, which is usually what you need to see.

:::warning
Remove debugging prints before committing, or move them to a logger. A
`System.out.println` left in a loop is both noise and a real performance cost.
:::

## Common mistakes

**Reading only the top frame.** It is usually inside the library. Find your own.

**Reading only the first exception.** The last `Caused by` is the real one.

**Ignoring the message.** It often names the variable, the value and the method.

**Assuming the line number is wrong.** It is right. A chained call reports as one
line, so split it to see which part failed.

**Changing code before reproducing.** Make it fail reliably first, then change one
thing.

**Catching and printing, then carrying on.** The program continues with wrong
data and fails somewhere less useful.

## Practice

```java Practice.java
public class Practice {
  static String nameFor(int id) {
    String[] names = {"ana", "bo"};
    return names[id];
  }

  static void show(int id) {
    System.out.println("name: " + nameFor(id));
  }

  public static void main(String[] args) {
    show(0);
    show(5);
  }
}
```

<details><summary>Which line do you look at first, and what is the bug?</summary>

```output
name: ana
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 2
	at Practice.nameFor(Practice.java:4)
	at Practice.show(Practice.java:8)
	at Practice.main(Practice.java:13)
[exit status 1]
```

The first line says the index was 5 and the length was 2 — the whole bug, in one
sentence.

The top frame, line 4, is where it blew up. But the *fault* is at the bottom:
line 13 passed 5. That is the general shape — the top frame tells you where to
look, and the lower frames tell you who is responsible.

Fixing line 4 by clamping the index would hide the real problem, which is a
caller asking for a name that does not exist.

</details>

```java Practice.java
public class Practice {
  static int divide(int a, int b) {
    return a / b;
  }

  public static void main(String[] args) {
    int[] numbers = {10, 5, 0, 2};
    int total = 0;

    for (int i = 0; i < numbers.length; i++) {
      System.out.println("i=" + i + " value=" + numbers[i]);
      total += divide(100, numbers[i]);
    }

    System.out.println(total);
  }
}
```

<details><summary>The print is already there. What does it tell you?</summary>

```output
i=0 value=10
i=1 value=5
i=2 value=0
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Practice.divide(Practice.java:3)
	at Practice.main(Practice.java:12)
[exit status 1]
```

The print narrowed it before the trace even appeared: the failure came right
after `i=2 value=0`.

That is the whole technique. One print of the loop variable and the value turns
"it throws somewhere in this loop" into "it throws on the third element, which is
zero".

Note that the trace alone would not have told you *which* element. It names line
12, and line 12 runs four times.

</details>

:::keypoints
- First line = what went wrong. Top frame = where. Lower frames = how it got
 there.
- Skip the `java.base` frames and find the topmost class you wrote.
- With `Caused by`, the last one in the chain is the original failure.
- `... 2 more` means repeated frames, not hidden ones.
- Print the value just before the failing line; it finds most bugs faster than a
 debugger.
:::
