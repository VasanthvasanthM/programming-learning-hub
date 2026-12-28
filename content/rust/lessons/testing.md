---
title: Testing
description: Where tests live, what a failing assertion actually prints, why integration tests see only your public API, and the single protocol every Rust test obeys.
kind: lesson
track: rust
block: G · Practical
order: 28
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A unit test is a function marked with the test attribute, usually in a cfg(test) module beside the code it checks. A test passes by returning and fails by panicking, which is the entire protocol. Integration tests live in a tests directory and can only reach the public API.
related:
  - modules
  - error-handling
  - cargo
faq:
  - question: Why are unit tests inside the file they test?
    answer: Because a child module can reach its parent's private items. A tests module nested in the file can test private functions, which an integration test in the tests directory cannot.
  - question: What makes a test fail?
    answer: A panic, and nothing else. Every assertion macro panics on failure, so a test that returns normally has passed. That is why a Result-returning test fails by returning Err rather than by asserting.
  - question: Why does my test output appear only when the test fails?
    answer: Because the harness captures stdout and prints it only for failures, to keep a passing run quiet. Pass the nocapture flag when you want to see printing from tests that pass.
  - question: Do tests run in parallel?
    answer: Yes, on several threads by default. Two tests that touch the same file or the same environment variable will interfere, so give each one its own temporary directory or run with a single test thread.
  - question: Does test code end up in my release binary?
    answer: No. The cfg(test) attribute means the module is only compiled when the test harness is being built, so it costs nothing in a normal build and cannot be called from one.
---

A test is a function marked `#[test]`. It lives beside the code it checks, in a
module the release build never compiles.

```rust main.rs
/// Parse a replica count, rejecting zero.
fn parse_replicas(raw: &str) -> Option<u32> {
    match raw.parse::<u32>() {
        Ok(0) => None,
        Ok(count) => Some(count),
        Err(_) => None,
    }
}

#[cfg(test)]
mod tests {
    // Brings the parent module's items into scope, private ones included.
    use super::*;

    #[test]
    fn parses_a_number() {
        assert_eq!(parse_replicas("3"), Some(3));
    }

    #[test]
    fn rejects_zero() {
        assert_eq!(parse_replicas("0"), None);
    }

    #[test]
    fn rejects_words() {
        assert!(parse_replicas("three").is_none());
    }
}

fn main() {
    println!("{:?}", parse_replicas("3"));
    println!("{:?}", parse_replicas("0"));
    println!("{:?}", parse_replicas("three"));
}
```

```output
Some(3)
None
None
```

:::note
**What ran here was `main`.** Examples on this site are compiled with `rustc`
rather than with the test harness, so the `#[cfg(test)]` module above was
compiled out and the three lines of output came from `main` exercising the same
three cases. The failure report further down is captured for real — and a
failing assertion is a panic, which is exactly what the harness shows you.
:::

On this page you will learn:

- the one protocol that makes a test pass or fail
- what a failing assertion prints, and why that is the whole design
- where unit tests and integration tests go, and what each can reach
- the four attributes worth knowing beyond `#[test]`

## The shape

:::syntax
```rust
#[cfg(test)]           // only compiled when building the test harness
mod tests {
    use super::*;      // the module under test, private items included

    #[test]            // this function is a test
    fn name_says_what_it_checks() {
        assert_eq!(actual, expected);
    }
}
```

`cfg(test)` keeps it out of your binary. `super::*` gets you the private items.
:::

## A test fails by panicking

That is the entire protocol. Every assertion macro is a panic with a good
message attached.

```rust main.rs
fn parse_replicas(raw: &str) -> Option<u32> {
    match raw.parse::<u32>() {
        Ok(0) => None,
        Ok(count) => Some(count),
        Err(_) => None,
    }
}

fn main() {
    // Passing assertions print nothing at all.
    assert_eq!(parse_replicas("3"), Some(3));
    assert!(parse_replicas("0").is_none());
    println!("two assertions passed, silently");

    // This assertion expects the wrong thing, so that the failure report
    // itself can be shown. The function is behaving correctly.
    assert_eq!(parse_replicas("three"), Some(3), "input was {:?}", "three");
}
```

```output
two assertions passed, silently

thread 'main' (<tid>) panicked at main.rs:17:5:
assertion `left == right` failed: input was "three"
  left: None
 right: Some(3)
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

That block is what you see inside a failing test, verbatim. Three parts are
worth naming:

| Line | What it gives you |
| --- | --- |
| `panicked at main.rs:17:5` | the exact assertion, by file, line and column |
| `assertion ... failed: input was "three"` | your own message, formatted |
| `left: None` / `right: Some(3)` | both values, so you need no debugger |

:::tip
`assert_eq!` over `assert!(a == b)`, always. The first prints both values; the
second prints only that something was false. The cost is identical.
:::

| Macro | Use for | On failure prints |
| --- | --- | --- |
| `assert!(cond)` | a boolean condition | the condition's source text |
| `assert_eq!(a, b)` | equality | `left` and `right`, both `Debug`-formatted |
| `assert_ne!(a, b)` | inequality | both values |
| `panic!("...")` | an unreachable branch | your message |
| `unreachable!()` | a branch the types allow but logic forbids | a standard message |

:::note
Both values must implement `Debug` for `assert_eq!` to print them, which is one
more reason to put `#[derive(Debug)]` on every type you write.
:::

## Beyond `#[test]`

Four attributes cover almost everything.

```rust main.rs
#[derive(Debug, PartialEq)]
enum Status {
    Green,
    Failing(u32),
}

fn status_for(code: u32) -> Status {
    if code == 0 { Status::Green } else { Status::Failing(code) }
}

fn exit_code(status: &Status) -> u32 {
    match status {
        Status::Green => 0,
        Status::Failing(code) => *code,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn green_for_zero() {
        assert_eq!(status_for(0), Status::Green);
    }

    // The test body returns a Result, so `?` works inside it.
    // Returning Err fails the test; no assertion is needed.
    #[test]
    fn parses_a_code() -> Result<(), std::num::ParseIntError> {
        let code: u32 = "101".parse()?;
        assert_eq!(status_for(code), Status::Failing(101));
        Ok(())
    }

    // Passes only if the body panics. The string must appear in the message.
    #[test]
    #[should_panic(expected = "no status for")]
    fn rejects_an_unknown_code() {
        panic!("no status for 999");
    }

    // Compiled, but skipped unless asked for with --ignored.
    #[test]
    #[ignore = "takes about a minute"]
    fn full_sweep() {
        for code in 0..1_000_000 {
            let _ = exit_code(&status_for(code));
        }
    }
}

fn main() {
    println!("{:?}", status_for(0));
    println!("{:?}", status_for(101));
    println!("exit code {}", exit_code(&status_for(101)));
}
```

```output
Green
Failing(101)
exit code 101
```

| Attribute | Effect |
| --- | --- |
| `#[test]` | the function is a test |
| `#[should_panic(expected = "...")]` | passes only if it panics, with that text in the message |
| `#[ignore = "reason"]` | compiled but skipped; run with `--ignored` |
| `-> Result<(), E>` on a test | `?` works inside; `Err` fails the test |

:::warning
`#[should_panic]` without `expected` passes on **any** panic, including one from
a typo in the test itself. Always give it a substring of the real message.
:::

## Where tests live

Two places, and the difference is what they can see.

```text
deployer/
├── src/
│   ├── lib.rs          #[cfg(test)] mod tests   -> can reach private items
│   └── config.rs       #[cfg(test)] mod tests   -> same, for this file
└── tests/
    ├── cli.rs          a separate crate         -> public API only
    └── common/
        └── mod.rs      shared helpers, NOT a test file
```

| | Unit test | Integration test |
| --- | --- | --- |
| Lives in | `src/`, in a `#[cfg(test)] mod tests` | `tests/`, one file per binary |
| Compiled as | part of your crate | a separate crate that depends on yours |
| Can reach | everything, private included | only `pub` items |
| Tests | one function or one module | the crate as a user sees it |
| Needs | nothing | `use deployer::...`, like any other user |

:::note
A subdirectory inside `tests/` is not run as a test. That is deliberate, and it
is how shared helpers are kept out of the test list — `tests/common/mod.rs`
holds setup code, and each test file says `mod common;` to use it.
:::

```bash
cargo test                       # unit, integration and doc tests
cargo test rejects               # only tests whose name contains "rejects"
cargo test -- --ignored          # only the ignored ones
cargo test -- --nocapture        # show printing from passing tests too
cargo test -- --test-threads=1   # run them one at a time
cargo test --lib                 # unit tests only
cargo test --test cli            # one integration file
```

Documentation examples are tests too. A fenced block in a `///` comment is
compiled and run by `cargo test`:

```text
/// Parse a replica count, rejecting zero.
///
/// ```
/// assert_eq!(deployer::parse_replicas("3"), Some(3));
/// assert_eq!(deployer::parse_replicas("0"), None);
/// ```
pub fn parse_replicas(raw: &str) -> Option<u32> { /* ... */ }
```

That is the feature this whole website is built on the principle of: an example
in the documentation that cannot go stale, because the build runs it.

## Why it works

`cargo test` does not interpret your tests. It asks rustc to build a **second
binary** with the harness linked in.

```text
cargo build    rustc              src/lib.rs   ->  your library
cargo test     rustc --test       src/lib.rs   ->  a TEST BINARY with a main()
                                                   that knows every #[test] fn
```

Everything on this page falls out of that.

**Why `cfg(test)` costs nothing.** The flag is only set for the second
invocation. In a normal build the module is not compiled, not type-checked and
not present — so test-only helpers and dependencies never reach production.

**Why a panic is the failure protocol.** The harness calls each test function
and catches the unwind. Returning means success; unwinding means failure. No
reporting API is needed, which is why `assert_eq!` is an ordinary macro and why
`should_panic` can exist at all.

**Why `-> Result` tests work.** The harness accepts any return type
implementing `Termination`, the same trait that decides what `main` returning
`Err` does. An `Err` is reported as a failure, which is what lets `?` be used
in a test body.

**Why output is hidden until something fails.** The harness replaces stdout per
test and keeps the captured text. A passing test's text is thrown away so a
thousand green tests print a thousand nothing; a failing test's is printed under
its name. `--nocapture` turns the replacement off.

**Why tests run in parallel.** Each test is a function with no declared
dependencies, so the harness spawns threads and runs them at once. That is also
the one thing it cannot check: two tests writing the same file are a data race
the compiler cannot see, because they never share a value.

| Shared thing | Why it breaks under parallel tests | Fix |
| --- | --- | --- |
| A fixed temporary file path | two tests truncate each other's file | one temporary directory per test |
| An environment variable | one test's value is read by another | pass configuration as an argument |
| A database or a port | both bind, one fails | a unique name or port per test |
| A global counter | the order is not fixed | assert on content, not on order |

:::warning
`--test-threads=1` makes a flaky suite pass and hides the reason. Use it to
confirm that parallelism is the cause, then fix the sharing. Leaving it on makes
every future test slower and keeps the real defect.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `assert!(a == b)` instead of `assert_eq!(a, b)` | the failure says `false`, not which values | `assert_eq!`, same cost |
| `#[should_panic]` with no `expected` | a typo in the test also makes it pass | give it a substring of the message |
| Testing private functions from `tests/` | they are not visible there | unit tests go beside the code |
| Forgetting `use super::*;` | nothing from the module is in scope | add it; it is the first line of the module |
| Two tests sharing one temporary file | passes alone, fails in a suite | a directory per test |
| `--test-threads=1` to stop flakiness | the shared state is still shared | fix the sharing |
| `println!` in a passing test and seeing nothing | output is captured on purpose | `-- --nocapture` |
| A type with no `Debug` in `assert_eq!` | it does not compile at all | `#[derive(Debug)]` |
| Tests named `test_one`, `test_two` | the failure tells you nothing | name the behaviour: `rejects_zero` |

## Practice

<details><summary>Test one function at its edges, with a Result test, a should_panic test and an ignored one.</summary>

```rust main.rs
#[derive(Debug, PartialEq)]
struct Plan {
    replicas: u32,
    dry_run: bool,
}

/// Build a deploy plan. Zero replicas is a dry run, not an error.
fn plan(raw: &str) -> Result<Plan, String> {
    let replicas: u32 = raw
        .parse()
        .map_err(|_| format!("not a number: {raw}"))?;

    if replicas > 100 {
        panic!("refusing to plan {replicas} replicas");
    }

    Ok(Plan {
        replicas,
        dry_run: replicas == 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_count() {
        assert_eq!(plan("3"), Ok(Plan { replicas: 3, dry_run: false }));
    }

    #[test]
    fn zero_is_a_dry_run() {
        let built = plan("0").expect("zero is valid");
        assert!(built.dry_run, "zero replicas should be a dry run");
        assert_eq!(built.replicas, 0);
    }

    #[test]
    fn rejects_words() {
        // The whole Err is asserted, message included.
        assert_eq!(plan("three"), Err(String::from("not a number: three")));
    }

    // `?` inside the test body, because the test returns a Result.
    #[test]
    fn round_trips_through_a_string() -> Result<(), String> {
        let built = plan("7")?;
        let again = plan(&built.replicas.to_string())?;

        assert_eq!(built, again);
        Ok(())
    }

    #[test]
    #[should_panic(expected = "refusing to plan 101")]
    fn refuses_an_absurd_count() {
        let _ = plan("101");
    }

    #[test]
    #[ignore = "exercises every value up to the limit"]
    fn every_valid_count() {
        for n in 0..=100u32 {
            assert!(plan(&n.to_string()).is_ok());
        }
    }
}

fn main() {
    println!("{:?}", plan("3"));
    println!("{:?}", plan("0"));
    println!("{:?}", plan("three"));
}
```

```output
Ok(Plan { replicas: 3, dry_run: false })
Ok(Plan { replicas: 0, dry_run: true })
Err("not a number: three")
```

Five decisions make this work:

- **Each test name says what it checks.** `zero_is_a_dry_run` tells you what
  broke without opening the file; `test_plan_2` would not.
- **`rejects_words` asserts the whole `Err`.** Including the message, so a
  reworded error is a visible change rather than a silent one.
- **The round-trip test returns `Result`.** Two `?` calls and one assertion,
  with no `unwrap` anywhere.
- **`should_panic` names the text.** `expected = "refusing to plan 101"` means
  a panic from anywhere else in the function fails the test.
- **The slow test is `#[ignore]`d, not deleted.** It still compiles on every
  run, so it cannot rot, and `cargo test -- --ignored` executes it.

</details>

:::keypoints
- A test is `#[test]` on a function; it passes by returning and fails by panicking.
- `#[cfg(test)]` means test code is never compiled into a normal build.
- `use super::*;` is what lets a unit test reach the private items it is testing.
- `assert_eq!` prints both values; `assert!(a == b)` prints neither. Prefer the first.
- `#[should_panic]` needs an `expected` substring, or a broken test passes.
- A test may return `Result`, which makes `?` usable in the body.
- Unit tests live in `src/` and see everything; integration tests live in `tests/` and see only `pub` items.
- Tests run in parallel, so shared files, ports and environment variables are the usual cause of flakiness.
:::
