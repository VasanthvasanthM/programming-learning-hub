---
title: Java threads and concurrency basics
description: How to run work on another thread, why a shared counter loses increments, and the three tools that fix it without you writing a lock.
kind: lesson
track: java
block: G · Real code
order: 44
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A thread runs code alongside your main thread. Two threads changing the same variable will lose updates, because count++ is three steps rather than one. Use AtomicInteger, a synchronized block, or an ExecutorService that returns results.
faq:
  - question: Why does count++ lose updates?
    answer: Because it reads the value, adds one, and writes it back. Two threads can read the same value before either writes, so one increment is overwritten.
  - question: What does join do?
    answer: It waits for that thread to finish. Without it, the main thread carries on and may print a result before the work is done.
  - question: Should I create threads directly?
    answer: Rarely. An ExecutorService manages a pool for you and gives back a Future per task, which is both faster and easier to reason about.
  - question: What is a virtual thread?
    answer: A thread managed by the JVM rather than the operating system, added in Java 21. They are cheap enough to create in millions, which suits code that waits on input and output.
  - question: Is printing from several threads safe?
    answer: Each println is safe on its own, but the order between threads is not fixed. Collect results and print them from one thread if the order matters.
---

A thread runs code alongside the thread you are already on.

```java Threads.java
public class Threads {
    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            System.out.println("worker: running on " + Thread.currentThread().getName());
        });

        worker.setName("worker-1");
        worker.start();
        worker.join();

        System.out.println("main: worker finished");
        System.out.println("main: running on " + Thread.currentThread().getName());
    }
}
```

```output
worker: running on worker-1
main: worker finished
main: running on main
```

Three things in that small example.

`start()` begins the thread. Calling `run()` instead would simply execute the
body on the current thread, which is the first mistake everyone makes.

`join()` waits for it to finish. Without it, `main` would carry straight on and
the two lines could print in either order.

And the output above is only in a fixed order **because** of the `join`.

:::warning
`worker.run()` compiles and runs the code on the calling thread. Only `start()`
creates a thread. Nothing warns you.
:::

## The lost update

Two threads changing the same variable lose work.

```java Racing.java
public class Racing {
    static int count = 0;

    public static void main(String[] args) throws InterruptedException {
        Runnable job = () -> {
            for (int i = 0; i < 100_000; i++) {
                count++;
            }
        };

        Thread a = new Thread(job);
        Thread b = new Thread(job);

        a.start();
        b.start();
        a.join();
        b.join();

        System.out.println(count);
    }
}
```

There is no output block under that example, and the reason is the lesson: **the
number is different every time you run it**. Two hundred thousand is the only
answer it should give, and runs here produced 128,667, then 200,000, then
173,418.

That is why it cannot be published as a checked result — and it is also exactly
what makes the bug dangerous. It sometimes gives the right answer.

`count++` looks like one step and is three:

| Step | What happens |
| --- | --- |
| read | fetch `count` into the thread |
| add | add one to the copy |
| write | store it back |

Two threads can read 41, both add one, and both write 42. One increment is gone.

## Three fixes

The first is to make the operation atomic.

```java Atomic.java
import java.util.concurrent.atomic.AtomicInteger;

public class Atomic {
    static final AtomicInteger count = new AtomicInteger();

    public static void main(String[] args) throws InterruptedException {
        Runnable job = () -> {
            for (int i = 0; i < 100_000; i++) {
                count.incrementAndGet();
            }
        };

        Thread a = new Thread(job);
        Thread b = new Thread(job);

        a.start();
        b.start();
        a.join();
        b.join();

        System.out.println(count.get());
    }
}
```

```output
200000
```

`incrementAndGet()` is a single indivisible step, so nothing can read a value
that is about to be overwritten. The answer is exact, and it is exact on every
run.

The second is a `synchronized` block, which lets one thread at a time into a
section.

```java Synced.java
public class Synced {
    static int count = 0;
    static final Object lock = new Object();

    public static void main(String[] args) throws InterruptedException {
        Runnable job = () -> {
            for (int i = 0; i < 100_000; i++) {
                synchronized (lock) {
                    count++;
                }
            }
        };

        Thread a = new Thread(job);
        Thread b = new Thread(job);

        a.start();
        b.start();
        a.join();
        b.join();

        System.out.println(count);
    }
}
```

```output
200000
```

Correct, and slower than the atomic version — every increment now acquires and
releases a lock. Use `synchronized` when several fields must change together;
use an atomic when one does.

The third fix is the best one: **do not share the variable at all.**

```java Separate.java
public class Separate {
    public static void main(String[] args) throws InterruptedException {
        int[] totals = new int[2];

        Thread a = new Thread(() -> {
            for (int i = 0; i < 100_000; i++) {
                totals[0]++;
            }
        });
        Thread b = new Thread(() -> {
            for (int i = 0; i < 100_000; i++) {
                totals[1]++;
            }
        });

        a.start();
        b.start();
        a.join();
        b.join();

        System.out.println(totals[0] + totals[1]);
    }
}
```

```output
200000
```

Each thread owns one slot, so nothing is shared and no lock is needed. Giving
each thread its own data and combining at the end is almost always the right
shape.

## Thread pools

Creating threads by hand stops scaling quickly. An `ExecutorService` keeps a
pool and hands back a result per task.

```java Pools.java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class Pools {
    static int lengthOf(String word) {
        return word.length();
    }

    public static void main(String[] args) throws InterruptedException, ExecutionException {
        List<String> words = List.of("alpha", "bo", "charlie", "dee");

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Future<Integer>> futures = new ArrayList<>();

            for (String word : words) {
                futures.add(pool.submit(() -> lengthOf(word)));
            }

            int total = 0;
            for (int i = 0; i < futures.size(); i++) {
                int length = futures.get(i).get();
                System.out.println(words.get(i) + " -> " + length);
                total += length;
            }

            System.out.println("total " + total);
        }
    }
}
```

```output
alpha -> 5
bo -> 2
charlie -> 7
dee -> 3
total 17
```

The output is in a fixed order even though the work ran on two threads, because
the results are **read back in submission order**. `future.get()` waits for that
particular task.

Printing from inside the tasks would give an order that changes between runs.
Collecting the results and printing them from one thread is what makes this
checkable — and is the right habit regardless.

Since Java 21 an `ExecutorService` is `AutoCloseable`, so a try-with-resources
block waits for the tasks and shuts the pool down. Before that you had to call
`shutdown()` and `awaitTermination` yourself, and forgetting meant a program that
never exited.

## Virtual threads

Java 21 added threads managed by the JVM rather than the operating system.

```java Virtual.java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class Virtual {
    public static void main(String[] args) {
        AtomicInteger completed = new AtomicInteger();

        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) {
                pool.submit(completed::incrementAndGet);
            }
        }

        System.out.println(completed.get() + " tasks finished");
    }
}
```

```output
10000 tasks finished
```

Ten thousand threads, and the program finishes instantly. A platform thread
costs about a megabyte of stack, so ten thousand of those would not start; a
virtual thread costs a few hundred bytes.

They are for code that **waits** — on a network call, a database, a file. They do
not make calculation faster, because the work still needs a processor core.

## Why it works

Each thread has its own stack, and therefore its own copies of local variables.
That is why the `totals` example needed no lock: nothing in it was shared except
an array, and each thread touched a different slot.

What is shared is the heap: every object and every static field. Two threads
reaching the same object can read and write it at the same moment, and the result
depends on timing the JVM does not promise.

There is a second problem beyond lost updates. Each processor core has its own
cache, so a value written by one thread may not be visible to another for some
time. `synchronized` and the atomic classes both fix visibility as well as
atomicity — which is why "just use `volatile`" is not an answer to a lost update,
and why a plain `int` is not safe even with careful ordering.

The practical rules are short:

- Share nothing you do not have to.
- Where you must share, use an atomic for one value, `synchronized` for several.
- Prefer an `ExecutorService` to creating threads.
- Collect results and combine them on one thread.

## Common mistakes

**Calling `run()` instead of `start()`.** No thread is created.

**Forgetting `join()`.** Main prints a result before the work is finished.

**`count++` on a shared field.** It is three steps.

**Printing from several threads and expecting an order.** There is none.

**A `HashMap` shared between threads.** It can corrupt internally. Use
`ConcurrentHashMap`.

**Not closing an `ExecutorService`.** Before Java 21 the program never exits.

**Using virtual threads for calculation.** They help code that waits, not code
that computes.

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> System.out.println("from the worker"));

        worker.run();
        System.out.println("after run()");

        worker.start();
        worker.join();
        System.out.println("after start()");
    }
}
```

<details><summary>run() and then start() on the same thread object.</summary>

```output
from the worker
after run()
from the worker
after start()
```

The body ran twice.

`worker.run()` is an ordinary method call: it executed the body on the **main**
thread, which is why its line appears before `after run()` with no thread
involved at all.

`worker.start()` then created a real thread, which ran the body again.

Note that calling `start()` twice would throw `IllegalThreadStateException` — a
thread object can only be started once. `run()` can be called any number of
times, because it is just a method.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Practice {
    public static void main(String[] args) throws InterruptedException {
        List<Integer> unsafe = new ArrayList<>();
        List<Integer> safe = Collections.synchronizedList(new ArrayList<>());

        Runnable job = () -> {
            for (int i = 0; i < 1000; i++) {
                safe.add(i);
            }
        };

        Thread a = new Thread(job);
        Thread b = new Thread(job);
        a.start();
        b.start();
        a.join();
        b.join();

        System.out.println(safe.size());
        System.out.println(unsafe.size());
    }
}
```

<details><summary>One list is synchronised. What are the two sizes?</summary>

```output
2000
0
```

The synchronised list holds exactly 2000 entries, because every `add` was
serialised.

`unsafe` is empty only because nothing ever added to it — it is there as a
reminder of what was avoided. Had both threads filled it instead, the size would
have been *some number up to 2000*, differing every run, and `ArrayList` can also
corrupt its internal array under concurrent growth rather than merely losing
entries.

For real work prefer `ConcurrentHashMap` and the classes in
`java.util.concurrent` over the `Collections.synchronized*` wrappers: the wrappers
lock the whole collection for every operation, while the concurrent collections
are built for it.

</details>

:::keypoints
- `start()` creates a thread; `run()` just calls the method.
- `join()` waits for a thread to finish.
- `count++` is read, add, write — so two threads lose updates.
- Fix it with `AtomicInteger` for one value, `synchronized` for several, or by
  not sharing at all.
- Prefer an `ExecutorService`, and combine results on one thread so the order is
  defined.
:::
