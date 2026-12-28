---
title: "Rust error: cannot borrow as mutable (E0502)"
description: Why Rust refuses a mutable borrow while a shared one is alive, the use-after-free it prevents, and the four fixes including splitting borrows by field.
kind: error
track: rust
slug: cannot-borrow-as-mutable
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Something still holds a shared reference to the value and you asked to write to it. Rust allows many readers or one writer, never both. Usually the read is finished and only its last use is in the wrong place, so moving one line fixes it.
related:
  - cannot-borrow-as-mutable-more-than-once
  - borrow-of-moved-value
faq:
  - question: Why is reading and writing at the same time a problem?
    answer: Because a write can move the data. Pushing to a Vec may allocate a bigger buffer and free the old one, which would leave any existing reference pointing at freed memory.
  - question: I only read it earlier, so why is the borrow still alive?
    answer: A borrow lasts until its last use, not until the line that created it. If a println after the write mentions the reference, the borrow spans the write.
  - question: Does cloning fix this?
    answer: It silences it, at the cost of an allocation, and the writes then go to a copy you may not have meant to make. Reordering or copying the single value out is nearly always better.
  - question: Why can I call push with the length of the same Vec?
    answer: Two-phase borrows. The argument is evaluated while the borrow is still only reserved, so the shared read finishes before the mutable borrow becomes active.
  - question: How do I change one field while reading another?
    answer: Borrow the fields rather than the whole struct. Rust tracks borrows per field, so a method taking all of self is what blocks you, not the fields themselves.
---

Something still holds a shared reference, and you asked to write.

```rust-errors main.rs
fn main() {
    let mut scores = vec![10, 20, 30];

    let first = &scores[0];

    scores.push(40);

    println!("the first score was {first}");
}
```

```output
error[E0502]: cannot borrow `scores` as mutable because it is also borrowed as immutable
 --> main.rs:6:5
  |
4 |     let first = &scores[0];
  |                  ------ immutable borrow occurs here
5 |
6 |     scores.push(40);
  |     ^^^^^^^^^^^^^^^ mutable borrow occurs here
7 |
8 |     println!("the first score was {first}");
  |                                    ----- immutable borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

Three lines are marked, and all three matter. The borrow starts, the write is
refused, and the **later use** is what keeps the borrow alive.

## What it is protecting

`push` may need a bigger buffer. When it does, it allocates a new one, copies
the items across and frees the old one.

```text
before      scores ──► [ 10 ][ 20 ][ 30 ]        cap 3
                        ▲
            first ──────┘

after push  scores ──► [ 10 ][ 20 ][ 30 ][ 40 ]  cap 6, a NEW buffer
                       (the old buffer is freed)

            first ─────► freed memory
```

:::warning
This is a **use after free**. The same code in C++ compiles, usually works, and
fails in production when the vector happens to be at capacity. Rust rejects
the arrangement rather than the unlucky run.
:::

Note that the danger is not hypothetical and not about `Vec` specifically. Any
`&mut self` method may invalidate anything you are holding.

## Fix 1 · move the last use

Most of the time the read really is finished, and only its *use* is late.

```rust main.rs
fn main() {
    let mut scores = vec![10, 20, 30];

    let first = &scores[0];
    println!("the first score was {first}");
    // The borrow ends here — nothing uses `first` again.

    scores.push(40);

    println!("now: {scores:?}");
}
```

```output
the first score was 10
now: [10, 20, 30, 40]
```

Same lines, one of them moved. A borrow lasts until its **last use**, so
printing before the write ends it before the write.

:::tip
Try this first, every time. The fix is usually one line in the wrong place,
not a design problem.
:::

## Fix 2 · copy the value out

If you want the *value* rather than a window onto it, take it.

```rust main.rs
fn main() {
    let mut scores = vec![10, 20, 30];

    // i32 is Copy, so this borrows nothing.
    let first = scores[0];

    scores.push(40);

    println!("the first score was {first}");
    println!("now: {scores:?}");
}
```

```output
the first score was 10
now: [10, 20, 30, 40]
```

Dropping the `&` changes everything: `first` is now an independent `i32` and
there is no borrow to conflict with.

For a non-`Copy` type the same move is `.clone()` — honest here, because you
genuinely want a value that survives the write.

## Fix 3 · borrow fields, not the whole struct

This one is less obvious and catches people in real code.

```rust-errors main.rs
struct Report {
    title: String,
    lines: Vec<String>,
}

impl Report {
    fn add(&mut self, line: &str) {
        self.lines.push(line.to_string());
    }
}

fn main() {
    let mut report = Report {
        title: String::from("nightly"),
        lines: Vec::new(),
    };

    let title = &report.title;

    report.add("started");

    println!("{title}");
}
```

```output
error[E0502]: cannot borrow `report` as mutable because it is also borrowed as immutable
  --> main.rs:20:5
   |
18 |     let title = &report.title;
   |                 ------------- immutable borrow occurs here
19 |
20 |     report.add("started");
   |     ^^^^^^^^^^^^^^^^^^^^^ mutable borrow occurs here
21 |
22 |     println!("{title}");
   |                ----- immutable borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

`add` takes `&mut self`, which borrows **the whole struct** — including
`title`, which it never touches.

The compiler is not being pedantic. It cannot see inside `add` from the call
site; all it has is the signature, and the signature claims everything.

```rust main.rs
struct Report {
    title: String,
    lines: Vec<String>,
}

fn main() {
    let mut report = Report {
        title: String::from("nightly"),
        lines: Vec::new(),
    };

    let title = &report.title;

    // Borrow the FIELD, not all of self.
    report.lines.push(String::from("started"));

    println!("{title}");
    println!("{:?}", report.lines);
}
```

```output
nightly
["started"]
```

Rust tracks borrows per field. `&report.title` and `&mut report.lines` are
borrows of different things, so they coexist happily.

| Shape | Borrows | Works alongside `&report.title` |
| --- | --- | --- |
| `report.add(..)` | all of `report` | **no** |
| `report.lines.push(..)` | `report.lines` only | yes |

:::note
When a method genuinely needs several fields, take them as parameters instead
of `&mut self`, or split the struct. "Make the function borrow less" is a real
design answer here, not a workaround.
:::

## The case that looks the same and compiles

```rust main.rs
fn main() {
    let mut items = vec![10, 20, 30];

    // Reads items.len() AND mutates items, on one line.
    items.push(items.len() as i32);

    println!("{items:?}");
}
```

```output
[10, 20, 30, 3]
```

By the rule as stated, this should fail: `push` needs `&mut items` and
`items.len()` needs `&items`.

It compiles because of **two-phase borrows**. The mutable borrow starts
*reserved* rather than active, the argument is evaluated while it is still only
reserved, and it becomes active just before the call.

:::warning
Two-phase borrows apply to this autoref-on-a-method-call shape only. Writing
the same thing with an explicit `&mut` is still rejected, so do not read this
as a general relaxation.
:::

## Reading the diagnostic

Every E0502 has the same three parts. Find them and the fix is usually
obvious.

| Label | What it tells you |
| --- | --- |
| `immutable borrow occurs here` | where the read began |
| `mutable borrow occurs here` | the line being refused |
| `immutable borrow later used here` | **why the read is still alive** |

The third is the one to act on. Delete the need for that later use, or move it
above the write, and the error is gone.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `println!` of the reference after the write | the borrow spans the write | move the `println!` above it |
| Holding `&vec[0]` across a `push` | rejected — `push` may reallocate | copy the value out, or push first |
| Calling a `&mut self` method while a field is borrowed | the method borrows the whole struct | touch the field directly, or pass fields as parameters |
| Cloning the whole collection to get past it | allocates, and the writes go to the copy | reorder, or copy out the one value you need |
| Expecting the borrow to end at the closing brace | you fight an error that is not there | borrows end at their last use |
| Assuming small collections are safe | capacity is invisible and changes | the rule does not depend on length |
| Reading the error as "you cannot mutate this" | you rewrite working logic | it says you cannot mutate *while something reads* |

## The compiler's own explanation

```rust-explain
rustc --explain E0502
```

```output
A variable already borrowed with a certain mutability (either mutable or
immutable) was borrowed again with a different mutability.

Erroneous code example:

    fn bar(x: &mut i32) {}
    fn foo(a: &mut i32) {
        let y = &a; // a is borrowed as immutable.
        bar(a); // error: cannot borrow `*a` as mutable because `a` is also borrowed
                //        as immutable
        println!("{}", y);
    }

To fix this error, ensure that you don't have any other references to the
variable before trying to access it with a different mutability:

    fn bar(x: &mut i32) {}
    fn foo(a: &mut i32) {
        bar(a);
        let y = &a; // ok!
        println!("{}", y);
    }

For more information on Rust's ownership system, take a look at the
[References & Borrowing][references-and-borrowing] section of the Book.

[references-and-borrowing]: https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html
```
