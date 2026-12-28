---
title: Mutable borrows
description: What &mut actually guarantees, why only one can exist at a time, when you need a star to write through one, and how to mutate every item in a collection.
kind: lesson
track: rust
block: B · Ownership
order: 7
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A mutable reference, written &mut, lends a value for writing. Only one can exist at a time and no shared references may exist alongside it. That exclusivity is the guarantee — while you hold a &mut, nothing else in the program can read or change the value.
faq:
  - question: Why can there be only one mutable borrow?
    answer: Because exclusivity is the point. If a second reference existed, a write through one could invalidate what the other is doing, which is the definition of a data race and of iterator invalidation.
  - question: Do I need a star to write through a mutable reference?
    answer: Only when you replace the whole value. Method calls and field access dereference automatically, so push_str works directly but assigning a new number needs the star.
  - question: Why does the compiler want let mut as well as &mut?
    answer: They say different things. let mut makes the binding itself changeable; &mut lends it out for writing. A value you never declared mutable cannot be lent mutably.
  - question: How do I change every item in a Vec?
    answer: Iterate with iter_mut, or write for item in &mut collection. A plain for loop over the collection moves it, and one over a shared reference cannot write.
  - question: Can I take a mutable borrow of something I already borrowed?
    answer: Not while the first borrow is still in use. Once its last use has passed the borrow is over and the mutable one is allowed, which is why reordering lines often fixes the error.
---

`&mut value` lends it **for writing**, and promises nothing else can touch it
meanwhile.

```rust main.rs
fn main() {
    let mut note = String::from("deploy");

    finish(&mut note);

    println!("{note}");
}

fn finish(text: &mut String) {
    text.push_str(" finished");
}
```

```output
deploy finished
```

The function wrote through the reference. `note` still belongs to `main`, and
the change is visible there.

On this page you will learn:

- what exclusivity actually guarantees
- why a second `&mut` is refused
- when you need a `*` and when you do not
- how to change every item in a collection

## Exclusive means exclusive

:::syntax
```rust
let r = &value;        // shared.    Many allowed. Read only.
let m = &mut value;    // exclusive. One allowed.  Read and write.
```

While a `&mut` is alive, **nothing else may read or write** that value — not
another `&mut`, not a `&`, and not the owner.
:::

Two at once is refused:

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

So is one of each:

```rust-errors main.rs
fn main() {
    let mut total = 10;

    let reader = &total;
    let writer = &mut total;

    *writer += 1;

    println!("{reader}");
}
```

```output
error[E0502]: cannot borrow `total` as mutable because it is also borrowed as immutable
 --> main.rs:5:18
  |
4 |     let reader = &total;
  |                  ------ immutable borrow occurs here
5 |     let writer = &mut total;
  |                  ^^^^^^^^^^ mutable borrow occurs here
...
9 |     println!("{reader}");
  |                ------ immutable borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

Read the second message carefully. It is not "you may not write". It is
"you may not write **while someone is reading**".

## One after another is fine

The limit is on overlap, not on quantity.

```rust main.rs
fn main() {
    let mut total = 10;

    let a = &mut total;
    *a += 1;
    // `a` is finished here — its last use was the line above.

    let b = &mut total;
    *b += 10;

    println!("{total}");
}
```

```output
21
```

Two mutable borrows of the same value in one function, and it compiles. The
first one's life ended before the second began.

:::tip
When you hit "cannot borrow more than once", look for the **last use** of the
first borrow before you reach for `clone`. Moving a `println!` up a few lines
is often the whole fix.
:::

## When you need a star

`*` dereferences. You need it when you replace the whole value, and not when
you reach inside it.

```rust main.rs
fn main() {
    let mut count = 1;
    let mut label = String::from("box");
    let mut items = vec![1, 2, 3];

    bump(&mut count);
    tag(&mut label);
    extend(&mut items);

    println!("{count} {label} {items:?}");
}

// Replacing the whole value: the star is required.
fn bump(n: &mut i32) {
    *n += 1;
}

// A method call: Rust dereferences for you.
fn tag(text: &mut String) {
    text.push('!');
}

// So does indexing.
fn extend(list: &mut Vec<i32>) {
    list.push(4);
    list[0] = 99;
}
```

```output
2 box! [99, 2, 3, 4]
```

| What you are doing | Star needed |
| --- | --- |
| `*n += 1` — arithmetic on the value | **yes** |
| `*n = 5` — replacing the value | **yes** |
| `text.push('!')` — calling a method | no |
| `list[0] = 99` — indexing | no |
| `point.x = 3` — a field | no |

The rule behind the table: **method calls and field access auto-dereference,
operators do not.**

## Changing every item

A plain `for` loop over a collection moves it. You almost never want that.

```rust main.rs
fn main() {
    let mut prices = vec![100, 250, 300];

    // `&mut` in the loop header lends each item for writing.
    for price in &mut prices {
        *price += 10;
    }

    println!("{prices:?}");

    // Equivalent, and clearer when you are chaining.
    prices.iter_mut().for_each(|price| *price *= 2);

    println!("{prices:?}");

    // The Vec was never moved, so it is still ours.
    println!("{} items", prices.len());
}
```

```output
[110, 260, 310]
[220, 520, 620]
3 items
```

Note the `*price` inside the loop. Each `price` is a `&mut i32`, so writing to
it needs the star.

| Loop | Each item is | The collection afterwards |
| --- | --- | --- |
| `for x in &items` | `&T` — read only | still yours |
| `for x in &mut items` | `&mut T` — writable | still yours |
| `for x in items` | `T` — owned | **moved, and gone** |

## Why it works

Exclusivity is not a safety belt bolted on. It is the thing the whole language
is built to be able to assume.

While a `&mut` exists, the compiler knows **no other name can observe that
value**. Three large consequences follow.

**1. Iterator invalidation cannot be written.** `push` takes `&mut self`. If
any reference into the buffer is alive, `push` cannot be called, so a
reallocation can never strand a reference.

**2. Data races cannot be written.** A race needs two accesses to one value,
at least one a write, unsynchronised. A `&mut` is the only way to write, and
there can only be one, so the second access does not exist.

**3. The optimiser gets a guarantee C cannot give it.** Two pointers in C may
alias, so the compiler must reload values it has already fetched. A `&mut` is
known not to alias, so it need not.

| Rule | What it buys |
| --- | --- |
| many `&` | the value cannot change while read |
| one `&mut` | the value cannot be observed while written |
| never both | no race, no invalidation, no aliasing |

:::note
This is why the rule is not "one writer at a time, for tidiness". Relaxing it
would cost thread safety, collection safety and optimisation at once. The
three are the same rule seen from different sides.
:::

And it is all compile time. A `&mut` is one machine address, exactly like a
`&`. Nothing is checked while your program runs.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Two `&mut` to one value in scope together | E0499, cannot borrow more than once | end the first borrow before starting the second |
| A `&` and a `&mut` overlapping | E0502 | move the read before the write, or copy the value out |
| Forgetting `*` in `*n += 1` | type error on the operator | operators need the star; methods do not |
| Writing `*text.push('x')` | the star is wrong there | method calls dereference for you |
| `for x in items` when you meant to keep `items` | the collection is moved away | use `&items` or `&mut items` |
| `for x in &items` when you meant to write | cannot assign through a `&` | use `&mut items` and `*x` |
| Declaring `let value` and then taking `&mut value` | the binding is not mutable | `let mut value` |
| Cloning to escape E0499 | compiles, allocates, and the writes go to the copy | reorder instead — the change is usually two lines |

## Practice

<details><summary>Normalise a list of records in place, without copying any of it.</summary>

```rust main.rs
struct Reading {
    label: String,
    value: i32,
}

fn main() {
    let mut readings = vec![
        Reading { label: String::from("  North "), value: -4 },
        Reading { label: String::from("South"), value: 11 },
        Reading { label: String::from(" East  "), value: -2 },
    ];

    normalise(&mut readings);

    for reading in &readings {
        println!("{}: {}", reading.label, reading.value);
    }

    println!("{} readings, still owned by main", readings.len());
}

fn normalise(readings: &mut Vec<Reading>) {
    for reading in readings.iter_mut() {
        // A field through a &mut: no star needed.
        reading.label = reading.label.trim().to_uppercase();

        // Clamp negatives to zero.
        if reading.value < 0 {
            reading.value = 0;
        }
    }
}
```

```output
NORTH: 0
SOUTH: 11
EAST: 0
3 readings, still owned by main
```

Three decisions make this work:

- **`normalise` takes `&mut Vec<Reading>`.** It writes, so a shared reference
  is not enough — and it borrows rather than consuming, so `main` still owns
  the data afterwards.
- **`iter_mut` lends each record.** A plain `for reading in readings` would
  try to move records out of a borrowed `Vec`, which is refused.
- **The read loop comes after.** `normalise`'s mutable borrow ends when it
  returns, so `&readings` on the next line is allowed.

</details>

:::keypoints
- `&mut` lends a value for writing, and guarantees nothing else can read or write it meanwhile.
- Only one `&mut` at a time, and never alongside a `&`.
- Sequential mutable borrows are fine — the limit is on overlap, not on count.
- `*` is needed for operators and whole-value assignment, not for method calls or fields.
- `for x in &mut items` lends each item; `for x in items` moves the collection away.
- Exclusivity is what makes iterator invalidation and data races unwritable, and what lets the optimiser assume no aliasing.
- Reorder before you clone. Most "borrowed more than once" errors are a `println!` in the wrong place.
:::
