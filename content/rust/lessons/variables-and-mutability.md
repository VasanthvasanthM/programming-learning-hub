---
title: Variables and mutability
description: Why let is immutable by default, what shadowing does that mut cannot, and the difference between a constant and an immutable variable in Rust.
kind: lesson
track: rust
block: A · The basics
order: 1
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: let creates an immutable binding. Add mut to allow assignment. Immutable by default is not a style preference — the compiler and the borrow checker both rely on knowing which values can change, and so does Rust's thread safety.
faq:
  - question: Why is immutable the default?
    answer: Because most variables never change, and because the compiler can reason far better about values that cannot. The borrow checker and Rust's thread-safety guarantees both depend on knowing what is mutable.
  - question: What is the difference between shadowing and mut?
    answer: mut lets you assign a new value of the same type. Shadowing creates a brand new variable, so it may have a different type, and the old one is simply hidden.
  - question: Is a const the same as an immutable let?
    answer: No. A const is computed at compile time, has no fixed memory location, must have a type annotation, and may be declared at module level. An immutable let is a run-time value that cannot be reassigned.
  - question: Does mut cost anything at run time?
    answer: Nothing. Mutability is a compile-time property. The machine code for a mutable and an immutable variable holding the same value is identical.
  - question: Why does the compiler warn about an unused mut?
    answer: Because it is a signal that the code changed and the mut was left behind. It is a warning rather than an error, but it is nearly always worth removing.
---

`let` makes a binding you **cannot reassign**. `let mut` makes one you can.

```rust main.rs
fn main() {
    let fixed = 10;
    let mut changing = 10;

    changing += 5;

    println!("fixed = {fixed}, changing = {changing}");
}
```

```output
fixed = 10, changing = 15
```

On this page you will learn:

- why immutable is the default, and what depends on it
- what shadowing does that `mut` cannot
- when to use a constant instead
- the warnings worth acting on

## Reassigning without mut

```rust-errors main.rs
fn main() {
    let total = 10;

    total = 15;

    println!("{total}");
}
```

```output
error[E0384]: cannot assign twice to immutable variable `total`
 --> main.rs:4:5
  |
2 |     let total = 10;
  |         ----- first assignment to `total`
3 |
4 |     total = 15;
  |     ^^^^^^^^^^ cannot assign twice to immutable variable
  |
help: consider making this binding mutable
  |
2 |     let mut total = 10;
  |         +++

warning: value assigned to `total` is never read
 --> main.rs:2:17
  |
2 |     let total = 10;
  |                 ^^ this value is reassigned later and never used
3 |
4 |     total = 15;
  |     ---------- `total` is overwritten here before the previous value is read
  |
  = note: `#[warn(unused_assignments)]` (part of `#[warn(unused)]`) on by default

error: aborting due to 1 previous error; 1 warning emitted

For more information about this error, try `rustc --explain E0384`.
```

The message names the fix exactly. `mut` is not a hoop — it is a statement that
this value is expected to change.

## Shadowing is not mutation

`let` a name twice and the second one **replaces** the first.

```rust main.rs
fn main() {
    let value = 5;
    let value = value + 1;
    let value = value * 2;

    println!("{value}");

    // The one thing mut cannot do: change the TYPE.
    let spaces = "   ";
    let spaces = spaces.len();

    println!("{spaces} spaces");
}
```

```output
12
3 spaces
```

None of those are mutations. Each `let` creates a **new variable** that happens
to reuse the name.

That is why the type may change. With `mut` it cannot:

```rust-errors main.rs
fn main() {
    let mut spaces = "   ";
    spaces = spaces.len();

    println!("{spaces}");
}
```

```output
error[E0308]: mismatched types
 --> main.rs:3:14
  |
2 |     let mut spaces = "   ";
  |                      ----- expected due to this value
3 |     spaces = spaces.len();
  |              ^^^^^^^^^^^^ expected `&str`, found `usize`

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

| | Reassign | Change type | Creates a new variable |
| --- | --- | --- | --- |
| `let x` then `x = ..` | no | no | no |
| `let mut x` then `x = ..` | yes | **no** | no |
| `let x` then `let x = ..` | n/a | **yes** | yes |

:::tip
Shadowing is the idiomatic way to convert and keep one good name.
`let port = port.parse::<u16>()?;` reads better than `port_string` and
`port_number` living side by side.
:::

## Shadowing is scoped

An inner `let` hides the outer one only inside that block.

```rust main.rs
fn main() {
    let level = "outer";

    {
        let level = "inner";
        println!("inside: {level}");
    }

    println!("outside: {level}");
}
```

```output
inside: inner
outside: outer
```

The outer `level` was never touched. It was shadowed, and the shadow ended with
the block.

## Constants

```rust main.rs
// Module level, SCREAMING_CASE, type annotation required.
const MAX_RETRIES: u32 = 3;
const TIMEOUT_LABEL: &str = "30s";

fn main() {
    // Computed at compile time, so this is allowed in a const.
    const SECONDS_PER_HOUR: u32 = 60 * 60;

    println!("{MAX_RETRIES} retries, timeout {TIMEOUT_LABEL}");
    println!("{SECONDS_PER_HOUR} seconds per hour");
}
```

```output
3 retries, timeout 30s
3600 seconds per hour
```

A constant is not an immutable variable. The differences are real:

| | `const` | `let` (immutable) |
| --- | --- | --- |
| Computed | at compile time | at run time |
| Type annotation | **required** | optional |
| Allowed at module level | yes | no |
| `mut` possible | never | with `let mut` |
| In the compiled program | inlined at each use | a value in memory |

:::note
Because a `const` is inlined rather than stored, it has no single address and
you cannot take a reference to "the" constant. For a value that needs one
address, use a `static` instead.
:::

## The warnings worth reading

Rust warns rather than errors on two mutability mistakes, and both are worth
fixing.

```rust main.rs
fn main() {
    // Declared mutable and never mutated.
    let mut count = 1;
    println!("{count}");

    // Assigned and never read.
    let mut label = String::from("first");
    label = String::from("second");
    println!("{label}");
}
```

```output
warning: variable does not need to be mutable
 --> main.rs:3:13
  |
3 |     let mut count = 1;
  |         ----^^^^^
  |         |
  |         help: remove this `mut`
  |
  = note: `#[warn(unused_mut)]` (part of `#[warn(unused)]`) on by default

warning: value assigned to `label` is never read
 --> main.rs:7:21
  |
7 |     let mut label = String::from("first");
  |                     ^^^^^^^^^^^^^^^^^^^^^ this value is reassigned later and never used
8 |     label = String::from("second");
  |     ----- `label` is overwritten here before the previous value is read
  |
  = note: `#[warn(unused_assignments)]` (part of `#[warn(unused)]`) on by default

warning: 2 warnings emitted

1
second
```

The first warning is the useful one: an unused `mut` usually means the code
changed and the `mut` was left behind.

## Why it works

Immutable by default is not tidiness. Three things in Rust depend on it.

**1. The borrow checker needs it.** "Many readers or one writer" is only
checkable if the compiler knows which bindings can be written to. `mut` is
where that information comes from.

**2. Thread safety follows from it.** A value that cannot change cannot be
involved in a data race, so sharing it across threads needs no synchronisation
at all. This is why `&T` is shareable between threads and `&mut T` is not.

**3. The optimiser trusts it.** A value the compiler knows is immutable can be
kept in a register, folded into a constant, or duplicated freely.

```text
let x = compute();     the compiler knows x never changes
                       → keep in a register, no reloads
let mut x = compute(); it must reload x after anything that could write to it
```

:::warning
None of this means `mut` is slow. Mutability is erased after checking, and the
machine code is identical. What differs is what the compiler is **allowed to
assume** while generating it.
:::

And the reason it is the default, rather than opt-out, is empirical: in real
code most bindings never change. Defaults should fit the common case, and the
rarer one should be the one you write down.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assigning to a `let` binding | E0384, cannot assign twice | add `mut`, or shadow with a new `let` |
| Using `mut` to change a type | a type mismatch | shadow instead — `let x = x.parse()?` |
| Leaving `mut` after removing the mutation | an unused-mut warning | delete the `mut` |
| Expecting `mut` to make the value mutable everywhere | `mut` is on the binding, not the value | pass `&mut` to lend it mutably |
| Using `const` for a run-time value | a const must be computable at compile time | use `let`, or `static` if it needs an address |
| Omitting the type on a `const` | the annotation is mandatory | write it — `const N: u32 = 3;` |
| Reading shadowing as mutation | you expect the outer value to change | it is a new variable; the old one is hidden |

## Practice

<details><summary>Parse a setting, keeping one name, and show that shadowing beats two variables.</summary>

```rust main.rs
fn main() {
    // Arrives as text, as configuration always does.
    let retries = "4";

    // Shadow it into the type we actually want. Same name, no "retries_str".
    let retries: u32 = retries.parse().expect("not a number");

    // A genuine mutation: the value changes as the loop runs.
    let mut attempts = 0;

    while attempts < retries {
        attempts += 1;
        println!("attempt {attempts} of {retries}");
    }

    const GIVE_UP_AFTER: u32 = 4;
    println!("finished after {attempts} (limit {GIVE_UP_AFTER})");
}
```

```output
attempt 1 of 4
attempt 2 of 4
attempt 3 of 4
attempt 4 of 4
finished after 4 (limit 4)
```

Three decisions make this work:

- **`retries` is shadowed, not mutated.** The type changes from `&str` to
  `u32`, which `mut` could never do, and one good name survives.
- **`attempts` is genuinely `mut`.** It is the same `u32` throughout and it
  really does change, which is exactly what `mut` is for.
- **`GIVE_UP_AFTER` is a `const`.** It is known at compile time and never
  changes, so it is not a variable at all.

</details>

:::keypoints
- `let` bindings cannot be reassigned. `let mut` can.
- Shadowing creates a **new** variable with the same name, so the type may change.
- `mut` cannot change a type; shadowing cannot be done by assignment.
- A `const` is compile-time, needs a type annotation, and is inlined rather than stored.
- An unused `mut` warning usually means the code changed and the `mut` was forgotten.
- Immutability is what lets the borrow checker, the thread-safety rules and the optimiser all work.
- `mut` costs nothing at run time. It changes what the compiler may assume, not what it emits.
:::
