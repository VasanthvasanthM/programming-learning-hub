---
title: Types and inference
description: The scalar types worth memorising, why a char is four bytes, what integer overflow really does, and when inference needs you to write the type down.
kind: lesson
track: rust
block: A · The basics
order: 2
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Rust infers most types from how a value is used, so annotations are rare. The defaults are i32 for whole numbers and f64 for fractions. You must annotate when inference has nothing to work from — a parse, an empty collection, or a numeric literal whose width matters.
faq:
  - question: Which integer type should I use by default?
    answer: i32 unless you have a reason otherwise. It is the inference default and fast on every target. Use usize for indexes and lengths, and a sized type like u64 when the range genuinely demands it.
  - question: What happens when an integer overflows?
    answer: It depends on the build. A debug build panics; a release build wraps around. Neither is undefined behaviour, and if you want a specific behaviour there are methods that name it.
  - question: Why is a char four bytes?
    answer: Because it holds any Unicode scalar value, not a byte. That means an emoji or an accented letter is one char, while a String stores UTF-8 and counts bytes instead.
  - question: When do I have to write a type annotation?
    answer: When nothing in the code determines it — parse, collect, and an empty Vec are the three you will meet. The compiler says "type annotations needed" and names the position.
  - question: Is as a safe way to convert numbers?
    answer: It always compiles and it can silently truncate or change sign. Use it for deliberate narrowing, and try_into when you want a failure rather than a wrong number.
---

Rust infers most types. You annotate when there is nothing to infer **from**.

```rust main.rs
fn main() {
    let count = 42;          // i32 by default
    let ratio = 0.5;         // f64 by default
    let ready = true;        // bool
    let grade = 'A';         // char — four bytes, any Unicode scalar

    // Nothing here says what the text should become, so the type is written.
    let parsed: u16 = "8080".parse().expect("not a number");

    println!("{count} {ratio} {ready} {grade} {parsed}");
}
```

```output
42 0.5 true A 8080
```

On this page you will learn:

- the scalar types, and the two defaults
- what overflow actually does in each build
- why `char` is four bytes and `String` counts bytes
- the three places inference gives up

## The scalar types

| Type | Size | Range or meaning |
| --- | --- | --- |
| `i8` … `i128` | 1–16 bytes | signed whole numbers |
| `u8` … `u128` | 1–16 bytes | unsigned whole numbers |
| `isize` / `usize` | pointer-sized | **indexes and lengths** |
| `f32` / `f64` | 4 / 8 bytes | fractions; `f64` is the default |
| `bool` | 1 byte | `true` or `false` |
| `char` | **4 bytes** | one Unicode scalar value |

Two defaults are worth memorising: **`i32` for whole numbers, `f64` for
fractions.** Those are what a bare literal becomes.

```rust main.rs
fn main() {
    let a = 10;              // i32
    let b = 10u8;            // suffix picks the type
    let c = 10_000_000;      // underscores are ignored, for readability
    let d = 0xff;            // hex
    let e = 0b1010_1010;     // binary
    let f = b'A';            // u8, a byte literal

    println!("{a} {b} {c} {d} {e} {f}");

    // usize is what indexing and len() use.
    let items = vec![1, 2, 3];
    let length: usize = items.len();
    println!("{length}");
}
```

```output
10 10 10000000 255 170 65
3
```

## Overflow is not undefined

This is where Rust differs sharply from C, and the behaviour depends on the
build.

If the compiler can work the sum out itself, it refuses to build at all:

```rust-errors main.rs
fn main() {
    let small: u8 = 250;

    let bigger = small + 10;

    println!("{bigger}");
}
```

```output
error: this arithmetic operation will overflow
 --> main.rs:4:18
  |
4 |     let bigger = small + 10;
  |                  ^^^^^^^^^^ attempt to compute `250_u8 + 10_u8`, which would overflow
  |
  = note: `#[deny(arithmetic_overflow)]` on by default

error: aborting due to 1 previous error
```

That is a **compile error**, not a lint you can ignore —
`#[deny(arithmetic_overflow)]` is on by default. It only reaches that verdict
when both operands are known at compile time.

Give it a value it cannot predict and the check moves to run time:

```rust main.rs
fn main() {
    // From a Vec, so the compiler cannot fold it away.
    let readings: Vec<u8> = vec![250];
    let small = readings[0];

    println!("about to add");

    let bigger = small + 10;

    println!("{bigger}");
}
```

```output
about to add

thread 'main' (<tid>) panicked at main.rs:8:18:
attempt to add with overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

:::warning
A **debug** build panics, as above. A **release** build wraps around to 4
instead. Neither is undefined behaviour — but they are different answers, so
relying on either by accident is a bug.
:::

When you have an opinion, say which one:

```rust main.rs
fn main() {
    let small: u8 = 250;

    // Each of these names its behaviour, in both build profiles.
    println!("{:?}", small.checked_add(10));   // None on overflow
    println!("{}", small.wrapping_add(10));    // wraps, deliberately
    println!("{}", small.saturating_add(10));  // clamps to the maximum
    println!("{:?}", small.overflowing_add(10)); // value plus a flag

    println!("{:?}", small.checked_add(5));     // Some, because it fits

    println!("u8 goes up to {}", u8::MAX);
}
```

```output
None
4
255
(4, true)
Some(255)
u8 goes up to 255
```

| Method | On overflow |
| --- | --- |
| `+` | panics in debug, wraps in release |
| `checked_add` | returns `None` |
| `wrapping_add` | wraps, in every build |
| `saturating_add` | stops at the maximum |
| `overflowing_add` | the wrapped value and a `bool` |

:::tip
`saturating_` is usually what a human means by "add, and do not go mad".
`checked_` is what you want when overflow is a real error worth reporting.
:::

## char is not a byte

```rust main.rs
fn main() {
    let letter = 'A';
    let accented = 'é';
    let symbol = '中';

    println!("{} {} {}", letter, accented, symbol);

    // Every char is 4 bytes, whatever it holds.
    println!("a char is {} bytes", size_of::<char>());

    // A String stores UTF-8, so its length is in bytes.
    let text = String::from("Aé中");
    println!("{} bytes, {} chars", text.len(), text.chars().count());
}
```

```output
A é 中
a char is 4 bytes
6 bytes, 3 chars
```

A `char` is a Unicode scalar value, so it is four bytes wide even for `'A'`. A
`String` stores UTF-8, which is compact, so its `len()` is a byte count.

| | Holds | Length of `"Aé中"` |
| --- | --- | --- |
| `char` | one scalar value, 4 bytes | n/a |
| `String` / `&str` | UTF-8 bytes | `len()` is 6 |
| `.chars()` | an iterator of `char` | `.count()` is 3 |

## Tuples and arrays

```rust main.rs
fn main() {
    // A tuple: fixed length, mixed types.
    let pair: (i32, &str) = (200, "OK");
    println!("{} {}", pair.0, pair.1);

    // Destructuring is the usual way to read one.
    let (code, message) = pair;
    println!("{code} {message}");

    // An array: fixed length, ONE type, known at compile time.
    let scores: [i32; 4] = [10, 20, 30, 40];
    println!("{:?}, {} items", scores, scores.len());

    // Repeat syntax.
    let zeros = [0u8; 5];
    println!("{zeros:?}");

    // The unit type: no value at all. What a function returns by default.
    let nothing: () = ();
    println!("{nothing:?}");
}
```

```output
200 OK
200 OK
[10, 20, 30, 40], 4 items
[0, 0, 0, 0, 0]
()
```

An array's length is part of its type, so `[i32; 4]` and `[i32; 5]` are
different types. That is why `Vec<T>` exists for anything that grows.

## Where inference gives up

Three situations, and you will meet all three.

```rust-errors main.rs
fn main() {
    // 1. parse: the target type is the whole question.
    let port = "8080".parse();

    println!("{port:?}");
}
```

```output
error[E0284]: type annotations needed for `Result<_, _>`
 --> main.rs:3:9
  |
3 |     let port = "8080".parse();
  |         ^^^^          ----- type must be known at this point
  |
  = note: cannot satisfy `<_ as FromStr>::Err == _`
  = note: the type must also implement `FromStr`
note: required by a bound in `core::str::<impl str>::parse`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/str/mod.rs:2778:4
help: consider giving `port` an explicit type, where the type for type parameter `F` is specified
  |
3 |     let port: Result<F, _> = "8080".parse();
  |             ++++++++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0284`.
```

```rust main.rs
fn main() {
    // 1. Annotate the binding...
    let port: u16 = "8080".parse().expect("not a number");

    // ...or tell the method directly, with the turbofish.
    let timeout = "30".parse::<u64>().expect("not a number");

    // 2. collect needs to know what to collect INTO.
    let doubled: Vec<i32> = (1..4).map(|n| n * 2).collect();

    // 3. An empty collection has nothing to learn from.
    let mut names: Vec<String> = Vec::new();
    names.push(String::from("api"));

    println!("{port} {timeout} {doubled:?} {names:?}");
}
```

```output
8080 30 [2, 4, 6] ["api"]
```

| Situation | Why inference fails | Fix |
| --- | --- | --- |
| `.parse()` | any `FromStr` type would do | annotate, or `parse::<T>()` |
| `.collect()` | any collection would do | annotate, or `collect::<Vec<_>>()` |
| `Vec::new()` with no pushes nearby | nothing determines the item type | annotate the binding |

:::note
`::<T>` is called the turbofish. It goes on the method when annotating the
binding would be awkward — inside a larger expression, for instance.
:::

## Casting with as

`as` always compiles. That is the problem with it.

```rust main.rs
fn main() {
    let big = 300i32;
    let narrowed = big as u8;          // 300 does not fit in a u8

    let negative = -1i32;
    let unsigned = negative as u32;    // reinterpreted, not clamped

    let precise = 3.99f64;
    let truncated = precise as i32;    // towards zero, not rounded

    println!("{big} as u8 = {narrowed}");
    println!("{negative} as u32 = {unsigned}");
    println!("{precise} as i32 = {truncated}");
}
```

```output
300 as u8 = 44
-1 as u32 = 4294967295
3.99 as i32 = 3
```

Every line there is legal, silent, and probably not what you wanted.

```rust main.rs
use std::convert::TryInto;

fn main() {
    let big = 300i32;

    // Fails instead of lying.
    let narrowed: Result<u8, _> = big.try_into();
    println!("{narrowed:?}");

    let small = 42i32;
    let fits: u8 = small.try_into().expect("does not fit");
    println!("{fits}");

    // Widening is always safe, so From has no failure case.
    let widened: i64 = i64::from(small);
    println!("{widened}");
}
```

```output
Err(TryFromIntError(PosOverflow))
42
42
```

| Conversion | Use |
| --- | --- |
| widening, always safe | `i64::from(x)` or `.into()` |
| narrowing, may fail | `.try_into()` |
| deliberate truncation or reinterpretation | `as` |
| float to integer | `as`, knowing it truncates towards zero |

## Why it works

Rust's inference is **local and complete**. It looks at a whole function body
and solves for every type at once, but it never looks outside that body.

```text
let port: u16 = "8080".parse().expect("..");
                       ▲
        parse returns Result<F, F::Err> for ANY F: FromStr.
        The annotation on `port` flows backwards and picks F = u16.
```

That is why annotating the *binding* fixes a `parse` on the line above it. The
information flows through the expression, not just left to right.

Two consequences worth knowing:

**Function signatures are never inferred.** Every parameter and return type is
written out, always. That is what keeps inference local — a function body can
change freely without altering what callers see.

**Inference never crosses a function boundary.** The same decision that makes
lifetimes explicit makes types explicit at the edges.

:::note
This is the opposite trade from a dynamic language and from Haskell-style
global inference. The cost is a few annotations at boundaries; the benefit is
that a signature tells you everything, and compiling is parallelisable.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `+` to wrap in a debug build | it panics instead | use `wrapping_add` when you mean wrapping |
| Relying on overflow panicking in release | release wraps silently | use `checked_` or `saturating_` |
| Using `as` for narrowing | silent truncation or sign change | `.try_into()` |
| Expecting `3.99 as i32` to round | it truncates to 3 | `.round() as i32` |
| Reading `String::len()` as a character count | it is bytes | `.chars().count()` |
| Indexing with an `i32` | indexes are `usize` | cast, or use `usize` throughout |
| Omitting the type on `Vec::new()` | type annotations needed | annotate, or push before the compiler needs to know |
| Mixing integer types in arithmetic | there is no implicit widening | convert explicitly with `from` or `try_into` |

## Practice

<details><summary>Parse configuration text into the right types, and handle a value that does not fit.</summary>

```rust main.rs
fn main() {
    // Everything arrives as text.
    let raw_port = "8080";
    let raw_retries = "300";
    let raw_ratio = "0.75";

    // Annotated, because parse cannot know what you want.
    let port: u16 = raw_port.parse().expect("port is not a number");
    let ratio: f64 = raw_ratio.parse().expect("ratio is not a number");

    // Retries must fit in a u8, and 300 does not. try_into says so.
    let retries: i32 = raw_retries.parse().expect("retries is not a number");
    match u8::try_from(retries) {
        Ok(value) => println!("retries = {value}"),
        Err(_) => println!("retries {retries} does not fit in a u8, clamping"),
    }

    let clamped = retries.clamp(0, u8::MAX as i32) as u8;

    println!("port = {port}, ratio = {ratio}, retries = {clamped}");
    println!("a char is {} bytes, a usize is {}", size_of::<char>(), size_of::<usize>());
}
```

```output
retries 300 does not fit in a u8, clamping
port = 8080, ratio = 0.75, retries = 255
a char is 4 bytes, a usize is 8
```

Three decisions make this work:

- **Every `parse` is annotated.** The target type is the whole question, so
  there is nothing for inference to use.
- **`try_from` reports the bad value instead of truncating.** `retries as u8`
  would have silently produced 44.
- **`clamp` then `as` is a deliberate narrowing.** The `as` is safe here
  because the value is already known to be in range — which is the only time
  `as` should be reached for.

</details>

:::keypoints
- The defaults are `i32` for whole numbers and `f64` for fractions.
- `usize` is for indexes and lengths, and is what `len()` returns.
- Overflow panics in debug and wraps in release. Name the behaviour you want with `checked_`, `wrapping_` or `saturating_`.
- A `char` is four bytes and holds one Unicode scalar; a `String` stores UTF-8 and `len()` counts bytes.
- Inference gives up on `parse`, `collect`, and empty collections — annotate the binding or use the turbofish.
- `as` always compiles and can truncate or change sign silently. Prefer `from` and `try_into`.
- Function signatures are never inferred, which is what keeps inference local and fast.
:::
