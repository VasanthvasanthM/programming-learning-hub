---
title: Functions
description: Why the last line of a Rust function has no semicolon, the difference between a statement and an expression, and what a missing semicolon actually changes.
kind: lesson
track: rust
block: A · The basics
order: 3
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A function declares every parameter type and its return type. The last expression in the body is the return value, written without a semicolon. Adding that semicolon turns the expression into a statement, which evaluates to nothing and is the most common beginner error in Rust.
faq:
  - question: Why does the last line have no semicolon?
    answer: Because it is the return value. A semicolon turns an expression into a statement, and a statement produces no value, so the function would return the unit type instead.
  - question: Should I use return or leave the semicolon off?
    answer: Leave it off for the final value — that is idiomatic. Use return for early exits, where you are leaving before the end of the body.
  - question: Can two functions share a name with different parameters?
    answer: No. Rust has no function overloading. Give them different names, or take an enum or a generic parameter if the variants are genuinely one operation.
  - question: Do parameter types have to be written out?
    answer: Always, and so does the return type. Inference works inside a function body but never across a signature, which is what keeps compilation local and signatures honest.
  - question: What does a function with no return type return?
    answer: The unit type, written (). It is a real type with exactly one value and takes no space, so returning nothing and returning unit are the same thing.
---

Every parameter names its type. The return type follows `->`. The **last
expression** is the return value, with no semicolon.

```rust main.rs
fn main() {
    println!("{}", double(21));
    println!("{}", describe(5));
}

fn double(value: i32) -> i32 {
    value * 2        // no semicolon: this IS the return value
}

fn describe(count: i32) -> String {
    if count > 3 {
        return String::from("many");   // early exit needs `return`
    }

    String::from("few")                // the final value, no semicolon
}
```

```output
42
many
```

On this page you will learn:

- what a semicolon actually does to a line
- why the last expression is the return value
- when to use `return` and when not to
- what the unit type is

## Statements and expressions

This is the distinction the whole page rests on.

:::syntax
```text
EXPRESSION   evaluates to a value.          5 + 1     if x { 1 } else { 2 }
STATEMENT    does something, returns no value.    let x = 5;    x + 1;
```

A semicolon **turns an expression into a statement** and discards its value.
:::

So the famous beginner error is not about style:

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

One character. The function promised an `i32` and now returns nothing at all.

:::tip
Read the compiler's help on that error. It says *"remove this semicolon to
return this value"* and points at the exact character. It is the single most
helpful diagnostic Rust produces.
:::

## Blocks are expressions too

A `{ }` block evaluates to its last expression. That is why `if` can be
assigned.

```rust main.rs
fn main() {
    // A block as an expression.
    let total = {
        let base = 10;
        let bonus = 5;
        base + bonus          // the block's value
    };

    // `if` is an expression, so this needs no mutable variable.
    let label = if total > 10 { "high" } else { "low" };

    // So is `match`.
    let grade = match total {
        0..=9 => "low",
        10..=20 => "medium",
        _ => "high",
    };

    println!("{total} {label} {grade}");
}
```

```output
15 high medium
```

Compare that with the shape most languages force:

```text
other languages   let label;
                  if (total > 10) { label = "high"; } else { label = "low"; }

Rust              let label = if total > 10 { "high" } else { "low" };
```

The Rust version needs no mutable binding and cannot forget a branch.

:::warning
Both branches must produce the **same type**. `if x { 1 } else { "two" }` is a
type error, because the whole `if` has to have one type.
:::

## Returning nothing

A function with no `->` returns the **unit type**, written `()`.

```rust main.rs
fn main() {
    log("starting");

    let nothing = log("still nothing");

    println!("{nothing:?}");
    println!("unit takes {} bytes", size_of::<()>());
}

// No arrow, so this returns ().
fn log(message: &str) {
    println!("log: {message}");
}
```

```output
log: starting
log: still nothing
()
unit takes 0 bytes
```

`()` is a real type with exactly one value and zero size. "Returns nothing" and
"returns unit" are the same statement.

| Signature | Returns |
| --- | --- |
| `fn f()` | `()` |
| `fn f() -> ()` | `()`, written out — unusual |
| `fn f() -> i32` | an `i32`, from the last expression |
| `fn f() -> !` | never returns, e.g. it panics or loops forever |

## There is no overloading

```rust-errors main.rs
fn area(width: i32, height: i32) -> i32 {
    width * height
}

fn area(side: i32) -> i32 {
    side * side
}

fn main() {
    println!("{}", area(3, 4));
}
```

```output
error[E0428]: the name `area` is defined multiple times
 --> main.rs:5:1
  |
1 | fn area(width: i32, height: i32) -> i32 {
  | --------------------------------------- previous definition of the value `area` here
...
5 | fn area(side: i32) -> i32 {
  | ^^^^^^^^^^^^^^^^^^^^^^^^^ `area` redefined here
  |
  = note: `area` must be defined only once in the value namespace of this module

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0428`.
```

Two functions cannot share a name. Give them names that say what they do:

```rust main.rs
fn main() {
    println!("{}", rectangle_area(3, 4));
    println!("{}", square_area(3));

    // Or take a type that covers both cases.
    println!("{}", area(Shape::Rectangle { width: 3, height: 4 }));
    println!("{}", area(Shape::Square { side: 3 }));
}

enum Shape {
    Rectangle { width: i32, height: i32 },
    Square { side: i32 },
}

fn rectangle_area(width: i32, height: i32) -> i32 {
    width * height
}

fn square_area(side: i32) -> i32 {
    side * side
}

fn area(shape: Shape) -> i32 {
    match shape {
        Shape::Rectangle { width, height } => width * height,
        Shape::Square { side } => side * side,
    }
}
```

```output
12
9
12
9
```

:::note
Default parameter values do not exist either. The usual answers are a builder,
an options struct, or `Option<T>` parameters — all of which make the call site
say what it is doing.
:::

## Why it works

Rust is **expression-oriented**. Almost everything produces a value, and the
semicolon is the operator that throws one away.

```text
value * 2        an expression. Value: the product.
value * 2;       a statement.   Value: () — the product was discarded.
```

Once you see the semicolon as *discard this value*, three things stop being
special cases:

- the last line of a function has no semicolon because its value is wanted
- `if`, `match`, `loop` and `{}` can all be assigned, because all produce values
- a stray semicolon is a type error, not a style warning

And the reason signatures are never inferred is the same one that makes
lifetimes explicit: **every function is checked against its signature alone.**

| Consequence | Why it matters |
| --- | --- |
| a body can change without breaking callers | the signature did not change |
| functions compile independently | in any order, in parallel |
| a signature tells you everything | no need to read the implementation |

:::note
This is why Rust does not infer return types the way some languages do. It is
not a missing feature — it is the thing that makes the rest of the model work.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A semicolon on the final expression | E0308, expected a type, found `()` | remove it — the compiler points at the character |
| `return value;` on the last line | works, but is not idiomatic | drop both `return` and the semicolon |
| Branches of an `if` with different types | the `if` cannot have one type | make both branches the same type |
| Omitting a parameter type | signatures are never inferred | write every type out |
| Expecting overloading | E0428, defined multiple times | rename, or take an enum or generic |
| Looking for default parameter values | they do not exist | an options struct, a builder, or `Option<T>` |
| Expecting a `let` to produce a value | `let x = 5` is a statement | use a block expression instead |
| Forgetting `->` and then returning a value | the function returns `()` | add the return type |

## Practice

<details><summary>Write a function that validates input and returns early, with no mutable variables.</summary>

```rust main.rs
fn main() {
    for raw in ["8080", "99999", "abc", ""] {
        println!("{raw:?} -> {}", check_port(raw));
    }
}

fn check_port(raw: &str) -> String {
    // Early exits use `return`. They are leaving before the end of the body.
    if raw.is_empty() {
        return String::from("missing");
    }

    let parsed = match raw.parse::<u32>() {
        Ok(value) => value,
        Err(_) => return String::from("not a number"),
    };

    // `if` is an expression, so the final value needs no mutable variable
    // and no semicolon.
    if parsed > 65535 {
        String::from("out of range")
    } else {
        format!("ok: {parsed}")
    }
}
```

```output
"8080" -> ok: 8080
"99999" -> out of range
"abc" -> not a number
"" -> missing
```

Three decisions make this work:

- **`return` only for early exits.** Two of them, both leaving before the body
  is done. The final value is an expression instead.
- **`match` is an expression that can `return` from inside a branch.** That is
  how the parse failure leaves the function without a mutable flag.
- **No `let mut` anywhere.** Every value is produced by an expression, which is
  what expression-orientation buys you.

</details>

:::keypoints
- Every parameter type and the return type are written out. Signatures are never inferred.
- The last expression in a body is the return value, and it carries no semicolon.
- A semicolon turns an expression into a statement and **discards its value**.
- `if`, `match`, `loop` and plain `{}` blocks are all expressions and can be assigned.
- All branches of an `if` must have the same type.
- A function with no `->` returns `()`, a real zero-sized type.
- There is no function overloading and no default parameters. Rename, or take an enum.
:::
