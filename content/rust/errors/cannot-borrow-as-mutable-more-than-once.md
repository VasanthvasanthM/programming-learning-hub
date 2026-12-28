---
title: "Rust error: cannot borrow as mutable twice (E0499)"
description: Why only one mutable borrow may exist at a time, how to hold two mutable items of one collection safely, and why reordering fixes this more often than cloning.
kind: error
track: rust
slug: cannot-borrow-as-mutable-more-than-once
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Two mutable references to the same value were alive at the same time. Rust permits exactly one, because a mutable reference promises nothing else can observe the value. Ending the first borrow before starting the second is usually all that is needed.
related:
  - cannot-borrow-as-mutable
  - borrow-of-moved-value
faq:
  - question: Why is one mutable borrow the limit?
    answer: Because exclusivity is the guarantee it provides. Two writers to one value is the definition of a data race, and it also lets one writer invalidate what the other is pointing at.
  - question: I use them on different lines, so why do they overlap?
    answer: A borrow lives from where it is created to its last use. Creating both up front and using them later makes them overlap even though each use is on its own line.
  - question: How do I get mutable access to two items of one Vec?
    answer: Use split_at_mut, or iter_mut, or the get_disjoint_mut family. They hand out references the compiler can prove point at different items.
  - question: Is this the same error as E0502?
    answer: No. E0499 is two mutable borrows; E0502 is a mutable borrow clashing with a shared one. The cause and the fixes are closely related, but the codes are distinct.
  - question: Does putting one borrow in a block help?
    answer: Yes, and it is sometimes the clearest fix. A borrow cannot outlive the block it was created in, so braces end it at a point you choose.
---

Two mutable references to one value were alive at the same time. Rust allows
exactly one.

```rust-errors main.rs
fn main() {
    let mut total = 10;

    let a = &mut total;
    let b = &mut total;

    *a += 1;
    *b += 1;

    println!("{total}");
}
```

```output
error[E0499]: cannot borrow `total` as mutable more than once at a time
 --> main.rs:5:13
  |
4 |     let a = &mut total;
  |             ---------- first mutable borrow occurs here
5 |     let b = &mut total;
  |             ^^^^^^^^^^ second mutable borrow occurs here
6 |
7 |     *a += 1;
  |     ------- first borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0499`.
```

Look at which line is blamed for keeping the first borrow alive. It is not the
line that created `a` — it is `*a += 1`, three lines below the conflict.

## Fix 1 · use each borrow before taking the next

```rust main.rs
fn main() {
    let mut total = 10;

    let a = &mut total;
    *a += 1;
    // `a` is finished: its last use was the line above.

    let b = &mut total;
    *b += 10;

    println!("{total}");
}
```

```output
21
```

Two mutable borrows of one value in one function, and it compiles. They never
overlap, and overlap is the only thing the rule forbids.

:::tip
This is the fix in the great majority of cases. **Create a mutable borrow
immediately before you use it**, rather than collecting several at the top of
a function.
:::

## Fix 2 · braces, when you want the end to be explicit

```rust main.rs
fn main() {
    let mut log = vec![String::from("start")];

    {
        let first = &mut log[0];
        first.push_str(" — ok");
    } // the borrow cannot escape this block

    let second = &mut log[0];
    second.push_str(" (checked)");

    println!("{log:?}");
}
```

```output
["start — ok (checked)"]
```

Braces are worth reaching for when the last use is hard to see, or when you
want a reader to know the borrow is deliberately scoped.

## Fix 3 · two items of one collection

This is the version that appears in real code, and the simple fixes do not
apply.

```rust-errors main.rs
fn main() {
    let mut scores = vec![10, 20, 30, 40];

    let low = &mut scores[0];
    let high = &mut scores[3];

    *low += 1;
    *high += 1;

    println!("{scores:?}");
}
```

```output
error[E0499]: cannot borrow `scores` as mutable more than once at a time
 --> main.rs:5:21
  |
4 |     let low = &mut scores[0];
  |                    ------ first mutable borrow occurs here
5 |     let high = &mut scores[3];
  |                     ^^^^^^ second mutable borrow occurs here
6 |
7 |     *low += 1;
  |     --------- first borrow later used here
  |
  = help: use `.split_at_mut(position)` to obtain two mutable non-overlapping sub-slices

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0499`.
```

The two references point at **different items**, and it is still refused.

The reason is the signature of indexing. `scores[0]` goes through
`index_mut(&mut self, ..)`, which borrows the whole `Vec`. The compiler sees
two whole-collection borrows, not two item borrows, because that is all the
signature tells it.

So use a method that promises disjointness:

```rust main.rs
fn main() {
    let mut scores = vec![10, 20, 30, 40];

    // Split into two non-overlapping halves. Each gets its own &mut.
    let (left, right) = scores.split_at_mut(2);

    left[0] += 1;
    right[1] += 1;

    println!("{scores:?}");
}
```

```output
[11, 20, 30, 41]
```

`split_at_mut` exists precisely for this. It takes one mutable borrow and
returns two slices the compiler knows cannot overlap.

| You need | Use |
| --- | --- |
| every item, one at a time | `iter_mut()` or `for x in &mut items` |
| two known halves | `split_at_mut(n)` |
| the first and the last | `split_at_mut` or `split_first_mut` |
| several scattered indices | `get_disjoint_mut([i, j])` |
| one item, then another, in turn | nothing special — let the first borrow end |

:::note
`iter_mut` is the one to reach for most often. A loop that mutates each item
takes a single mutable borrow of the collection, and hands out one item
reference at a time, so the rule is never strained.
:::

## Fix 4 · in a loop, borrow inside the loop

Holding a borrow across a loop that touches the same collection earns **two**
errors at once — the loop reads the length and writes the items, so it clashes
on both counts.

```rust-errors main.rs
fn main() {
    let mut counters = vec![0, 0, 0];

    let first = &mut counters[0];

    for index in 0..counters.len() {
        counters[index] += 1;
    }

    *first += 100;

    println!("{counters:?}");
}
```

```output
error[E0502]: cannot borrow `counters` as immutable because it is also borrowed as mutable
  --> main.rs:6:21
   |
 4 |     let first = &mut counters[0];
   |                      -------- mutable borrow occurs here
 5 |
 6 |     for index in 0..counters.len() {
   |                     ^^^^^^^^ immutable borrow occurs here
...
10 |     *first += 100;
   |     ------------- mutable borrow later used here

error[E0499]: cannot borrow `counters` as mutable more than once at a time
  --> main.rs:7:9
   |
 4 |     let first = &mut counters[0];
   |                      -------- first mutable borrow occurs here
...
 7 |         counters[index] += 1;
   |         ^^^^^^^^ second mutable borrow occurs here
...
10 |     *first += 100;
   |     ------------- first borrow later used here
   |
   = help: use `.split_at_mut(position)` to obtain two mutable non-overlapping sub-slices

error: aborting due to 2 previous errors

Some errors have detailed explanations: E0499, E0502.
For more information about an error, try `rustc --explain E0499`.
```

```rust main.rs
fn main() {
    let mut counters = vec![0, 0, 0];

    for counter in &mut counters {
        *counter += 1;
    }

    // The loop's borrow ended when the loop did.
    counters[0] += 100;

    println!("{counters:?}");
}
```

```output
[101, 1, 1]
```

## E0499 or E0502?

They are neighbours and people mix them up.

| Code | You have | You asked for |
| --- | --- | --- |
| **E0499** | a `&mut` | another `&mut` |
| **E0502** | a `&` | a `&mut` |
| **E0502** | a `&mut` | a `&` |

All three are the same sentence refused from different directions: *many
readers, or one writer, never both.*

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Creating several `&mut` at the top of a function | they all overlap | create each one where it is used |
| Indexing twice for two different items | indexing borrows the whole collection | `split_at_mut`, or `get_disjoint_mut` |
| Holding a `&mut` to an item across a loop over the collection | the loop takes its own borrow | mutate inside the loop with `iter_mut` |
| Cloning the collection to get past it | allocates, and writes land on the copy | reorder, or split the borrow |
| Reading the error as "Rust cannot do this" | you restructure working code | it can; the borrows just must not overlap |
| Expecting different indices to count as different values | the signature says otherwise | use a method that proves disjointness |
| Wrapping everything in `RefCell` | moves the error to run time, where it panics | that is for shared ownership, not for this |

## The compiler's own explanation

```rust-explain
rustc --explain E0499
```

```output
A variable was borrowed as mutable more than once.

Erroneous code example:

    let mut i = 0;
    let mut x = &mut i;
    let mut a = &mut i;
    x;
    // error: cannot borrow `i` as mutable more than once at a time

Please note that in Rust, you can either have many immutable references, or one
mutable reference. For more details you may want to read the
[References & Borrowing][references-and-borrowing] section of the Book.

[references-and-borrowing]: https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html

Example:

    let mut i = 0;
    let mut x = &mut i; // ok!

    // or:
    let mut i = 0;
    let a = &i; // ok!
    let b = &i; // still ok!
    let c = &i; // still ok!
    b;
    a;
```
