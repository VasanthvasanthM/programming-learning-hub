---
title: Generics and trait bounds
description: Why a type parameter can do nothing until a trait bound says what it is, what the compiler generates for each concrete type, and when impl Trait is the shorter way.
kind: lesson
track: rust
block: D · Traits
order: 15
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A type parameter stands in for a type the caller picks. A trait bound states what that type must be able to do, and the body may use only what the bound promises. The compiler then writes one specialised copy per concrete type, so a generic costs nothing at run time.
related:
  - traits
  - structs
  - slices
faq:
  - question: Why does the compiler reject a comparison inside a generic function?
    answer: Because an unbounded type parameter promises nothing. Comparison comes from PartialOrd, so until the bound names it the body has no comparison to call. The compiler suggests the exact bound to add.
  - question: Are generics slower than concrete types?
    answer: No. The compiler generates a separate copy of the function for each concrete type used, so each call is a direct call to ordinary non-generic code. The cost is compile time and binary size, not speed.
  - question: What is the difference between a bound and impl Trait in an argument?
    answer: Nothing, for a single parameter. They compile to the same thing. A named parameter is needed when two arguments must be the same type, or when you want to write the type out at the call site.
  - question: Should I use a where clause or inline bounds?
    answer: Inline reads better for one short bound. A where clause reads better for two or more, or for bounds on associated types, because it keeps the parameter list short enough to scan.
  - question: Why are generic errors reported in my function and not at the call site?
    answer: Both happen, and they are different errors. A generic body is type-checked once against its bounds, so a missing bound is reported there. A caller passing an unsuitable type is a separate error at the call.
---

A type parameter stands in for a type the **caller** picks. A trait bound says
what that type must be able to do.

```rust main.rs
// One function. T is filled in by the compiler at each call.
fn largest<T: PartialOrd>(items: &[T]) -> &T {
    let mut best = &items[0];

    for item in items {
        if item > best {
            best = item;
        }
    }

    best
}

fn main() {
    let codes = [101, 0, 2];
    let names = [String::from("api"), String::from("web")];

    println!("{}", largest(&codes));
    println!("{}", largest(&names));
}
```

```output
101
web
```

One body, two types, no duplication and no casting.

On this page you will learn:

- why an unbounded type parameter can do almost nothing
- the two sides of a bound, and the two different errors they produce
- how to put a method on a generic struct only for some of its types
- what the compiler actually generates, and what it costs

## The shape

:::syntax
```rust
fn largest<T: PartialOrd>(items: &[T]) -> &T      // declare T, bound it
fn show(item: impl Display)                        // same thing, unnamed
fn report<T>(items: &[T]) -> String                // the long form,
where                                              // for two or more bounds
    T: Display + PartialOrd,
```

`<T>` introduces the parameter. Everything after the colon is the promise.
:::

Read `<T: PartialOrd>` as a sentence: "for any type `T`, provided `T` can be
compared."

## Without a bound, T can do nothing

This is the first error everyone meets, and it is worth understanding rather
than pattern-matching.

```rust-errors main.rs
fn largest<T>(items: &[T]) -> &T {
    let mut best = &items[0];

    for item in items {
        if item > best {
            best = item;
        }
    }

    best
}

fn main() {
    println!("{}", largest(&[3, 9, 2]));
}
```

```output
error[E0369]: binary operation `>` cannot be applied to type `&T`
 --> main.rs:5:17
  |
5 |         if item > best {
  |            ---- ^ ---- &T
  |            |
  |            &T
  |
help: consider restricting type parameter `T` with trait `PartialOrd`
  |
1 | fn largest<T: std::cmp::PartialOrd>(items: &[T]) -> &T {
  |             ++++++++++++++++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0369`.
```

Nothing is wrong with the logic. The problem is that `T` has promised nothing,
so there is no `>` to call.

| `T` is declared as | The body may use |
| --- | --- |
| `<T>` | moving it, dropping it, taking references to it — nothing else |
| `<T: PartialOrd>` | `<`, `>`, `<=`, `>=` |
| `<T: Display>` | `{}` in a format string |
| `<T: Clone>` | `.clone()` |
| `<T: Display + PartialOrd>` | all of both |

:::note
A type parameter is not "any type, do what you like". It is **exactly** the
operations its bounds name, and the compiler checks the body against that list
alone.
:::

## The bound is a contract with two sides

Add the bound and the body compiles. Now the obligation moves to the caller.

```rust-errors main.rs
use std::fmt::Display;

fn show<T: Display>(item: T) {
    println!("{item}");
}

struct Deploy {
    service: String,
}

fn main() {
    show(101);
    show("api");

    let job = Deploy { service: String::from("api") };
    show(job);
}
```

```output
error[E0277]: `Deploy` doesn't implement `std::fmt::Display`
  --> main.rs:16:10
   |
16 |     show(job);
   |     ---- ^^^ unsatisfied trait bound
   |     |
   |     required by a bound introduced by this call
   |
help: the trait `std::fmt::Display` is not implemented for `Deploy`
  --> main.rs:7:1
   |
 7 | struct Deploy {
   | ^^^^^^^^^^^^^
note: required by a bound in `show`
  --> main.rs:3:12
   |
 3 | fn show<T: Display>(item: T) {
   |            ^^^^^^^ required by this bound in `show`

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

Two calls were fine. The third was not, and the diagnostic reads as the
contract it is: `required by a bound in show`, pointing at the bound, then at
the struct that fails it.

| Where the error appears | What it means | The error code |
| --- | --- | --- |
| inside the generic body | the bound does not promise enough | E0369, E0599 and friends |
| at the call site | this type does not satisfy the bound | E0277 |

That split is the whole design. The body is checked **once**, against its
bounds. Each call is checked separately, against the same bounds.

:::tip
Read the `note: required by a bound in ...` line first. It names the function
and the exact bound, which turns a confusing error into a two-item checklist:
either widen the bound, or implement the trait for your type.
:::

## Generic structs, and methods only some of them have

A struct can be generic too, and its `impl` blocks can carry different bounds.

```rust main.rs
use std::fmt::Display;

struct Pair<T> {
    left: T,
    right: T,
}

// Available for every T.
impl<T> Pair<T> {
    fn new(left: T, right: T) -> Self {
        Pair { left, right }
    }
}

// Available ONLY where T can be printed and compared.
impl<T: Display + PartialOrd> Pair<T> {
    fn larger(&self) -> &T {
        if self.left > self.right { &self.left } else { &self.right }
    }
}

struct Opaque;

fn main() {
    let numbers = Pair::new(3, 9);
    let words = Pair::new(String::from("api"), String::from("web"));

    println!("{}", numbers.larger());
    println!("{}", words.larger());

    // Still constructible: `new` needs nothing of T.
    let hidden = Pair::new(Opaque, Opaque);
    println!("{}", size_of_val(&hidden.left));
}
```

```output
9
web
0
```

`Pair<Opaque>` exists and can be built. It simply has no `larger` method,
because `Opaque` satisfies no bound that would give it one.

```text
impl<T> Pair<T>                          new()      every Pair
impl<T: Display + PartialOrd> Pair<T>    larger()   only the ones that qualify
```

:::note
The method is not missing at run time and then checked. It was never generated
for that type at all. Calling it is the same kind of error as calling a method
that does not exist.
:::

## impl Trait, the shorter spelling

For one argument used once, naming the parameter is noise.

```rust main.rs
use std::fmt::Display;

// These two signatures mean the same thing.
fn show_long<T: Display>(item: T) {
    println!("long: {item}");
}

fn show_short(item: impl Display) {
    println!("short: {item}");
}

// In return position it means something different: "some one concrete type
// that implements Display, and I am not telling you which".
fn label(code: u32) -> impl Display {
    format!("exit {code}")
}

fn main() {
    show_long(101);
    show_short("api");

    println!("{}", label(0));
}
```

```output
long: 101
short: api
exit 0
```

The two argument forms are identical to the compiler. Reach for the named one
when the name is needed:

| Situation | Write |
| --- | --- |
| one argument, used once | `item: impl Display` |
| two arguments that must be the **same** type | `<T: Display>(a: T, b: T)` |
| the caller should be able to say the type | `<T>`, so `show::<u32>(x)` works |
| a return type you do not want to name | `-> impl Display` |
| several bounds and a long signature | `<T>` with a `where` clause |

:::warning
`-> impl Display` is one concrete type, chosen by the function. Two branches
returning two different types will not compile, however much both implement
the trait. That case needs the next lesson.
:::

## Why it works

The compiler does not run your generic function. It **writes a new one** for
every concrete type you use it with.

```rust main.rs
// One source function. The compiler writes one COPY of it per concrete type.
fn stamped<T>(_value: &T) -> &'static str {
    std::any::type_name::<T>()
}

fn main() {
    let count: u32 = 4;
    let name = String::from("api");
    let codes = vec![101u8, 0];

    println!("{}", stamped(&count));
    println!("{}", stamped(&name));
    println!("{}", stamped(&codes));
}
```

```output
u32
alloc::string::String
alloc::vec::Vec<u8>
```

Three different answers from one function body. `T` is not a value being
inspected — each line is a different, separately compiled function that happens
to have been written once.

```text
you wrote          fn stamped<T>(value: &T)

the compiler made  fn stamped_u32(value: &u32)
                   fn stamped_String(value: &String)
                   fn stamped_Vec_u8(value: &Vec<u8>)
```

This is called **monomorphisation**, and three things follow from it.

**Generic code is not slower.** By the time the program runs there are no
generics left. Each call site calls an ordinary function with concrete types,
and the optimiser treats it exactly like hand-written code.

**The cost is compile time and binary size.** Ten types means ten copies to
compile and ten copies in the executable. That is the real trade, and it is
paid at build time rather than run time.

**The bound has to be declared.** This is the part worth dwelling on, because
C++ templates make the opposite choice.

| | Rust generic | C++ template |
| --- | --- | --- |
| Body checked | once, against the bounds | once per instantiation |
| Missing capability found | at the definition | at the use, inside the expansion |
| Error names | the bound to add | the line that failed, deep in the library |

Rust type-checks `largest` **once**, knowing only `T: PartialOrd`. If the body
needs something the bound does not promise, that is an error right there — the
E0369 above — and the caller is never involved.

The payoff is the diagnostic. A missing bound is one error naming one bound,
rather than a page of instantiation failures from inside a library you did not
write.

:::note
This also means a generic function you can compile is a generic function that
works for every type satisfying its bounds — including types that do not exist
yet. The check did not depend on any particular caller.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Comparing or printing an unbounded `T` | E0369 or E0277 inside your own function | add the bound the compiler names |
| Reading `<T>` as "any type, anything goes" | every operation in the body is rejected | a parameter can do exactly what its bounds say |
| Adding `Clone` to get past a borrow error | compiles, and clones on every call | fix the borrow; see the borrowing lesson |
| Using `impl Trait` for two arguments that must match | each becomes its own independent type | name the parameter: `<T>(a: T, b: T)` |
| Returning `impl Trait` from two branches with different types | rejected — it is one concrete type | box it, or use an enum |
| Bounding the struct instead of the `impl` block | the type cannot be built at all without the bound | bound the `impl` block that needs it |
| Adding bounds "just in case" | callers must satisfy promises you never use | bound only what the body calls |
| Expecting a generic to be resolved at run time | there is nothing left to resolve | each concrete type got its own compiled copy |

## Practice

<details><summary>Write one function with two bounds that works on numbers and strings, and handles the empty case.</summary>

```rust main.rs
use std::fmt::Display;

// Two bounds. A where clause keeps the signature readable once there is
// more than one.
fn report<T>(label: &str, items: &[T]) -> String
where
    T: Display + PartialOrd,
{
    if items.is_empty() {
        return format!("{label}: nothing to report");
    }

    let mut best = &items[0];
    for item in items {
        if item > best {
            best = item;
        }
    }

    format!("{label}: {} items, largest {best}", items.len())
}

fn main() {
    let codes = [101u32, 0, 2];
    let names = [String::from("api"), String::from("web")];
    let empty: [u32; 0] = [];

    println!("{}", report("codes", &codes));
    println!("{}", report("services", &names));
    println!("{}", report("queue", &empty));
}
```

```output
codes: 3 items, largest 101
services: 2 items, largest web
queue: nothing to report
```

Four decisions make this work:

- **`Display + PartialOrd`, and nothing else.** The body formats and compares,
  so it asks for exactly those two. Adding `Clone` would make callers satisfy
  a promise the body never uses.
- **A `where` clause.** Two bounds inline would push the parameter list past
  the point where it can be read at a glance.
- **`&[T]`, not `Vec<T>`.** An array, a `Vec` and a slice all call it, and
  nothing is moved — the same reason the borrowing lesson gives.
- **The empty case is checked first.** `items[0]` would panic otherwise, and
  no bound protects against that. A bound describes a type, not a length.

</details>

:::keypoints
- `<T>` introduces a type parameter the caller fills in; the bound after the colon says what it must do.
- An unbounded `T` can be moved, dropped and referenced, and nothing else.
- A missing capability is an error in your function body; an unsuitable argument is a separate error at the call site.
- `impl Trait` in an argument is identical to a named parameter; name it when two arguments must be the same type.
- `-> impl Trait` is one concrete type the function picks, not a choice between several.
- An `impl` block can carry bounds the struct does not, so a method can exist for only some instantiations.
- Monomorphisation writes one copy per concrete type: no run-time cost, paid in compile time and binary size.
- The body is checked once against its bounds, which is why Rust names the bound instead of printing an instantiation trace.
:::
