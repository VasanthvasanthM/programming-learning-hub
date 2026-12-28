---
title: The ? operator
description: What ? expands into, why it converts error types for you, and the two rules that decide whether you can use it in a given function.
kind: lesson
track: rust
block: C · Structure
order: 13
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: The question mark unwraps an Ok or Some and returns early on an Err or None. It only works in a function that itself returns a compatible type, and on the error path it converts through the From trait, which is how one function can propagate several error types.
faq:
  - question: What does the question mark actually expand into?
    answer: A match. The Ok arm evaluates to the inner value and the Err arm returns early, passing the error through From first. There is no hidden control flow beyond that return.
  - question: Why does it not compile in main?
    answer: Because main returns the unit type by default and there is nothing to return the error into. Change the signature to return a Result and it works.
  - question: Can I use it on an Option?
    answer: Yes, in a function returning Option. You cannot mix the two in one function, because the early return has to match the function's own return type.
  - question: How does one function propagate several error types?
    answer: Through From. Each question mark converts the error into the function's error type, so a single Box dyn Error or a custom enum can absorb parse errors, I/O errors and others.
  - question: Is it the same as an exception?
    answer: No. The return is an ordinary one, visible in the signature, and only happens where a question mark is written. Nothing unwinds and nothing is thrown past a caller that did not ask.
---

`?` unwraps an `Ok` and **returns early** on an `Err`.

```rust main.rs
fn main() {
    println!("{:?}", total("10", "32"));
    println!("{:?}", total("10", "nope"));
}

fn total(left: &str, right: &str) -> Result<i32, std::num::ParseIntError> {
    let a: i32 = left.parse()?;   // on Err, this function returns that Err
    let b: i32 = right.parse()?;

    Ok(a + b)
}
```

```output
Ok(42)
Err(ParseIntError { kind: InvalidDigit })
```

Two lines of error handling for two fallible calls, and the failure path is
still explicit in the signature.

On this page you will learn:

- exactly what `?` expands into
- the two rules for where it may be used
- how it converts error types for you
- how to use it in `main`

## What it expands into

:::syntax
```rust
let a = left.parse()?;

// is exactly:

let a = match left.parse() {
    Ok(value) => value,
    Err(error) => return Err(From::from(error)),
};
```
:::

There is no hidden mechanism. It is a `match` and an ordinary `return`.

Here is the same function written out, to prove the point:

```rust main.rs
fn main() {
    println!("{:?} {:?}", with_question("10", "32"), with_match("10", "32"));
    println!("{:?} {:?}", with_question("10", "x"), with_match("10", "x"));
}

fn with_question(left: &str, right: &str) -> Result<i32, std::num::ParseIntError> {
    let a: i32 = left.parse()?;
    let b: i32 = right.parse()?;
    Ok(a + b)
}

fn with_match(left: &str, right: &str) -> Result<i32, std::num::ParseIntError> {
    let a: i32 = match left.parse() {
        Ok(value) => value,
        Err(error) => return Err(From::from(error)),
    };
    let b: i32 = match right.parse() {
        Ok(value) => value,
        Err(error) => return Err(From::from(error)),
    };
    Ok(a + b)
}
```

```output
Ok(42) Ok(42)
Err(ParseIntError { kind: InvalidDigit }) Err(ParseIntError { kind: InvalidDigit })
```

Identical results. The operator is shorthand, not magic.

## Rule 1 · the function must return a compatible type

```rust-errors main.rs
fn main() {
    let port: u16 = "8080".parse()?;
    println!("{port}");
}
```

```output
error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
 --> main.rs:2:35
  |
1 | fn main() {
  | --------- this function should return `Result` or `Option` to accept `?`
2 |     let port: u16 = "8080".parse()?;
  |                                   ^ cannot use the `?` operator in a function that returns `()`
  |
help: consider adding return type
  |
1 ~ fn main() -> Result<(), Box<dyn std::error::Error>> {
2 |     let port: u16 = "8080".parse()?;
3 |     println!("{port}");
4 +     Ok(())
  |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

`main` returns `()` by default, so there is nowhere for the error to go.

```rust main.rs
fn main() -> Result<(), std::num::ParseIntError> {
    let port: u16 = "8080".parse()?;
    println!("{port}");

    // The success value of main is the unit type.
    Ok(())
}
```

```output
8080
```

:::note
When `main` returns an `Err`, Rust prints it with `Debug` and exits with a
failure status. That is why a `main` returning `Result` is a perfectly good
top level for a small program.
:::

## Rule 2 · Option and Result do not mix

`?` works on `Option` too, in a function that returns one.

```rust main.rs
fn main() {
    println!("{:?}", first_word_initial("deploy finished"));
    println!("{:?}", first_word_initial(""));
}

fn first_word_initial(text: &str) -> Option<char> {
    let first = text.split_whitespace().next()?;   // None -> return None
    let initial = first.chars().next()?;

    Some(initial.to_ascii_uppercase())
}
```

```output
Some('D')
None
```

But you cannot use an `Option`'s `?` in a `Result` function:

```rust-errors main.rs
fn main() {
    println!("{:?}", initial("deploy"));
}

fn initial(text: &str) -> Result<char, String> {
    let first = text.chars().next()?;   // this is an Option
    Ok(first)
}
```

```output
error[E0277]: the `?` operator can only be used on `Result`s, not `Option`s, in a function that returns `Result`
 --> main.rs:6:36
  |
5 | fn initial(text: &str) -> Result<char, String> {
  | ---------------------------------------------- this function returns a `Result`
6 |     let first = text.chars().next()?;   // this is an Option
  |                                    ^ use `.ok_or(...)?` to provide an error compatible with `Result<char, String>`

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

Convert at the boundary instead:

```rust main.rs
fn main() {
    println!("{:?}", initial("deploy"));
    println!("{:?}", initial(""));
}

fn initial(text: &str) -> Result<char, String> {
    // ok_or turns the Option into a Result, and then ? applies.
    let first = text.chars().next().ok_or("empty input")?;
    Ok(first)
}
```

```output
Ok('d')
Err("empty input")
```

| You have | Function returns | Works |
| --- | --- | --- |
| `Result` | `Result` | yes |
| `Option` | `Option` | yes |
| `Option` | `Result` | no — use `.ok_or(..)?` |
| `Result` | `Option` | no — use `.ok()?` |

## The conversion is the useful part

`From::from` in the expansion is what lets one function absorb several error
types.

```rust main.rs
use std::num::ParseIntError;

#[derive(Debug)]
enum ConfigError {
    NotANumber(ParseIntError),
    OutOfRange(u32),
    Missing(String),
}

// This impl is what makes `?` work on a ParseIntError inside a function
// that returns ConfigError.
impl From<ParseIntError> for ConfigError {
    fn from(error: ParseIntError) -> ConfigError {
        ConfigError::NotANumber(error)
    }
}

fn main() {
    println!("{:?}", load("8080"));
    println!("{:?}", load("eighty"));
    println!("{:?}", load("70000"));
    println!("{:?}", load(""));
}

fn load(raw: &str) -> Result<u16, ConfigError> {
    if raw.is_empty() {
        return Err(ConfigError::Missing(String::from("port")));
    }

    // parse() gives ParseIntError; ? converts it to ConfigError via From.
    let value: u32 = raw.parse()?;

    if value > 65535 {
        return Err(ConfigError::OutOfRange(value));
    }

    Ok(value as u16)
}
```

```output
warning: field `0` is never read
 --> main.rs:5:16
  |
5 |     NotANumber(ParseIntError),
  |     ---------- ^^^^^^^^^^^^^
  |     |
  |     field in this variant
  |
  = note: `ConfigError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
  = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default
help: consider changing the field to be of unit type to suppress this warning while preserving the field numbering, or remove the field
  |
5 -     NotANumber(ParseIntError),
5 +     NotANumber(()),
  |

warning: field `0` is never read
 --> main.rs:6:16
  |
6 |     OutOfRange(u32),
  |     ---------- ^^^
  |     |
  |     field in this variant
  |
  = note: `ConfigError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
help: consider changing the field to be of unit type to suppress this warning while preserving the field numbering, or remove the field
  |
6 -     OutOfRange(u32),
6 +     OutOfRange(()),
  |

warning: field `0` is never read
 --> main.rs:7:13
  |
7 |     Missing(String),
  |     ------- ^^^^^^
  |     |
  |     field in this variant
  |
  = note: `ConfigError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
help: consider changing the field to be of unit type to suppress this warning while preserving the field numbering, or remove the field
  |
7 -     Missing(String),
7 +     Missing(()),
  |

warning: 3 warnings emitted

Ok(8080)
Err(NotANumber(ParseIntError { kind: InvalidDigit }))
Err(OutOfRange(70000))
Err(Missing("port"))
```

Write the `From` impl once and every `?` in every function returning
`ConfigError` can accept a `ParseIntError`.

## Box dyn Error, for when you do not want an enum

```rust main.rs
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    // Three different error types, one return type.
    let port: u16 = "8080".parse()?;
    let ratio: f64 = "0.5".parse()?;

    println!("{port} {ratio}");

    let failed = run("nope");
    println!("{failed:?}");

    Ok(())
}

fn run(raw: &str) -> Result<u16, Box<dyn Error>> {
    let value: u16 = raw.parse()?;
    Ok(value)
}
```

```output
8080 0.5
Err(ParseIntError { kind: InvalidDigit })
```

`Box<dyn Error>` accepts any error type, because the standard library provides
the `From` impl. It is the right choice for applications and the wrong one for
libraries.

| Error type | Use in | Why |
| --- | --- | --- |
| a concrete type like `ParseIntError` | one narrow function | callers see exactly what can fail |
| **your own enum** | libraries | callers can match on the cases |
| `Box<dyn Error>` | applications and `main` | no enum to maintain; callers only report |

:::warning
`Box<dyn Error>` erases the type, so a caller cannot match on what went wrong
without downcasting. That is acceptable when the only thing anyone will do is
print it, and unacceptable in a library.
:::

## Why it works

The decisive property is that `?` is **visible and local**.

```text
exceptions   any call MIGHT jump to a handler somewhere up the stack.
             Nothing at the call site tells you which.

?            the call site has a ? on it, and the signature says Result.
             The early return goes to the immediate caller, and nowhere else.
```

Three things follow:

| | |
| --- | --- |
| no stack unwinding | the error path is a `return`, as cheap as any other |
| no invisible control flow | a function with no `?` and no `return` runs to the end |
| the signature is the contract | you can see what can fail without reading bodies |

And the `From` conversion is what keeps that honest without being tedious. There are only two
alternatives, and both are worse. One error type for everything loses
information. A `map_err` on every line buries the logic.

:::note
`?` is sometimes described as "exceptions with better syntax". It is nearly the opposite. The jump is a plain
return, written at the place it happens. Its destination is the immediate
caller, which the signature already named.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `?` in a `main` returning `()` | E0277, the `?` cannot be used | `fn main() -> Result<(), Box<dyn Error>>` |
| `?` on an `Option` in a `Result` function | the types do not line up | `.ok_or(..)?` |
| `?` on a `Result` in an `Option` function | same, the other way | `.ok()?` |
| Expecting `?` to convert any error | it needs a `From` impl | write one, or use `Box<dyn Error>` |
| `Box<dyn Error>` in a library | callers cannot match on failures | define an enum |
| Forgetting `Ok(())` at the end | the function returns nothing | the success value is still required |
| `?` inside a closure expecting the outer function to return | it returns from the **closure** | handle it there, or use a `for` loop |
| Reading `?` as an exception | you look for a handler | it returns to the immediate caller only |

## Practice

<details><summary>Propagate three different failures through one function with a single error type.</summary>

```rust main.rs
use std::num::ParseIntError;

#[derive(Debug)]
enum LoadError {
    Missing(&'static str),
    BadNumber(ParseIntError),
    OutOfRange { field: &'static str, value: u32 },
}

impl From<ParseIntError> for LoadError {
    fn from(error: ParseIntError) -> LoadError {
        LoadError::BadNumber(error)
    }
}

#[derive(Debug)]
struct Settings {
    port: u16,
    retries: u8,
}

fn main() {
    let cases = [
        vec![("port", "8080"), ("retries", "3")],
        vec![("port", "8080")],
        vec![("port", "eighty"), ("retries", "3")],
        vec![("port", "70000"), ("retries", "3")],
    ];

    for case in &cases {
        match load(case) {
            Ok(settings) => println!("ok: {settings:?}"),
            Err(error) => println!("err: {error:?}"),
        }
    }
}

fn load(raw: &[(&str, &str)]) -> Result<Settings, LoadError> {
    // ok_or turns a missing key into our own error, then ? propagates it.
    let port_text = find(raw, "port").ok_or(LoadError::Missing("port"))?;
    let retries_text = find(raw, "retries").ok_or(LoadError::Missing("retries"))?;

    // These are ParseIntErrors, converted by the From impl above.
    let port: u32 = port_text.parse()?;
    let retries: u32 = retries_text.parse()?;

    if port > 65535 {
        return Err(LoadError::OutOfRange { field: "port", value: port });
    }
    if retries > 255 {
        return Err(LoadError::OutOfRange { field: "retries", value: retries });
    }

    Ok(Settings { port: port as u16, retries: retries as u8 })
}

fn find<'a>(raw: &'a [(&str, &str)], key: &str) -> Option<&'a str> {
    raw.iter().find(|(name, _)| *name == key).map(|(_, value)| *value)
}
```

```output
warning: field `0` is never read
 --> main.rs:5:13
  |
5 |     Missing(&'static str),
  |     ------- ^^^^^^^^^^^^
  |     |
  |     field in this variant
  |
  = note: `LoadError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
  = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default
help: consider changing the field to be of unit type to suppress this warning while preserving the field numbering, or remove the field
  |
5 -     Missing(&'static str),
5 +     Missing(()),
  |

warning: field `0` is never read
 --> main.rs:6:15
  |
6 |     BadNumber(ParseIntError),
  |     --------- ^^^^^^^^^^^^^
  |     |
  |     field in this variant
  |
  = note: `LoadError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
help: consider changing the field to be of unit type to suppress this warning while preserving the field numbering, or remove the field
  |
6 -     BadNumber(ParseIntError),
6 +     BadNumber(()),
  |

warning: fields `field` and `value` are never read
 --> main.rs:7:18
  |
7 |     OutOfRange { field: &'static str, value: u32 },
  |     ----------   ^^^^^                ^^^^^
  |     |
  |     fields in this variant
  |
  = note: `LoadError` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis

warning: fields `port` and `retries` are never read
  --> main.rs:18:5
   |
17 | struct Settings {
   |        -------- fields in this struct
18 |     port: u16,
   |     ^^^^
19 |     retries: u8,
   |     ^^^^^^^
   |
   = note: `Settings` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis

warning: 4 warnings emitted

ok: Settings { port: 8080, retries: 3 }
err: Missing("retries")
err: BadNumber(ParseIntError { kind: InvalidDigit })
err: OutOfRange { field: "port", value: 70000 }
```

Three decisions make this work:

- **One `From` impl carries every parse failure.** Both `parse()?` calls
  convert automatically, so neither line mentions `LoadError`.
- **`ok_or` handles the cases `From` cannot.** A missing key is not an error
  type to convert, it is an absence, so the error value is supplied there.
- **Range checks use an explicit `return Err`.** They are not propagating
  someone else's failure, they are originating one, and writing it out says so.

</details>

:::keypoints
- `?` unwraps `Ok`/`Some` and returns early on `Err`/`None`, via a plain `return`.
- It expands to a `match` that calls `From::from` on the error — no hidden mechanism.
- It only works where the function's own return type can carry the early return.
- `Option` and `Result` do not mix: bridge with `.ok_or(..)?` or `.ok()?`.
- One `From` impl lets every `?` in your crate absorb that error type.
- `Box<dyn Error>` is right for applications and `main`, wrong for libraries.
- Unlike an exception, the jump is visible at the call site and goes only to the immediate caller.
:::
