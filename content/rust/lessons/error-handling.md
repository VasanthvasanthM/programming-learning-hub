---
title: Error handling in practice
description: How to define one error type for a whole program, what main really prints when it returns an Err, and where the line between a Result and a panic falls.
kind: lesson
track: rust
block: G · Practical
order: 25
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Define one error enum for your program, implement Display and the Error trait on it, and add a From impl for each foreign error so the question mark operator converts into it. Return a Result from the work, and let main turn that error into words and an exit status.
related:
  - traits
  - structs
  - move-semantics
faq:
  - question: Why does my error message look wrong when main returns an Err?
    answer: Because that path prints the Debug representation, not Display. The carefully worded Display message is skipped entirely. Print the error yourself in main if the wording matters to a user.
  - question: Should I use one error enum or Box dyn Error?
    answer: A library should use an enum, so callers can match on the cases. An application can use the boxed form, because nothing downstream has to tell the cases apart. Many programs start boxed and grow an enum later.
  - question: What does implementing the Error trait actually give me?
    answer: A source method for the underlying cause, and the right to be converted into Box dyn Error. The trait itself requires Debug and Display, which is where the real information lives.
  - question: When is a panic the right answer?
    answer: When the failure is a bug rather than a condition. A missing file is a condition and returns a Result. An index past the end of a slice you just built is a bug, and panicking stops it early.
  - question: Is unwrap always wrong?
    answer: No, but expect is almost always better. The same panic costs nothing extra and carries a sentence saying what you expected, which is the only thing the reader of the crash has to work with.
---

One error type for the program. `Display` for the wording, `Error` for the
cause, and a `From` impl per foreign error.

```rust main.rs
use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

// One enum for everything this program can fail at.
#[derive(Debug)]
enum ConfigError {
    Missing(String),
    BadNumber(ParseIntError),
}

// What a USER reads.
impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ConfigError::Missing(key) => write!(f, "setting `{key}` is missing"),
            ConfigError::BadNumber(_) => write!(f, "that setting is not a number"),
        }
    }
}

// What makes it a real error: Debug + Display + source().
impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ConfigError::Missing(_) => None,
            ConfigError::BadNumber(inner) => Some(inner),
        }
    }
}

// This is the line that makes `?` work on a ParseIntError.
impl From<ParseIntError> for ConfigError {
    fn from(inner: ParseIntError) -> Self {
        ConfigError::BadNumber(inner)
    }
}

fn replicas(raw: Option<&str>) -> Result<u32, ConfigError> {
    // Our own variant, constructed by hand.
    let text = raw.ok_or_else(|| ConfigError::Missing(String::from("replicas")))?;

    // Someone else's error, converted by the From impl above.
    let count: u32 = text.parse()?;

    Ok(count)
}

fn main() {
    for input in [Some("3"), None, Some("three")] {
        match replicas(input) {
            Ok(count) => println!("ok: {count}"),
            Err(error) => {
                println!("error: {error}");
                if let Some(cause) = error.source() {
                    println!("  caused by: {cause}");
                }
            }
        }
    }
}
```

```output
ok: 3
error: setting `replicas` is missing
error: that setting is not a number
  caused by: invalid digit found in string
```

Three inputs, three outcomes, one error type. The third line also shows the
cause underneath, which the parse error supplied.

This page assumes you already know `Result` and the `?` operator from block C.
It is about the type you put in the `Err` slot.

On this page you will learn:

- the three implementations an error type needs, and what each is for
- what `main` prints when it returns an `Err`, which surprises everyone once
- how to report an error properly instead
- where the line between returning a `Result` and panicking actually falls

## The three pieces

:::syntax
```rust
#[derive(Debug)]            // 1. required by the Error trait. Derive it.
enum ConfigError { /* ... */ }

impl fmt::Display for ConfigError { /* ... */ }   // 2. the human wording

impl Error for ConfigError { /* source() */ }     // 3. the cause chain
```

`Debug` is derived, `Display` is written, `Error` is mostly empty.
:::

| Piece | Audience | Written how |
| --- | --- | --- |
| `Debug` | you, in a log or a crash | `#[derive(Debug)]`, always |
| `Display` | the person running the program | by hand, one `match` arm per variant |
| `Error` | other code, and error reporters | `impl Error for T {}`, plus `source()` if there is a cause |
| `From<Other>` | the `?` operator | one per foreign error type you propagate |

:::note
`impl Error for ConfigError {}` with an empty body is legal and common. Every
method has a default. Writing `source()` is what adds the second line to a
report, and it is worth the four lines.
:::

## main can return a Result

It is a real signature, and `?` works directly in `main` because of it.

```rust main.rs
use std::error::Error;
use std::fmt;

#[derive(Debug)]
struct Refused {
    service: String,
}

impl fmt::Display for Refused {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} refused the deploy", self.service)
    }
}

impl Error for Refused {}

fn deploy() -> Result<(), Refused> {
    Err(Refused { service: String::from("api") })
}

// main may return a Result. An Err ends the process.
fn main() -> Result<(), Box<dyn Error>> {
    println!("starting");

    deploy()?;

    println!("this line is never reached");
    Ok(())
}
```

```output
starting
Error: Refused { service: "api" }
[exit status 1]
```

Look closely at that error line. The `Display` impl above says
`api refused the deploy`. What was printed is
`Refused { service: "api" }`.

**That is the `Debug` representation.** The `Display` message never ran.

| | What `main` returning `Err` does |
| --- | --- |
| Prints | `Error: ` followed by the `Debug` form, on stderr |
| Ignores | your `Display` impl, entirely |
| Ignores | the `source()` chain, entirely |
| Exit status | 1 |

:::warning
This is the single most common surprise in Rust error handling. A program with
careful error wording ships, fails in front of a user, and prints a struct
literal. Returning `Result` from `main` is for small tools and examples — not
for anything whose output a person reads.
:::

## So report it yourself

The fix is four lines. Keep the work in a `run` function and give `main` one
job.

```rust main.rs
use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

#[derive(Debug)]
enum ConfigError {
    Missing(String),
    BadNumber(ParseIntError),
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ConfigError::Missing(key) => write!(f, "setting `{key}` is missing"),
            ConfigError::BadNumber(_) => write!(f, "that setting is not a number"),
        }
    }
}

impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ConfigError::Missing(_) => None,
            ConfigError::BadNumber(inner) => Some(inner),
        }
    }
}

impl From<ParseIntError> for ConfigError {
    fn from(inner: ParseIntError) -> Self {
        ConfigError::BadNumber(inner)
    }
}

// All the work, and all the `?`, live here.
fn run() -> Result<(), ConfigError> {
    let raw: Option<&str> = Some("three");

    let text = raw.ok_or_else(|| ConfigError::Missing(String::from("replicas")))?;
    let count: u32 = text.parse()?;

    println!("replicas: {count}");
    Ok(())
}

// main does one job: turn an error into words and an exit status.
fn main() {
    if let Err(error) = run() {
        eprintln!("error: {error}");

        let mut cause = error.source();
        while let Some(inner) = cause {
            eprintln!("  caused by: {inner}");
            cause = inner.source();
        }

        std::process::exit(1);
    }
}
```

```output
error: that setting is not a number
  caused by: invalid digit found in string
[exit status 1]
```

Two readable lines and the same exit status. The `while` loop walks the whole
chain, however deep it goes, because every link is just another `Error` with
its own `source()`.

:::tip
`fn run() -> Result<...>` plus a thin `main` is the standard shape for a Rust
binary. It keeps `?` available everywhere that matters and puts every decision
about wording and exit codes in one place.
:::

## Result, or panic

A `Result` is for a **condition**. A panic is for a **bug**.

```rust main.rs
fn replicas(raw: &str) -> Result<u32, std::num::ParseIntError> {
    raw.parse()
}

fn main() {
    // A good expect message says what was expected, not what happened.
    let good = replicas("3").expect("replicas must be a number");
    println!("replicas: {good}");

    // This one fails, and the message is what the reader sees.
    let bad = replicas("three").expect("replicas must be a number");
    println!("never printed: {bad}");
}
```

```output
replicas: 3

thread 'main' (<tid>) panicked at main.rs:11:33:
replicas must be a number: ParseIntError { kind: InvalidDigit }
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

The panic line carries three things: your sentence, a colon, and the `Debug`
form of the error. That is the whole argument for `expect` over `unwrap` —
`unwrap` prints only the second half.

| Situation | Reach for |
| --- | --- |
| A file that might not exist | `Result` |
| Input from a user or a network | `Result` |
| A number that might not parse | `Result` |
| An index past the end of a slice you just built | panic — it is a bug |
| A lock poisoned by another thread's panic | usually panic |
| An invariant your own code just established | `expect`, with the invariant as the message |
| A prototype, or the fifth line of `main` | `expect`, and revisit it |

:::note
The `(<tid>)` in that panic header is a mask this site applies. The real output
carries the operating system thread id, which differs on every run and on every
machine, so it cannot be an asserted claim. Everything else is verbatim.
:::

## One enum, or a box

The two shapes, and the rule for choosing.

```text
enum ConfigError { Missing(String), BadNumber(ParseIntError) }
    callers can match on the case and react differently

Box<dyn Error>
    callers can print it and give up
```

| | Your own enum | `Box<dyn Error>` |
| --- | --- | --- |
| Caller can match the case | yes | no |
| Lines of code | one impl block per trait | none |
| New error source | add a variant and a `From` | works immediately |
| Right for | a library | an application |
| Size of the `Err` value | as big as the largest variant | one pointer |

:::tip
If you are writing a binary, start with `Box<dyn Error>` and add an enum the
first time a caller needs to tell two failures apart. If you are writing a
library, start with the enum — removing it later is a breaking change for
everyone who matched on it.
:::

## Why it works

The `Error` trait is smaller than it looks:

```text
pub trait Error: Debug + Display {
    fn source(&self) -> Option<&(dyn Error + 'static)> { None }
}
```

Two supertraits and one method with a default. That is the entire interface,
and it explains three things on this page.

**Why `Debug` is mandatory.** It is a supertrait, so no type is an `Error`
without it. That is also why `#[derive(Debug)]` sits above every error type in
this lesson.

**Why `?` converts for you.** The expansion calls `From::from` on the error
path, so any error with a `From` impl into yours propagates with no visible
conversion. One `From` impl per foreign error is the price of that.

**Why `Box<dyn Error>` accepts almost anything.** A blanket impl in the
standard library converts any `E: Error` into the box, so `?` works against a
boxed return type without you writing anything at all.

Now the part that catches everyone. `main` does not special-case `Result`. It
returns a value implementing the `Termination` trait, and that trait's impl for
`Result<T, E>` is written against `E: Debug` — **not** `E: Display`:

```text
impl<T, E: Debug> Termination for Result<T, E>
                     ^^^^^
                     the bound that decides what gets printed
```

So the runtime has only `Debug` available to it, and `Debug` is what it prints.
Nothing is broken; the signature simply never promised to use your wording.

| Path out of a program | Prints | Exit status |
| --- | --- | --- |
| `Ok(())` from `main` | nothing | 0 |
| `Err(e)` from `main` | `Error: ` and the `Debug` form | 1 |
| your own handler plus `process::exit(1)` | whatever you print | 1 |
| `panic!`, `unwrap`, `expect` | the panic header and your message | 101 |

That last row is worth remembering on its own. **101 means panic** — a crash,
not a handled failure. A script checking exit codes can tell the two apart.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning `Result` from `main` in a user-facing tool | the `Debug` form is printed and `Display` is ignored | a thin `main` that prints the error itself |
| `unwrap()` where `expect()` would do | the crash says nothing about what was expected | `expect("what you expected")`, same cost |
| Implementing `Error` but not `source()` | the cause is lost and the report is one line | return the inner error from `source()` |
| A `Display` impl that repeats the inner error's words | "that setting is not a number: invalid digit found in string: invalid digit" | say your part; let `source()` say theirs |
| Writing one error type per function | conversions everywhere and no gain | one enum per program or per module |
| Using `Box<dyn Error>` in a library's public API | callers cannot tell failures apart | an enum, so they can match |
| Adding a `From` impl that loses the original | the cause chain stops there | keep the inner error in the variant |
| Treating every failure as a panic | a missing file kills the process | a condition is a `Result`; a bug is a panic |

## Practice

<details><summary>Build one error type over two foreign errors, report it with its chain, and exit non-zero.</summary>

```rust main.rs
use std::error::Error;
use std::fmt;
use std::num::{ParseFloatError, ParseIntError};

#[derive(Debug)]
enum SettingError {
    // Our own case. No inner error to carry.
    Unknown(String),
    // Two foreign errors, each kept whole so the cause survives.
    NotAnInt(ParseIntError),
    NotAFloat(ParseFloatError),
}

impl fmt::Display for SettingError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            SettingError::Unknown(key) => write!(f, "unknown setting `{key}`"),
            SettingError::NotAnInt(_) => write!(f, "that setting must be a whole number"),
            SettingError::NotAFloat(_) => write!(f, "that setting must be a decimal"),
        }
    }
}

impl Error for SettingError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            SettingError::Unknown(_) => None,
            SettingError::NotAnInt(inner) => Some(inner),
            SettingError::NotAFloat(inner) => Some(inner),
        }
    }
}

// One From impl per foreign error. This is what `?` uses.
impl From<ParseIntError> for SettingError {
    fn from(inner: ParseIntError) -> Self {
        SettingError::NotAnInt(inner)
    }
}

impl From<ParseFloatError> for SettingError {
    fn from(inner: ParseFloatError) -> Self {
        SettingError::NotAFloat(inner)
    }
}

fn read(key: &str, value: &str) -> Result<String, SettingError> {
    match key {
        // Both arms use `?`, on two different foreign error types.
        "replicas" => {
            let count: u32 = value.parse()?;
            Ok(format!("{count} replicas"))
        }
        "timeout" => {
            let seconds: f64 = value.parse()?;
            Ok(format!("{seconds} second timeout"))
        }
        other => Err(SettingError::Unknown(String::from(other))),
    }
}

fn report(error: &dyn Error) {
    eprintln!("error: {error}");

    let mut cause = error.source();
    while let Some(inner) = cause {
        eprintln!("  caused by: {inner}");
        cause = inner.source();
    }
}

fn run() -> Result<(), SettingError> {
    for (key, value) in [("replicas", "3"), ("timeout", "1.5")] {
        println!("{}", read(key, value)?);
    }

    // This one fails, so `?` ends run() here.
    println!("{}", read("replicas", "three")?);

    Ok(())
}

fn main() {
    if let Err(error) = run() {
        report(&error);
        std::process::exit(1);
    }
}
```

```output
3 replicas
1.5 second timeout
error: that setting must be a whole number
  caused by: invalid digit found in string
[exit status 1]
```

Five decisions make this work:

- **One enum over two foreign error types.** Two `From` impls let `?` handle
  both without a single visible conversion.
- **Each variant keeps the inner error.** That is what `source()` has to
  return, and without it the second report line does not exist.
- **`Display` says only our half.** The inner error supplies its own words on
  the `caused by` line, so nothing is repeated.
- **`report` takes `&dyn Error`.** The chain is walked through the trait, so
  the same function reports any error type.
- **`main` is four lines.** Every `?` lives in `run`, and the exit status is
  decided in exactly one place.

</details>

:::keypoints
- An error type needs `Debug` (derived), `Display` (written) and `Error` (mostly empty).
- `source()` is what turns a one-line report into a cause chain; it costs four lines.
- One `From` impl per foreign error is what lets `?` convert silently.
- `main` returning `Err` prints the **`Debug`** form, not `Display`, and exits 1.
- The standard binary shape is a `run() -> Result` plus a thin `main` that reports and exits.
- `expect` costs the same as `unwrap` and carries a sentence; prefer it everywhere.
- A condition returns a `Result`; a bug panics. Exit status 101 means a panic.
- Libraries expose an enum so callers can match; applications can box and print.
:::
