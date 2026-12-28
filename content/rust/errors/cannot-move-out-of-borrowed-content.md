---
title: "Rust error: cannot move out of borrowed content (E0507)"
description: Why a reference cannot give its value away, the three places E0507 hides, and which of borrow, clone, take or consume is the right fix each time.
kind: error
track: rust
slug: cannot-move-out-of-borrowed-content
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: The code tried to move a value out of something it had only borrowed. A reference is a loan, so taking the value would leave the owner holding a hole. Either lend it instead of moving, clone it when an owned copy is genuinely needed, or swap a replacement into its place with take.
related:
  - borrow-of-moved-value
  - cannot-return-reference-to-local-variable
  - cannot-borrow-as-mutable
faq:
  - question: Why is cloning not the default fix?
    answer: Because most of the time nothing needed an owned value at all. Returning a string slice costs nothing and lets the caller read it. Reach for clone only when the value must outlive the borrow.
  - question: Why does indexing a vector of strings fail when a vector of numbers works?
    answer: Because integers are Copy and String is not. Indexing produces the value itself, so a Copy type is duplicated and anything else would have to be moved out of a collection that still owns it.
  - question: What does take actually do?
    answer: It swaps a replacement into the field and hands you what was there. For an Option that replacement is None, and for anything implementing Default it is that default. The struct stays valid throughout.
  - question: Why does the compiler suggest as_ref on an Option?
    answer: Because unwrap consumes the Option. Calling as_ref first turns a borrowed Option of String into an Option of a borrowed String, so unwrap then consumes only the temporary wrapper.
  - question: Is E0507 the same as E0505 or E0382?
    answer: No. E0382 is using a value after moving it away, E0505 is moving a value while it is borrowed, and E0507 is moving out of a borrow you never owned. The third never had the right to move at all.
---

The code tried to give away something it had only **borrowed**.

```rust-errors main.rs
// expect: E0507
struct Config {
    name: String,
    replicas: u32,
}

impl Config {
    // &self is a LOAN. This tries to give the name away.
    fn name(&self) -> String {
        self.name
    }
}

fn main() {
    let config = Config {
        name: String::from("api"),
        replicas: 3,
    };

    println!("{} x{}", config.name(), config.replicas);
}
```

```output
error[E0507]: cannot move out of `self.name` which is behind a shared reference
  --> main.rs:10:9
   |
10 |         self.name
   |         ^^^^^^^^^ move occurs because `self.name` has type `String`, which does not implement the `Copy` trait
   |
help: consider cloning the value if the performance cost is acceptable
   |
10 |         self.name.clone()
   |                  ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0507`.
```

## What the error means

`&self` is a loan. The caller still owns the `Config`, and expects to get it
back intact.

```text
before      config ──► name ──► [ "api" ]
                       replicas  3

if the move were allowed:

after       config ──► name ──► ???        the caller still has `config`
                       replicas  3         and its `name` field is gone
```

A `String` is three words pointing at a heap buffer. Moving it out would hand
those words to the caller **and** leave them in the struct, which is exactly the
double-free the ownership rules exist to prevent. So the compiler refuses
instead of choosing for you.

:::note
The error is not about `String` being expensive. It is about `String` not being
`Copy`. An `i32` field in the same position compiles, because copying it leaves
the original untouched.
:::

## Fix 1 · lend it, clone it, or consume it

Three answers, and the first one is right most of the time.

```rust main.rs
struct Config {
    name: String,
    replicas: u32,
}

impl Config {
    // Lend it. Costs nothing, and the caller can still read it.
    fn name(&self) -> &str {
        &self.name
    }

    // Copy it out, when the caller genuinely needs an owned String.
    fn name_owned(&self) -> String {
        self.name.clone()
    }

    // Take the whole value. `self`, not `&self`, so nothing is borrowed.
    fn into_name(self) -> String {
        self.name
    }
}

fn main() {
    let config = Config {
        name: String::from("api"),
        replicas: 3,
    };

    println!("{} x{}", config.name(), config.replicas);
    println!("{}", config.name_owned());

    // This consumes `config`, so it goes last.
    println!("{}", config.into_name());
}
```

```output
api x3
api
api
```

| Signature | Gives the caller | Costs | Use when |
| --- | --- | --- | --- |
| `fn name(&self) -> &str` | a borrowed view | nothing | the caller only reads — almost always |
| `fn name_owned(&self) -> String` | an owned copy | one allocation | the value must outlive the borrow |
| `fn into_name(self) -> String` | the original value | the whole `Config` | the struct is finished with |

:::tip
The compiler's own `help:` line suggests `.clone()`, because that is the fix it
can prove correct without reading your intent. It is not usually the best one.
Try changing the return type to `&str` first.
:::

## It hides in an index

Same error, and it rarely looks like a move.

```rust-errors main.rs
// expect: E0507
fn main() {
    let services = vec![String::from("api"), String::from("web")];

    // Indexing gives you the value, and String cannot be copied out.
    let first = services[0];

    println!("{first}");
}
```

```output
error[E0507]: cannot move out of index of `Vec<String>`
 --> main.rs:6:17
  |
6 |     let first = services[0];
  |                 ^^^^^^^^^^^ move occurs because value has type `String`, which does not implement the `Copy` trait
  |
help: consider borrowing here
  |
6 |     let first = &services[0];
  |                 +
help: consider cloning the value if the performance cost is acceptable
  |
6 |     let first = services[0].clone();
  |                            ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0507`.
```

`services[0]` is the `String` itself, not a reference to it. The `Vec` still
owns that slot, so the value cannot leave.

Four ways out, depending on what you actually wanted:

```rust main.rs
fn main() {
    let services = vec![String::from("api"), String::from("web")];

    // 1. Borrow it. Nothing is moved and the Vec is untouched.
    let first: &String = &services[0];
    println!("borrowed: {first}");

    // 2. Clone it, when an owned copy is genuinely needed.
    let owned: String = services[0].clone();
    println!("cloned:   {owned}");

    println!("still here: {services:?}");

    // 3. Remove it, when you want it OUT of the Vec.
    let mut services = services;
    let taken = services.remove(0);
    println!("removed:  {taken}");
    println!("left:     {services:?}");

    // 4. Consume the whole Vec, when nothing else needs it.
    let all: Vec<String> = vec![String::from("worker"), String::from("cron")];
    for service in all.into_iter() {
        println!("consumed: {service}");
    }
}
```

```output
borrowed: api
cloned:   api
still here: ["api", "web"]
removed:  api
left:     ["web"]
consumed: worker
consumed: cron
```

| What you want | Write |
| --- | --- |
| to read it | `&services[0]`, or `services.get(0)` for an `Option` |
| an owned copy, keeping the original | `services[0].clone()` |
| it out, keeping the rest | `services.remove(0)`, or `swap_remove` if order does not matter |
| every element, owned | `for s in services` — that is `into_iter()` |
| every element, borrowed | `for s in &services` — that is `iter()` |

:::warning
`for service in services` consumes the `Vec`. `for service in &services`
borrows it. One character decides whether the collection still exists
afterwards, and E0507's sibling E0382 is what you get for using it after.
:::

## It hides in a method that takes self

The third form, and the one where the compiler's suggestions are incomplete.

```rust-errors main.rs
// expect: E0507
struct Session {
    token: Option<String>,
}

impl Session {
    // &mut self can CHANGE the field, but unwrap() consumes the Option.
    fn consume_token(&mut self) -> String {
        self.token.unwrap()
    }
}

fn main() {
    let mut session = Session {
        token: Some(String::from("abc123")),
    };

    println!("{}", session.consume_token());
}
```

```output
error[E0507]: cannot move out of `self.token` which is behind a mutable reference
 --> main.rs:9:9
  |
9 |         self.token.unwrap()
  |         ^^^^^^^^^^ -------- `self.token` moved due to this method call
  |         |
  |         move occurs because `self.token` has type `Option<String>`, which does not implement the `Copy` trait
  |
note: `std::option::Option::<T>::unwrap` takes ownership of the receiver `self`, which moves `self.token`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/option.rs:613:0
help: consider calling `.as_ref()` to borrow the value's contents
  |
9 |         self.token.as_ref().unwrap()
  |                   +++++++++
help: consider calling `.as_mut()` to mutably borrow the value's contents
  |
9 |         self.token.as_mut().unwrap()
  |                   +++++++++
help: consider cloning the value if the performance cost is acceptable
  |
9 |         self.token.clone().unwrap()
  |                   ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0507`.
```

Read the `note:`. `Option::unwrap` **takes ownership of the receiver**, so
calling it on a field behind `&mut self` tries to move that field out.

The compiler offers `as_ref()`, `as_mut()` and `clone()`. For a token you mean
to consume once, none of those is what you want — and the right answer,
`take()`, is not suggested.

```rust main.rs
struct Session {
    token: Option<String>,
    retries: u32,
}

impl Session {
    // take() swaps in None and hands you what was there. No clone, no error.
    fn consume_token(&mut self) -> Option<String> {
        self.token.take()
    }

    // mem::take leaves the field's Default in place. Works for any Default type.
    fn reset_retries(&mut self) -> u32 {
        std::mem::take(&mut self.retries)
    }

    // Read without taking.
    fn token(&self) -> Option<&str> {
        self.token.as_deref()
    }
}

fn main() {
    let mut session = Session {
        token: Some(String::from("abc123")),
        retries: 4,
    };

    println!("peek:    {:?}", session.token());

    println!("retries: {}", session.reset_retries());
    println!("taken:   {:?}", session.consume_token());

    // The field is None now, and the struct is still perfectly valid.
    println!("peek:    {:?}", session.token());
    println!("again:   {:?}", session.consume_token());
    println!("retries: {}", session.retries);
}
```

```output
peek:    Some("abc123")
retries: 4
taken:   Some("abc123")
peek:    None
again:   None
retries: 0
```

`take()` is the move the compiler will allow, because it puts something back.

```text
unwrap()        read the value out, leave a hole      REJECTED
take()          read the value out, leave None        fine
mem::take()     read the value out, leave Default     fine
mem::replace()  read the value out, leave what you give it   fine
```

That is the whole principle. A `&mut` reference may change what it points at,
so swapping is allowed. What it may not do is leave nothing there at all.

| Method | Leaves behind | For |
| --- | --- | --- |
| `Option::take()` | `None` | an `Option` field consumed once |
| `std::mem::take(&mut x)` | `T::default()` | any field whose type has a `Default` |
| `std::mem::replace(&mut x, v)` | `v` | when the replacement is not the default |
| `Option::as_deref()` | nothing — it borrows | reading an `Option<String>` as `Option<&str>` |
| `.clone()` | the original | when you need both copies |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning `String` from a `&self` getter | E0507 on the field | return `&str` |
| Reaching for `.clone()` first | compiles, and allocates on every call | change the return type to a reference |
| `vec[0]` where the element is not `Copy` | E0507 on the index | `&vec[0]`, or `remove`, or `into_iter` |
| `self.field.unwrap()` behind `&mut self` | E0507 — `unwrap` consumes | `self.field.take()` |
| `for x in collection` when the collection is needed later | it is consumed; the next use is E0382 | `for x in &collection` |
| Matching a reference and binding by value | E0507 in the arm | bind by reference, or match on `&value` |
| Assuming the error is about cost | it is about `Copy`, not about size | an `i32` in the same place compiles |
| Adding `.clone()` inside a hot loop to silence it | an allocation per iteration | borrow, or restructure so ownership moves once |

## The compiler's own explanation

```rust-explain
rustc --explain E0507
```

```output
A borrowed value was moved out.

Erroneous code example:

    use std::cell::RefCell;

    struct TheDarkKnight;

    impl TheDarkKnight {
        fn nothing_is_true(self) {}
    }

    fn main() {
        let x = RefCell::new(TheDarkKnight);

        x.borrow().nothing_is_true(); // error: cannot move out of borrowed content
    }

Here, the `nothing_is_true` method takes the ownership of `self`. However,
`self` cannot be moved because `.borrow()` only provides an `&TheDarkKnight`,
which is a borrow of the content owned by the `RefCell`. To fix this error,
you have three choices:

* Try to avoid moving the variable.
* Somehow reclaim the ownership.
* Implement the `Copy` trait on the type.

This can also happen when using a type implementing `Fn` or `FnMut`, as neither
allows moving out of them (they usually represent closures which can be called
more than once). Much of the text following applies equally well to non-`FnOnce`
closure bodies.

Examples:

    use std::cell::RefCell;

    struct TheDarkKnight;

    impl TheDarkKnight {
        fn nothing_is_true(&self) {} // First case, we don't take ownership
    }

    fn main() {
        let x = RefCell::new(TheDarkKnight);

        x.borrow().nothing_is_true(); // ok!
    }

Or:

    use std::cell::RefCell;

    struct TheDarkKnight;

    impl TheDarkKnight {
        fn nothing_is_true(self) {}
    }

    fn main() {
        let x = RefCell::new(TheDarkKnight);
        let x = x.into_inner(); // we get back ownership

        x.nothing_is_true(); // ok!
    }

Or:

    use std::cell::RefCell;

    #[derive(Clone, Copy)] // we implement the Copy trait
    struct TheDarkKnight;

    impl TheDarkKnight {
        fn nothing_is_true(self) {}
    }

    fn main() {
        let x = RefCell::new(TheDarkKnight);

        x.borrow().nothing_is_true(); // ok!
    }

Moving a member out of a mutably borrowed struct will also cause E0507 error:

    struct TheDarkKnight;

    impl TheDarkKnight {
        fn nothing_is_true(self) {}
    }

    struct Batcave {
        knight: TheDarkKnight
    }

    fn main() {
        let mut cave = Batcave {
            knight: TheDarkKnight
        };
        let borrowed = &mut cave;

        borrowed.knight.nothing_is_true(); // E0507
    }

It is fine only if you put something back. `mem::replace` can be used for that:

    use std::mem;

    let mut cave = Batcave {
        knight: TheDarkKnight
    };
    let borrowed = &mut cave;

    mem::replace(&mut borrowed.knight, TheDarkKnight).nothing_is_true(); // ok!

For more information on Rust's ownership system, take a look at the
[References & Borrowing][references-and-borrowing] section of the Book.

[references-and-borrowing]: https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html
```
