---
title: Borrowing and references
description: How a reference lends a value without moving it, the one rule the borrow checker enforces, and why a borrow ends at its last use rather than at the closing brace.
kind: lesson
track: rust
block: B · Ownership
order: 6
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: An ampersand creates a reference, which lends a value instead of moving it. The owner keeps the value and gets it back when the borrow ends. The rule is that you may have any number of readers, or exactly one writer, but never both at once.
faq:
  - question: What is the difference between borrowing and moving?
    answer: A move transfers ownership and the old name stops working. A borrow lends access and the owner keeps the value. Borrowing is what you want whenever the code only needs to read.
  - question: How long does a borrow last?
    answer: Until its last use, not until the end of the block. The compiler tracks the actual span, so a reference you stopped using two lines ago is no longer in the way.
  - question: Should a parameter be a reference to String or a string slice?
    answer: A string slice, written &str. It accepts a borrowed String as well as a literal, so one signature serves both callers at no cost.
  - question: Is there a run-time cost to borrowing?
    answer: None. A reference is a machine address and the rules are checked entirely at compile time. There is no counter, no lock and no check left in the compiled program.
  - question: Can I return a reference from a function?
    answer: Only if it borrows from something that outlives the call, such as a parameter. Returning a reference to a local variable is rejected, because the value is gone by the time the caller reads it.
---

`&value` **lends** it. The owner keeps it, and gets it back when the borrow
ends.

```rust main.rs
fn main() {
    let note = String::from("deploy finished");

    let size = measure(&note);

    // `note` was never moved, so it is still ours.
    println!("{note} is {size} characters");
}

fn measure(text: &String) -> usize {
    text.len()
}
```

```output
deploy finished is 15 characters
```

No move, no clone, no allocation. The function read the value and handed it
back.

On this page you will learn:

- the one rule the borrow checker actually enforces
- why many readers are allowed and two writers are not
- why a borrow ends at its last use, not at the closing brace
- which type to reach for in a parameter

## The rule

:::syntax
```rust
let r = &value;       // a shared reference.    Read only. Any number.
let m = &mut value;   // an exclusive reference. Read and write. Only one.
```

Any number of readers, **or** exactly one writer. Never both at the same time.
:::

That is the whole borrow checker. Everything it ever says to you is a
consequence of that sentence.

| You have | You may also take | You may not take |
| --- | --- | --- |
| nothing | `&` or `&mut` | — |
| one or more `&` | more `&` | `&mut` |
| one `&mut` | — | anything else |

## Many readers are fine

```rust main.rs
fn main() {
    let scores = vec![10, 20, 30];

    let a = &scores;
    let b = &scores;
    let c = &scores;

    println!("{} {} {}", a.len(), b[0], c[2]);
    println!("the owner still works: {scores:?}");
}
```

```output
3 10 30
the owner still works: [10, 20, 30]
```

Three references to one `Vec`, all alive at once, plus the owner. Nobody is
writing, so nobody can be surprised.

## One writer, and nothing else

The moment a write is possible, the rule bites.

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

This looks harmless and is not. `push` may need a bigger buffer, so it can
allocate a new one and free the old. `first` points into the old one.

:::warning
That is a **use after free**, and in C++ this exact loop is a classic
production bug. The reference is not a copy of the number — it is an address
into a buffer that `push` is allowed to move.
:::

The fix is to stop needing the reference, or to copy the value out:

```rust main.rs
fn main() {
    let mut scores = vec![10, 20, 30];

    // Copy the number out. i32 is Copy, so this owns nothing.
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

## A borrow ends at its last use

This is the part that surprises people coming from older Rust, or from
explanations written before 2018.

```rust main.rs
fn main() {
    let mut total = 10;

    let view = &total;
    println!("before: {view}");
    // `view` is never used again, so the borrow is over HERE, not at the brace.

    total += 5;

    println!("after: {total}");
}
```

```output
before: 10
after: 15
```

The reference is still in scope on the line that mutates `total`. It is not
still *borrowing*, because nothing reads it again.

:::note
This is called non-lexical lifetimes. A borrow lasts from where it starts to
its last use. Older material will tell you a borrow lasts to the end of the
block — that stopped being true in the 2018 edition.
:::

## Which type to take in a parameter

The example at the top used `&String`. That works and is usually the wrong
choice.

```rust main.rs
fn main() {
    let owned = String::from("from a String");

    // One function, three kinds of caller.
    announce(&owned);
    announce("from a literal");
    announce(&owned[0..4]);
}

fn announce(text: &str) {
    println!("{text}");
}
```

```output
from a String
from a literal
from
```

`&str` accepts a borrowed `String`, a string literal and a slice of either.
`&String` accepts only the first.

| Parameter | Accepts | Use when |
| --- | --- | --- |
| `&str` | `String`, literals, slices | reading text — almost always |
| `&String` | a borrowed `String` only | you need `String`-specific methods |
| `String` | an owned value, which it consumes | the function must keep it |
| `&[T]` | `Vec<T>`, arrays, slices | reading a sequence |
| `&Vec<T>` | a borrowed `Vec` only | rare, same reason as `&String` |

:::tip
**Take `&str` and `&[T]` in parameters.** It is the single habit that prevents
most borrow errors, because it stops functions from demanding ownership they
do not need.
:::

## Why it works

A reference is an address. That is all it is at run time.

```text
scores ──► ptr ──────► [ 10 ][ 20 ][ 30 ]
           len 3
           cap 3

first  ──► (the address of that first slot)
```

So the rules are not protecting a reference count or a lock. There is no
counter and no lock. **Everything above is checked at compile time and then
erased.**

What the rule actually buys you is this: a shared reference guarantees the
value will not change while you hold it.

That single guarantee is what makes the following impossible to write:

| Bug | Why the rule stops it |
| --- | --- |
| use after free | the owner cannot be dropped while a borrow is live |
| dangling pointer | a reference cannot outlive what it points at |
| iterator invalidation | the collection cannot be resized while borrowed |
| data race | two threads cannot both hold a writer |

The last row is the one people underrate. A data race needs two accesses, one
of them a write, with no synchronisation. "Many readers **or** one writer"
removes the second condition by construction.

:::note
This is why Rust can promise thread safety without a garbage collector or a
run-time check. The rule that stops `push` from invalidating your reference is
the same rule that stops two threads writing the same value.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Taking `&String` or `&Vec<T>` in a parameter | literals and arrays cannot call it | take `&str` or `&[T]` |
| Holding a reference into a `Vec` across a `push` | rejected — `push` may reallocate | copy the value out, or push first |
| Expecting a borrow to last to the closing brace | you fight errors that no longer exist | a borrow ends at its last use |
| Adding `.clone()` to get past a borrow error | compiles, and allocates for nothing | reorder the code, or shorten the borrow |
| Forgetting `mut` on the owner before `&mut` | the compiler asks for `let mut` | a value must be mutable to be lent mutably |
| Returning a reference to a local | rejected — the value dies at the brace | return the owned value instead |
| Reading `&` as "pointer" and worrying about null | a reference is never null and never dangling | that is the guarantee, not a convention |

## Practice

<details><summary>Write a function that reads a slice and one that owns it, and see which callers each accepts.</summary>

```rust main.rs
fn main() {
    let mut lines = vec![String::from("alpha"), String::from("beta")];

    // Borrowed: `lines` survives, and we can keep using it.
    println!("longest is {}", longest(&lines));

    // Still ours, so we can mutate it now that the borrow is over.
    lines.push(String::from("gamma"));

    println!("longest is {}", longest(&lines));

    // Owned: this consumes the Vec, so it goes last.
    let joined = join(lines);
    println!("{joined}");
}

fn longest(lines: &[String]) -> &str {
    let mut best = "";
    for line in lines {
        if line.len() > best.len() {
            best = line;
        }
    }
    best
}

fn join(lines: Vec<String>) -> String {
    lines.join(", ")
}
```

```output
longest is alpha
longest is alpha
alpha, beta, gamma
```

Three decisions make this work:

- **`longest` takes `&[String]`.** It only reads, so it borrows, and `lines`
  is still usable afterwards.
- **It returns `&str`, borrowed from the argument.** That is allowed because
  the data outlives the call — the reference points into `lines`, not into a
  local.
- **`join` takes `Vec<String>` and goes last.** It genuinely needs to own the
  values, so calling it ends `lines`. Moving that call earlier breaks the two
  lines below it.

</details>

:::keypoints
- `&value` lends; it does not move. The owner keeps the value.
- The rule is any number of `&`, or exactly one `&mut`, never both at once.
- A borrow ends at its **last use**, not at the end of the block.
- Holding a reference into a collection across a `push` is rejected, because `push` may reallocate.
- Take `&str` and `&[T]` in parameters, not `&String` and `&Vec<T>`.
- References are addresses, checked at compile time and erased. There is no run-time cost.
- "Many readers or one writer" is also what makes data races impossible to write.
:::
