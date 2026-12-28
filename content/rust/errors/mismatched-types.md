---
title: "Rust error: mismatched types (E0308)"
description: The six situations that produce E0308, how to read expected-versus-found the right way round, and why a stray semicolon is the most common cause of all.
kind: error
track: rust
slug: mismatched-types
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A value of one type was supplied where another was required. Read the expected line as what the surrounding code demands and the found line as what you actually wrote. The most common cause is a semicolon on a function's last expression, which turns a value into nothing.
related:
  - borrow-of-moved-value
  - missing-lifetime-specifier
faq:
  - question: Which way round are expected and found?
    answer: Expected is what the context demands — the annotation, the return type, the parameter. Found is what your expression produced. The fix is usually to change the found side.
  - question: Why does my function return the unit type?
    answer: Because its last expression ends with a semicolon, which discards the value. Remove the semicolon and the expression becomes the return value.
  - question: Why will Rust not convert my integer automatically?
    answer: Because silent numeric conversion loses data. A u8 and a u32 are different types, and the conversion has to be written so the truncation or widening is visible.
  - question: What does expected String found &str mean?
    answer: You supplied a borrowed string slice where an owned String was required. Use to_string or String::from, or change the parameter to take &str, which is usually better.
  - question: Why does if without else sometimes cause this?
    answer: Because an if with no else has the unit type when the condition is false. If the if is being used as a value, both branches must exist and must produce the same type.
---

A value of one type was supplied where another was required.

```rust-errors main.rs
fn main() {
    let port: u16 = "8080";

    println!("{port}");
}
```

```output
error[E0308]: mismatched types
 --> main.rs:2:21
  |
2 |     let port: u16 = "8080";
  |               ---   ^^^^^^ expected `u16`, found `&str`
  |               |
  |               expected due to this

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

## Read it the right way round

| Line | Means |
| --- | --- |
| `expected` | what the **surrounding code demands** — the annotation, return type or parameter |
| `found` | what **your expression produced** |

The expected side comes from the context you wrote. Nine times out of ten the
fix belongs on the found side.

## Cause 1 · the stray semicolon

The most common E0308 in Rust, and it has nothing to do with types on the
surface.

```rust-errors main.rs
fn main() {
    println!("{}", double(21));
}

fn double(value: i32) -> i32 {
    value * 2;
}
```

```output
error[E0308]: mismatched types
 --> main.rs:5:26
  |
5 | fn double(value: i32) -> i32 {
  |    ------                ^^^ expected `i32`, found `()`
  |    |
  |    implicitly returns `()` as its body has no tail or `return` expression
6 |     value * 2;
  |              - help: remove this semicolon to return this value

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

`expected i32, found ()`. The semicolon turned the expression into a statement
and discarded its value.

```rust main.rs
fn main() {
    println!("{}", double(21));
}

fn double(value: i32) -> i32 {
    value * 2
}
```

```output
42
```

:::tip
Read the compiler's help first: *"remove this semicolon to return this value"*,
with a caret on the exact character. When an E0308 mentions `()`, look for a
semicolon before you look at anything else.
:::

## Cause 2 · String and &str

```rust-errors main.rs
fn main() {
    let name: String = "api";

    greet(name);
}

fn greet(who: String) {
    println!("hello {who}");
}
```

```output
error[E0308]: mismatched types
 --> main.rs:2:24
  |
2 |     let name: String = "api";
  |               ------   ^^^^^ expected `String`, found `&str`
  |               |
  |               expected due to this
  |
help: try using a conversion method
  |
2 |     let name: String = "api".to_string();
  |                             ++++++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

Three fixes, in order of preference:

```rust main.rs
fn main() {
    // Best: the function only reads, so take &str and nothing converts.
    greet("api");

    let owned = String::from("web");
    greet(&owned);

    // When you genuinely need an owned String:
    let made: String = "worker".to_string();
    keep(made);
}

fn greet(who: &str) {
    println!("hello {who}");
}

fn keep(who: String) {
    println!("keeping {who}");
}
```

```output
hello api
hello web
keeping worker
```

| You have | You need | Conversion |
| --- | --- | --- |
| `&str` | `String` | `.to_string()` or `String::from(..)` |
| `String` | `&str` | `&value` or `.as_str()` |
| `&String` | `&str` | automatic, by deref coercion |
| either | a parameter | **take `&str` and skip the problem** |

## Cause 3 · integers do not convert themselves

```rust-errors main.rs
fn main() {
    let small: u8 = 200;

    // No implicit widening, even though every u8 fits in a u32.
    let widened: u32 = small;

    println!("{widened}");
}
```

```output
error[E0308]: mismatched types
 --> main.rs:5:24
  |
5 |     let widened: u32 = small;
  |                  ---   ^^^^^ expected `u32`, found `u8`
  |                  |
  |                  expected due to this
  |
help: you can convert a `u8` to a `u32`
  |
5 |     let widened: u32 = small.into();
  |                             +++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

Rust has no implicit numeric conversion, in either direction. Say which you
want:

```rust main.rs
fn main() {
    let small: u8 = 200;
    let large: u32 = 70000;

    // Widening is always safe, so From has no failure case.
    let total = u32::from(small) + large;
    println!("{total}");

    // Narrowing can fail, so it returns a Result.
    let narrowed: Result<u8, _> = u8::try_from(large);
    println!("{narrowed:?}");

    // `as` always compiles and silently truncates. Deliberate use only.
    println!("{}", large as u8);
}
```

```output
70200
Err(TryFromIntError(PosOverflow))
112
```

:::warning
`as` is the one that will not complain and will not be right. `70000 as u8` is
112, with no warning. Reach for `from` and `try_from` first.
:::

## Cause 4 · an if with no else

```rust-errors main.rs
fn main() {
    let count = 3;

    let label = if count > 5 {
        "many"
    };

    println!("{label}");
}
```

```output
error[E0317]: `if` may be missing an `else` clause
 --> main.rs:4:17
  |
4 |       let label = if count > 5 {
  |  _________________^
5 | |         "many"
  | |         ------ found here
6 | |     };
  | |_____^ expected `&str`, found `()`
  |
  = note: `if` expressions without `else` evaluate to `()`
  = help: consider adding an `else` block that evaluates to the expected type

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0317`.
```

An `if` used as a value must have an `else`, because the false path has to
produce something too.

```rust main.rs
fn main() {
    let count = 3;

    let label = if count > 5 { "many" } else { "few" };

    println!("{label}");
}
```

```output
few
```

The same rule bites when the branches disagree:

```rust-errors main.rs
fn main() {
    let count = 3;

    let label = if count > 5 { "many" } else { 0 };

    println!("{label}");
}
```

```output
error[E0308]: `if` and `else` have incompatible types
 --> main.rs:4:48
  |
4 |     let label = if count > 5 { "many" } else { 0 };
  |                                ------          ^ expected `&str`, found integer
  |                                |
  |                                expected because of this

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

## Cause 5 · a reference where a value belongs

```rust-errors main.rs
fn main() {
    let numbers = vec![1, 2, 3];

    let total: i32 = numbers.iter().sum::<i32>();
    let doubled: Vec<i32> = numbers.iter().map(|n| n * 2).collect();

    println!("{}", add(total, &doubled[0]));
}

fn add(a: i32, b: i32) -> i32 {
    a + b
}
```

```output
error[E0308]: mismatched types
  --> main.rs:7:31
   |
 7 |     println!("{}", add(total, &doubled[0]));
   |                    ---        ^^^^^^^^^^^ expected `i32`, found `&i32`
   |                    |
   |                    arguments to this function are incorrect
   |
note: function defined here
  --> main.rs:10:4
   |
10 | fn add(a: i32, b: i32) -> i32 {
   |    ^^^         ------
help: consider removing the borrow
   |
 7 -     println!("{}", add(total, &doubled[0]));
 7 +     println!("{}", add(total, doubled[0]));
   |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

`&i32` is not `i32`. Dereference it, or do not take the reference:

```rust main.rs
fn main() {
    let numbers = vec![1, 2, 3];

    let total: i32 = numbers.iter().sum::<i32>();
    let doubled: Vec<i32> = numbers.iter().map(|n| n * 2).collect();

    // Either dereference...
    println!("{}", add(total, *&doubled[0]));

    // ...or just index, which already gives a value for a Copy type.
    println!("{}", add(total, doubled[0]));
}

fn add(a: i32, b: i32) -> i32 {
    a + b
}
```

```output
8
8
```

:::note
This one appears constantly with iterators. `iter()` yields references, so
closures receive `&T` and comparisons against a plain value need a `*`.
`into_iter()` yields values instead, at the cost of consuming the collection.
:::

## Cause 6 · a missing Ok or Some wrapper

```rust-errors main.rs
fn main() {
    println!("{:?}", parse("8080"));
}

fn parse(raw: &str) -> Result<u16, String> {
    let value: u16 = raw.parse().map_err(|_| String::from("bad"))?;
    value
}
```

```output
error[E0308]: mismatched types
 --> main.rs:7:5
  |
5 | fn parse(raw: &str) -> Result<u16, String> {
  |                        ------------------- expected `Result<u16, String>` because of return type
6 |     let value: u16 = raw.parse().map_err(|_| String::from("bad"))?;
7 |     value
  |     ^^^^^ expected `Result<u16, String>`, found `u16`
  |
  = note: expected enum `Result<u16, String>`
             found type `u16`
help: try wrapping the expression in `Ok`
  |
7 |     Ok(value)
  |     +++     +

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

The function returns `Result<u16, String>`, so the final expression must be a
`Result`, not a bare `u16`.

```rust main.rs
fn main() {
    println!("{:?}", parse("8080"));
    println!("{:?}", parse("nope"));
}

fn parse(raw: &str) -> Result<u16, String> {
    let value: u16 = raw.parse().map_err(|_| String::from("bad"))?;
    Ok(value)
}
```

```output
Ok(8080)
Err("bad")
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A semicolon on the last expression | `expected T, found ()` | remove it |
| Reading `expected`/`found` backwards | you change the wrong side | expected is the context, found is your expression |
| Assigning `"text"` to a `String` | `expected String, found &str` | `.to_string()`, or take `&str` |
| Mixing integer widths | no implicit conversion exists | `u32::from(..)` or `try_from` |
| Using `as` to make it compile | it truncates silently | `from` for widening, `try_from` for narrowing |
| An `if` used as a value with no `else` | the false branch has type `()` | add the `else` |
| Passing `&x` where `x` is wanted | `&i32` is not `i32` | dereference, or stop borrowing |
| Forgetting `Ok(..)` at the end of a `Result` function | the bare value is the wrong type | wrap it |

## The compiler's own explanation

```rust-explain
rustc --explain E0308
```

```output
Expected type did not match the received type.

Erroneous code examples:

    fn plus_one(x: i32) -> i32 {
        x + 1
    }

    plus_one("Not a number");
    //       ^^^^^^^^^^^^^^ expected `i32`, found `&str`

    if "Not a bool" {
    // ^^^^^^^^^^^^ expected `bool`, found `&str`
    }

    let x: f32 = "Not a float";
    //     ---   ^^^^^^^^^^^^^ expected `f32`, found `&str`
    //     |
    //     expected due to this

This error occurs when an expression was used in a place where the compiler
expected an expression of a different type. It can occur in several cases, the
most common being when calling a function and passing an argument which has a
different type than the matching type in the function declaration.
```
