---
title: Concurrency
description: How Send and Sync turn a data race into a compile error, when a channel beats a mutex, and why the order threads print in is not something any page can promise.
kind: lesson
track: rust
block: G · Practical
order: 29
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Start a thread with thread::spawn and a move closure, then join it to collect its value. Share data through an Arc of a Mutex, or avoid sharing by sending owned values down a channel. Anything unsafe to use across threads is rejected at compile time.
related:
  - borrowing
  - trait-objects
  - error-handling
faq:
  - question: Why does the closure passed to spawn need move?
    answer: Because the thread may outlive the function that started it. Borrowing a local would leave a reference to memory that is gone, so the closure has to own what it uses. The compiler names move as the fix.
  - question: What is the difference between Rc and Arc?
    answer: Only the reference count. Rc updates it with ordinary arithmetic and Arc updates it atomically. That makes Arc safe to share between threads and slightly slower, which is why both exist rather than one.
  - question: Why can my program not print thread output in a fixed order?
    answer: Because the operating system decides when each thread runs, and that decision differs between runs. Collect the results and sort them, or join in a fixed order, if you need the output to be predictable.
  - question: Do I need a mutex if I use a channel?
    answer: Usually not. A channel moves ownership of a value from one thread to another, so only one thread can touch it at a time by construction. A mutex is for state that genuinely has to be shared.
  - question: Can Rust really prevent data races?
    answer: Yes, for safe code. A data race needs two accesses with one write and no synchronisation, and the borrow rules plus the Send and Sync traits make that combination unrepresentable rather than merely discouraged.
---

Spawn with a `move` closure. Join to get the value back.

```rust main.rs
use std::thread;

fn main() {
    let services = vec![
        String::from("api"),
        String::from("web"),
        String::from("worker"),
    ];

    let mut handles = Vec::new();

    for service in services {
        // `move` hands the String to the new thread.
        handles.push(thread::spawn(move || {
            // Pretend this is the deploy. It returns a value.
            format!("{service} deployed")
        }));
    }

    // Joining in order makes the OUTPUT order fixed, whatever order the
    // threads actually ran in.
    for handle in handles {
        println!("{}", handle.join().unwrap());
    }

    println!("all done");
}
```

```output
api deployed
web deployed
worker deployed
all done
```

Three threads ran in an order nobody chose. The output is in a fixed order
anyway, because the `join` calls are.

On this page you will learn:

- why `spawn` demands a `move` closure
- which of your output orders is reproducible and which is not
- the two ways to share work: a lock, and a channel
- the compile error that makes "fearless concurrency" a concrete claim

## The shape

:::syntax
```rust
let handle = thread::spawn(move || { /* work */ });   // start
let value = handle.join().unwrap();                   // wait, and collect

let shared = Arc::new(Mutex::new(0));                 // share state
let (tx, rx) = mpsc::channel();                       // or send values
```

`spawn` starts it. `join` is the only thing that waits for it.
:::

## move is not optional

The first error everyone meets, and the reason is worth reading.

```rust-errors main.rs
use std::thread;

fn main() {
    let service = String::from("api");

    // No `move`, so the closure only borrows `service`.
    let handle = thread::spawn(|| {
        println!("deploying {service}");
    });

    handle.join().unwrap();
}
```

```output
error[E0373]: closure may outlive the current function, but it borrows `service`, which is owned by the current function
 --> main.rs:7:32
  |
7 |     let handle = thread::spawn(|| {
  |                                ^^ may outlive borrowed value `service`
8 |         println!("deploying {service}");
  |                              ------- `service` is borrowed here
  |
note: function requires argument type to outlive `'static`
 --> main.rs:7:18
  |
7 |       let handle = thread::spawn(|| {
  |  __________________^
8 | |         println!("deploying {service}");
9 | |     });
  | |______^
help: to force the closure to take ownership of `service` (and any other referenced variables), use the `move` keyword
  |
7 |     let handle = thread::spawn(move || {
  |                                ++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0373`.
```

Read the `note:`: **the argument type must outlive `'static`**. The compiler is
not looking at your `join` call. It is reasoning about what `spawn` promises in
general — a spawned thread may still be running when the function that started
it returns.

```text
without move   the closure holds &service       service dies at the brace
                                                 the thread might not have
with move      the closure OWNS service          nothing to dangle
```

:::note
This is the lifetime rule from block E applied to threads, with nothing new
added. A reference may not outlive what it points at, and the compiler cannot
prove a thread ends before the current function does — so it requires ownership
instead.
:::

## The order is not yours to choose

Threads run when the operating system says so. Printing from several of them
produces a different order on different runs.

```rust main.rs
use std::thread;

fn main() {
    let mut handles = Vec::new();

    for id in 0..4u32 {
        handles.push(thread::spawn(move || {
            for step in 0..3 {
                println!("worker {id} step {step}");
            }
        }));
    }

    for handle in handles {
        handle.join().unwrap();
    }
}
```

> **No output block here, on purpose.** Every example on this site is run twice
> and must print the same thing both times. This one does not. The tool that
> builds this page ran it, got the four workers in one order, ran it again, got
> another, and refused to record either — which is the honest result for an
> example whose whole point is that the order is not fixed. Run it yourself a
> few times and you will get a different answer too.

So when you need predictable output from concurrent work, you have two choices,
and both appear below:

| Want | Do |
| --- | --- |
| results in a fixed order | collect them, then sort |
| side effects in a fixed order | `join` in that order, as the first example does |
| a running total | share a counter; the total is fixed even when the order is not |
| live progress printing | accept interleaving, and tag each line with its worker |

:::warning
A test that asserts on interleaved thread output is a test that fails
eventually. Assert on the *set* of results, or sort them first. This is the
single most common source of a suite that passes nineteen times out of twenty.
:::

## Sharing state: Arc and Mutex

Two wrappers, two separate jobs.

```rust main.rs
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    // Arc: a thread-safe reference count. Mutex: one writer at a time.
    let deployed = Arc::new(Mutex::new(0u32));

    let mut handles = Vec::new();

    for _ in 0..8 {
        let counter = Arc::clone(&deployed);

        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                // The lock is released when this guard goes out of scope.
                let mut total = counter.lock().unwrap();
                *total += 1;
            }
        }));
    }

    for handle in handles {
        handle.join().unwrap();
    }

    // The ORDER the threads ran in is unknowable. The TOTAL is not.
    println!("deployed {}", deployed.lock().unwrap());
}
```

```output
deployed 8000
```

Eight threads, a thousand increments each, and the total is exact. In a
language without the borrow rules this is the textbook lost-update race.

| Wrapper | Job | Without it |
| --- | --- | --- |
| `Arc<T>` | several owners, counted atomically | the value is moved into one thread and gone |
| `Mutex<T>` | one accessor at a time | two threads write at once |
| `Arc<Mutex<T>>` | both, which is the usual need | — |
| `RwLock<T>` | many readers or one writer | a mutex serialises readers needlessly |

:::tip
`lock()` returns a guard, and the lock is held until that guard is dropped.
Keeping it to a single statement, as above, is what stops a lock being held
across work that does not need it.
:::

## Not sharing at all: channels

A channel moves ownership. The receiving thread has the value; the sender no
longer does.

```rust main.rs
use std::sync::mpsc;
use std::thread;

fn main() {
    let (sender, receiver) = mpsc::channel();

    for id in 0..4u32 {
        let sender = sender.clone();

        thread::spawn(move || {
            // Each thread reports once and ends.
            sender.send((id, format!("worker {id} finished"))).unwrap();
        });
    }

    // Drop the original, or the receiver waits forever for a fifth sender.
    drop(sender);

    // Arrival order is whatever the scheduler decided. Collect, then sort,
    // and the OUTPUT is fixed even though the arrival order was not.
    let mut reports: Vec<(u32, String)> = receiver.iter().collect();
    reports.sort();

    for (_, line) in &reports {
        println!("{line}");
    }

    println!("{} reports", reports.len());
}
```

```output
worker 0 finished
worker 1 finished
worker 2 finished
worker 3 finished
4 reports
```

No `Mutex` anywhere. Nothing is shared, so nothing needs locking — which is why
"do not communicate by sharing memory" is the advice it is.

:::warning
`drop(sender)` is not decoration. `receiver.iter()` ends when every sender has
been dropped, and the original `sender` is still alive in `main`. Leave that
line out and the program hangs forever, with no error at all.
:::

## The error that makes it fearless

Here is the claim made concrete. `Rc` is not safe to share between threads, and
this is not a convention or a lint.

```rust-errors main.rs
use std::rc::Rc;
use std::thread;

fn main() {
    // Rc is a reference count with NO synchronisation.
    let shared = Rc::new(vec![1, 2, 3]);

    let copy = Rc::clone(&shared);

    let handle = thread::spawn(move || {
        println!("{} items", copy.len());
    });

    handle.join().unwrap();
    println!("{} items here too", shared.len());
}
```

```output
error[E0277]: `Rc<Vec<i32>>` cannot be sent between threads safely
  --> main.rs:10:32
   |
10 |       let handle = thread::spawn(move || {
   |                    ------------- ^------
   |                    |             |
   |  __________________|_____________within this `{closure@main.rs:10:32: 10:39}`
   | |                  |
   | |                  required by a bound introduced by this call
11 | |         println!("{} items", copy.len());
12 | |     });
   | |_____^ `Rc<Vec<i32>>` cannot be sent between threads safely
   |
   = help: within `{closure@main.rs:10:32: 10:39}`, the trait `Send` is not implemented for `Rc<Vec<i32>>`
note: required because `copy` is used within this closure
  --> main.rs:11:30
   |
11 |         println!("{} items", copy.len());
   |                              ^^^^
note: required by a bound in `spawn`
  --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/std/src/thread/functions.rs:125:0

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

`Rc<Vec<i32>>` **cannot be sent between threads safely**. The fix is one
character: `Arc` instead of `Rc`.

What would have happened without that error is worth being precise about. Two
threads incrementing a non-atomic reference count can both read 1, both write
2, and lose a count. The value is then freed while someone still holds it — a
use-after-free, arrived at from a line that looks like bookkeeping.

## Why it works

Two marker traits carry the whole system, and neither has any methods.

```text
Send   this type may be MOVED to another thread
Sync   &T may be SHARED with another thread
       (equivalently: &T is Send)
```

Both are implemented automatically for any type built entirely out of types
that already have them. You never write `impl Send`; you inherit it, or you do
not.

| Type | `Send` | `Sync` | Why |
| --- | --- | --- | --- |
| `u32`, `String`, `Vec<T>` | yes | yes | plain data |
| `Rc<T>` | **no** | **no** | non-atomic reference count |
| `Arc<T>` | yes | yes | atomic reference count |
| `Mutex<T>` | yes | **yes** | serialises access, so sharing is safe |
| `RefCell<T>` | yes | **no** | its borrow check is at run time, and not atomic |
| `MutexGuard<T>` | **no** | yes | must be released by the thread that took it |

Now read `spawn`'s signature with those in mind:

```text
pub fn spawn<F, T>(f: F) -> JoinHandle<T>
where
    F: FnOnce() -> T + Send + 'static,
                       ^^^^   ^^^^^^^
                       |      the closure may not borrow anything temporary
                       the closure, and everything it captured, must be sendable
```

Every error on this page is one of those two bounds.

**`'static` is the `move` error.** A closure capturing `&service` is not
`'static`, because `service` is a local. E0373 is the compiler reporting that
bound, and `move` satisfies it by transferring ownership.

**`Send` is the `Rc` error.** The closure captured an `Rc`, so the closure is
not `Send`, so it cannot be passed to `spawn`. E0277 is that bound, reported one
layer out.

**Why `Mutex<T>` is `Sync` and `RefCell<T>` is not.** Both give you interior
mutability. `Mutex` enforces exclusivity with a real lock, so handing out `&`
to several threads is sound. `RefCell` enforces it with a plain counter that two
threads can corrupt — so it is `Send` but not `Sync`, and the compiler stops it
at the boundary.

```text
a data race needs:   two accesses
                   + at least one write
                   + no synchronisation
                   + the same memory

the borrow rules remove the second and third conditions
Send and Sync remove the possibility of reaching the memory at all
```

That is the entire argument. The rule that stops `push` invalidating a
reference in the borrowing lesson is the same rule that stops two threads
writing one value — applied across threads by two traits with no methods.

:::note
"Fearless concurrency" is not a claim that concurrent code is easy. Deadlocks,
lost wakeups and logic races are all still available to you. What is removed is
the *data race* — and with it the class of bug that corrupts memory and shows up
somewhere else entirely.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `move` on the closure | E0373, "closure may outlive the current function" | add `move`, as the compiler suggests |
| `Rc` where threads are involved | E0277, cannot be sent between threads | `Arc` |
| Forgetting to `join` | the program may exit before the thread finishes | keep the handle and join it |
| Asserting on interleaved output | the test passes until it does not | sort the results, or join in order |
| Not dropping the original sender | `receiver.iter()` never ends and the program hangs | `drop(sender)` after cloning |
| Holding a lock across slow work | every other thread waits for it | lock, take what you need, release |
| Locking twice in one thread | a deadlock against yourself | one guard, one statement |
| `unwrap()` on `lock()` without a thought | a panic in another thread poisons the mutex | it is usually right, but know why |
| A mutex where a channel would do | lock contention and more code | send owned values instead |

## Practice

<details><summary>Run four workers that report through a channel and share one counter, with fixed output.</summary>

```rust main.rs
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;

#[derive(Debug)]
struct Report {
    service: String,
    replicas: u32,
}

fn main() {
    let services = vec!["api", "web", "worker", "cron"];

    // Shared, mutated by every thread.
    let total = Arc::new(Mutex::new(0u32));
    let (sender, receiver) = mpsc::channel();

    let mut handles = Vec::new();

    for (index, service) in services.into_iter().enumerate() {
        let sender = sender.clone();
        let total = Arc::clone(&total);

        handles.push(thread::spawn(move || {
            let replicas = index as u32 + 1;

            // Owned data, moved into the channel. No lock involved.
            sender
                .send(Report { service: String::from(service), replicas })
                .unwrap();

            // Shared data, so a lock is. Kept to one statement.
            *total.lock().unwrap() += replicas;
        }));
    }

    drop(sender);

    for handle in handles {
        handle.join().unwrap();
    }

    // Arrival order is the scheduler's. Sorting makes the output ours.
    let mut reports: Vec<Report> = receiver.iter().collect();
    reports.sort_by(|a, b| a.service.cmp(&b.service));

    for report in &reports {
        println!("{:<7} {} replicas", report.service, report.replicas);
    }

    println!("{} services, {} replicas total", reports.len(), total.lock().unwrap());
}
```

```output
api     1 replicas
cron    4 replicas
web     2 replicas
worker  3 replicas
4 services, 10 replicas total
```

Five decisions make this work:

- **Reports go through a channel, the total through a lock.** The reports are
  owned values that move; the total is genuinely shared state. Each gets the
  right tool.
- **`Arc::clone` per thread, not `clone` of the `Mutex`.** The lock is one
  object with many owners. Cloning the mutex would give each thread its own
  counter.
- **The lock is one statement long.** `*total.lock().unwrap() += replicas;`
  takes and releases it on the same line, so nothing waits.
- **`drop(sender)` before collecting.** Four clones were made and the original
  still exists; without this the iteration never ends.
- **Sorting is what makes the output assertable.** Four threads sent in an
  order nobody controls, and the printed order is alphabetical regardless.

</details>

:::keypoints
- `thread::spawn` takes a `move` closure, because the thread may outlive the function that started it.
- `join` is the only thing that waits, and it returns whatever the thread's closure returned.
- The order threads interleave in is not reproducible — sort the results or join in order.
- `Arc<Mutex<T>>` is the standard shape for shared mutable state: atomic counting plus exclusive access.
- A channel moves ownership, so nothing is shared and nothing needs locking.
- Drop the original sender, or a receiver iteration waits for it forever.
- `Send` means "may be moved to another thread"; `Sync` means "`&T` may be shared". Both are automatic.
- `Rc` is neither, which is why the compiler rejects it before a lost reference count can free live memory.
:::
