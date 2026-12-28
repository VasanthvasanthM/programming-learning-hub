---
title: Pattern matching
description: Every pattern form match accepts, how destructuring binds names from inside a value, and why exhaustiveness is the feature rather than the inconvenience.
kind: lesson
track: rust
block: C · Structure
order: 11
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: match compares a value against patterns and runs the first arm that fits. A pattern both tests the shape and binds names from inside it. Every arm must be covered, so adding a case to a type turns every incomplete match into a compile error.
faq:
  - question: Why must a match cover every case?
    answer: So that adding a variant to a type produces a list of every place that needs updating. Exhaustiveness is what converts a type change from a run-time surprise into a compile-time task list.
  - question: What is the underscore arm for?
    answer: It matches anything not already matched. It is useful for genuinely open sets like integers, and dangerous on enums, because it silently swallows variants added later.
  - question: What is the difference between match and if let?
    answer: if let is a match with one pattern and no exhaustiveness requirement. Use it when you care about a single case and have nothing to do in the others.
  - question: Why do I not need to write ref or an ampersand any more?
    answer: Match ergonomics. When you match on a reference, bindings become references automatically, so patterns read like the data rather than like the pointer to it.
  - question: Can a pattern test a condition as well as a shape?
    answer: Yes, with a guard — an if clause after the pattern. Guards are not counted by the exhaustiveness checker, so an arm with a guard never makes a match complete on its own.
---

A pattern does two things at once: it **tests the shape** and **binds names**
from inside the value.

```rust main.rs
#[derive(Debug)]
enum Message {
    Quit,
    Move { x: i32, y: i32 },
    Write(String),
    Colour(u8, u8, u8),
}

fn main() {
    let messages = vec![
        Message::Quit,
        Message::Move { x: 3, y: -1 },
        Message::Write(String::from("hello")),
        Message::Colour(255, 128, 0),
    ];

    for message in &messages {
        // One expression covers four different shapes of data.
        let text = match message {
            Message::Quit => String::from("quit"),
            Message::Move { x, y } => format!("move to {x},{y}"),
            Message::Write(text) => format!("write {text:?}"),
            Message::Colour(r, g, b) => format!("colour #{r:02x}{g:02x}{b:02x}"),
        };

        println!("{text}");
    }
}
```

```output
quit
move to 3,-1
write "hello"
colour #ff8000
```

On this page you will learn:

- every pattern form you will actually use
- how destructuring reaches inside nested values
- why exhaustiveness is the point
- the three shorthands: `if let`, `let else`, `while let`

## The pattern forms

:::syntax
```rust
1          // a literal
1..=5      // an inclusive range
"text"     // a string literal
n          // a binding: matches anything, names it `n`
_          // matches anything, binds nothing
1 | 2 | 3  // an or-pattern
Some(x)    // a variant, binding its payload
Point { x, y }    // a struct, binding its fields
Point { x, .. }   // ...ignoring the rest
(a, b)     // a tuple
n @ 1..=5  // bind AND test: `n` is the value, which must be 1 to 5
```
:::

```rust main.rs
fn classify(code: u16) -> &'static str {
    match code {
        200 => "ok",
        301 | 302 | 307 => "redirect",
        400..=499 => "client error",
        500..=599 => "server error",
        other if other < 100 => "not a status code",
        _ => "something else",
    }
}

fn main() {
    for code in [200, 302, 404, 503, 42, 700] {
        println!("{code} -> {}", classify(code));
    }
}
```

```output
200 -> ok
302 -> redirect
404 -> client error
503 -> server error
42 -> not a status code
700 -> something else
```

Note the fifth arm. `other if other < 100` is a **guard**: the pattern binds,
then the `if` decides.

:::warning
A guard is invisible to the exhaustiveness checker. The compiler cannot prove
an `if` covers anything, so an arm with a guard never completes a `match` on
its own. That is why the `_` arm above is still required.
:::

## Destructuring goes as deep as you like

```rust main.rs
#[derive(Debug)]
struct Point {
    x: i32,
    y: i32,
}

#[derive(Debug)]
struct Line {
    from: Point,
    to: Point,
    label: Option<String>,
}

fn main() {
    let line = Line {
        from: Point { x: 0, y: 0 },
        to: Point { x: 3, y: 4 },
        label: Some(String::from("diagonal")),
    };

    // Reach into two levels and pull out four names.
    match &line {
        Line {
            from: Point { x: 0, y: 0 },
            to: Point { x, y },
            label: Some(name),
        } => println!("{name}: from the origin to {x},{y}"),

        Line { from, to, label: None } => println!("unlabelled {from:?} -> {to:?}"),

        Line { label: Some(name), .. } => println!("{name}, somewhere"),
    }

    // Destructuring also works in `let`, where there is only one shape.
    let Line { from, to, .. } = line;
    println!("{from:?} {to:?}");
}
```

```output
diagonal: from the origin to 3,4
Point { x: 0, y: 0 } Point { x: 3, y: 4 }
```

The first arm matched a literal `Point { x: 0, y: 0 }` nested inside a field,
while binding `x` and `y` from another field and `name` from inside an
`Option`. That is one pattern.

## Binding and testing at once

`@` is for when you need the value *and* a constraint on it.

```rust main.rs
fn describe(port: u16) -> String {
    match port {
        0 => String::from("not a port"),
        // Most specific FIRST: 80 and 443 are inside 1..=1023, so the
        // range arm would otherwise swallow them and this arm never run.
        common @ (80 | 443 | 8080) => format!("{common} is a web port"),
        reserved @ 1..=1023 => format!("{reserved} is privileged"),
        other => format!("{other} is fine"),
    }
}

fn main() {
    for port in [0, 22, 443, 8080, 9000] {
        println!("{}", describe(port));
    }
}
```

```output
not a port
22 is privileged
443 is a web port
8080 is a web port
9000 is fine
```

Without `@` you would match the range and then have no name for the value.

## Match ergonomics

Older Rust needed `ref` and `&` in patterns. It does not any more, and this
trips people reading older material.

```rust main.rs
fn main() {
    let names = vec![String::from("api"), String::from("web")];

    // `names` is a Vec; `&names` iterates references.
    for name in &names {
        // `name` is a &String, and the pattern still reads like a String.
        match name.as_str() {
            "api" => println!("the api"),
            other => println!("something else: {other}"),
        }
    }

    let maybe = Some(String::from("present"));

    // Matching on a reference makes the bindings references automatically.
    match &maybe {
        Some(text) => println!("got {text}"),   // text is &String
        None => println!("nothing"),
    }

    // So `maybe` was never moved.
    println!("{maybe:?}");
}
```

```output
the api
something else: web
got present
Some("present")
```

Match on the value itself and the binding **moves**:

```rust-errors main.rs
fn main() {
    let maybe = Some(String::from("present"));

    match maybe {
        Some(text) => println!("got {text}"),
        None => println!("nothing"),
    }

    println!("{maybe:?}");
}
```

```output
error[E0382]: borrow of partially moved value: `maybe`
 --> main.rs:9:16
  |
5 |         Some(text) => println!("got {text}"),
  |              ---- value partially moved here
...
9 |     println!("{maybe:?}");
  |                ^^^^^ value borrowed here after partial move
  |
  = note: partial move occurs because value has type `String`, which does not implement the `Copy` trait
help: borrow this binding in the pattern to avoid moving the value
  |
5 |         Some(ref text) => println!("got {text}"),
  |              +++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

| You write | Bindings are | The value is |
| --- | --- | --- |
| `match &value` | references | borrowed |
| `match value` | owned | **moved** |
| `match value.as_str()` | `&str` | borrowed |

:::tip
Match on `&value` by default. You only want `match value` when you genuinely
intend to consume it — taking a `String` out of an `Option`, for instance.
:::

## The three shorthands

```rust main.rs
fn main() {
    let configured: Option<u16> = Some(8080);

    // if let: one pattern, no exhaustiveness.
    if let Some(port) = configured {
        println!("port {port}");
    }

    // let else: bind, or leave. The else branch must diverge.
    let Some(port) = configured else {
        println!("no port, stopping");
        return;
    };
    println!("continuing with {port}");

    // while let: loop while the pattern keeps matching.
    let mut queue = vec![1, 2, 3];
    while let Some(item) = queue.pop() {
        println!("popped {item}");
    }
    println!("queue is {}", if queue.is_empty() { "empty" } else { "not empty" });
}
```

```output
port 8080
continuing with 8080
popped 3
popped 2
popped 1
queue is empty
```

| Form | Use when |
| --- | --- |
| `match` | several cases matter, and you want exhaustiveness |
| `if let` | one case matters, nothing to do otherwise |
| `let else` | one case matters, and failing means leaving |
| `while let` | drain something until the pattern stops matching |

`let else` is the one worth adopting. It removes the rightward drift of nested
`if let` blocks, because the happy path stays at the outer level.

## Why it works

Exhaustiveness is not a courtesy check bolted onto `match`. It is the reason
`match` exists in this form.

The compiler builds the set of all possible values of the type, subtracts what
each arm covers, and errors if anything is left.

```text
Status = Queued | Running | Done | Cancelled

arm 1 covers  Queued            remaining: Running, Done, Cancelled
arm 2 covers  Running           remaining: Done, Cancelled
arm 3 covers  Done              remaining: Cancelled      ← error, with the name
```

That is why the error message tells you the **specific variant** you missed,
rather than just "add a default".

Three consequences, and the third is the one that pays:

| | |
| --- | --- |
| a pattern cannot read the wrong payload | the variant is named in the pattern |
| a missing case is a compile error | not a silent fallthrough |
| **adding a variant produces a task list** | every incomplete `match` is reported |

:::warning
A `_` arm opts out of the third. On an enum you control, prefer listing the
variants — then the next person to add one is told exactly where to go. Keep
`_` for genuinely open sets, like integers, where listing is impossible.
:::

And because a pattern is checked structurally rather than by running code,
there is no run-time cost to any of it. A `match` on an enum compiles to a jump
table or a compare — the same thing a hand-written `switch` would produce.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding `_ => ..` to every `match` | new variants are silently ignored | list the variants you control |
| `match value` when you need the value afterwards | it is moved | `match &value` |
| Expecting a guard to complete a match | guards are not counted | keep a real catch-all arm |
| `1..5` where you meant through 5 | one case short | `1..=5` in a pattern |
| Forgetting `..` in a struct pattern | every field must be named | `Point { x, .. }` |
| Writing `ref` from old tutorials | unnecessary since match ergonomics | match on `&value` and let bindings be references |
| A binding where you meant a constant | `Status => ..` matches everything and shadows | compare against a path, or use a literal |
| Nested `if let` three deep | rightward drift | `let else`, or a single `match` on a tuple |

## Practice

<details><summary>Parse a command into an enum, then handle every shape with one match.</summary>

```rust main.rs
#[derive(Debug)]
enum Command {
    Help,
    Deploy { env: String, dry_run: bool },
    Scale(String, u32),
    Unknown(String),
}

fn parse(line: &str) -> Command {
    let parts: Vec<&str> = line.split_whitespace().collect();

    // Matching on a SLICE of the parts: patterns can test length and content.
    match parts.as_slice() {
        ["help"] | [] => Command::Help,
        ["deploy", env] => Command::Deploy { env: env.to_string(), dry_run: false },
        ["deploy", env, "--dry-run"] => Command::Deploy { env: env.to_string(), dry_run: true },
        ["scale", service, count] => match count.parse() {
            Ok(n) => Command::Scale(service.to_string(), n),
            Err(_) => Command::Unknown(line.to_string()),
        },
        _ => Command::Unknown(line.to_string()),
    }
}

fn run(command: &Command) -> String {
    match command {
        Command::Help => String::from("usage: deploy <env> | scale <svc> <n>"),
        Command::Deploy { env, dry_run: true } => format!("would deploy to {env}"),
        Command::Deploy { env, dry_run: false } => format!("deploying to {env}"),
        Command::Scale(service, count) if *count == 0 => format!("refusing to scale {service} to 0"),
        Command::Scale(service, count) => format!("scaling {service} to {count}"),
        Command::Unknown(line) => format!("unknown: {line:?}"),
    }
}

fn main() {
    for line in ["help", "deploy prod", "deploy prod --dry-run", "scale api 3", "scale api 0", "wat"] {
        println!("{}", run(&parse(line)));
    }
}
```

```output
usage: deploy <env> | scale <svc> <n>
deploying to prod
would deploy to prod
scaling api to 3
refusing to scale api to 0
unknown: "wat"
```

Three decisions make this work:

- **`parts.as_slice()` lets a pattern test the argument count.** `["deploy",
  env]` matches exactly two words and binds the second, which replaces a length
  check and an index.
- **`dry_run: true` and `dry_run: false` are separate arms.** The literal is
  part of the pattern, so neither body needs an `if`.
- **The guard arm comes before the general one.** `count == 0` is checked
  first, and because arms are tried in order the second `Scale` arm handles
  everything else.

</details>

:::keypoints
- A pattern tests shape and binds names at the same time, as deep as you like.
- Every case must be covered — that is what turns adding a variant into a compile-time task list.
- Guards are not counted by the exhaustiveness checker, so they never complete a `match`.
- `@` binds a value and constrains it in one pattern.
- Match ergonomics mean `match &value` gives reference bindings; `ref` is no longer needed.
- `match value` **moves**; `match &value` borrows.
- `let else` keeps the happy path at the outer level instead of nesting `if let`.
:::
