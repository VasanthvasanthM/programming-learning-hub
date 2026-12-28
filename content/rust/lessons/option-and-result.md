---
title: Option and Result
description: How Rust replaces null and exceptions with two ordinary enums, which combinator to reach for instead of match, and when unwrap is actually defensible.
kind: lesson
track: rust
block: C · Structure
order: 12
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Option models a value that may be absent and Result models an operation that may fail. Both are ordinary enums, so the compiler forces you to handle the empty and failing cases. Combinators like map, and_then and unwrap_or handle most of them without writing a match.
faq:
  - question: When is unwrap acceptable?
    answer: When the failure is genuinely impossible and you can say why, in tests, and in quick prototypes. Prefer expect with a message that explains the assumption, so a panic tells the next reader what was believed.
  - question: What is the difference between map and and_then?
    answer: map transforms the value inside and leaves the wrapper alone. and_then is for a function that itself returns an Option or Result, and it flattens the result instead of nesting it.
  - question: Why does the compiler warn about an unused Result?
    answer: Because Result is marked must_use. Ignoring one means ignoring a failure, which is the mistake that error codes in C were famous for, so the compiler refuses to let it pass silently.
  - question: Should a function return Option or Result?
    answer: Option when absence is ordinary and needs no explanation, such as a lookup that found nothing. Result when the caller deserves to know why it failed.
  - question: How do I treat an empty Option as an error?
    answer: ok_or or ok_or_else converts an Option into a Result by supplying the error value. The reverse is ok, which throws the error away and leaves an Option.
---

`Option<T>` is a value that may be absent. `Result<T, E>` is an operation that
may fail. Both are ordinary enums.

```rust main.rs
fn main() {
    let settings = vec![("port", "8080"), ("host", "localhost")];

    // Option: the key may not be there.
    let port: Option<&str> = lookup(&settings, "port");
    let missing: Option<&str> = lookup(&settings, "timeout");

    println!("{port:?} {missing:?}");

    // Result: the text may not be a number.
    let parsed: Result<u16, _> = "8080".parse::<u16>();
    let failed: Result<u16, _> = "eighty".parse::<u16>();

    println!("{parsed:?}");
    println!("{failed:?}");

    // The compiler will not let you forget the other case.
    match lookup(&settings, "host") {
        Some(value) => println!("host is {value}"),
        None => println!("no host configured"),
    }
}

fn lookup<'a>(settings: &'a [(&str, &str)], key: &str) -> Option<&'a str> {
    for (name, value) in settings {
        if *name == key {
            return Some(value);
        }
    }
    None
}
```

```output
Some("8080") None
Ok(8080)
Err(ParseIntError { kind: InvalidDigit })
host is localhost
```

On this page you will learn:

- which of the two to return, and why
- the combinators that replace most `match` blocks
- how to convert between them
- when `unwrap` is defensible

## Which one to return

| Return | When | Example |
| --- | --- | --- |
| `Option<T>` | absence is ordinary and needs no explanation | a lookup that found nothing |
| `Result<T, E>` | the caller deserves to know **why** | parsing, I/O, validation |

:::tip
The test is whether you would want to log a reason. "The key was not present"
explains itself; "the file could not be opened" does not, and the caller will
want the `io::Error`.
:::

## Combinators instead of match

Writing a `match` for every `Option` gets noisy fast. These replace most of
them.

```rust main.rs
fn main() {
    let present: Option<i32> = Some(4);
    let absent: Option<i32> = None;

    // A default, when you just need a value.
    println!("{} {}", present.unwrap_or(0), absent.unwrap_or(0));

    // A default computed only if needed.
    println!("{}", absent.unwrap_or_else(|| 1 + 1));

    // The type's own default: 0 for i32.
    println!("{}", absent.unwrap_or_default());

    // Transform what is inside, leave the wrapper alone.
    println!("{:?} {:?}", present.map(|n| n * 10), absent.map(|n| n * 10));

    // Keep it only if it also passes a test.
    println!("{:?} {:?}", present.filter(|n| *n > 3), present.filter(|n| *n > 10));

    // Questions, without unwrapping.
    println!("{} {}", present.is_some(), absent.is_none());
}
```

```output
4 0
2
0
Some(40) None
Some(4) None
true true
```

The one people get wrong is `map` versus `and_then`.

```rust main.rs
fn main() {
    let text = Some("8080");

    // map: the closure returns a plain value. The wrapper stays one deep.
    let lengths: Option<usize> = text.map(|t| t.len());

    // The closure here RETURNS an Option, so map would give Option<Option<..>>
    let nested: Option<Option<u16>> = text.map(|t| t.parse::<u16>().ok());

    // and_then flattens it.
    let flat: Option<u16> = text.and_then(|t| t.parse::<u16>().ok());

    println!("{lengths:?}");
    println!("{nested:?}");
    println!("{flat:?}");

    // Chaining: each step may produce nothing, and the chain stops there.
    let result = Some("  8080  ")
        .map(|t| t.trim())
        .filter(|t| !t.is_empty())
        .and_then(|t| t.parse::<u16>().ok())
        .map(|port| port + 1);

    println!("{result:?}");
}
```

```output
Some(4)
Some(Some(8080))
Some(8080)
Some(8081)
```

| Method | The closure returns | Use for |
| --- | --- | --- |
| `map` | a plain value | transforming what is inside |
| `and_then` | another `Option`/`Result` | chaining fallible steps |
| `filter` | `bool` | discarding values that fail a test |
| `or_else` | another `Option`/`Result` | a fallback source |
| `unwrap_or` | — | a plain default |
| `unwrap_or_else` | the default | a default that costs something to build |

## Result has the same shape

```rust main.rs
fn main() {
    let good: Result<u16, String> = parse_port("8080");
    let bad: Result<u16, String> = parse_port("eighty");
    let huge: Result<u16, String> = parse_port("99999");

    println!("{good:?}");
    println!("{bad:?}");
    println!("{huge:?}");

    // Transform the SUCCESS value.
    println!("{:?}", good.map(|p| p + 1));

    // Transform the ERROR value.
    println!("{:?}", bad.map_err(|e| format!("config: {e}")));

    // Throw the error away and get an Option.
    println!("{:?}", huge.ok());

    // A default on failure, with the error available.
    let port = parse_port("nope").unwrap_or_else(|_| 8080);
    println!("fell back to {port}");
}

fn parse_port(raw: &str) -> Result<u16, String> {
    raw.parse::<u16>()
        .map_err(|e| format!("{raw:?} is not a port: {e}"))
}
```

```output
Ok(8080)
Err("\"eighty\" is not a port: invalid digit found in string")
Err("\"99999\" is not a port: number too large to fit in target type")
Ok(8081)
Err("config: \"eighty\" is not a port: invalid digit found in string")
None
fell back to 8080
```

## Converting between them

```rust main.rs
fn main() {
    let present: Option<u16> = Some(8080);
    let absent: Option<u16> = None;

    // Option -> Result: supply the error for the None case.
    let a: Result<u16, &str> = present.ok_or("port not configured");
    let b: Result<u16, &str> = absent.ok_or("port not configured");

    println!("{a:?}");
    println!("{b:?}");

    // Result -> Option: the error is discarded.
    let c: Option<u16> = "8080".parse::<u16>().ok();
    let d: Option<u16> = "nope".parse::<u16>().ok();

    println!("{c:?} {d:?}");

    // Option<&T> from &Option<T>, so the original is not moved.
    let owned: Option<String> = Some(String::from("api"));
    let borrowed: Option<&String> = owned.as_ref();

    println!("{borrowed:?} and {owned:?} is still here");
}
```

```output
Ok(8080)
Err("port not configured")
Some(8080) None
Some("api") and Some("api") is still here
```

:::warning
`ok()` throws the error away. That is fine when you genuinely do not care, and
a mistake when you were about to ask "but why did it fail?" twenty minutes
later. Prefer `map_err` and keep the reason.
:::

## Ignoring a Result is a warning

```rust main.rs
use std::fmt::Write;

fn main() {
    let mut out = String::new();

    // write! returns a Result, and ignoring it is a warning.
    let _ = write!(out, "deploy ");
    write!(out, "finished").expect("writing to a String cannot fail");

    println!("{out}");
}
```

```output
deploy finished
```

`Result` is marked `#[must_use]`, so dropping one on the floor is reported. The
two honest ways to say "I know" are `let _ =` and `.expect(..)` with a reason.

## When unwrap is defensible

```rust main.rs
fn main() {
    // 1. The failure is genuinely impossible, and the message says why.
    let port: u16 = "8080".parse().expect("the literal above is a valid u16");
    println!("{port}");

    // 2. A value you just put there.
    let mut settings = std::collections::BTreeMap::new();
    settings.insert("host", "localhost");
    let host = settings.get("host").expect("inserted on the line above");
    println!("{host}");

    // 3. Anywhere a panic is the correct outcome, such as a test.
    assert_eq!(port, 8080);
    println!("checked");
}
```

```output
8080
localhost
checked
```

| Instead of | Prefer | Because |
| --- | --- | --- |
| `.unwrap()` | `.expect("why this cannot fail")` | the panic message explains the assumption |
| `.unwrap()` for a default | `.unwrap_or(d)` | no panic at all |
| `.unwrap()` in a library | returning the `Result` | the caller decides |
| `.unwrap()` after a check | `if let` or `match` | the check and the use stay together |

:::warning
`unwrap` on a `None` panics with `called Option::unwrap() on a None value` and
nothing else. No file, no key, no context. `expect` costs one string and turns
a mystery into a sentence.
:::

## Why it works

Neither type is special. They are enums, and the exhaustiveness check from the
pattern-matching lesson does all the work.

```text
enum Option<T>    { Some(T), None }
enum Result<T, E> { Ok(T), Err(E) }
```

Compare that with the two mechanisms it replaces:

| | Null | Exceptions | Rust |
| --- | --- | --- | --- |
| Visible in the type | no | sometimes | **always** |
| Can be ignored | yes | yes, silently | not without saying so |
| Cost when absent | — | stack unwinding | none |
| Control flow | implicit | invisible jump | ordinary values |

The decisive property is the first. A function returning `Option<&str>` cannot
pretend it always succeeds, because the caller cannot get at the `&str` without
acknowledging the `None`.

And it costs nothing. `Option<&T>` is the same size as `&T`, as the enums
lesson measured — the niche optimisation means an optional reference is exactly
a nullable pointer, with the check moved to compile time.

:::note
This is the whole trick: the representation is what C already does, and the
difference is that the compiler knows which bit pattern means absent, and will
not let you read through it.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `.unwrap()` everywhere | a panic with no context | `.expect("reason")`, or handle it |
| `map` where `and_then` belongs | `Option<Option<T>>` | `and_then` flattens |
| `.ok()` to silence an error | the reason is gone forever | `map_err` and keep it |
| Ignoring a returned `Result` | an unused_must_use warning | `let _ =`, or handle it |
| Returning `Option` for a real failure | the caller cannot report why | return `Result` |
| `match` for a simple default | six lines where one would do | `unwrap_or` |
| `if x.is_some() { x.unwrap() }` | two lookups and a panic risk | `if let Some(v) = x` |
| Moving an `Option` to read it | the original is consumed | `.as_ref()` |

## Practice

<details><summary>Read configuration where each step can fail, without a single unwrap.</summary>

```rust main.rs
#[derive(Debug)]
struct Config {
    host: String,
    port: u16,
}

fn main() {
    let good = vec![("host", "localhost"), ("port", "8080")];
    let bad_port = vec![("host", "localhost"), ("port", "eighty")];
    let no_host = vec![("port", "8080")];

    for settings in [&good, &bad_port, &no_host] {
        match load(settings) {
            Ok(config) => println!("ok: {config:?}"),
            Err(reason) => println!("failed: {reason}"),
        }
    }
}

fn load(settings: &[(&str, &str)]) -> Result<Config, String> {
    // ok_or turns "missing" into a Result with a reason.
    let host = lookup(settings, "host")
        .ok_or_else(|| String::from("host is not set"))?;

    // and_then chains a step that can itself fail; map_err adds context.
    let port = lookup(settings, "port")
        .ok_or_else(|| String::from("port is not set"))?
        .parse::<u16>()
        .map_err(|e| format!("port is not a number: {e}"))?;

    Ok(Config { host: host.to_string(), port })
}

fn lookup<'a>(settings: &'a [(&str, &str)], key: &str) -> Option<&'a str> {
    settings.iter().find(|(name, _)| *name == key).map(|(_, value)| *value)
}
```

```output
warning: fields `host` and `port` are never read
 --> main.rs:3:5
  |
2 | struct Config {
  |        ------ fields in this struct
3 |     host: String,
  |     ^^^^
4 |     port: u16,
  |     ^^^^
  |
  = note: `Config` has a derived impl for the trait `Debug`, but this is intentionally ignored during dead code analysis
  = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default

warning: 1 warning emitted

ok: Config { host: "localhost", port: 8080 }
failed: port is not a number: invalid digit found in string
failed: host is not set
```

Three decisions make this work:

- **`ok_or_else` converts absence into a reason.** The `Option` from `lookup`
  becomes a `Result` carrying the sentence the caller will print.
- **`map_err` adds context instead of replacing it.** The parse error is kept
  and wrapped, so the message names both the field and the cause.
- **Not one `unwrap`.** Every failure path produces a value a caller can act
  on, which is what makes this safe to call from anywhere.

</details>

:::keypoints
- `Option<T>` is absence; `Result<T, E>` is failure with a reason. Both are plain enums.
- `map` transforms the inside; `and_then` chains a step that is itself fallible.
- `unwrap_or`, `unwrap_or_else` and `unwrap_or_default` replace most `match` blocks.
- `ok_or` turns an `Option` into a `Result`; `ok()` goes the other way and **discards the error**.
- `Result` is `#[must_use]`, so ignoring one is a warning rather than a silent bug.
- Prefer `expect("why")` to `unwrap()` — the panic message is the only context anyone gets.
- `Option<&T>` is the same size as `&T`. Modelling absence properly costs nothing.
:::
