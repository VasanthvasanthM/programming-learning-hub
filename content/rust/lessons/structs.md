---
title: Structs
description: How to define a struct and give it methods, what the three forms of self actually mean, and why Rust separates data from behaviour instead of having classes.
kind: lesson
track: rust
block: C · Structure
order: 9
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A struct groups named fields. Methods go in a separate impl block, not inside the struct. The first parameter decides what a method may do — &self reads, &mut self writes, and self consumes the value. There is no inheritance.
faq:
  - question: Why are methods in a separate impl block?
    answer: Because data and behaviour are different concerns. One struct can have several impl blocks, including ones that implement traits, and the field list stays readable as a description of the data.
  - question: What is the difference between self, &self and &mut self?
    answer: self takes ownership and consumes the value, &self borrows it for reading, and &mut self borrows it for writing. They are the ownership rules applied to the receiver.
  - question: What is an associated function?
    answer: A function in an impl block with no self parameter, called with a double colon. new is the usual example, and it is a convention rather than a keyword.
  - question: Why can I not print my struct?
    answer: Because printing is opt-in. Add derive Debug and print with the question-mark format, or implement Display when you want prose output for users.
  - question: Does Rust have inheritance?
    answer: No. A struct cannot extend another struct. Shared behaviour comes from traits, and shared data comes from holding another struct as a field.
---

A struct groups named fields. Methods live in a separate `impl` block.

```rust main.rs
#[derive(Debug)]
struct Server {
    name: String,
    port: u16,
    healthy: bool,
}

impl Server {
    // An associated function: no self, called with ::
    fn new(name: &str, port: u16) -> Server {
        Server {
            name: name.to_string(),
            port,
            healthy: true,
        }
    }

    // A method: takes &self, so it reads.
    fn address(&self) -> String {
        format!("{}:{}", self.name, self.port)
    }
}

fn main() {
    let api = Server::new("api", 8080);

    println!("{}", api.address());
    println!("healthy: {}", api.healthy);
    println!("{api:?}");
}
```

```output
api:8080
healthy: true
Server { name: "api", port: 8080, healthy: true }
```

On this page you will learn:

- the three forms of `self`, and what each permits
- field init shorthand and struct update syntax
- the other two kinds of struct
- why there is no inheritance

## The three forms of self

This is the ownership model applied to the receiver, and nothing more.

:::syntax
```rust
fn read(&self)            // borrows. Many at once. Cannot change anything.
fn change(&mut self)      // borrows mutably. One at a time. Can change fields.
fn consume(self)          // takes ownership. The caller's value is gone.
```
:::

```rust main.rs
#[derive(Debug)]
struct Counter {
    label: String,
    value: i32,
}

impl Counter {
    fn new(label: &str) -> Counter {
        Counter { label: label.to_string(), value: 0 }
    }

    // Reads only.
    fn describe(&self) -> String {
        format!("{} = {}", self.label, self.value)
    }

    // Writes, so &mut self.
    fn bump(&mut self) {
        self.value += 1;
    }

    // Consumes: the Counter is gone afterwards.
    fn into_label(self) -> String {
        self.label
    }
}

fn main() {
    let mut counter = Counter::new("requests");

    counter.bump();
    counter.bump();

    println!("{}", counter.describe());

    // This MOVES the counter. Nothing may use it afterwards.
    let label = counter.into_label();
    println!("label was {label}");
}
```

```output
requests = 2
label was requests
```

Use the wrong one and the compiler says exactly which:

```rust-errors main.rs
struct Counter {
    value: i32,
}

impl Counter {
    // Claims to only read, but writes.
    fn bump(&self) {
        self.value += 1;
    }
}

fn main() {
    let counter = Counter { value: 0 };
    counter.bump();
}
```

```output
error[E0594]: cannot assign to `self.value`, which is behind a `&` reference
 --> main.rs:8:9
  |
8 |         self.value += 1;
  |         ^^^^^^^^^^^^^^^ `self` is a `&` reference, so it cannot be written to
  |
help: consider changing this to be a mutable reference
  |
7 |     fn bump(&mut self) {
  |              +++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0594`.
```

| Receiver | Caller keeps the value | May change fields | Naming convention |
| --- | --- | --- | --- |
| `&self` | yes | no | `len`, `address`, `is_ready` |
| `&mut self` | yes | **yes** | `push`, `bump`, `set_port` |
| `self` | **no** | yes | `into_label`, `into_parts` |

:::tip
The `into_` prefix is a real convention: it tells a reader at the call site
that the value is about to be consumed. `to_` means a copy is made, and `as_`
means a cheap view.
:::

## Shorthand worth knowing

```rust main.rs
#[derive(Debug)]
struct Config {
    host: String,
    port: u16,
    retries: u32,
    verbose: bool,
}

fn main() {
    let port = 8080;
    let host = String::from("localhost");

    // Field init shorthand: `port,` instead of `port: port,`
    let base = Config {
        host,
        port,
        retries: 3,
        verbose: false,
    };

    println!("{base:?}");
    println!("retries: {}", base.retries);

    // Struct update syntax: take the rest from another value.
    let verbose = Config {
        verbose: true,
        ..base
    };

    println!("{verbose:?}");
    println!("{} on port {}", verbose.host, verbose.port);
    println!("verbose: {}", verbose.verbose);
}
```

```output
Config { host: "localhost", port: 8080, retries: 3, verbose: false }
retries: 3
Config { host: "localhost", port: 8080, retries: 3, verbose: true }
localhost on port 8080
verbose: true
```

:::warning
`..base` **moves** any field that is not `Copy`. After building `verbose`, the
`host` String has moved out of `base` and `base` can no longer be used as a
whole. Put `..base.clone()` if you need both.
:::

## Tuple structs and unit structs

```rust main.rs
// A tuple struct: fields by position, no names.
#[derive(Debug)]
struct Port(u16);

#[derive(Debug)]
struct Point(i32, i32);

// A unit struct: no fields at all.
#[derive(Debug)]
struct Marker;

fn main() {
    let port = Port(8080);
    let origin = Point(0, 0);
    let marker = Marker;

    println!("{} {:?} {:?}", port.0, origin, marker);
    println!("{} {}", origin.0, origin.1);

    // The real reason tuple structs exist: a distinct TYPE for a number.
    println!("{}", connect(Port(443)));
}

fn connect(port: Port) -> String {
    format!("connecting on {}", port.0)
}
```

```output
8080 Point(0, 0) Marker
0 0
connecting on 443
```

A tuple struct with one field is called a **newtype**, and it is how you stop a
port number being passed where a user id belongs:

```rust-errors main.rs
struct Port(u16);
struct UserId(u16);

fn connect(port: Port) -> String {
    format!("connecting on {}", port.0)
}

fn main() {
    println!("{}", connect(UserId(443)));
}
```

```output
error[E0308]: mismatched types
 --> main.rs:9:28
  |
9 |     println!("{}", connect(UserId(443)));
  |                    ------- ^^^^^^^^^^^ expected `Port`, found `UserId`
  |                    |
  |                    arguments to this function are incorrect
  |
note: function defined here
 --> main.rs:4:4
  |
4 | fn connect(port: Port) -> String {
  |    ^^^^^^^ ----------

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

Both are a `u16` underneath, and the compiler still refuses. That is the whole
point.

| Kind | Written | Use for |
| --- | --- | --- |
| named-field struct | `struct S { a: i32 }` | most data |
| tuple struct | `struct S(i32, i32)` | a pair whose field names add nothing |
| newtype | `struct S(i32)` | giving a primitive a distinct type |
| unit struct | `struct S;` | a type with no data, usually for a trait impl |

## Printing a struct

Printing is **opt in**, which surprises people.

```rust-errors main.rs
struct Server {
    name: String,
}

fn main() {
    let api = Server { name: String::from("api") };
    println!("{api}");
}
```

```output
error[E0277]: `Server` doesn't implement `std::fmt::Display`
 --> main.rs:7:15
  |
7 |     println!("{api}");
  |               ^^^^^ `Server` cannot be formatted with the default formatter
  |
help: the trait `std::fmt::Display` is not implemented for `Server`
 --> main.rs:1:1
  |
1 | struct Server {
  | ^^^^^^^^^^^^^
  = note: in format strings you may be able to use `{:?}` (or `{:#?}` for pretty-print) instead

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

```rust main.rs
use std::fmt;

#[derive(Debug)]
struct Server {
    name: String,
    port: u16,
}

// Display is for output a USER reads. It is never derived.
impl fmt::Display for Server {
    fn fmt(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
        write!(formatter, "{} on port {}", self.name, self.port)
    }
}

fn main() {
    let api = Server { name: String::from("api"), port: 8080 };

    println!("{api}");        // Display
    println!("{api:?}");      // Debug, from the derive
    println!("{api:#?}");     // Debug, pretty-printed
}
```

```output
api on port 8080
Server { name: "api", port: 8080 }
Server {
    name: "api",
    port: 8080,
}
```

| Format | Trait | Derived | For |
| --- | --- | --- | --- |
| `{}` | `Display` | **never** | output a user reads |
| `{:?}` | `Debug` | `#[derive(Debug)]` | developers, logs, tests |
| `{:#?}` | `Debug` | same derive | the same, one field per line |

## Why it works

Rust separates **what data a type holds** from **what it can do**, and keeps
inheritance out of both.

A struct declaration is therefore exactly a description of memory:

```text
struct Server {        Server is 32 bytes:
    name: String,        0..24   the String's ptr, len, cap
    port: u16,          24..26   the port
    healthy: bool,      26..27   the flag
}                       27..32   padding
```

No vtable pointer, no header, no hidden fields. A `struct` with the same fields
as a C struct has the same layout when you ask for it.

Three things follow from having no inheritance:

| Instead of | Rust uses | Why it is better here |
| --- | --- | --- |
| extending a base class | a field holding that struct | no ambiguity about what you inherited |
| overriding a method | a trait implementation | the signature is written down |
| an abstract base class | a trait | a type can implement many |
| a protected field | a module-private field | visibility is per module, not per hierarchy |

:::note
The fragile base class problem — where changing a parent breaks children in
ways nobody predicted — cannot happen, because there are no parents. Shared
behaviour is a trait a type opts into, and opting in is visible at the `impl`.
:::

Several `impl` blocks for one struct are allowed and normal. The inherent
methods go in one, and each trait implementation gets its own.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing methods inside the `struct` braces | a parse error | methods go in `impl` |
| `&self` on a method that writes | E0594, cannot assign | use `&mut self` |
| Calling a method after a `self` method consumed the value | E0382, use of moved value | reorder, or take `&self` |
| `println!("{thing}")` on your own struct | E0277, `Display` is not implemented | `{:?}` with `#[derive(Debug)]` |
| Expecting `#[derive(Display)]` to exist | it does not | implement `fmt::Display` by hand |
| Using `..base` and then using `base` | non-`Copy` fields moved out | `..base.clone()`, or build in the other order |
| Looking for inheritance | there is none | hold the other struct as a field; share behaviour with traits |
| Forgetting `let mut` before calling a `&mut self` method | cannot borrow as mutable | the binding itself must be mutable |

## Practice

<details><summary>Build a type with all three receivers, and prove which calls end its life.</summary>

```rust main.rs
#[derive(Debug)]
struct Report {
    title: String,
    lines: Vec<String>,
}

impl Report {
    fn new(title: &str) -> Report {
        Report { title: title.to_string(), lines: Vec::new() }
    }

    // Writes: &mut self.
    fn add(&mut self, line: &str) {
        self.lines.push(line.to_string());
    }

    // Reads: &self. Can be called any number of times.
    fn summary(&self) -> String {
        format!("{} ({} lines)", self.title, self.lines.len())
    }

    // Consumes: self. This is the last thing you may call.
    fn into_lines(self) -> Vec<String> {
        self.lines
    }
}

fn main() {
    let mut report = Report::new("nightly");

    report.add("checks passed");
    report.add("artefacts uploaded");

    // &self, so these do not interfere with each other.
    println!("{}", report.summary());
    println!("{}", report.summary());

    // self: the Report is consumed here and cannot be used again.
    let lines = report.into_lines();

    for line in &lines {
        println!("- {line}");
    }
}
```

```output
nightly (2 lines)
nightly (2 lines)
- checks passed
- artefacts uploaded
```

Three decisions make this work:

- **`add` takes `&mut self`, so `report` must be `let mut`.** The binding's
  mutability and the method's receiver have to agree.
- **`summary` takes `&self`, so it can be called twice.** A `self` receiver
  there would make the first call the last.
- **`into_lines` goes last, and its name says so.** It returns the `Vec` by
  moving it out — no copy — and ends the `Report`.

</details>

:::keypoints
- A struct declares named fields; methods go in a separate `impl` block.
- `&self` reads, `&mut self` writes, `self` consumes — the ownership rules applied to the receiver.
- An associated function has no `self` and is called with `::`. `new` is a convention, not a keyword.
- Field init shorthand drops `port: port`; `..base` fills the rest and **moves** non-`Copy` fields.
- A newtype gives a primitive a distinct type, and the compiler enforces it.
- Printing is opt-in: `#[derive(Debug)]` for `{:?}`, and `Display` written by hand for `{}`.
- There is no inheritance. Hold a struct as a field for data, use a trait for behaviour.
:::
