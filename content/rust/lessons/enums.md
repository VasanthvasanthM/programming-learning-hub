---
title: Enums
description: How a Rust enum carries data per variant, why that makes illegal states unrepresentable, and the niche optimisation that makes Option free.
kind: lesson
track: rust
block: C · Structure
order: 10
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: An enum lists the variants a value may be, and each variant can carry its own data of its own shape. That is what makes it more than a named integer — it lets you describe a type where every possible value is valid, so illegal states cannot be built.
faq:
  - question: How is a Rust enum different from one in C or Java?
    answer: Each variant can hold data, and different variants can hold different shapes of data. A C enum is a named integer; a Rust enum is a tagged union the compiler checks for you.
  - question: How much memory does an enum use?
    answer: Enough for its largest variant plus a tag, rounded for alignment. Often the tag is free, because the compiler hides it in a bit pattern the data could never use.
  - question: Why does Rust have no null?
    answer: Because absence is better modelled as a variant. Option is an ordinary enum, so the compiler can force you to handle the None case instead of trusting you to remember.
  - question: Can an enum have methods?
    answer: Yes, in an impl block, exactly like a struct. A method usually matches on self and returns something different per variant.
  - question: When should I use an enum instead of a struct?
    answer: When the value is one of several alternatives. A struct says "all of these at once"; an enum says "exactly one of these". Reach for an enum whenever a struct would need fields that are only sometimes meaningful.
---

An enum lists the variants a value may be. Each variant can carry **its own
data, in its own shape**.

```rust main.rs
#[derive(Debug)]
enum Event {
    Started,                                  // no data
    Progress(u8),                             // one value
    Finished { files: u32, seconds: f64 },    // named fields
    Failed(String),
}

fn main() {
    let events = vec![
        Event::Started,
        Event::Progress(40),
        Event::Finished { files: 12, seconds: 3.5 },
        Event::Failed(String::from("disk full")),
    ];

    for event in &events {
        println!("{}", describe(event));
    }
}

fn describe(event: &Event) -> String {
    match event {
        Event::Started => String::from("started"),
        Event::Progress(percent) => format!("{percent}% done"),
        Event::Finished { files, seconds } => format!("{files} files in {seconds}s"),
        Event::Failed(reason) => format!("failed: {reason}"),
    }
}
```

```output
started
40% done
12 files in 3.5s
failed: disk full
```

Four variants, four different shapes of data, one type. That is the feature.

On this page you will learn:

- why data per variant changes what you can model
- how to give an enum methods
- what an enum costs in memory
- why `Option` costs nothing at all

## Illegal states become unbuildable

Here is the same information as a struct, written the way most languages force.

```rust main.rs
#[derive(Debug)]
struct DownloadStruct {
    started: bool,
    percent: Option<u8>,
    files: Option<u32>,
    error: Option<String>,
}

fn main() {
    // Every one of these compiles, and every one is nonsense.
    let impossible = DownloadStruct {
        started: false,
        percent: Some(50),                        // progress before starting
        files: Some(12),                          // finished too
        error: Some(String::from("also failed")), // and failed
    };

    println!("{impossible:?}");
    println!(
        "started={} percent={:?} files={:?} error={:?}",
        impossible.started, impossible.percent, impossible.files, impossible.error
    );
}
```

```output
DownloadStruct { started: false, percent: Some(50), files: Some(12), error: Some("also failed") }
started=false percent=Some(50) files=Some(12) error=Some("also failed")
```

That value is contradictory and the compiler has no opinion about it. With an
enum the same contradiction **cannot be written down**:

```text
struct   started: bool, percent: Option<u8>, files: Option<u32>, error: Option<String>
         → 2 x 256 x ... combinations, almost all of them meaningless

enum     Started | Progress(u8) | Finished { .. } | Failed(String)
         → exactly the four states that exist
```

:::tip
This is the practical test for struct versus enum. **A struct means "all of
these at once"; an enum means "exactly one of these".** If a struct has fields
that are only sometimes meaningful, it wants to be an enum.
:::

## Methods on an enum

Exactly like a struct: an `impl` block.

```rust main.rs
#[derive(Debug)]
enum Status {
    Queued,
    Running { progress: u8 },
    Done,
    Failed(String),
}

impl Status {
    fn is_finished(&self) -> bool {
        matches!(self, Status::Done | Status::Failed(_))
    }

    fn label(&self) -> &str {
        match self {
            Status::Queued => "queued",
            Status::Running { .. } => "running",
            Status::Done => "done",
            Status::Failed(_) => "failed",
        }
    }

    // Reads the data that only SOME variants carry.
    fn detail(&self) -> String {
        match self {
            Status::Running { progress } => format!("{progress}%"),
            Status::Failed(reason) => reason.clone(),
            _ => String::new(),
        }
    }

    // An associated function, as a constructor.
    fn failed(reason: &str) -> Status {
        Status::Failed(reason.to_string())
    }
}

fn main() {
    let statuses = vec![
        Status::Queued,
        Status::Running { progress: 60 },
        Status::Done,
        Status::failed("timeout"),
    ];

    for status in &statuses {
        println!(
            "{:8} finished={:5} {}",
            status.label(),
            status.is_finished(),
            status.detail()
        );
    }
}
```

```output
queued   finished=false
running  finished=false 60%
done     finished=true
failed   finished=true  timeout
```

`matches!` is worth knowing: it answers "is it this variant?" without a full
`match`.

## The compiler counts the variants

Add a variant and every `match` that is now incomplete fails to build.

```rust-errors main.rs
enum Status {
    Queued,
    Running,
    Done,
    Cancelled,     // newly added
}

fn label(status: &Status) -> &str {
    match status {
        Status::Queued => "queued",
        Status::Running => "running",
        Status::Done => "done",
    }
}

fn main() {
    println!("{}", label(&Status::Queued));
}
```

```output
error[E0004]: non-exhaustive patterns: `&Status::Cancelled` not covered
  --> main.rs:9:11
   |
 9 |     match status {
   |           ^^^^^^ pattern `&Status::Cancelled` not covered
   |
note: `Status` defined here
  --> main.rs:1:6
   |
 1 | enum Status {
   |      ^^^^^^
...
 5 |     Cancelled,     // newly added
   |     --------- not covered
   = note: the matched value is of type `&Status`
help: ensure that all possible cases are being handled by adding a match arm with a wildcard pattern or an explicit pattern as shown
   |
12 ~         Status::Done => "done",
13 ~         &Status::Cancelled => todo!(),
   |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0004`.
```

:::warning
This is the single most valuable property of enums in a codebase that changes.
Adding a variant produces a **list of every place that needs updating**, at
compile time. A `_ => ..` catch-all throws that away, so add one only when you
genuinely want future variants handled silently.
:::

## What an enum costs

An enum needs room for its largest variant, plus a tag saying which one it is.

```rust main.rs
// This example only MEASURES layout, so no payload is ever read back.
// A field reached solely through a derived Debug does not count as read, so
// dead_code would fire on every variant. Silenced deliberately, and narrowly.
#[allow(dead_code)]
#[derive(Debug)]
enum Small {
    A,
    B,
}

#[allow(dead_code)]
#[derive(Debug)]
enum Mixed {
    Flag(bool),
    Count(u64),
}

fn main() {
    // Built as well as measured, so every variant is really used.
    println!("{:?} {:?} {:?} {:?}", Small::A, Small::B, Mixed::Flag(true), Mixed::Count(9));

    println!("Small       {} bytes", size_of::<Small>());
    println!("Mixed       {} bytes", size_of::<Mixed>());
    println!("u64         {} bytes", size_of::<u64>());

    // The interesting ones:
    println!("Option<u64> {} bytes", size_of::<Option<u64>>());
    println!("Option<&u8> {} bytes", size_of::<Option<&u8>>());
    println!("&u8         {} bytes", size_of::<&u8>());
    println!("bool        {} bytes", size_of::<bool>());
    println!("Option<bool> {} bytes", size_of::<Option<bool>>());
    println!("Box<u64>    {} bytes", size_of::<Box<u64>>());
    println!("Option<Box<u64>> {} bytes", size_of::<Option<Box<u64>>>());
}
```

```output
A B Flag(true) Count(9)
Small       1 bytes
Mixed       16 bytes
u64         8 bytes
Option<u64> 16 bytes
Option<&u8> 8 bytes
&u8         8 bytes
bool        1 bytes
Option<bool> 1 bytes
Box<u64>    8 bytes
Option<Box<u64>> 8 bytes
```

Read the last four lines carefully.

`Option<&u8>` is **the same size as `&u8`**. There is no tag at all.

That is the **niche optimisation**. A reference can never be null, so the
compiler uses the all-zeroes bit pattern — a value the data could never hold —
to mean `None`.

```text
&u8              a non-zero address
Option<&u8>      0x0000...  →  None
                 anything else  →  Some(that address)
```

| Type | Size | Tag cost |
| --- | --- | --- |
| `&u8` | 8 | — |
| `Option<&u8>` | **8** | **free** — uses the null pattern |
| `Option<Box<T>>` | 8 | free, same reason |
| `u64` | 8 | — |
| `Option<u64>` | 16 | 8 bytes, because every `u64` pattern is valid |
| `bool` | 1 | — |
| `Option<bool>` | 1 | free — `bool` only uses 0 and 1 |

:::note
This is why "wrapping things in `Option` is expensive" is false in the cases
that matter most. An optional pointer costs nothing over a nullable one, and
the compiler makes you check it.
:::

## Enums you already use

`Option` and `Result` are not built-in magic. They are ordinary enums.

```rust main.rs
// This is, essentially, their definition.
enum MyOption<T> {
    Some(T),
    None,
}

enum MyResult<T, E> {
    Ok(T),
    Err(E),
}

fn main() {
    let found: MyOption<u16> = MyOption::Some(8080);
    let missing: MyOption<u16> = MyOption::None;
    let parsed: MyResult<u16, String> = MyResult::Err(String::from("not a number"));
    let good: MyResult<u16, String> = MyResult::Ok(443);

    println!("{}", match found {
        MyOption::Some(port) => format!("port {port}"),
        MyOption::None => String::from("no port"),
    });

    println!("{}", match missing {
        MyOption::Some(port) => format!("port {port}"),
        MyOption::None => String::from("no port"),
    });

    println!("{}", match parsed {
        MyResult::Ok(port) => format!("port {port}"),
        MyResult::Err(reason) => format!("error: {reason}"),
    });

    println!("{}", match good {
        MyResult::Ok(port) => format!("port {port}"),
        MyResult::Err(reason) => format!("error: {reason}"),
    });
}
```

```output
port 8080
no port
error: not a number
port 443
```

Nothing in those definitions needs compiler support. Anything the standard
library's versions can do, your own enums can do too.

## Why it works

An enum is a **tagged union**: one block of memory big enough for the largest
variant, plus a discriminant.

```text
enum Mixed { Flag(bool), Count(u64) }

        ┌──────┬──────────────────────────┐
        │ tag  │ payload (8 bytes)        │
        └──────┴──────────────────────────┘
          0 → the payload is a bool
          1 → the payload is a u64
```

C has had unions for fifty years. The difference is **who checks the tag**.

| | C union | Rust enum |
| --- | --- | --- |
| Tag stored | you add it by hand | automatic |
| Tag checked | by convention | **by the compiler** |
| Reading the wrong field | undefined behaviour | impossible |
| Adding a case | nothing warns you | every `match` fails to compile |

The `match` requirement is what converts the tag from a convention into a
guarantee. You cannot reach the payload without going through a pattern that
names the variant, so the payload is never read as the wrong type.

And that same mechanism is what removes null. `Option<T>` is not a special case
in the type system — it is one more enum, and the compiler's ordinary
exhaustiveness check is what forces you to handle `None`.

:::note
Tony Hoare called null his "billion-dollar mistake". Rust's answer is not a
cleverer pointer; it is noticing that absence is just another variant, and that
a language with proper enums does not need a separate concept for it.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reaching for a struct with optional fields | contradictory values compile | model the alternatives as an enum |
| Adding `_ => ..` by reflex | new variants are silently ignored | list the variants; add a catch-all deliberately |
| Forgetting the enum name on a variant | `Queued` not found in scope | `Status::Queued`, or `use Status::*` |
| Expecting `enum` to be an integer | variants with data are not numbers | use `as` only on a C-like enum, or store the tag yourself |
| Matching a variant with data as if it had none | the pattern does not match the shape | `Status::Failed(_)` or `Status::Running { .. }` |
| Assuming `Option` costs a word | often free, by niche optimisation | measure with `size_of` before working around it |
| `if status == Status::Done` without `PartialEq` | the operator is not implemented | `derive(PartialEq)`, or use `matches!` |

## Practice

<details><summary>Model a state machine where the impossible states cannot be constructed.</summary>

```rust main.rs
#[derive(Debug)]
enum Job {
    Queued { position: u32 },
    Running { percent: u8 },
    Finished { files: u32 },
    Failed { reason: String, retryable: bool },
}

impl Job {
    // Each variant carries exactly the data that variant needs — and no
    // other variant can see it.
    fn report(&self) -> String {
        match self {
            Job::Queued { position } => format!("waiting, {position} ahead"),
            Job::Running { percent } => format!("running, {percent}%"),
            Job::Finished { files } => format!("done, {files} files"),
            Job::Failed { reason, retryable } => {
                let suffix = if *retryable { ", will retry" } else { ", giving up" };
                format!("failed: {reason}{suffix}")
            }
        }
    }

    fn next(self) -> Job {
        match self {
            Job::Queued { position: 0 } => Job::Running { percent: 0 },
            Job::Queued { position } => Job::Queued { position: position - 1 },
            Job::Running { percent } if percent >= 100 => Job::Finished { files: 3 },
            Job::Running { percent } => Job::Running { percent: percent + 50 },
            done => done,
        }
    }
}

fn main() {
    let mut job = Job::Queued { position: 1 };

    for _ in 0..5 {
        println!("{}", job.report());
        job = job.next();
    }

    println!("{}", Job::Failed { reason: String::from("disk full"), retryable: false }.report());
}
```

```output
waiting, 1 ahead
waiting, 0 ahead
running, 0%
running, 50%
running, 100%
failed: disk full, giving up
```

Three decisions make this work:

- **`percent` exists only on `Running`.** `Finished` cannot have a percentage
  and `Queued` cannot have a file count, because the data lives on the variant.
- **`next` takes `self` and returns a `Job`.** A transition consumes the old
  state, so there is never a moment when both exist.
- **`Job::Queued { position: 0 }` is a pattern, not a test.** Matching on the
  literal inside the variant removes an `if` from the body.

</details>

:::keypoints
- Each enum variant can carry its own data, in its own shape — that is what separates it from a C enum.
- A struct is "all of these at once"; an enum is "exactly one of these".
- Adding a variant makes every incomplete `match` fail to compile, which is a free to-do list.
- `_ => ..` throws that away. Add a catch-all only when you want future variants ignored.
- An enum costs its largest variant plus a tag — and the tag is often free by niche optimisation.
- `Option<&T>` is the same size as `&T`, because the null pattern encodes `None`.
- `Option` and `Result` are ordinary enums. Nothing about them needs compiler support.
:::
