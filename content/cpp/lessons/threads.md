---
title: C++ threads and async basics
description: How to run work in parallel and get the answers back in order, why a shared counter without a mutex is wrong even when it looks right, and what jthread fixed.
kind: lesson
track: cpp
block: G · Real code
order: 44
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Start work with std::async and collect it with future::get, or use std::jthread when you need the thread itself. Any value two threads touch needs a mutex or an atomic, and unsynchronised access is undefined behaviour rather than a wrong number.
faq:
  - question: std::thread or std::async?
    answer: std::async when you want a result, because the future carries the value and any exception back. std::thread or jthread when you want a long-running thread rather than an answer.
  - question: What happens if I forget to join a thread?
    answer: Its destructor calls std::terminate and the program dies. std::jthread, added in C++20, joins automatically and removes the whole class of mistake.
  - question: Is ++counter safe from two threads?
    answer: No. It is a read, an add and a write, and two threads can interleave them. Use std::atomic<int> or guard it with a mutex.
  - question: Why is my threaded output interleaved?
    answer: Because std::cout is thread-safe but not atomic per statement. Two threads printing at once produce correctly formed characters in an unpredictable order.
  - question: How many threads should I start?
    answer: Around std::thread::hardware_concurrency for processor-bound work. More threads than cores adds switching cost without adding throughput.
---

`std::async` starts work and hands you a `std::future` to collect it.

```cpp main.cpp
#include <future>
#include <iostream>
#include <vector>

int slowSquare(int n) {
    return n * n;
}

int main() {
    std::future<int> first = std::async(std::launch::async, slowSquare, 4);
    std::future<int> second = std::async(std::launch::async, slowSquare, 5);

    std::cout << first.get() << '\n';
    std::cout << second.get() << '\n';

    std::vector<std::future<int>> futures;
    for (int i = 1; i <= 4; ++i) {
        futures.push_back(std::async(std::launch::async, slowSquare, i));
    }

    for (auto& future : futures) {
        std::cout << future.get() << ' ';
    }
    std::cout << '\n';
}
```

```output
16
25
1 4 9 16 
```

Four tasks ran in whatever order the scheduler chose, and the results came back
in the order **you** asked for them.

That is why the output of this page is reproducible at all. `get()` waits for
that particular task and returns its value, so the printing is sequential even
though the work was not.

`std::launch::async` is worth writing explicitly. Without it the library may
choose to run the task lazily on the calling thread when you call `get()`, which
is legal and surprising.

## Exceptions cross the boundary

```cpp main.cpp
#include <future>
#include <iostream>
#include <stdexcept>

int mayFail(bool shouldFail) {
    if (shouldFail) {
        throw std::runtime_error{"failed inside the task"};
    }
    return 42;
}

int main() {
    auto good = std::async(std::launch::async, mayFail, false);
    auto bad = std::async(std::launch::async, mayFail, true);

    std::cout << good.get() << '\n';

    try {
        std::cout << bad.get() << '\n';
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << '\n';
    }
}
```

```output
42
caught: failed inside the task
```

The exception was thrown on one thread and caught on another.

`std::async` stores it in the future and rethrows it from `get()`. That is the
main practical advantage over a bare `std::thread`, where an escaping exception
calls `std::terminate` and there is nothing you can do about it.

## Threads directly

```cpp main.cpp
#include <iostream>
#include <thread>
#include <vector>

void fillSlot(std::vector<int>& results, std::size_t index, int value) {
    results[index] = value * value;
}

int main() {
    std::vector<int> results(4, 0);
    std::vector<std::thread> threads;

    for (std::size_t i = 0; i < results.size(); ++i) {
        threads.emplace_back(fillSlot, std::ref(results), i, static_cast<int>(i) + 1);
    }

    for (auto& thread : threads) {
        thread.join();
    }

    for (int result : results) {
        std::cout << result << ' ';
    }
    std::cout << '\n';
    std::cout << threads.size() << " threads joined\n";
}
```

```output
1 4 9 16 
4 threads joined
```

Four threads wrote to four **different** slots of one vector, which needs no
mutex: no two threads touch the same memory.

That is the pattern to reach for first. Give each thread its own output location
and the synchronisation problem disappears.

Note `std::ref(results)`. A thread copies its arguments by default, so without it
each thread would fill its own copy of the vector and the results would all be
zero.

:::warning
A `std::thread` that is destroyed without `join()` or `detach()` calls
`std::terminate`. There is no default and no warning — the committee chose to
crash rather than guess.
:::

## jthread

```cpp main.cpp
#include <iostream>
#include <thread>

int main() {
    int result = 0;

    {
        std::jthread worker{[&result] { result = 42; }};
    }

    std::cout << result << '\n';
    std::cout << "the jthread joined itself at the closing brace\n";
}
```

```output
42
the jthread joined itself at the closing brace
```

`std::jthread` joins in its destructor. The closing brace waits for the thread,
which is why reading `result` afterwards is safe.

It is C++20 and it is what you should use. `std::thread` remains for code that
genuinely wants to `detach`, and for everything written before 2020.

| | `std::thread` | `std::jthread` |
| --- | --- | --- |
| Destructor without join | `std::terminate` | joins |
| Cooperative cancellation | none | `request_stop` and `std::stop_token` |
| Available since | C++11 | C++20 |
## Shared state needs protecting

```cpp main.cpp
#include <atomic>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

int main() {
    const int threadCount = 8;
    const int perThread = 10000;

    std::atomic<int> atomicCount{0};
    int guardedCount = 0;
    std::mutex mutex;

    std::vector<std::jthread> threads;
    for (int t = 0; t < threadCount; ++t) {
        threads.emplace_back([&] {
            for (int i = 0; i < perThread; ++i) {
                ++atomicCount;

                std::lock_guard<std::mutex> lock{mutex};
                ++guardedCount;
            }
        });
    }
    threads.clear();

    std::cout << "expected: " << threadCount * perThread << '\n';
    std::cout << "atomic:   " << atomicCount << '\n';
    std::cout << "guarded:  " << guardedCount << '\n';
}
```

```output
expected: 80000
atomic:   80000
guarded:  80000
```

Both counters are exactly right, every time, and that is the point of the
example.

`std::atomic<int>` makes `++` a single indivisible operation.
`std::lock_guard` locks the mutex on construction and unlocks it in its
destructor, so the increment inside cannot be interleaved — and the unlock
happens even if the body throws.

:::warning
Remove the atomic and the lock and `++count` becomes a read, an add and a write
that two threads can interleave, losing increments. The result is usually a bit
less than 80000 and sometimes exactly right, which is what makes the bug so hard
to find.

There is no output block for that version on this page. Unsynchronised access to
the same variable is a **data race**, which the standard calls undefined
behaviour — not "a wrong number", but a program with no defined meaning at all.
:::

## Printing from threads

```cpp main.cpp
#include <iostream>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

int main() {
    std::vector<std::string> lines(4);

    {
        std::vector<std::jthread> threads;
        for (std::size_t i = 0; i < lines.size(); ++i) {
            threads.emplace_back([&lines, i] {
                std::ostringstream out;
                out << "thread " << i << " finished";
                lines[i] = out.str();
            });
        }
    }

    for (const auto& line : lines) {
        std::cout << line << '\n';
    }
}
```

```output
thread 0 finished
thread 1 finished
thread 2 finished
thread 3 finished
```

Each thread built its line into its own `std::ostringstream` and stored it in its
own slot. The printing happened afterwards, on one thread, in order.

Printing directly from the threads would also be safe — `std::cout` will not
corrupt itself — but the **order** would be whatever the scheduler decided, and
one thread's `<<` chain can be split by another's. That is why no example on
this page prints from inside a thread.

## Why it works

A thread is an operating system object with its own stack and its own registers,
sharing all the heap and global memory of the process. Everything difficult
follows from the second half of that sentence.

`++count` compiles to three instructions — load, add, store — and a thread can be
suspended between any two of them. Two threads loading 5, each adding 1, and each
storing 6 is how an increment disappears.

| Tool | Cost | Use for |
| --- | --- | --- |
| separate memory per thread | nothing | the default: no sharing, no problem |
| `std::atomic<T>` | one locked instruction | counters, flags, simple values |
| `std::mutex` with `lock_guard` | a system call under contention | anything larger than a word |
| `std::future` | one allocation | getting a result back |

Work down that table in order. The fastest synchronisation is the kind you did
not need because each thread wrote somewhere different.

The compiler and the processor both reorder memory operations, which is the
deeper reason a data race is undefined rather than merely racy: there is no
"actual order" that your reasoning could be wrong about. Atomics and mutexes
impose one.

## Common mistakes

**A `std::thread` destroyed without `join()`.** The program terminates; use
`std::jthread`.

**`++shared` from two threads.** A data race, however small the window.

**Passing a reference without `std::ref`.** The thread gets a copy.

**Capturing a local by reference in a thread that outlives it.** Dangling.

**Printing from several threads and expecting an order.** There is none.

**`std::async` without `std::launch::async`.** It may run lazily on your own
thread.

## Practice

```cpp main.cpp
#include <future>
#include <iostream>
#include <numeric>
#include <vector>

int sumRange(const std::vector<int>& values, std::size_t from, std::size_t to) {
    return std::accumulate(values.begin() + from, values.begin() + to, 0);
}

int main() {
    std::vector<int> values(1000);
    std::iota(values.begin(), values.end(), 1);

    auto firstHalf = std::async(std::launch::async, sumRange, std::cref(values), 0, 500);
    auto secondHalf = std::async(std::launch::async, sumRange, std::cref(values), 500, 1000);

    int total = firstHalf.get() + secondHalf.get();

    std::cout << total << '\n';
    std::cout << (total == 1000 * 1001 / 2) << '\n';
}
```

<details><summary>Splitting a sum across two tasks.</summary>

```output
500500
1
```

The sum of 1 to 1000, computed in two halves and checked against the formula.

Two things make it correct. The halves read **different** parts of the vector and
write nothing, so no synchronisation is needed at all. And `std::cref` passes the
vector by reference rather than copying a thousand integers into each task.

`std::accumulate` with a starting value of `0` returns an `int`. For a larger
range that would overflow silently — pass `0LL` to accumulate into a `long long`.
Splitting work across threads does not change the arithmetic rules.

</details>

```cpp main.cpp
#include <chrono>
#include <future>
#include <iostream>

int main() {
    auto task = std::async(std::launch::async, [] {
        return 42;
    });

    std::future_status status = task.wait_for(std::chrono::seconds{5});

    std::cout << (status == std::future_status::ready) << '\n';
    std::cout << task.get() << '\n';
    std::cout << task.valid() << '\n';
}
```

<details><summary>Waiting with a timeout, then getting the value.</summary>

```output
1
42
0
```

The last line is the one to remember: after `get()`, the future is **empty**.

`valid()` reports false because `get()` moves the result out. Calling `get()` a
second time throws `std::future_error`, which is a real bug in loops that read a
future more than once — store the value in a variable instead.

`wait_for` is how you avoid blocking forever on a task that may never finish. It
returns `ready`, `timeout` or `deferred`, and that third value is how you
discover someone omitted `std::launch::async`.

</details>

:::keypoints
- `std::async` plus `future::get` runs work in parallel and returns results in
  your order.
- A future also carries an exception across the thread boundary.
- `std::jthread` joins in its destructor; a bare `std::thread` terminates the
  program instead.
- Give each thread its own memory first; reach for `std::atomic` or a mutex only
  when you cannot.
- Unsynchronised shared access is a data race, which is undefined behaviour.
:::
