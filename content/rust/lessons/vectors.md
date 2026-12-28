---
title: Vectors
description: How Vec grows, why indexing can panic when get cannot, and the three ways to iterate one — each of which does something different to ownership.
kind: lesson
track: rust
block: F · Collections
order: 21
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A Vec owns a growable heap buffer and stores one type. Indexing with square brackets panics when the index is out of range, while get returns an Option. Iterating with a reference borrows the vector, and iterating by value consumes it.
faq:
  - question: When does a Vec reallocate?
    answer: When a push would exceed its capacity. It then allocates a larger buffer, moves the items across and frees the old one, which is why a reference into it cannot be held across a push.
  - question: Should I use indexing or get?
    answer: get whenever the index comes from data or arithmetic, because it returns an Option instead of panicking. Indexing is fine when the index is provably in range.
  - question: How do I remove items while iterating?
    answer: Use retain, which keeps the items a closure approves of. Removing inside a loop over the same vector is refused, because the loop holds a borrow.
  - question: What is the difference between iter and into_iter?
    answer: iter yields references and leaves the vector usable; into_iter yields owned values and consumes it. iter_mut yields mutable references for changing items in place.
  - question: Does with_capacity make my code faster?
    answer: It avoids reallocations when you know roughly how many items are coming. For a few items it makes no measurable difference, and for a large known count it avoids repeated copying.
---

A `Vec<T>` owns a **growable heap buffer** and holds one type.

```rust main.rs
fn main() {
    // Three ways to make one.
    let empty: Vec<i32> = Vec::new();
    let mut named = vec!["api", "web"];
    let repeated = vec![0u8; 3];

    named.push("worker");

    println!("{empty:?} {named:?} {repeated:?}");

    // Indexing panics out of range; get returns an Option.
    println!("{}", named[0]);
    println!("{:?} {:?}", named.get(1), named.get(99));

    // pop takes from the end, and may find nothing.
    println!("{:?}", named.pop());
    println!("{named:?}");
}
```

```output
[] ["api", "web", "worker"] [0, 0, 0]
api
Some("web") None
Some("worker")
["api", "web"]
```

On this page you will learn:

- what a `Vec` actually holds, and when it reallocates
- why `get` is usually the right choice
- three ways to iterate, and what each does to ownership
- how to remove items safely

## The shape of a Vec

Three words on the stack, pointing at a buffer on the heap.

```text
            ┌──────────────┐
items ──►   │ ptr ─────────┼───► [ 10 ][ 20 ][ 30 ][ __ ][ __ ][ __ ]
            │ len  3       │       ◄──── len ────►◄──── spare ────►
            │ cap  6       │       ◄──────────── cap ─────────────►
            └──────────────┘
```

`len` is how many items exist. `cap` is how many fit before it must grow.

```rust main.rs
fn main() {
    let mut items: Vec<i32> = Vec::new();
    println!("start        len {} cap {}", items.len(), items.capacity());

    for n in 1..=9 {
        items.push(n);
        println!("after push {n}  len {} cap {}", items.len(), items.capacity());
    }

    // Asking up front avoids the regrowth entirely.
    let planned: Vec<i32> = Vec::with_capacity(100);
    println!("planned      len {} cap {}", planned.len(), planned.capacity());
}
```

```output
start        len 0 cap 0
after push 1  len 1 cap 4
after push 2  len 2 cap 4
after push 3  len 3 cap 4
after push 4  len 4 cap 4
after push 5  len 5 cap 8
after push 6  len 6 cap 8
after push 7  len 7 cap 8
after push 8  len 8 cap 8
after push 9  len 9 cap 16
planned      len 0 cap 100
```

The capacity doubles. Each doubling allocates a new buffer, copies the items
and frees the old one.

:::warning
The exact growth sequence is an implementation detail, not a promise. It is
stable for a given compiler version — this page pins Rust 1.101.0 — but do not
write code that depends on the numbers.
:::

## Why a reference cannot survive a push

This is the borrowing rule made concrete, and the diagram above explains it.

```rust-errors main.rs
fn main() {
    let mut items = vec![10, 20, 30];

    let first = &items[0];

    items.push(40);

    println!("{first}");
}
```

```output
error[E0502]: cannot borrow `items` as mutable because it is also borrowed as immutable
 --> main.rs:6:5
  |
4 |     let first = &items[0];
  |                  ----- immutable borrow occurs here
5 |
6 |     items.push(40);
  |     ^^^^^^^^^^^^^^ mutable borrow occurs here
7 |
8 |     println!("{first}");
  |                ----- immutable borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

`push` may move the whole buffer. `first` holds the old address.

## Indexing versus get

```rust main.rs
fn main() {
    let items = vec![10, 20, 30];

    // Provably in range: indexing is fine and reads well.
    println!("{}", items[0]);

    // From data or arithmetic: get, so a bad index is a value not a crash.
    for index in [1, 99] {
        match items.get(index) {
            Some(value) => println!("index {index} is {value}"),
            None => println!("index {index} is out of range"),
        }
    }

    // first and last are get in disguise.
    println!("{:?} {:?}", items.first(), items.last());

    // get_or_default style, with a fallback.
    println!("{}", items.get(99).copied().unwrap_or(-1));
}
```

```output
10
index 1 is 20
index 99 is out of range
Some(10) Some(30)
-1
```

The difference when it goes wrong:

```rust main.rs
fn main() {
    let items = vec![10, 20, 30];

    println!("get gives {:?}", items.get(99));
    println!("about to index out of range");

    let boom = items[99];

    println!("never printed: {boom}");
}
```

```output
get gives None
about to index out of range

thread 'main' (<tid>) panicked at main.rs:7:21:
index out of bounds: the len is 3 but the index is 99
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

:::tip
Use `get` whenever the index came from input, a calculation or another
collection's length. Use `[..]` only when a glance at the surrounding lines
proves the index is valid.
:::

## Three ways to iterate

This is the part that trips people, and it is ownership again.

```rust main.rs
fn main() {
    let mut items = vec![String::from("api"), String::from("web")];

    // 1. &items — borrow. Each item is a &String. The Vec survives.
    for item in &items {
        println!("read {item}");
    }

    // 2. &mut items — borrow mutably. Each item is a &mut String.
    for item in &mut items {
        item.push_str("-service");
    }
    println!("{items:?}");

    // 3. items — MOVE. Each item is an owned String. The Vec is consumed.
    for item in items {
        println!("owned {item}");
    }

    // `items` cannot be used here; it was moved by the loop above.
}
```

```output
read api
read web
["api-service", "web-service"]
owned api-service
owned web-service
```

| Written | Each item is | Afterwards | Method form |
| --- | --- | --- | --- |
| `for x in &items` | `&T` | still yours | `items.iter()` |
| `for x in &mut items` | `&mut T` | still yours | `items.iter_mut()` |
| `for x in items` | `T`, owned | **moved away** | `items.into_iter()` |

```rust-errors main.rs
fn main() {
    let items = vec![10, 20, 30];

    for item in items {
        println!("{item}");
    }

    println!("{} items", items.len());
}
```

```output
error[E0382]: borrow of moved value: `items`
 --> main.rs:8:26
  |
2 |     let items = vec![10, 20, 30];
  |         ----- move occurs because `items` has type `Vec<i32>`, which does not implement the `Copy` trait
3 |
4 |     for item in items {
  |                 ----- `items` moved due to this implicit call to `.into_iter()`
...
8 |     println!("{} items", items.len());
  |                          ^^^^^ value borrowed here after move
  |
note: the `for` loop is desugared into a call to `std::iter::IntoIterator::into_iter`, which takes ownership of the receiver `self`, which moves `items`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/iter/traits/collect.rs:283:0
help: consider iterating over a slice of the `Vec<i32>`'s content to avoid moving into the `for` loop
  |
4 |     for item in &items {
  |                 +

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

## Removing items

Removing inside a loop over the same vector is refused, for the same reason as
`push`.

```rust-errors main.rs
fn main() {
    let mut items = vec![1, 2, 3, 4, 5, 6];

    for (index, value) in items.iter().enumerate() {
        if value % 2 == 0 {
            items.remove(index);
        }
    }

    println!("{items:?}");
}
```

```output
error[E0502]: cannot borrow `items` as mutable because it is also borrowed as immutable
 --> main.rs:6:13
  |
4 |       for (index, value) in items.iter().enumerate() {
  |       -                     ------------------------
  |       |                     |
  |       |                     immutable borrow occurs here
  |  _____|                     immutable borrow later used here
  | |
5 | |         if value % 2 == 0 {
6 | |             items.remove(index);
  | |             ^^^^^^^^^^^^^^^^^^^ mutable borrow occurs here
7 | |         }
8 | |     }
  | |_____- this for loop borrows `items` immutably, preventing mutation within its body
  |
  = help: consider using an index-based loop instead, or collecting modifications into a separate collection

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

`retain` is the answer. It visits every item once and keeps the ones the
closure approves.

```rust main.rs
fn main() {
    let mut items = vec![1, 2, 3, 4, 5, 6];

    // Keep the odd ones.
    items.retain(|value| value % 2 == 1);
    println!("{items:?}");

    let mut names = vec![
        String::from("api"),
        String::from(""),
        String::from("web"),
    ];

    names.retain(|name| !name.is_empty());
    println!("{names:?}");

    // Other removals, each with a different cost.
    let mut queue = vec![10, 20, 30, 40];

    println!("{:?}", queue.pop());          // from the end — cheap
    println!("{:?}", queue.remove(0));      // from the front — shifts the rest
    println!("{:?}", queue.swap_remove(0)); // O(1), but reorders
    println!("{queue:?}");
}
```

```output
[1, 3, 5]
["api", "web"]
Some(40)
10
20
[30]
```

| Method | Cost | Order kept |
| --- | --- | --- |
| `pop()` | cheap | yes |
| `remove(i)` | shifts everything after `i` | yes |
| `swap_remove(i)` | cheap | **no** |
| `retain(f)` | one pass | yes |
| `clear()` | cheap | n/a |

## Sorting and searching

```rust main.rs
fn main() {
    let mut numbers = vec![3, 1, 4, 1, 5, 9, 2, 6];

    numbers.sort();
    println!("{numbers:?}");

    numbers.dedup();                       // only removes ADJACENT duplicates
    println!("{numbers:?}");

    numbers.sort_by(|a, b| b.cmp(a));      // descending
    println!("{numbers:?}");

    let mut words = vec!["pear", "fig", "banana"];
    words.sort_by_key(|w| w.len());
    println!("{words:?}");

    // binary_search needs a SORTED vector.
    numbers.sort();
    println!("{:?}", numbers.binary_search(&5));
    println!("{:?}", numbers.binary_search(&7));

    // contains and position work on any order.
    println!("{} {:?}", numbers.contains(&9), numbers.iter().position(|n| *n == 9));
}
```

```output
[1, 1, 2, 3, 4, 5, 6, 9]
[1, 2, 3, 4, 5, 6, 9]
[9, 6, 5, 4, 3, 2, 1]
["fig", "pear", "banana"]
Ok(4)
Err(6)
true Some(6)
```

:::warning
`dedup` only removes **adjacent** duplicates, so it is nearly always preceded
by `sort`. On an unsorted vector it silently does almost nothing, which is a
quiet source of wrong results.
:::

## Why it works

A `Vec` is three words and a buffer. Everything above follows from that.

**Growth is amortised.** Doubling means *n* pushes cost *O(n)* in total, even
though individual pushes occasionally copy everything. The average cost per
push is constant.

```text
pushes 1..4    no copy          cap 4
push 5         copy 4 items     cap 8
pushes 6..8    no copy
push 9         copy 8 items     cap 16
```

**Indexing is a bounds check and an offset.** The length travels with the
pointer, so `items[i]` compiles to a compare, a branch and an add. The branch
predicts perfectly in a loop, which is why the check is nearly free.

**Reallocation is what the borrow checker is protecting.** The rule that looks
pedantic — no reference across a `push` — is the only thing standing between
you and a dangling pointer, because the buffer genuinely moves.

| Guarantee | Comes from |
| --- | --- |
| items are contiguous | one buffer, so a `Vec<T>` is also a `&[T]` |
| no bounds bugs | the length is stored, not remembered |
| no dangling after growth | the borrow checker refuses the overlap |
| freed exactly once | one owner, dropped at the end of its scope |

:::note
Because the items are contiguous and the length is known, a `&Vec<T>`
converts to a `&[T]` for free. That is why functions should take `&[T]` — the
conversion costs nothing and the function then also accepts arrays.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Holding `&items[0]` across a `push` | E0502 — the buffer may move | copy the value out, or push first |
| Indexing with a computed index | a panic on bad data | `get`, and handle the `None` |
| `for x in items` when you need `items` later | the vector is moved | `&items` |
| Removing inside a loop over the same vector | the loop holds a borrow | `retain` |
| `dedup` without sorting first | only adjacent duplicates go | `sort` then `dedup` |
| `remove(0)` in a loop | quadratic — everything shifts each time | `retain`, or `swap_remove` if order is free |
| `binary_search` on an unsorted vector | a meaningless answer, no error | sort first |
| Taking `&Vec<T>` in a parameter | arrays and slices cannot call it | take `&[T]` |

## Practice

<details><summary>Filter, transform and summarise a vector without consuming it until the end.</summary>

```rust main.rs
#[derive(Debug)]
struct Reading {
    sensor: String,
    value: i32,
}

fn main() {
    let mut readings = vec![
        Reading { sensor: String::from("north"), value: 12 },
        Reading { sensor: String::from("south"), value: -3 },
        Reading { sensor: String::from("east"), value: 40 },
        Reading { sensor: String::from("west"), value: -8 },
    ];

    // Borrowed: readings survives.
    let total: i32 = readings.iter().map(|r| r.value).sum();
    println!("total {total} across {} sensors", readings.len());

    // Mutable borrow: clamp in place, no copying.
    for reading in &mut readings {
        if reading.value < 0 {
            reading.value = 0;
        }
    }

    // retain keeps the ones that matter, in one pass.
    readings.retain(|r| r.value > 0);
    println!("{} sensors reporting", readings.len());

    // Sort by a key, then read the extremes safely.
    readings.sort_by_key(|r| r.value);
    println!("{:?}", readings.first().map(|r| &r.sensor));
    println!("{:?}", readings.last().map(|r| &r.sensor));

    // Consumed last, on purpose.
    let names: Vec<String> = readings.into_iter().map(|r| r.sensor).collect();
    println!("{names:?}");
}
```

```output
total 41 across 4 sensors
2 sensors reporting
Some("north")
Some("east")
["north", "east"]
```

Three decisions make this work:

- **Every step before the last borrows.** `iter`, `&mut`, `retain` and
  `sort_by_key` all leave `readings` owned by `main`.
- **`first` and `last` return `Option`.** An empty vector is handled by the
  `map` rather than by a panic.
- **`into_iter` goes last and moves the `String`s out.** No clone anywhere —
  the names are the originals, and `readings` ends there.

</details>

:::keypoints
- A `Vec` is a pointer, a length and a capacity, owning one heap buffer.
- A `push` past capacity reallocates and **moves the buffer**, which is why a reference cannot span it.
- `items[i]` panics out of range; `items.get(i)` returns an `Option`.
- `&items` borrows, `&mut items` lends for writing, and `items` **moves** the vector away.
- `retain` is how you remove while visiting; removing inside a loop is refused.
- `dedup` only removes adjacent duplicates, so sort first.
- Take `&[T]` in parameters, never `&Vec<T>`.
:::
