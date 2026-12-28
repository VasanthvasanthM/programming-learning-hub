---
title: Deriving traits
description: What the derive attribute actually writes, the field-by-field rule every derived impl follows, and the two surprises it holds: sort order and silent bounds.
kind: lesson
track: rust
block: D · Traits
order: 17
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: The derive attribute writes a trait implementation for you at compile time, built from the fields of your type. Every derived impl works field by field, so each field must implement the trait as well. What you get is an ordinary impl block you could have written by hand.
related:
  - traits
  - generics
  - structs
faq:
  - question: What does derive actually generate?
    answer: An ordinary impl block, written by a macro before type checking. There is nothing special about the result: a derived Clone is the same code you would write yourself, visiting each field in turn.
  - question: Why does the compiler say my field does not implement Debug?
    answer: Because a derived impl is field by field. Debug on the struct prints every field, so every field needs its own Debug. The compiler names the field and suggests deriving it there too.
  - question: Does field order matter?
    answer: For Ord and PartialOrd, yes, and it is easy to miss. Comparison goes field by field in declaration order, so the first field decides most comparisons. Reordering fields silently changes how values sort.
  - question: Why can I not call clone on my generic struct?
    answer: Because deriving Clone on a generic type adds a hidden bound requiring every type parameter to be Clone. If the type you put inside is not Clone, the whole struct is not either. Write the impl by hand to avoid the bound.
  - question: When should I write the impl by hand instead?
    answer: When field-by-field is the wrong behaviour. Equality that ignores a cache field, ordering that is not declaration order, or a Debug that must not print a secret all need a hand-written impl.
---

`#[derive(...)]` writes the implementation for you, from the **fields** of your
type.

```rust main.rs
// Four traits, four implementations, zero lines of body.
#[derive(Debug, Clone, PartialEq, Default)]
struct Deploy {
    service: String,
    version: u32,
    dry_run: bool,
}

fn main() {
    let job = Deploy {
        service: String::from("api"),
        version: 4,
        dry_run: false,
    };

    // Debug
    println!("{job:?}");

    // Clone
    let copy = job.clone();

    // PartialEq
    println!("equal: {}", job == copy);

    // Default
    println!("{:?}", Deploy::default());
}
```

```output
Deploy { service: "api", version: 4, dry_run: false }
equal: true
Deploy { service: "", version: 0, dry_run: false }
```

One attribute line replaced four `impl` blocks.

On this page you will learn:

- which traits can be derived, and what each generated impl does
- the field rule that explains every derive error you will hit
- why sort order depends on the order you declared your fields in
- the hidden bound `derive` adds to a generic type

## The shape

:::syntax
```rust
#[derive(Debug, Clone, PartialEq)]     // above the type, comma separated
struct Deploy {
    service: String,
}
```

An attribute on the type. The traits are written in any order.
:::

| Derive | What the generated impl does | Needs |
| --- | --- | --- |
| `Debug` | prints every field by name, via `{:?}` | `Debug` on each field |
| `Clone` | clones every field | `Clone` on each field |
| `Copy` | makes the type copy on assignment | `Clone`, and `Copy` on each field |
| `PartialEq` | compares every field with `==` | `PartialEq` on each field |
| `Eq` | marker only, no methods | `PartialEq` |
| `PartialOrd` | compares field by field, in declaration order | `PartialEq`, and `PartialOrd` on each field |
| `Ord` | the same, as a total order | `Eq` and `PartialOrd` |
| `Hash` | hashes every field | `Hash` on each field |
| `Default` | each field's own default value | `Default` on each field |

:::note
That right-hand column is the whole model. A derived impl visits the fields, so
whatever it needs of the type, it needs of every field.
:::

## Debug, and its two formats

`Debug` is the one you will use most, and it has a second form worth knowing.

```rust main.rs
#[derive(Debug)]
struct Deploy {
    service: String,
    version: u32,
    tags: Vec<String>,
}

fn main() {
    let job = Deploy {
        service: String::from("api"),
        version: 4,
        tags: vec![String::from("prod"), String::from("eu")],
    };

    println!("{} v{} ({} tags)", job.service, job.version, job.tags.len());

    // One line. For a log file.
    println!("{job:?}");

    // Indented. For reading.
    println!("{job:#?}");
}
```

```output
api v4 (2 tags)
Deploy { service: "api", version: 4, tags: ["prod", "eu"] }
Deploy {
    service: "api",
    version: 4,
    tags: [
        "prod",
        "eu",
    ],
}
```

Same data, two shapes. `{:?}` is for one log line; `{:#?}` is for a terminal
you are reading with your eyes.

:::tip
`#[derive(Debug)]` is the single highest-value line in Rust. Put it on
every struct and enum you write, before you need it — most test failure output
and most of `dbg!` depends on it.
:::

## Every field must implement it too

Here is the field rule as an error.

```rust-errors main.rs
// A field type with no Debug of its own.
struct Secret;

#[derive(Debug)]
struct Deploy {
    service: String,
    token: Secret,
}

fn main() {
    let job = Deploy {
        service: String::from("api"),
        token: Secret,
    };

    println!("{job:?}");
}
```

```output
error[E0277]: `Secret` doesn't implement `Debug`
 --> main.rs:7:5
  |
4 | #[derive(Debug)]
  |          ----- in this derive macro expansion
...
7 |     token: Secret,
  |     ^^^^^^^^^^^^^ the trait `Debug` is not implemented for `Secret`
  |
help: consider annotating `Secret` with `#[derive(Debug)]`
  |
2 + #[derive(Debug)]
3 | struct Secret;
  |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

Notice what the diagnostic points at: not the `println!`, but the **field**,
with `in this derive macro expansion` above it. The derive is where the
requirement came from.

Two fixes, and they are not interchangeable:

| Fix | When |
| --- | --- |
| derive `Debug` on `Secret` too | it is your type and printing it is fine |
| write `Debug` for `Deploy` by hand | the field must never be printed |

That second row is a real case. A derived `Debug` prints every field, including
the one holding a token.

## Ordering follows declaration order

This is the surprise. Derived comparison goes field by field, **top to bottom**.

```rust main.rs
// Same two fields. Declared in a different order.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct MajorFirst {
    major: u32,
    minor: u32,
}

#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct MinorFirst {
    minor: u32,
    major: u32,
}

fn main() {
    // Version 1.9 and version 2.0, both ways round.
    let mut a = vec![
        MajorFirst { major: 2, minor: 0 },
        MajorFirst { major: 1, minor: 9 },
    ];
    a.sort();
    println!("{a:?}");

    let mut b = vec![
        MinorFirst { minor: 0, major: 2 },
        MinorFirst { minor: 9, major: 1 },
    ];
    b.sort();
    println!("{b:?}");
}
```

```output
[MajorFirst { major: 1, minor: 9 }, MajorFirst { major: 2, minor: 0 }]
[MinorFirst { minor: 0, major: 2 }, MinorFirst { minor: 9, major: 1 }]
```

The same two versions, sorted into opposite orders. Nothing differs but the
order the fields were written in.

```text
MajorFirst   compare major; only if equal, compare minor   -> 1.9 before 2.0
MinorFirst   compare minor; only if equal, compare major   -> 2.0 before 1.9
```

:::warning
A derived `Ord` is a claim about your field order. Moving a field up a struct is
then a behaviour change, not a tidy-up — and nothing in the diff says so. If the
ordering matters, write `Ord` by hand and the intent is on the page.
:::

## On a generic type, derive adds a bound

The last surprise, and the one that produces the strangest error message.

```rust-errors main.rs
#[derive(Clone)]
struct Wrapper<T> {
    value: T,
}

// No Clone of its own.
struct Secret;

fn main() {
    let held = Wrapper { value: Secret };

    let copy = held.clone();

    println!("{}", size_of_val(&copy.value));
}
```

```output
error[E0599]: the method `clone` exists for struct `Wrapper<Secret>`, but its trait bounds were not satisfied
  --> main.rs:12:21
   |
 2 | struct Wrapper<T> {
   | ----------------- method `clone` not found for this struct because it doesn't satisfy `Wrapper<Secret>: Clone`
...
 7 | struct Secret;
   | ------------- doesn't satisfy `Secret: Clone`
...
12 |     let copy = held.clone();
   |                     ^^^^^ method cannot be called on `Wrapper<Secret>` due to unsatisfied trait bounds
   |
note: trait bound `Secret: Clone` was not satisfied
  --> main.rs:2:16
   |
 1 | #[derive(Clone)]
   |          ----- in this derive macro expansion
 2 | struct Wrapper<T> {
   |                ^ type parameter would need to implement `Clone`
   = help: consider manually implementing the trait to avoid undesired bounds
help: consider annotating `Secret` with `#[derive(Clone)]`
   |
 7 + #[derive(Clone)]
 8 | struct Secret;
   |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0599`.
```

Read it carefully: the method **exists** for `Wrapper<Secret>`, but its trait
bounds were not satisfied. `#[derive(Clone)]` did not write
`impl<T> Clone for Wrapper<T>`. It wrote this:

```text
impl<T: Clone> Clone for Wrapper<T>
        ^^^^^
        added by derive, for every type parameter, whether or not it is needed
```

So `Wrapper<String>` is `Clone` and `Wrapper<Secret>` is not. The compiler even
offers the real escape hatch: *consider manually implementing the trait to avoid
undesired bounds*.

:::note
This is usually right and occasionally wrong. `Wrapper<T>` where the field is an
`Rc<T>` is cloneable whatever `T` is, but the derive does not know that and
bounds it anyway. A hand-written impl is the only way out.
:::

## Why it works

`derive` is a **macro**. It runs before type checking and its output is ordinary
Rust.

```text
you write                      the compiler expands it to

#[derive(PartialEq)]           impl PartialEq for Deploy {
struct Deploy {                    fn eq(&self, other: &Deploy) -> bool {
    service: String,                   self.service == other.service
    version: u32,                      && self.version == other.version
}                                  }
                               }
```

There is nothing privileged about the result. It is an `impl` block, subject to
every rule from the traits lesson — including the orphan rule, which is why you
can only derive a trait on a type you are declaring right there.

Two rules generate everything on this page.

**Field by field.** The generated body visits each field and does the same
operation to it. So the impl needs the trait on each field, and `Debug` prints
all of them, and `PartialEq` compares all of them, and `Ord` compares them in
the order they are listed. The sort-order surprise is not a quirk; it is what
"field by field, in order" means when written out.

**One bound per type parameter.** For a generic type the macro adds `T: Trait`
for every parameter. It cannot inspect the field types to work out whether the
bound is really needed, because it runs before the compiler knows what those
types are.

```text
derive runs here  ──►  macro expansion   (no type information yet)
                       name resolution
                       type checking     (where the bounds are enforced)
```

That ordering is also why the error arrives at your call to `.clone()` rather
than at the `#[derive]` line: the impl was written unconditionally, and only the
later check discovers the bound cannot be met.

| | Derived | Hand-written |
| --- | --- | --- |
| Lines of code | one attribute | one `impl` block per trait |
| Behaviour | field by field, in declaration order | whatever you want |
| Generic bounds | one per parameter, always | exactly the ones you need |
| Fields it can skip | none | any |

:::tip
Derive first. Replace with a hand-written impl at the moment the field-by-field
answer stops being the answer you want — a skipped field, a custom order, or a
bound you must avoid.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Deriving `Debug` on a struct holding a secret | the token is printed in every log line | write `Debug` by hand and omit the field |
| A field whose type does not derive the trait | E0277 pointing at the field | derive it there too, or hand-write the outer impl |
| Deriving `Ord` and then reordering fields | the sort order changes silently | write `Ord` by hand when the order matters |
| Deriving `Copy` on a type holding a `String` | rejected — `String` is not `Copy` | derive `Clone` only, and clone explicitly |
| Expecting `.clone()` on a generic struct holding a non-`Clone` type | E0599, "trait bounds were not satisfied" | implement `Clone` by hand without the bound |
| Deriving `PartialEq` on a struct with a cache or timestamp field | two equal values compare unequal | hand-write `eq` and compare the fields that identify the value |
| Deriving `Hash` without `Eq` | a `HashMap` key still will not compile | both are needed, and they must agree |
| Reaching for a crate to derive `Display` | `Display` is deliberately not derivable | write it: the human-facing wording is a decision, not a default |

## Practice

<details><summary>Derive the set a sortable, defaultable config type needs, and use each one.</summary>

```rust main.rs
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
struct Release {
    major: u32,
    minor: u32,
}

#[derive(Debug, Default, Clone, PartialEq)]
struct Config {
    service: String,
    replicas: u32,
    debug: bool,
}

fn main() {
    let mut releases = vec![
        Release { major: 2, minor: 1 },
        Release { major: 1, minor: 12 },
        Release { major: 2, minor: 0 },
    ];
    releases.sort();
    println!("{releases:?}");

    // Ord is what a BTreeMap key needs, and it iterates in key order.
    // A HashMap would need Hash and Eq, and its order is randomised.
    let mut notes: BTreeMap<Release, &str> = BTreeMap::new();
    notes.insert(Release { major: 2, minor: 0 }, "first stable");
    notes.insert(Release { major: 1, minor: 12 }, "last of the old line");

    for (release, note) in &notes {
        println!("{}.{} - {note}", release.major, release.minor);
    }

    // Default fills every field from that field's own default.
    let base = Config::default();
    println!("{base:?}");

    // Struct update syntax leans on Default, not on Clone.
    let prod = Config {
        service: String::from("api"),
        replicas: 3,
        ..Default::default()
    };
    println!("{prod:?}");
    println!("prod == base: {}", prod == base);
}
```

```output
[Release { major: 1, minor: 12 }, Release { major: 2, minor: 0 }, Release { major: 2, minor: 1 }]
1.12 - last of the old line
2.0 - first stable
Config { service: "", replicas: 0, debug: false }
Config { service: "api", replicas: 3, debug: false }
prod == base: false
```

Four decisions make this work:

- **`Ord` needs `Eq` and `PartialOrd`, which need `PartialEq`.** That is why
  `Release` lists four comparison traits to get one `sort()`.
- **`major` is declared first.** 1.12 sorts before 2.0 because of that line
  order, not because 12 is smaller than anything.
- **`BTreeMap`, not `HashMap`.** It needs `Ord` rather than `Hash`, and it
  iterates in key order — so this page can show you its output at all.
- **`..Default::default()` fills the rest.** Two fields are named and the third
  comes from the derived `Default`.

</details>

:::keypoints
- `#[derive(...)]` is a macro that writes an ordinary `impl` block before type checking.
- Every derived impl works field by field, so each field must implement the trait too.
- `{:?}` is one line, `{:#?}` is indented — put `Debug` on everything you write.
- Derived `Ord` compares fields in declaration order, so moving a field changes how values sort.
- Deriving on a generic type adds `T: Trait` for every parameter, needed or not.
- A derived impl cannot skip a field, which is why a secret in a struct means writing `Debug` by hand.
- `Display` is not derivable on purpose: the wording shown to a user is a decision.
- Derive until field-by-field is the wrong answer, then write the impl yourself.
:::
