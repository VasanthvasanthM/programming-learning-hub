---
title: Traits
description: What a trait actually is, how one supplies behaviour for types you did not write, and the rule that stops two libraries implementing the same trait twice.
kind: lesson
track: rust
block: D · Traits
order: 14
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A trait names a set of methods that a type promises to provide. Declare the signatures once, then supply them per type with an impl block. Any number of unrelated types can implement one trait, including types from the standard library.
related:
  - structs
  - move-semantics
  - borrowing
faq:
  - question: Is a trait the same as an interface?
    answer: Close, with one big difference. A Java class lists its interfaces when it is written, so adding one later means editing that class. A Rust impl block lives anywhere in your crate, so you can give a trait to a type whose source you do not own.
  - question: Can a trait hold data?
    answer: No. A trait declares methods and associated items, never fields. The data lives in the struct or enum that implements it, which is why one trait can be implemented for a struct, an enum and an integer alike.
  - question: Why does the compiler say the method is not found when the impl is right there?
    answer: Because the trait itself is not in scope. A trait method is only callable where the trait has been brought in with use. The compiler says so and names the exact import to add.
  - question: Can I implement any trait for any type?
    answer: No. Either the trait or the type must belong to your crate. That is the orphan rule, and it exists so that one type never ends up with two different implementations of one trait.
  - question: Does calling a trait method cost anything at run time?
    answer: Not in the form shown here. The compiler knows the concrete type at the call site, so it emits a direct call to one known function. Dynamic dispatch is a separate, opt-in thing.
---

A trait names methods a type **promises to provide**. An `impl` block supplies
them.

```rust main.rs
trait Describe {
    fn describe(&self) -> String;
}

struct Deploy {
    service: String,
    version: u32,
}

struct Rollback {
    service: String,
}

impl Describe for Deploy {
    fn describe(&self) -> String {
        format!("deploy {} v{}", self.service, self.version)
    }
}

impl Describe for Rollback {
    fn describe(&self) -> String {
        format!("roll {} back", self.service)
    }
}

fn main() {
    let job = Deploy { service: String::from("api"), version: 4 };
    let undo = Rollback { service: String::from("api") };

    println!("{}", job.describe());
    println!("{}", undo.describe());
}
```

```output
deploy api v4
roll api back
```

Two unrelated structs, one shared promise. Neither knows the other exists.

On this page you will learn:

- what a trait declares, and what an `impl` block supplies
- how a default method gives every implementor a free one
- how to add behaviour to `u32`, `Vec<String>` and other types you did not write
- the two errors every newcomer meets: the orphan rule, and a trait that is not in scope

## The two halves

:::syntax
```rust
trait Describe {               // the PROMISE: signatures only, no bodies needed
    fn describe(&self) -> String;
}

impl Describe for Deploy {     // the DELIVERY: one block per type
    fn describe(&self) -> String { /* ... */ }
}
```

`trait` says what. `impl Trait for Type` says how, once per type.
:::

They are separate on purpose. The trait can live in one file and the `impl` in
another, written months apart by different people.

| | Holds data | Written where | One type, many of them |
| --- | --- | --- | --- |
| `struct` | yes | one place | — |
| `trait` | **never** | one place | — |
| `impl Trait for Type` | no | anywhere in the crate | yes, any number |

:::note
A trait is not a base class. There is no inheritance here, no shared fields and
no constructor. `Deploy` and `Rollback` have nothing in common except that each
answers `describe`.
:::

## Default methods

A trait method may ship a body. Every implementor then gets it for free.

```rust main.rs
trait Describe {
    // Required: every implementor must write this one.
    fn describe(&self) -> String;

    // Default: supplied once, inherited by every implementor.
    fn log_line(&self) -> String {
        format!("[job] {}", self.describe())
    }
}

struct Deploy {
    service: String,
    version: u32,
}

struct Rollback {
    service: String,
}

impl Describe for Deploy {
    fn describe(&self) -> String {
        format!("deploy {} v{}", self.service, self.version)
    }
}

impl Describe for Rollback {
    fn describe(&self) -> String {
        format!("roll {} back", self.service)
    }

    // Overridden, because a rollback is worth shouting about.
    fn log_line(&self) -> String {
        format!("[ALERT] {}", self.describe())
    }
}

fn main() {
    let job = Deploy { service: String::from("api"), version: 4 };
    let undo = Rollback { service: String::from("api") };

    println!("{}", job.log_line());
    println!("{}", undo.log_line());
}
```

```output
[job] deploy api v4
[ALERT] roll api back
```

`Deploy` never mentions `log_line` and still has one.

The important line is `self.describe()` inside the default body. A default
method may call the **required** ones:

```text
you write        describe()            once per type
you get          log_line()            free, built on describe()
you may replace  log_line()            per type, when the default is wrong
```

:::tip
This is how a small trait stays small. Declare the one method only the type can
answer, then build the convenience methods on top of it as defaults.
:::

## Types you did not write

This is the part that has no equivalent in most languages.

```rust main.rs
trait Describe {
    fn describe(&self) -> String;
}

// u32 is not ours. Describe is, so this is allowed.
impl Describe for u32 {
    fn describe(&self) -> String {
        format!("exit code {self}")
    }
}

impl Describe for Vec<String> {
    fn describe(&self) -> String {
        format!("{} services", self.len())
    }
}

fn main() {
    println!("{}", 101u32.describe());
    println!("{}", vec![String::from("api"), String::from("web")].describe());
}
```

```output
exit code 101
2 services
```

`u32` gained a method. The standard library was not edited and nothing was
wrapped.

It works the other way round too. Implement a **standard** trait for **your**
type, and the language's own syntax starts working on it.

```rust main.rs
use std::fmt;

struct Deploy {
    service: String,
    version: u32,
}

// Display is the standard library's trait for "how a human reads this".
// Implementing it is what makes `{}` work on our own type.
impl fmt::Display for Deploy {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} v{}", self.service, self.version)
    }
}

fn main() {
    let job = Deploy { service: String::from("api"), version: 4 };

    // No method call. The trait is what `{}` reaches for.
    println!("{job}");

    // And `to_string` arrives for free, because Display implies it.
    let text: String = job.to_string();
    println!("{} characters", text.len());
}
```

```output
api v4
6 characters
```

`{}` is not built into `println!` for your types. It is a call to
`Display::fmt`, and the braces are the syntax for it.

| Standard trait | Implement it to get |
| --- | --- |
| `Display` | `{}` in a format string, and `.to_string()` |
| `Debug` | `{:?}`, and most test failure messages |
| `PartialEq` | `==` and `!=` |
| `PartialOrd` | `<`, `>`, and `.sort()` on a slice of it |
| `Default` | `Type::default()` |
| `Iterator` | `for` loops, `.map()`, `.filter()`, `.collect()` |
| `From<T>` | `.into()`, and the conversions the question mark operator performs |

:::note
Most of those are one line to get, not twenty. A later lesson in this block
covers `derive`, which writes `Debug`, `PartialEq`, `Default` and several more
for you.
:::

## The orphan rule

One restriction: **either the trait or the type must be yours**.

```rust-errors main.rs
use std::fmt;

impl fmt::Display for Vec<u32> {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} numbers", self.len())
    }
}

fn main() {
    println!("{}", vec![1, 2, 3]);
}
```

```output
error[E0117]: only traits defined in the current crate can be implemented for types defined outside of the crate
 --> main.rs:3:1
  |
3 | impl fmt::Display for Vec<u32> {
  | ^^^^^^^^^^^^^^^^^^^^^^--------
  |                       |
  |                       `Vec` is not defined in the current crate
  |
  = note: impl doesn't have any local type before any uncovered type parameters
  = note: for more information see https://doc.rust-lang.org/reference/items/implementations.html#orphan-rules
  = note: define and implement a trait or new type instead

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0117`.
```

Both halves are foreign: `Display` belongs to the standard library and so does
`Vec`. The compiler refuses, and its last `note:` line names the fix.

| Trait | Type | Allowed |
| --- | --- | --- |
| yours | yours | yes |
| yours | foreign, such as `u32` or `Vec<String>` | yes |
| foreign, such as `Display` | yours | yes |
| foreign | foreign | **no** — E0117 |

The usual fix is a wrapper struct of your own, which makes the type local:

```rust main.rs
use std::fmt;

// A local type wrapping the foreign one. Now Display is implementable.
struct Codes(Vec<u32>);

impl fmt::Display for Codes {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} codes, first is {}", self.0.len(), self.0[0])
    }
}

fn main() {
    let codes = Codes(vec![101, 0, 2]);

    println!("{codes}");
}
```

```output
3 codes, first is 101
```

## A trait has to be in scope

The second error, and the more confusing one. The `impl` block is right there
and the method still cannot be found.

```rust-errors main.rs
mod report {
    pub trait Describe {
        fn describe(&self) -> String;
    }

    pub struct Deploy;

    impl Describe for Deploy {
        fn describe(&self) -> String {
            String::from("deploy api")
        }
    }
}

fn main() {
    let job = report::Deploy;

    println!("{}", job.describe());
}
```

```output
error[E0599]: no method named `describe` found for struct `Deploy` in the current scope
  --> main.rs:18:24
   |
 3 |         fn describe(&self) -> String;
   |            -------- the method is available for `Deploy` here
...
 6 |     pub struct Deploy;
   |     ----------------- method `describe` not found for this struct
...
18 |     println!("{}", job.describe());
   |                        ^^^^^^^^ method not found in `Deploy`
   |
   = help: items from traits can only be used if the trait is in scope
help: trait `Describe` which provides `describe` is implemented but not in scope; perhaps you want to import it
   |
 1 + use crate::report::Describe;
   |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0599`.
```

Read the `help:` line. The implementation exists; the **name** `describe` is
not reachable, because the trait that introduces it was never imported.

```rust main.rs
mod report {
    pub trait Describe {
        fn describe(&self) -> String;
    }

    pub struct Deploy;

    impl Describe for Deploy {
        fn describe(&self) -> String {
            String::from("deploy api")
        }
    }
}

// The one line the compiler asked for, copied from its help: output.
use crate::report::Describe;

fn main() {
    let job = report::Deploy;

    println!("{}", job.describe());
}
```

```output
deploy api
```

:::warning
This is why library documentation keeps telling you to import a trait you never
mention again. `use std::io::Write` exists so that `.write_all()` resolves, not
because your code says `Write` anywhere.
:::

## Why it works

A trait is a **name for a set of signatures**. Nothing of it exists at run time.

Work through what the compiler does with `job.describe()`:

```text
1. what is the concrete type of `job`?       Deploy
2. does Deploy have an inherent method
   called `describe`?                       no
3. which traits are in scope here?           Describe
4. does Deploy implement any of them
   with a `describe`?                       yes, exactly one
5. emit a direct call to THAT function.      done, at compile time
```

Three consequences follow from that list, and they are the three things this
page has shown you.

**Step 3 is why a trait must be imported.** Method lookup only considers traits
in scope. A trait sitting in a module you never imported is invisible to step 4,
even though its `impl` is compiled and present in the binary.

**Step 5 is why there is no run-time cost.** One concrete type, one known
function, one direct call. The machine code is the same as if you had written
`Deploy::describe(&job)` by hand. There is no table to consult.

**Step 4 is why the orphan rule exists.** "Does it implement any of them" has to
have a single answer. If any crate could write `impl Display for Vec<u32>`, two
of your dependencies could both do it.

```text
crate A:   impl Display for Vec<u32>   ->  "3 numbers"
crate B:   impl Display for Vec<u32>   ->  "[1, 2, 3]"
your code: println!("{}", v)           ->  which one?
```

Nothing could resolve that, so the rule removes the possibility instead. The
cost is a wrapper struct now and then. The benefit is that adding a dependency
can never change the meaning of code you already wrote.

:::note
This property has a name: **coherence**. One trait and one type have at most one
implementation in the whole program, including every crate you depend on.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Calling a trait method without importing the trait | E0599, "method not found", with the `impl` visible a few lines up | `use` the trait; the compiler prints the exact line to add |
| Trying to put a field in a trait | rejected — traits declare methods, not data | keep the data in the struct, and add a method that returns it |
| `impl ForeignTrait for ForeignType` | E0117, the orphan rule | wrap the foreign type in a struct of your own |
| Expecting `impl` to give you inheritance | there are no inherited fields and no base type | compose with a struct field; share behaviour with default methods |
| Writing the same helper in every `impl` block | duplicated code that drifts apart | make it a default method on the trait |
| Forgetting `&self` on a method that only reads | the method takes `self` and consumes the value | `&self` to read, `&mut self` to change, `self` to consume |
| Implementing `Display` for developer output | a long `fmt` method nobody reads | `Debug` and `{:?}` for developers, `Display` for users |
| Assuming a trait method is slower than an inherent one | it compiles to the same direct call | there is nothing to optimise here |

## Practice

<details><summary>Give one trait to a struct, an enum and a standard library type, with a default method built on top.</summary>

```rust main.rs
use std::fmt;

trait Describe {
    // The only thing each type has to answer.
    fn describe(&self) -> String;

    // Built on the required method, so nobody writes it twice.
    fn banner(&self) -> String {
        format!("== {} ==", self.describe())
    }
}

struct Deploy {
    service: String,
}

enum Outcome {
    Ok,
    Failed(u32),
}

impl Describe for Deploy {
    fn describe(&self) -> String {
        format!("deploying {}", self.service)
    }
}

impl Describe for Outcome {
    fn describe(&self) -> String {
        match self {
            Outcome::Ok => String::from("all green"),
            Outcome::Failed(code) => format!("failed with {code}"),
        }
    }
}

// Not our type. The trait is ours, so the orphan rule is satisfied.
impl Describe for Vec<String> {
    fn describe(&self) -> String {
        format!("{} queued", self.len())
    }
}

// A standard trait on our type, so `{}` works on an Outcome.
impl fmt::Display for Outcome {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}", self.describe())
    }
}

fn main() {
    let job = Deploy { service: String::from("api") };
    let queue = vec![String::from("web"), String::from("worker")];
    let result = Outcome::Failed(101);

    println!("{}", job.banner());
    println!("{}", queue.banner());
    println!("{}", result.banner());

    // Display, not Describe. A different trait, and no method call in sight.
    println!("{result}");
    println!("{}", Outcome::Ok);
}
```

```output
== deploying api ==
== 2 queued ==
== failed with 101 ==
failed with 101
all green
```

Four decisions make this work:

- **One required method, one default.** `banner` is written once and three
  types get it, because it is built on `describe`.
- **A struct and an enum implement the same trait.** The trait holds no data,
  so it does not care what shape the implementor is.
- **`Vec<String>` is foreign and that is fine.** `Describe` is local, which is
  all the orphan rule asks for.
- **`Display` is implemented separately.** It is a different promise with a
  different audience, and implementing it is what makes `{result}` compile.

</details>

:::keypoints
- A trait declares method signatures. An `impl Trait for Type` block supplies them, one block per type.
- A trait never holds data. The implementing struct or enum does.
- A trait method with a body is a default, and every implementor gets it free; any implementor may replace it.
- You can implement your own trait for `u32`, `Vec<String>` or anything else you did not write.
- Implementing a standard trait such as `Display` makes the language's own syntax work on your type.
- Either the trait or the type must be local to your crate. Foreign plus foreign is E0117.
- A trait method is only callable where the trait is in scope, which is why libraries tell you to `use` traits you never name.
- Resolution happens at compile time and becomes a direct call. There is no run-time lookup.
:::
