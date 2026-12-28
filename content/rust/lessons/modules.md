---
title: Modules and privacy
description: How mod builds a namespace tree that has nothing to do with your files, which direction privacy actually runs in, and what pub use is really for.
kind: lesson
track: rust
block: G · Practical
order: 26
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A module is a namespace, declared with mod and nested as deeply as you like. Everything inside is private by default. A child module can see its parent's private items, but a parent cannot see into its child, and use only shortens a path rather than granting access.
related:
  - traits
  - structs
  - functions
faq:
  - question: What is the difference between mod and use?
    answer: The mod keyword declares that a module exists and pulls its contents into the tree. The use keyword only shortens a path you could already write. Declaring a module twice is an error; forgetting to declare one means its file is never compiled.
  - question: Which way does privacy run?
    answer: Downwards only. A child module can reach its parent's private items, including through super. A parent cannot reach anything private inside its child, which is what makes a module a real boundary.
  - question: Does adding a file to src create a module?
    answer: No. The file is ignored until some module declares it with mod. A file nobody declares is not compiled at all, which is why a brand new file can appear to have no effect whatsoever.
  - question: What does pub use do that pub does not?
    answer: It re-exports a name at a shorter path. The item stays where it is, and callers reach it from the outer module as well, so you can reorganise internals without changing the public path people import.
  - question: What is pub(crate) for?
    answer: It marks an item visible everywhere in your own crate but invisible outside it. It is the right default for helpers shared across modules in a library, because it keeps them out of the public API.
---

A module is a **namespace**. `mod` declares one, and everything inside is
private until you say otherwise.

```rust main.rs
mod deploy {
    // Private to this module. Nothing outside can call it.
    fn token() -> &'static str {
        "secret-token"
    }

    pub fn start(service: &str) -> String {
        // A child can see its parent's private items.
        format!("{service} starting with {}", token())
    }

    pub mod rollback {
        pub fn undo(service: &str) -> String {
            // `super` is one level up: deploy::token is private, but
            // rollback is inside deploy, so it is visible here.
            format!("{service} rolled back with {}", super::token())
        }
    }
}

// `use` shortens a path. It does not make anything public.
use deploy::rollback::undo;

fn main() {
    println!("{}", deploy::start("api"));
    println!("{}", undo("api"));

    // The long way round, from the crate root.
    println!("{}", crate::deploy::rollback::undo("web"));
}
```

```output
api starting with secret-token
api rolled back with secret-token
web rolled back with secret-token
```

`token` is private and was called twice — both times from inside the tree
beneath it.

:::note
Every example on this page is one file, because that is what the compiler on
this site runs. The module tree is the same either way: splitting into files
changes where the code is written, not what the paths are. The layout section
below shows that mapping.
:::

On this page you will learn:

- the four path prefixes, and when each is the right one
- which direction privacy runs in, which is not the obvious one
- how `mod` in a file maps onto files on disk
- what `pub use` is for, and why libraries lean on it

## Paths

:::syntax
```rust
crate::deploy::start      // from the crate root. Absolute.
self::helper              // this module. Usually implied.
super::token              // the parent module. One level up.
deploy::start             // relative to here.
```

`use` makes any of these shorter; it never makes anything visible.
:::

| Prefix | Means | Use it when |
| --- | --- | --- |
| `crate::` | the root of this crate | the item is far away, or you want the path stable |
| `super::` | the parent module | reaching a sibling or a parent's helper |
| `self::` | this module | rarely needed; disambiguating a name |
| none | relative to here | the item is a child of this module |

## Privacy runs downwards

This is the rule people get backwards. **A child sees its parent. A parent does
not see its child.**

```rust-errors main.rs
mod deploy {
    // No `pub`. Private by default, like everything else.
    fn token() -> &'static str {
        "secret-token"
    }

    pub fn start(service: &str) -> String {
        format!("{service} starting with {}", token())
    }
}

fn main() {
    println!("{}", deploy::start("api"));

    // The parent cannot see into the child.
    println!("{}", deploy::token());
}
```

```output
error[E0603]: function `token` is private
  --> main.rs:16:28
   |
16 |     println!("{}", deploy::token());
   |                            ^^^^^ private function
   |
note: the function `token` is defined here
  --> main.rs:3:5
   |
 3 |     fn token() -> &'static str {
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0603`.
```

`start` calls `token` on the line above without complaint. `main` cannot,
because `main` is **outside** the module.

```text
crate                 cannot see deploy::token
  └── deploy          can see crate's private items
        └── rollback  can see deploy's AND crate's private items
```

That asymmetry is the whole point of a module. A module can keep an invariant,
because nothing above it can reach past the items it chose to publish.

| Marker | Visible to |
| --- | --- |
| nothing | this module and everything nested inside it |
| `pub(crate)` | every module in this crate, nothing outside |
| `pub(super)` | the parent module and its descendants |
| `pub` | anyone who can see the module it is in |

:::warning
`pub` on an item inside a private module publishes nothing. Both the item and
every module on the path to it must be visible, which is why a `pub fn` can
still be unreachable and the compiler still says E0603.
:::

## Files, and the mapping

`mod` with a body declares a module inline. `mod` with a semicolon tells the
compiler to find it on disk.

```text
src/
├── main.rs          mod deploy;  mod config;
├── deploy.rs        the body of `deploy`
└── config/
    ├── mod.rs       the body of `config`   (older style)
    └── parse.rs     mod parse;  — declared inside config
```

The modern spelling puts `config.rs` next to a `config/` directory instead of
using `mod.rs`, and both still work:

| On disk | Declares | Style |
| --- | --- | --- |
| `src/deploy.rs` | `mod deploy;` in `main.rs` | either |
| `src/config/mod.rs` | `mod config;` in `main.rs` | the older one |
| `src/config.rs` plus `src/config/` | `mod config;` in `main.rs` | the current one |

Two things follow, and both bite beginners.

**A file is not a module until something declares it.** Adding `src/helpers.rs`
does nothing at all. Nobody said `mod helpers;`, so the compiler never opens
it — no error, no warning, no code.

**The path does not contain the filename twice.** `src/config/parse.rs`
declared as `mod parse;` inside `config` is reached as `crate::config::parse`,
not `crate::config::parse::parse`.

:::tip
Start every module inline, inside the file you are already in. Move it to its
own file when it gets long. The paths do not change when you do, so nothing
that used it has to be touched.
:::

## pub use, and the shape of a library

A module tree that suits the author rarely suits the caller. `pub use` fixes
that without moving anything.

```rust main.rs
mod config {
    // Visible anywhere in this crate, and nowhere outside it.
    pub(crate) fn defaults() -> u32 {
        3
    }

    pub mod parse {
        pub fn replicas(raw: &str) -> u32 {
            // `super::super` would be the crate root here; `super` is config.
            raw.parse().unwrap_or_else(|_| super::defaults())
        }
    }

    // Re-export: callers write config::replicas, not config::parse::replicas.
    pub use parse::replicas;
}

// One `use` for several names from the same module.
use config::{defaults, replicas};

fn main() {
    println!("default {}", defaults());
    println!("parsed  {}", replicas("5"));
    println!("fallback {}", replicas("five"));

    // Both paths reach the same function.
    println!("{}", config::replicas("7"));
    println!("{}", config::parse::replicas("7"));
}
```

```output
default 3
parsed  5
fallback 3
7
7
```

The last two lines print the same thing from two different paths. One is where
the function lives; the other is where callers are invited to find it.

That is how most published crates are organised: deep modules for the author,
a flat set of `pub use` lines at the top for everyone else.

## Why it works

The module tree is a **namespace tree**, built at compile time, with no
run-time existence at all.

```text
mod  — declares a node in the tree, and compiles its contents
use  — writes a shorter alias for an existing path
pub  — marks one node reachable from outside its parent
```

Three consequences, and they cover every module question people ask.

**Files are a convenience, not the structure.** The compiler builds the tree
from `mod` declarations. A one-file program can have ten nested modules; a
ten-file program can have one. The files follow the tree because `mod name;`
asks them to, not the other way round.

**Privacy is checked per item, on the path.** Reaching `crate::a::b::c`
requires that `a` be visible from the root, `b` visible from `a`, and `c`
visible from `b`. One missing `pub` anywhere along it is E0603, which is why
the error names the item and not your call.

**`use` cannot grant access.** It resolves to a path and nothing more. If the
target is private, `use` fails for the same reason the direct call would —
there is no privilege to borrow.

```text
use deploy::rollback::undo;        an alias

    deploy must be visible here
    rollback must be visible in deploy
    undo must be visible in rollback

                                   — all three, or it does not compile
```

**Why the child can see the parent.** A module is defined *inside* its parent's
scope, so the parent's items are simply in scope for it, the way an inner block
sees an outer block's variables. Nothing special is happening; privacy only
ever restricts the outward direction.

:::note
This is also why `super::` is so common inside test modules. A `#[cfg(test)]
mod tests` nested in the file under test can reach that file's private
functions, which is exactly what makes unit testing private code possible
in Rust at all.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding a file and expecting it to compile | the file is ignored entirely, silently | declare it with `mod name;` |
| Using `use` to reach a private item | E0603 — `use` grants nothing | add `pub`, or `pub(crate)` |
| `pub fn` inside a private module | still unreachable from outside | make the module `pub` too |
| Declaring `mod helpers;` in two files | the module exists twice at two paths | declare it once, `use` it elsewhere |
| Expecting the parent to read a child's private item | rejected — privacy runs downwards | publish it, or move it up |
| `mod` where `use` was meant | a second copy of the module in the tree | `mod` declares, `use` shortens |
| Writing `crate::config::parse::parse` | the filename is not repeated in the path | the module is the file; the item is inside it |
| Making everything `pub` to stop the errors | every internal helper is now public API | `pub(crate)` for internals, `pub` for the API |

## Practice

<details><summary>Build a two-level module tree with a private helper, a crate-wide helper and a re-export.</summary>

```rust main.rs
mod deploy {
    // Private to `deploy`. Nothing outside this module can call it.
    fn audit(action: &str, service: &str) -> String {
        format!("[audit] {action} {service}")
    }

    // Shared across this crate, but not part of a public API.
    pub(crate) fn validate(service: &str) -> Result<(), String> {
        if service.is_empty() {
            Err(String::from("service name is empty"))
        } else {
            Ok(())
        }
    }

    pub mod jobs {
        pub fn start(service: &str) -> String {
            // Up one level for the parent's private helper.
            super::audit("start", service)
        }

        pub fn stop(service: &str) -> String {
            super::audit("stop", service)
        }
    }

    // The two names callers actually want, at the shorter path.
    pub use jobs::{start, stop};
}

// `validate` is pub(crate), so the root can see it.
use deploy::{start, stop, validate};

fn main() {
    match validate("api") {
        Ok(()) => println!("{}", start("api")),
        Err(reason) => println!("refused: {reason}"),
    }

    match validate("") {
        Ok(()) => println!("{}", start("")),
        Err(reason) => println!("refused: {reason}"),
    }

    println!("{}", stop("api"));

    // The original path still works. The re-export added one, it moved none.
    println!("{}", deploy::jobs::stop("web"));
}
```

```output
[audit] start api
refused: service name is empty
[audit] stop api
[audit] stop web
```

Four decisions make this work:

- **`audit` has no marker at all.** It is reachable from `jobs` through
  `super::`, and from nowhere else. That is the module boundary doing its job.
- **`validate` is `pub(crate)`.** The root calls it, and a future caller
  outside the crate cannot. It is an internal contract, not an API.
- **`pub use jobs::{start, stop};`** gives `deploy::start` without moving the
  functions out of `jobs`.
- **Both paths still resolve.** The last line proves a re-export adds a name
  rather than relocating one.

</details>

:::keypoints
- `mod` declares a namespace node and compiles its contents; `use` only shortens a path.
- Everything is private by default, including modules themselves.
- A child module can see its parent's private items; a parent can never see into a child.
- Every module on a path must be visible, so a `pub` item in a private module is still unreachable.
- A file in `src/` is dead code until some module declares it with `mod name;`.
- `pub(crate)` is the right marker for a helper shared internally but not published.
- `pub use` re-exports a name at a shorter path and leaves the original one working.
- `super::` inside a `#[cfg(test)] mod tests` is what lets unit tests reach private functions.
:::
