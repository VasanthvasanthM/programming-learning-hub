---
title: Control flow
description: Why if is an expression and needs no parentheses, how loop returns a value, and what labelled breaks do that a flag variable should not have to.
kind: lesson
track: rust
block: A · The basics
order: 4
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Rust has if, loop, while and for, and the first two produce values. There are no parentheses around conditions and the condition must be a real bool. loop with break value is how you return a result from a retry, and labelled breaks exit an outer loop directly.
faq:
  - question: Why can I not use a number as a condition?
    answer: Because a condition must be a bool, with no implicit truthiness. A zero is not false and an empty string is not false, so the comparison has to be written out.
  - question: What is the point of loop when while exists?
    answer: loop is the only one that can produce a value with break, and the compiler knows it runs at least once. Use it for retries and for anything whose exit condition is in the middle.
  - question: How do I break out of two loops at once?
    answer: Label the outer loop with a tick name and break to that label. It replaces the flag variable that other languages force you to write.
  - question: Is for in Rust the same as a C for loop?
    answer: No. Rust's for always iterates something — a range or a collection. There is no three-part header, and a range is written start..end or start..=end.
  - question: Why does my for loop consume the collection?
    answer: Because for x in items moves it. Write &items to borrow, or &mut items to borrow mutably, and the collection survives the loop.
---

`if` and `loop` produce **values**. There are no parentheses around conditions,
and a condition must be a real `bool`.

```rust main.rs
fn main() {
    let count = 7;

    // if is an expression: no parentheses, and it has a value.
    let size = if count > 5 { "big" } else { "small" };

    // loop is an expression too: `break` carries the value out.
    let mut tries = 0;
    let result = loop {
        tries += 1;
        if tries == 3 {
            break tries * 10;
        }
    };

    println!("{size}, settled on {result} after {tries} tries");
}
```

```output
big, settled on 30 after 3 tries
```

On this page you will learn:

- why a condition must be a `bool`
- which loop to reach for, and why `loop` exists
- how `break` returns a value
- what labelled breaks replace

## Conditions are bools, with no exceptions

```rust-errors main.rs
fn main() {
    let count = 7;

    if count {
        println!("truthy?");
    }
}
```

```output
error[E0308]: mismatched types
 --> main.rs:4:8
  |
4 |     if count {
  |        ^^^^^ expected `bool`, found integer

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

No implicit truthiness. A zero is not false, an empty `String` is not false,
and `None` is not false.

```rust main.rs
fn main() {
    let count = 0;
    let name = String::from("");
    let maybe: Option<i32> = None;

    // Each check says what it actually means.
    if count == 0 { println!("count is zero"); }
    if name.is_empty() { println!("name is empty"); }
    if maybe.is_none() { println!("nothing there"); }

    // No parentheses, and braces are never optional.
    if count < 5 && name.is_empty() {
        println!("both");
    }
}
```

```output
count is zero
name is empty
nothing there
both
```

:::note
Braces are mandatory even for one line. That removes the whole class of bug
where adding a second statement to an unbraced `if` silently changes the
control flow.
:::

## The three loops

| Loop | Use it when | Produces a value |
| --- | --- | --- |
| `loop` | it must run at least once, or the exit is in the middle | **yes**, via `break value` |
| `while cond` | the condition is checked before each pass | no |
| `for x in thing` | you are walking a range or a collection | no |

```rust main.rs
fn main() {
    // for over a range. The end is exclusive unless you write ..=
    for n in 1..4 {
        print!("{n} ");
    }
    println!();

    for n in 1..=3 {
        print!("{n} ");
    }
    println!();

    // for over a collection, borrowed so it survives.
    let items = vec!["api", "web", "worker"];
    for item in &items {
        print!("{item} ");
    }
    println!();
    println!("still have {} items", items.len());

    // with the index, when you genuinely need it
    for (index, item) in items.iter().enumerate() {
        print!("{index}:{item} ");
    }
    println!();

    // while, for a condition checked up front
    let mut remaining = 3;
    while remaining > 0 {
        print!("{remaining} ");
        remaining -= 1;
    }
    println!();
}
```

```output
1 2 3
1 2 3
api web worker
still have 3 items
0:api 1:web 2:worker
3 2 1
```

There is no three-part `for (i = 0; i < n; i++)` header. A `for` always
iterates something.

:::warning
`for item in items` **moves** the collection. Use `&items` to borrow it, or
`&mut items` to change each item. This is the ownership rule from block B, and
it is the most common surprise in a loop header.
:::

## loop returns a value

This is the one most languages cannot express.

```rust main.rs
fn main() {
    let mut attempt = 0;

    // A retry that produces its result.
    let connection = loop {
        attempt += 1;

        match try_connect(attempt) {
            Some(handle) => break handle,
            None => println!("attempt {attempt} failed"),
        }

        if attempt >= 5 {
            break String::from("gave up");
        }
    };

    println!("{connection}");
}

fn try_connect(attempt: u32) -> Option<String> {
    if attempt == 3 {
        Some(format!("connected on attempt {attempt}"))
    } else {
        None
    }
}
```

```output
attempt 1 failed
attempt 2 failed
connected on attempt 3
```

The alternative in other languages is a mutable variable declared before the
loop and assigned inside it. `break value` removes the variable and the
uncertainty about whether it was ever set.

## Labelled breaks

When the thing you want to leave is the **outer** loop.

```rust main.rs
fn main() {
    let grid = vec![
        vec![1, 2, 3],
        vec![4, 5, 6],
        vec![7, 8, 9],
    ];

    let target = 5;

    // The label goes on the loop you want to leave.
    let found = 'search: loop {
        for (row_index, row) in grid.iter().enumerate() {
            for (column_index, value) in row.iter().enumerate() {
                if *value == target {
                    break 'search Some((row_index, column_index));
                }
            }
        }
        break 'search None;
    };

    println!("{found:?}");
}
```

```output
Some((1, 1))
```

A label can also be applied to `continue`:

```rust main.rs
fn main() {
    'rows: for row in 1..4 {
        for column in 1..4 {
            if column == 2 {
                // Skip to the next ROW, not the next column.
                continue 'rows;
            }
            println!("row {row}, column {column}");
        }
    }
}
```

```output
row 1, column 1
row 2, column 1
row 3, column 1
```

:::tip
A labelled break replaces the `found` flag that other languages make you
declare, check in the outer condition, and reset. Fewer variables, and the
intent is on the line that does it.
:::

## if let, for one pattern

Full pattern matching has its own lesson. One shape is worth knowing now.

```rust main.rs
fn main() {
    let configured: Option<u16> = Some(8080);
    let missing: Option<u16> = None;

    // Instead of a match with a `_ => {}` arm you do not care about.
    if let Some(port) = configured {
        println!("port {port}");
    }

    // With an else branch.
    if let Some(port) = missing {
        println!("port {port}");
    } else {
        println!("no port configured");
    }

    // let else: bind, or leave. The else branch must diverge.
    let Some(port) = configured else {
        println!("cannot continue");
        return;
    };

    println!("carrying on with {port}");
}
```

```output
port 8080
no port configured
carrying on with 8080
```

## Why it works

Making `if` and `loop` expressions is not a convenience. It removes a category
of bug.

```text
statement style   let label;                      // declared, not set
                  if (x) { label = "a"; }         // one branch assigns
                  print(label);                   // ...and the other?

expression style  let label = if x { "a" } else { "b" };
                  // cannot compile unless BOTH branches produce a value
```

The compiler checks that every path produces the type the binding needs. A
missing `else` is a type error rather than an uninitialised read.

Three rules work together to make that reliable:

| Rule | What it prevents |
| --- | --- |
| conditions must be `bool` | `if (x = 5)` and truthiness surprises |
| braces are mandatory | the dangling-else and the misleading indent |
| all branches share one type | half-assigned bindings |

:::note
The `bool` requirement also explains why there is no `++`. An expression whose
value is a side effect fits badly in a language where expressions are how you
build values.
:::

And `loop` exists as its own keyword, rather than as `while true`, because the
compiler treats it differently: it knows the body runs at least once, and that a
`loop` with no `break` never returns at all. That is what lets `break value`
have a type.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `if (condition)` with parentheses | compiles, with an unused-parens warning | drop them |
| Using a number or `Option` as a condition | E0308, expected `bool` | write the comparison out |
| `for item in items` when you need `items` afterwards | the collection is moved | `&items` or `&mut items` |
| Expecting `1..5` to include 5 | one short | `1..=5` |
| A flag variable to break two loops | extra state to get wrong | label the outer loop and `break 'label` |
| `while true` | works, but the compiler cannot reason about it | `loop` |
| `break value` out of a `for` or `while` | only `loop` can produce a value | restructure as `loop`, or collect the result |
| Omitting braces for a single statement | not allowed | braces are always required |

## Practice

<details><summary>Retry an operation, return its value from the loop, and bail out of a nested search.</summary>

```rust main.rs
fn main() {
    // A retry whose result comes out of the loop itself.
    let mut attempt = 0;
    let outcome = loop {
        attempt += 1;
        if let Some(value) = fetch(attempt) {
            break Ok(value);
        }
        if attempt >= 4 {
            break Err(format!("failed after {attempt} attempts"));
        }
    };

    match outcome {
        Ok(value) => println!("got {value}"),
        Err(message) => println!("{message}"),
    }

    // A nested search that leaves both loops at once.
    let names = vec![vec!["api", "web"], vec!["worker", "cron"]];

    let position = 'outer: {
        for (group, members) in names.iter().enumerate() {
            for (index, member) in members.iter().enumerate() {
                if *member == "worker" {
                    break 'outer Some((group, index));
                }
            }
        }
        None
    };

    println!("{position:?}");
}

fn fetch(attempt: u32) -> Option<String> {
    if attempt == 2 { Some(String::from("payload")) } else { None }
}
```

```output
got payload
Some((1, 0))
```

Three decisions make this work:

- **`break Ok(..)` and `break Err(..)` both leave the loop with a value.** No
  mutable `result` declared before the loop, and no doubt that it was set.
- **The label is on a labelled block, not a loop.** `'outer: { .. }` is a block
  you can `break` out of with a value, which is the tidiest form of this
  pattern.
- **`if let` replaces a `match` with a branch we do not care about.** One
  pattern is all that is being tested.

</details>

:::keypoints
- `if` and `loop` are expressions and produce values; `while` and `for` do not.
- Conditions must be `bool`. There is no truthiness and no implicit conversion.
- Braces are always required, and conditions take no parentheses.
- `for x in items` **moves** the collection; use `&items` or `&mut items`.
- Ranges exclude the end unless written `..=`.
- `break value` is how a retry returns its result without a pre-declared variable.
- Label a loop or a block to break out of an outer one, instead of keeping a flag.
:::
