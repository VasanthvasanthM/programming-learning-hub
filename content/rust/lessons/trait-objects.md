---
title: Trait objects and dyn
description: How one collection holds several types behind dyn, what the second half of a fat pointer is for, and which traits the compiler refuses to build an object from.
kind: lesson
track: rust
block: D · Traits
order: 16
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A trait object is a value you can only reach through its trait, written dyn Trait and always behind a pointer such as a reference or a Box. It lets one collection hold several concrete types. The method is found through a table at run time instead of being chosen at compile time.
related:
  - traits
  - generics
  - borrowing
faq:
  - question: When should I use dyn instead of a generic?
    answer: When one collection or one variable has to hold several different concrete types, or when the type is only known at run time. A generic cannot do that, because each instantiation is fixed to one type.
  - question: Why must a trait object be behind a reference or a Box?
    answer: Because dyn Trait has no size the compiler can know. Different implementors have different sizes, so a local variable could not reserve the right number of bytes. A pointer to it always has a known size.
  - question: Why is my trait rejected as not dyn compatible?
    answer: Usually because a method returns Self, has no self parameter, or is generic. None of those can be placed in a vtable, since the table has to be the same shape for every implementor.
  - question: What does dyn actually cost?
    answer: One extra pointer per value and one indirect call per method. The larger cost is usually the lost inlining, because the compiler no longer knows which function will run.
  - question: Is object safety the same thing as dyn compatibility?
    answer: Yes. It is the same rule under an older name. The compiler now says dyn compatible, so material using the phrase object safe predates that change but describes the same checks.
---

A trait object is a value reached **only through its trait**. One collection
can then hold several different types.

```rust main.rs
trait Describe {
    fn describe(&self) -> String;
}

struct Deploy {
    service: String,
}

struct Rollback {
    service: String,
}

impl Describe for Deploy {
    fn describe(&self) -> String {
        format!("deploy {}", self.service)
    }
}

impl Describe for Rollback {
    fn describe(&self) -> String {
        format!("roll {} back", self.service)
    }
}

fn main() {
    // One Vec. Two different concrete types inside it.
    let queue: Vec<Box<dyn Describe>> = vec![
        Box::new(Deploy { service: String::from("api") }),
        Box::new(Rollback { service: String::from("web") }),
        Box::new(Deploy { service: String::from("worker") }),
    ];

    for job in &queue {
        println!("{}", job.describe());
    }
}
```

```output
deploy api
roll web back
deploy worker
```

A `Vec<T>` holds one type. `Vec<Box<dyn Describe>>` holds anything that
implements the trait.

On this page you will learn:

- when `dyn` does something a generic cannot
- why a trait object always sits behind a pointer
- what the extra pointer carries, measured rather than described
- which traits the compiler refuses to build an object from, and why

## The shape

:::syntax
```rust
&dyn Describe              // borrowed. No allocation. Caller keeps the value.
Box<dyn Describe>          // owned. Heap allocated. Can be stored and returned.
Vec<Box<dyn Describe>>     // a collection of mixed types.
```

`dyn Trait` is never used bare. It is always behind a pointer.
:::

## Generic, or dyn

Both let one piece of code work with many types. They differ in **when** the
type is chosen.

| | `<T: Describe>` | `dyn Describe` |
| --- | --- | --- |
| Type decided | at compile time, per call site | at run time, per value |
| One collection, several types | no | **yes** |
| Code generated | one copy per concrete type | one copy, shared |
| Method call | direct | through a table |
| Can be inlined | yes | no |
| Binary size | grows per type | flat |

The one-line rule: **a generic is many functions for many types; a trait object
is one function for many types.**

:::tip
Reach for a generic first. Reach for `dyn` when you need a mixed collection, a
value whose type is decided at run time, or when the generated copies are
genuinely costing you build time.
:::

## What dyn makes possible

The generics lesson ended on a limitation: `-> impl Describe` is one concrete
type, so two branches returning two types will not compile. `dyn` is the fix.

```rust main.rs
trait Describe {
    fn describe(&self) -> String;
}

struct Deploy {
    service: String,
}

struct Rollback {
    service: String,
}

impl Describe for Deploy {
    fn describe(&self) -> String {
        format!("deploy {}", self.service)
    }
}

impl Describe for Rollback {
    fn describe(&self) -> String {
        format!("roll {} back", self.service)
    }
}

// Two branches, two DIFFERENT concrete types, one return type.
// `-> impl Describe` cannot do this. `-> Box<dyn Describe>` can.
fn next_job(healthy: bool) -> Box<dyn Describe> {
    if healthy {
        Box::new(Deploy { service: String::from("api") })
    } else {
        Box::new(Rollback { service: String::from("api") })
    }
}

// Borrowed, not owned: no allocation, and the caller keeps the value.
fn louder(job: &dyn Describe) -> String {
    job.describe().to_uppercase()
}

fn main() {
    println!("{}", next_job(true).describe());
    println!("{}", next_job(false).describe());

    let one = Deploy { service: String::from("web") };
    println!("{}", louder(&one));
}
```

```output
deploy api
roll api back
DEPLOY WEB
```

Note the two different pointers. `Box<dyn Describe>` owns and allocates;
`&dyn Describe` borrows and does not.

| Use | When |
| --- | --- |
| `&dyn Trait` | a parameter that only reads. No allocation at all. |
| `Box<dyn Trait>` | storing it, returning it, or putting it in a `Vec` |
| `Rc<dyn Trait>` | several owners of one value |

## Why it has to be behind a pointer

Try to put a trait object in a plain variable and the compiler explains itself
well.

```rust-errors main.rs
trait Describe {
    fn describe(&self) -> String;
}

struct Deploy;

impl Describe for Deploy {
    fn describe(&self) -> String {
        String::from("deploy api")
    }
}

fn main() {
    // No pointer. How many bytes should this variable reserve?
    let job: dyn Describe = Deploy;

    println!("{}", job.describe());
}
```

```output
error[E0308]: mismatched types
  --> main.rs:15:29
   |
15 |     let job: dyn Describe = Deploy;
   |              ------------   ^^^^^^ expected `dyn Describe`, found `Deploy`
   |              |
   |              expected due to this
   |
   = note: expected trait object `dyn Describe`
                    found struct `Deploy`
   = help: `Deploy` implements `Describe` so you could box the found value and coerce it to the trait object `Box<dyn Describe>`, you will have to change the expected type as well

error[E0277]: the size for values of type `dyn Describe` cannot be known at compilation time
  --> main.rs:15:9
   |
15 |     let job: dyn Describe = Deploy;
   |         ^^^ doesn't have a size known at compile-time
   |
   = help: the trait `Sized` is not implemented for `dyn Describe`
   = note: all local variables must have a statically known size
help: consider borrowing here
   |
15 |     let job: &dyn Describe = Deploy;
   |              +

error: aborting due to 2 previous errors

Some errors have detailed explanations: E0277, E0308.
For more information about an error, try `rustc --explain E0277`.
```

Two errors, and the second is the one that matters: **the size cannot be known
at compilation time**.

That is not a technicality. `Deploy` might be 0 bytes and some other
implementor 200. A local variable has to reserve a fixed amount of stack, and
`dyn Describe` does not say how much.

A pointer, on the other hand, is always the same size — whatever it points at.

## Not every trait can be an object

Some traits cannot be used with `dyn` at all.

```rust-errors main.rs
trait Spawn {
    // Returns Self, so every implementor returns a DIFFERENT type.
    fn fresh() -> Self;

    fn describe(&self) -> String;
}

struct Deploy;

impl Spawn for Deploy {
    fn fresh() -> Self {
        Deploy
    }

    fn describe(&self) -> String {
        String::from("deploy api")
    }
}

fn main() {
    let job: Box<dyn Spawn> = Box::new(Deploy::fresh());

    println!("{}", job.describe());
}
```

```output
error[E0038]: the trait `Spawn` is not dyn compatible
  --> main.rs:21:22
   |
21 |     let job: Box<dyn Spawn> = Box::new(Deploy::fresh());
   |                      ^^^^^ `Spawn` is not dyn compatible
   |
note: for a trait to be dyn compatible it needs to allow building a vtable
      for more information, visit <https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility>
  --> main.rs:3:8
   |
 1 | trait Spawn {
   |       ----- this trait is not dyn compatible...
 2 |     // Returns Self, so every implementor returns a DIFFERENT type.
 3 |     fn fresh() -> Self;
   |        ^^^^^ ...because associated function `fresh` has no `self` parameter
   = help: only type `Deploy` implements `Spawn`; consider using it directly instead.
help: consider turning `fresh` into a method by giving it a `&self` argument, so that it is accessible through the trait object's vtable
   |
 3 |     fn fresh(&self) -> Self;
   |              +++++
help: alternatively, consider constraining `fresh` so it is explicitly marked as not applying to trait objects
   |
 3 |     fn fresh() -> Self where Self: Sized;
   |                        +++++++++++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0038`.
```

Read the note: "for a trait to be dyn compatible it needs to allow building a
vtable". `fresh` has no `self`, so there is no value to dispatch on and nothing
to put in the table.

| A method that | Can go in a vtable | Why |
| --- | --- | --- |
| takes `&self` or `&mut self` | yes | there is a value to dispatch on |
| takes `self: Box<Self>` | yes | still a pointer to one value |
| has no `self` at all | **no** | nothing to look the table up from |
| returns `Self` | **no** | the size differs per implementor |
| is generic over a type | **no** | one table cannot hold infinite copies |

The compiler offers both fixes in its `help:` output: give the method a
`&self`, or mark it `where Self: Sized` so it is excluded from the object and
the rest of the trait stays usable.

:::note
This rule used to be called **object safety**, and most older material still
says that. The compiler now says **dyn compatible**. Same checks, newer name —
worth knowing both, because searching for one finds the other.
:::

## Why it works

A trait object is **two pointers**, not one. This is measurable.

```rust main.rs
trait Describe {
    fn describe(&self) -> String;
}

struct Deploy;

impl Describe for Deploy {
    fn describe(&self) -> String {
        String::from("deploy api")
    }
}

fn main() {
    let job = Deploy;
    let plain: &Deploy = &job;
    let erased: &dyn Describe = &job;

    // Both reach the same method on the same value.
    println!("{} / {}", plain.describe(), erased.describe());

    // A plain reference is one address.
    println!("&Deploy            {}", size_of::<&Deploy>());

    // A trait object reference is an address AND a vtable pointer.
    println!("&dyn Describe      {}", size_of::<&dyn Describe>());

    println!("Box<Deploy>        {}", size_of::<Box<Deploy>>());
    println!("Box<dyn Describe>  {}", size_of::<Box<dyn Describe>>());
}
```

```output
deploy api / deploy api
&Deploy            8
&dyn Describe      16
Box<Deploy>        8
Box<dyn Describe>  16
```

Eight bytes against sixteen, on this 64-bit build. The second word is the
**vtable** pointer — a table of function addresses, one per method, built at
compile time for each `(trait, type)` pair.

```text
&dyn Describe
   ├── data ptr  ──────►  the Deploy value
   └── vtable ptr ─────►  [ drop ][ size ][ align ][ describe → Deploy::describe ]

a second one, pointing at a Rollback, carries the SAME shape of table
with a different `describe` address.
```

That picture explains everything on this page.

**Why the type can vary at run time.** The call `job.describe()` does not need
to know what `job` is. It reads the function address out of the table and calls
it. Two values of two types take the same code path.

**Why the trait must be dyn compatible.** The table has a fixed layout, decided
once for the trait. A method with no `self` has no entry to make. A method
returning `Self` has no single return type to record. A generic method would
need an unbounded number of entries.

**Why the size is unknown without a pointer.** The vtable holds the size and
alignment precisely because the compiler does not know them statically. They
have to be looked up, which is only possible once you already have the value.

**What it costs.** One extra word per pointer, and one memory read plus an
indirect call per method:

| | Generic call | `dyn` call |
| --- | --- | --- |
| Instructions | a direct call | read the table, then an indirect call |
| Inlining | yes | no — the target is unknown |
| Typical real cost | — | the lost inlining, not the indirect jump |

:::warning
The indirect call itself is cheap. The cost that shows up in a profile is the
inlining that did not happen, because the optimiser could not see through the
call. That matters inside a hot loop and almost nowhere else.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `let x: dyn Trait = value;` | E0277, the size is not known at compile time | put it behind `&` or `Box` |
| `Vec<dyn Trait>` | same error, for the same reason | `Vec<Box<dyn Trait>>` |
| A trait method returning `Self`, then used with `dyn` | E0038, not dyn compatible | return `Box<dyn Trait>`, or add `where Self: Sized` |
| Reaching for `dyn` when a generic would do | lost inlining for no benefit | use `dyn` for mixed collections and run-time choice |
| Boxing a parameter that is only read | an allocation per call for nothing | take `&dyn Trait` |
| Expecting to call a concrete method through `dyn` | only the trait's methods exist on the object | put the method on the trait, or downcast with `Any` |
| Assuming `dyn` means reflection | there is no type information beyond the vtable | the concrete type is genuinely erased |
| Searching for "object safety" and finding nothing | the compiler renamed it | it is now "dyn compatibility" |

## Practice

<details><summary>Build a queue of mixed job types, run it, and borrow one item without allocating.</summary>

```rust main.rs
trait Job {
    fn name(&self) -> String;

    // A default method, so every job gets a line without writing one.
    fn line(&self) -> String {
        format!("-> {}", self.name())
    }
}

struct Deploy {
    service: String,
    version: u32,
}

struct Rollback {
    service: String,
}

struct Pause;

impl Job for Deploy {
    fn name(&self) -> String {
        format!("deploy {} v{}", self.service, self.version)
    }
}

impl Job for Rollback {
    fn name(&self) -> String {
        format!("roll {} back", self.service)
    }
}

impl Job for Pause {
    fn name(&self) -> String {
        String::from("pause")
    }

    fn line(&self) -> String {
        String::from("...")
    }
}

// Borrowed. Works on any job, allocates nothing.
fn shout(job: &dyn Job) -> String {
    job.name().to_uppercase()
}

fn main() {
    let queue: Vec<Box<dyn Job>> = vec![
        Box::new(Deploy { service: String::from("api"), version: 4 }),
        Box::new(Pause),
        Box::new(Rollback { service: String::from("api") }),
    ];

    for job in &queue {
        println!("{}", job.line());
    }

    println!("{} jobs queued", queue.len());

    // `&*job` turns a &Box<dyn Job> into the &dyn Job the function wants.
    println!("{}", shout(&*queue[0]));
}
```

```output
-> deploy api v4
...
-> roll api back
3 jobs queued
DEPLOY API V4
```

Four decisions make this work:

- **`Vec<Box<dyn Job>>`, not `Vec<dyn Job>`.** The three types have three
  different sizes, so each element has to be a pointer.
- **A default method still dispatches.** `Pause` overrides `line`, and the
  vtable for `Pause` carries that override. The loop does not know.
- **`shout` takes `&dyn Job`.** It only reads, so it borrows, and no
  allocation happens per call.
- **`&*queue[0]` is the deref, not a cast.** It goes from a borrowed `Box` to
  a borrowed trait object, which is what the signature asks for.

</details>

:::keypoints
- `dyn Trait` is a value reached only through its trait, and always lives behind a pointer.
- A generic fixes one type per call site; a trait object allows a different type per value.
- `dyn Trait` has no statically known size, which is why `&dyn` and `Box<dyn>` are mandatory.
- A trait object reference is two words: the data pointer and a vtable pointer.
- The vtable holds one function address per method, plus the size, alignment and destructor.
- A trait is dyn compatible only if every method can go in that table: no bare `Self` returns, no missing `self`, no generics.
- "Object safety" is the old name for dyn compatibility; the compiler now uses the new one.
- The real cost of `dyn` is lost inlining, not the indirect call.
:::
