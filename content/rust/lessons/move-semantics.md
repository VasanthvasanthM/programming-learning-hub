---
title: Move semantics
description: Why let b = a makes a unusable, the four places a move happens, and the Drop output that proves a move is not a copy of the data.
kind: lesson
track: rust
block: B · Ownership
order: 5
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Assigning a value that owns heap memory MOVES it. The new name takes over and the old one stops being usable. Nothing is duplicated except three machine words. Types that implement Copy, such as integers, are copied instead and stay usable.
faq:
  - question: Is a move expensive?
    answer: No. It copies three machine words — a pointer, a length and a capacity — and leaves the heap buffer alone. Moving a one-gigabyte Vec costs the same as moving an empty one.
  - question: Is the old variable set to null or emptied?
    answer: Neither. Nothing happens to it at run time. The compiler simply stops accepting that name, so there is no flag to check and no cost to pay.
  - question: Why does Rust move instead of copying like other languages?
    answer: So that exactly one variable is responsible for freeing the memory. One owner means the free happens once, which rules out double frees and use-after-free without a garbage collector.
  - question: How do I make my own type copy instead of move?
    answer: Add derive Copy and Clone to it, which is only allowed when every field is itself Copy. A struct holding a String can never be Copy, because the String owns a buffer.
  - question: Does a move happen when I return a value?
    answer: Yes. A return moves the value out to the caller, which is why handing ownership back from a function works and costs nothing.
---

`let b = a;` does not copy `a`. It **moves** it, and `a` stops being a name you
may use.

```rust main.rs
fn main() {
    let a = String::from("hello");
    let b = a; // a is MOVED into b. The name `a` is finished.

    println!("b = {b}");

    let x = 5;
    let y = x; // i32 is Copy, so x is duplicated and stays usable.

    println!("x = {x}, y = {y}");
}
```

```output
b = hello
x = 5, y = 5
```

Two assignments, two different outcomes. The type decides which you get.

On this page you will learn:

- what a move actually transfers, and what it leaves alone
- the four places a move happens, not just assignment
- why a struct can be half moved
- the `Drop` output that proves a move is not a copy

## Use the old name and the build stops

```rust-errors main.rs
fn main() {
    let first = vec![1, 2, 3];
    let second = first;

    println!("{first:?}");
    println!("{second:?}");
}
```

```output
error[E0382]: borrow of moved value: `first`
 --> main.rs:5:16
  |
2 |     let first = vec![1, 2, 3];
  |         ----- move occurs because `first` has type `Vec<i32>`, which does not implement the `Copy` trait
3 |     let second = first;
  |                  ----- value moved here
4 |
5 |     println!("{first:?}");
  |                ^^^^^ value borrowed here after move
  |
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let second = first.clone();
  |                       ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

This is a **compile** error. Nothing was built and nothing ran.

That is the part worth pausing on. In most languages this is a run-time bug you
find in production. Here it is a line the compiler will not accept.

## What a move actually transfers

A `String` is three machine words, plus a buffer somewhere on the heap.

```text
       ┌───────────────┐
a      │ ptr ──────────┼───► [ h e l l o ]   the heap buffer
       │ len  5        │
       │ cap  5        │
       └───────────────┘
```

A move copies **the three words**. The buffer is not touched, not reallocated
and not scanned.

So the cost is fixed:

| What you move | What is copied | Cost |
| --- | --- | --- |
| an empty `Vec` | 3 words | 3 words |
| a `Vec` of a million items | 3 words | 3 words |
| a `String` of 2 GB | 3 words | 3 words |

**Moving is never expensive.** What changes is who must free the buffer.

:::note
Nothing happens to the old variable at run time. It is not zeroed and not
flagged. The compiler just stops accepting the name, so a move costs nothing
that a copy of those three words would not have cost anyway.
:::

## The four places a move happens

Assignment is the one people learn first. It is not the common one.

| Where | Example |
| --- | --- |
| assignment | `let b = a;` |
| passing by value | `send(a)` where the parameter is `String` |
| returning | `fn f() -> String { s }` |
| putting it in a collection | `log.push(a)` |

A function that takes `String` **consumes** its argument. A function that
returns one **hands ownership out**. Both directions work, and you can use them
together:

```rust main.rs
fn main() {
    let text = String::from("hello");

    let text = shout(text);

    println!("{text}");
}

fn shout(mut text: String) -> String {
    text.push('!');
    text
}
```

```output
hello!
```

The value went in, came back, and was rebound to the same name. No copy, no
allocation.

:::tip
This pattern was how everyone wrote Rust before they learned to borrow. It is
still correct when the function genuinely needs ownership — and it is the
honest answer when borrowing would mean fighting the signature.
:::

## A struct can be half moved

Move one field out and the rest of the struct is still readable.

```rust-errors main.rs
struct User {
    name: String,
    age: u32,
}

fn main() {
    let user = User { name: String::from("Ada"), age: 36 };

    let name = user.name;

    println!("{name} is {}", user.age);
    println!("{}", user.name);
}
```

```output
error[E0382]: borrow of moved value: `user.name`
  --> main.rs:12:20
   |
 9 |     let name = user.name;
   |                --------- value moved here
...
12 |     println!("{}", user.name);
   |                    ^^^^^^^^^ value borrowed here after move
   |
   = note: move occurs because `user.name` has type `String`, which does not implement the `Copy` trait

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

Look closely at what the compiler did and did not complain about.

- `user.age` on line 11 — **fine**. It is a `u32`, and it never moved.
- `user.name` on line 12 — rejected. That field left on line 9.

The error names `user.name`, not `user`. Rust tracks ownership **per field**,
not per variable.

## The loop trap

This is where move semantics catches real code, and the diagnostic is unusually
helpful.

```rust-errors main.rs
fn main() {
    let message = String::from("ping");

    for _ in 0..3 {
        send(message);
    }
}

fn send(text: String) {
    println!("{text}");
}
```

```output
error[E0382]: use of moved value: `message`
 --> main.rs:5:14
  |
2 |     let message = String::from("ping");
  |         ------- move occurs because `message` has type `String`, which does not implement the `Copy` trait
3 |
4 |     for _ in 0..3 {
  |     ------------- inside of this loop
5 |         send(message);
  |              ^^^^^^^ value moved here, in previous iteration of loop
  |
note: consider changing this parameter type in function `send` to borrow instead if owning the value isn't necessary
 --> main.rs:9:15
  |
9 | fn send(text: String) {
  |    ----       ^^^^^^ this parameter takes ownership of the value
  |    |
  |    in this function
help: consider cloning the value if the performance cost is acceptable
  |
5 |         send(message.clone());
  |                     ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

**"in previous iteration of loop."** The first pass is legal. The second has
nothing left to give.

The fix is the signature, not the call. `send` only prints, so it never needed
to own anything:

```rust main.rs
fn main() {
    let message = String::from("ping");

    for round in 1..=3 {
        send(&message, round);
    }

    println!("{message} is still mine.");
}

fn send(text: &str, round: u32) {
    println!("round {round}: {text}");
}
```

```output
round 1: ping
round 2: ping
round 3: ping
ping is still mine.
```

Note the parameter is `&str`, not `&String`. A `&String` works, and `&str`
accepts more callers for free.

## Which types move and which copy

The dividing line is **owned heap memory**, not size.

| Type | Behaviour |
| --- | --- |
| `i32`, `u64`, `f64`, `bool`, `char` | copies |
| `&T` and `&str` | copies — a reference is an address |
| `(i32, bool)`, `[u8; 32]` | copies, because every part is `Copy` |
| `String`, `Vec<T>`, `Box<T>`, `HashMap<K, V>` | **moves** |
| a struct you wrote | **moves**, unless you derive `Copy` |

:::warning
`[u8; 1024]` is `Copy` and a 24-byte `String` is not. Size is not the rule. The
rule is whether the type is responsible for freeing something.
:::

## Why it works

Every value has exactly **one owner**. When the owner goes out of scope, Rust
calls `drop` on it and the memory is released.

That is the entire mechanism, and a move is what keeps it true.

Make it visible by giving a type a `Drop` and watching when it runs:

```rust main.rs
struct Noisy {
    label: String,
}

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("dropping {}", self.label);
    }
}

fn main() {
    let first = Noisy { label: String::from("first") };
    let second = first; // moved. Only ONE of these will be dropped.

    println!("made it past the move");

    let third = Noisy { label: String::from("third") };
    take(third);

    println!("back in main");

    drop(second);
    println!("main is finishing");
}

fn take(item: Noisy) {
    println!("take received {}", item.label);
}
```

```output
made it past the move
take received third
dropping third
back in main
dropping first
main is finishing
```

Six lines, and three of them are the proof:

- **`dropping third` comes before `back in main`.** Passing `third` to `take`
  moved it, so `take` became the owner and dropped it on the way out.
- **`dropping first` appears once.** Two names held that value. One drop ran.
- **It ran at `drop(second)`**, not where `first` went out of scope. Ownership
  really did transfer.

Now imagine assignment copied the three words and left both names usable. Both
would go out of scope. Both would call `drop`. The buffer would be freed twice.

:::warning
A **double free** is one of the oldest exploitable bug classes in C and C++.
Rust does not detect it at run time and does not garbage-collect around it. It
makes the second owner impossible to write down.
:::

The three claims of the ownership model follow from that:

| Claim | Why it holds |
| --- | --- |
| no double free | one owner, so one `drop` |
| no use after free | the name is rejected after it is moved from |
| no run-time cost | the whole check happens at compile time |

Copy types are the exception that proves the rule. An `i32` owns nothing, so a
second copy has nothing to free, so a second copy is harmless.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `let b = a;` as a copy | `a` is unusable from the next line | borrow with `&a` if you only need to read |
| Taking `String` in a parameter that only reads | every caller loses its value | take `&str` |
| Calling a consuming function inside a loop | fails on the second iteration | borrow in the loop, or clone per pass |
| Adding `.clone()` wherever the compiler suggests it | compiles, and allocates on every call | fix the signature; clone when you need two values |
| Assuming small structs are copied | size is not the rule | ownership of heap memory is the rule |
| Expecting the moved-from variable to be empty or null | nothing happens to it at run time | it is simply no longer a usable name |
| Thinking a move copies the data | it copies three words | the heap buffer is never touched |
| Deriving `Copy` on a struct holding a `String` | it will not compile | `Copy` needs every field to be `Copy` |

## Practice

<details><summary>Read a value, then give it away on purpose.</summary>

```rust main.rs
fn main() {
    let mut log = Vec::new();

    let note = String::from("deploy finished");

    // Borrow it to read it...
    println!("note is {} characters", note.len());

    // ...then move it, deliberately, when the Vec should own it.
    log.push(note);

    log.push(String::from("cache cleared"));

    for line in &log {
        println!("- {line}");
    }

    println!("{} entries, still owned by log", log.len());
}
```

```output
note is 15 characters
- deploy finished
- cache cleared
2 entries, still owned by log
```

Three decisions make this work:

- **`note.len()` borrows.** Reading never needs ownership, so `note` survives
  the call.
- **`log.push(note)` moves.** The `Vec` must own what it stores, so this is the
  right place to hand it over. `note` is finished afterwards, on purpose.
- **`for line in &log` borrows the Vec.** Drop the `&` and the loop consumes
  `log`, and the `log.len()` on the last line stops compiling.

</details>

:::keypoints
- `let b = a;` moves when the type owns heap memory, and copies when it is `Copy`.
- A move transfers three machine words. The heap buffer is never touched, so the cost does not depend on size.
- Moves happen on assignment, on passing by value, on returning, and on inserting into a collection.
- Ownership is tracked per field, so a struct can be half moved and the untouched fields stay readable.
- A consuming function called in a loop fails on the second iteration, and the compiler says so in those words.
- One owner means one `drop`, which is what rules out double frees at no run-time cost.
- Take `&str` in parameters that only read. It is the single change that prevents most of these errors.
:::
