---
title: "Rust error: cannot return reference to local (E0515)"
description: Why returning a reference to a local variable is impossible rather than merely unsafe, and the three ways to hand the value back instead.
kind: error
track: rust
slug: cannot-return-reference-to-local-variable
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: The function returned a reference to something it created itself. That value is dropped when the function returns, so the reference would point at freed stack memory. No lifetime annotation can fix it — return the owned value instead.
related:
  - borrowed-value-does-not-live-long-enough
  - missing-lifetime-specifier
faq:
  - question: Can a lifetime annotation fix this?
    answer: No, and that is what separates E0515 from E0106. An annotation describes where a reference came from; it cannot make a local variable survive the function that owns it.
  - question: Why is returning the owned value not slower?
    answer: Because moving it out is not a copy of the data. A String hands over its pointer, length and capacity, and the heap buffer is never touched.
  - question: What about returning a reference to a parameter?
    answer: That is fine. A parameter's data is owned by the caller and outlives the call, so a reference to it is valid after the function returns.
  - question: Why do string literals work when a String does not?
    answer: A literal lives in the binary, so it is 'static and outlives every function. A String is heap-allocated and owned by the function that made it.
  - question: Is Box the answer here?
    answer: Rarely. Box moves the value to the heap and returns ownership of it, which works, but returning the value directly does the same thing without the indirection.
---

The function returned a reference to something it created itself.

```rust-errors main.rs
fn main() {
    println!("{}", greeting());
}

fn greeting() -> &'static str {
    let text = String::from("hello");
    &text
}
```

```output
error[E0515]: cannot return reference to local variable `text`
 --> main.rs:7:5
  |
7 |     &text
  |     ^^^^^ returns a reference to data owned by the current function

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0515`.
```

## Why no annotation can help

This is the difference between E0515 and E0106, and it is worth being precise
about.

```text
E0106   the signature does not say WHICH INPUT the reference came from.
        An annotation supplies the missing information.

E0515   the reference came from NO INPUT. It points at a local.
        There is no information to supply. The value is gone.
```

When `greeting` returns, `text` is dropped and its buffer is freed. A reference
to it would point at memory the allocator has taken back.

```text
during the call     text ──► ptr ──► [ h e l l o ]
                    return value ──► (that same address)

after the call      text is dropped, buffer freed
                    return value ──► freed memory
```

:::warning
In C this compiles with at most a warning, and the caller reads whatever is at
that address. It often appears to work, because nothing has reused the memory
yet. Rust makes it unwritable instead.
:::

## Fix 1 · return the owned value

The right answer nearly every time.

```rust main.rs
fn main() {
    println!("{}", greeting());
}

fn greeting() -> String {
    String::from("hello")
}
```

```output
hello
```

This is **not** a copy. The `String` is moved out: its pointer, length and
capacity are handed to the caller and the heap buffer is never touched.

| Returning | What crosses the boundary |
| --- | --- |
| `String` | three words. The buffer stays where it is. |
| `Vec<T>` | three words, whatever the length |
| `&str` to a local | impossible — the local is gone |

:::tip
"Return owned" is not a compromise. Moving a `String` out costs the same three
words whether it holds four bytes or four megabytes.
:::

## Fix 2 · borrow from a parameter instead

If the data came from the caller, a reference is fine — the caller still owns
it.

```rust main.rs
fn main() {
    let sentence = String::from("deploy finished cleanly");

    println!("{}", first_word(&sentence));
    println!("{sentence}");
}

// Borrowed from the argument, which outlives the call.
fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(at) => &text[..at],
        None => text,
    }
}
```

```output
deploy
deploy finished cleanly
```

The distinction that matters:

| The reference points at | Valid after return |
| --- | --- |
| a local the function created | **no** — E0515 |
| data owned by a parameter | yes |
| a string literal | yes — it is `'static` |
| a `static` item | yes |

## Fix 3 · a literal, when the value is fixed

```rust main.rs
fn main() {
    println!("{}", banner());
    println!("{}", status(true));
}

// A literal lives in the binary, so &'static str is honest here.
fn banner() -> &'static str {
    "deploy tool"
}

fn status(ok: bool) -> &'static str {
    if ok { "green" } else { "red" }
}
```

```output
deploy tool
green
```

No allocation at all. This works precisely because nothing was created at run
time — the bytes are in the executable.

## The version that hides in a method

Same error, less obvious, because the local is built from `self`.

```rust-errors main.rs
struct Config {
    name: String,
    env: String,
}

impl Config {
    fn full_name(&self) -> &str {
        let combined = format!("{}-{}", self.name, self.env);
        &combined
    }
}

fn main() {
    let config = Config {
        name: String::from("api"),
        env: String::from("prod"),
    };
    println!("{}", config.full_name());
}
```

```output
error[E0515]: cannot return reference to local variable `combined`
 --> main.rs:9:9
  |
9 |         &combined
  |         ^^^^^^^^^ returns a reference to data owned by the current function

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0515`.
```

`format!` builds a **new** `String`. It is a local, no matter that its contents
came from `self`.

```rust main.rs
struct Config {
    name: String,
    env: String,
}

impl Config {
    // Built here, so owned by the caller.
    fn full_name(&self) -> String {
        format!("{}-{}", self.name, self.env)
    }

    // Not built here, so a reference is correct and free.
    fn name(&self) -> &str {
        &self.name
    }
}

fn main() {
    let config = Config {
        name: String::from("api"),
        env: String::from("prod"),
    };

    println!("{}", config.full_name());
    println!("{}", config.name());
}
```

```output
api-prod
api
```

The rule in one line: **if the method built it, return it. If the method found
it, lend it.**

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning `&local` from a function | E0515, which no annotation touches | return the value itself |
| Adding `'static` to the return type | the error stays, because the local is still a local | return `String` |
| Returning `&format!(...)` | `format!` makes a local every time | return the `String` |
| Assuming returning `String` copies the data | it moves three words | measure before optimising |
| Reaching for `Box<&str>` | boxes the reference, not the data | box nothing; return the owned value |
| Leaking with `Box::leak` to get `'static` | compiles, and the memory never comes back | only correct for genuinely program-long data |
| Returning a reference to a parameter and thinking it is the same bug | that case is fine | the caller owns it, so it outlives the call |

## The compiler's own explanation

```rust-explain
rustc --explain E0515
```

```output
A reference to a local variable was returned.

Erroneous code example:

    fn get_dangling_reference() -> &'static i32 {
        let x = 0;
        &x
    }

    use std::slice::Iter;
    fn get_dangling_iterator<'a>() -> Iter<'a, i32> {
        let v = vec![1, 2, 3];
        v.iter()
    }

Local variables, function parameters and temporaries are all dropped before
the end of the function body. A returned reference (or struct containing a
reference) to such a dropped value would immediately be invalid. Therefore
it is not allowed to return such a reference.

Consider returning a value that takes ownership of local data instead of
referencing it:

    use std::vec::IntoIter;

    fn get_integer() -> i32 {
        let x = 0;
        x
    }

    fn get_owned_iterator() -> IntoIter<i32> {
        let v = vec![1, 2, 3];
        v.into_iter()
    }
```
