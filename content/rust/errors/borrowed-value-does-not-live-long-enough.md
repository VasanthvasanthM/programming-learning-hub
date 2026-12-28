---
title: "Rust error: does not live long enough (E0597)"
description: Why a borrow outlived the value it points at, how to read the three labels the compiler gives you, and the four fixes ordered by how often they are right.
kind: error
track: rust
slug: borrowed-value-does-not-live-long-enough
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A reference was still in use after the value it points at was dropped. Almost always the value was declared inside a narrower scope than the reference. Move the value's declaration outward, or stop using the reference before the value goes away.
related:
  - cannot-return-reference-to-local-variable
  - missing-lifetime-specifier
faq:
  - question: What does "dropped here while still borrowed" mean?
    answer: It names the exact closing brace where the value is freed, and tells you a reference to it is used after that point. The fix is to make one of those two things move.
  - question: Why does declaring the value earlier fix it?
    answer: Because a value is dropped at the end of the scope it was declared in. Declaring it in the outer scope makes it outlive the reference rather than the other way round.
  - question: Is this the same as E0515?
    answer: They are close. E0515 is specifically returning a reference to a local out of a function. E0597 is the general case, usually a borrow escaping an inner block.
  - question: Will cloning fix it?
    answer: It will, by removing the borrow entirely. That is the right answer when you wanted the value rather than a view of it, and the wrong one when you are cloning to avoid rearranging two lines.
  - question: Why does a temporary in a let statement get dropped so early?
    answer: A temporary lives to the end of the enclosing statement, not the block. Binding it to a variable first gives it a name and a scope, which is what the compiler suggests.
---

A reference was still in use after the value behind it was dropped.

```rust-errors main.rs
fn main() {
    let reference;

    {
        let value = String::from("temporary");
        reference = &value;
    }

    println!("{reference}");
}
```

```output
error[E0597]: `value` does not live long enough
 --> main.rs:6:21
  |
5 |         let value = String::from("temporary");
  |             ----- binding `value` declared here
6 |         reference = &value;
  |                     ^^^^^^ borrowed value does not live long enough
7 |     }
  |     - `value` dropped here while still borrowed
8 |
9 |     println!("{reference}");
  |                --------- borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

## Reading the three labels

Every E0597 gives you the same three, and together they are the whole story.

| Label | Question it answers |
| --- | --- |
| `binding ... declared here` | where the value lives |
| `borrowed value does not live long enough` | where the borrow was taken |
| `dropped here while still borrowed` | **where the value dies** |
| `borrow later used here` | why the borrow is still alive |

Compare the third and fourth. The value dies at one line and is used at a
later one. Every fix closes that gap, from one end or the other.

## Fix 1 · declare the value in the outer scope

The common case, and usually a one-line move.

```rust main.rs
fn main() {
    // Declared out here, so it outlives the reference.
    let value = String::from("temporary");
    let reference = &value;

    println!("{reference}");
}
```

```output
temporary
```

A value is dropped at the end of **the scope it was declared in**. Move the
declaration out and the drop moves out with it.

## Fix 2 · finish with the borrow first

If the value genuinely belongs in the inner scope, use the reference there.

```rust main.rs
fn main() {
    {
        let value = String::from("temporary");
        let reference = &value;

        println!("{reference}");
    } // both gone together, in the right order

    println!("done");
}
```

```output
temporary
done
```

## Fix 3 · take the value, not a view of it

When you wanted the data rather than a window onto it.

```rust main.rs
fn main() {
    let owned;

    {
        let value = String::from("temporary");
        // Copy it out. No borrow survives the block.
        owned = value.clone();
    }

    println!("{owned}");
}
```

```output
temporary
```

Better still, move it out — no allocation at all:

```rust main.rs
fn main() {
    let owned;

    {
        let value = String::from("temporary");
        // A move, not a copy. `value` is finished; the String lives on.
        owned = value;
    }

    println!("{owned}");
}
```

```output
temporary
```

:::tip
Reach for the move before the clone. `owned = value` transfers the same heap
buffer and costs nothing, where `clone` allocates a second one.
:::

## The temporary that dies at the semicolon · E0716

This version confuses people, because no block is involved. It also arrives
under a **different code** — `E0716`, *temporary value dropped while borrowed*
— which is why searching for E0597 may not find it. The cause and the cure are
the same, so it belongs on this page.

```rust-errors main.rs
fn main() {
    let longest = pick(&String::from("deploy"), &String::from("rollback"));

    println!("{longest}");
}

fn pick<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}
```

```output
error[E0716]: temporary value dropped while borrowed
 --> main.rs:2:25
  |
2 |     let longest = pick(&String::from("deploy"), &String::from("rollback"));
  |                         ^^^^^^^^^^^^^^^^^^^^^^                            - temporary value is freed at the end of this statement
  |                         |
  |                         creates a temporary value which is freed while still in use
3 |
4 |     println!("{longest}");
  |                ------- borrow later used here
  |
help: consider using a `let` binding to create a longer lived value
  |
2 ~     let binding = String::from("deploy");
3 ~     let longest = pick(&binding, &String::from("rollback"));
  |

error[E0716]: temporary value dropped while borrowed
 --> main.rs:2:50
  |
2 |     let longest = pick(&String::from("deploy"), &String::from("rollback"));
  |                                                  ^^^^^^^^^^^^^^^^^^^^^^^^ - temporary value is freed at the end of this statement
  |                                                  |
  |                                                  creates a temporary value which is freed while still in use
3 |
4 |     println!("{longest}");
  |                ------- borrow later used here
  |
help: consider using a `let` binding to create a longer lived value
  |
2 ~     let binding = String::from("rollback");
3 ~     let longest = pick(&String::from("deploy"), &binding);
  |

error: aborting due to 2 previous errors

For more information about this error, try `rustc --explain E0716`.
```

Those two `String`s have no owner. They are **temporaries**, and a temporary
lives to the end of the enclosing statement — the semicolon on line 2.

Give them names and they get a scope:

```rust main.rs
fn main() {
    let first = String::from("deploy");
    let second = String::from("rollback");

    let longest = pick(&first, &second);

    println!("{longest}");
}

fn pick<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}
```

```output
rollback
```

:::note
This is why the compiler's suggestion is so often "consider using a `let`
binding to create a longer lived value". It is not style advice. A binding is
what gives a temporary a scope.
:::

## A struct holding the reference

The same error, one level up, and the message points at the struct's field.

```rust-errors main.rs
struct Watcher<'a> {
    target: &'a str,
}

fn main() {
    let watcher;

    {
        let name = String::from("deploy-job");
        watcher = Watcher { target: &name };
    }

    println!("{}", watcher.target);
}
```

```output
error[E0597]: `name` does not live long enough
  --> main.rs:10:37
   |
 9 |         let name = String::from("deploy-job");
   |             ---- binding `name` declared here
10 |         watcher = Watcher { target: &name };
   |                                     ^^^^^ borrowed value does not live long enough
11 |     }
   |     - `name` dropped here while still borrowed
12 |
13 |     println!("{}", watcher.target);
   |                    -------------- borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

A struct holding a reference **is** a borrow. The lifetime parameter is what
lets the compiler say so, and the fix is the same: declare `name` outside.

## Which fix to pick

| Situation | Fix |
| --- | --- |
| the value is declared in an inner block | move the declaration out |
| the reference is only needed inside | move the use in |
| you wanted the data, not a view | move or clone the value out |
| the value is an unnamed temporary | bind it with `let` first |
| you are returning it from a function | that is E0515 — return an owned value |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Declaring the reference outside and the value inside | the value dies first, every time | swap which scope the value is in |
| Passing `&String::from("x")` to a function that returns a reference | the temporary dies at the semicolon | `let` it first |
| Adding a lifetime annotation to fix it | no annotation can make a value live longer | change the scopes, not the signature |
| Adding `'static` | the error moves to the caller | the value is not immortal; stop pretending it is |
| Cloning inside a hot loop to dodge it | real cost, to avoid rearranging two lines | reorder first; clone when you need the value |
| Expecting the drop at the last use | values drop at the end of their scope, borrows end at last use | the two are different, and this error is about the first |
| Wrapping in `Rc` or `RefCell` | shared ownership solves a different problem | those are for multiple owners, not short scopes |

## The compiler's own explanation

```rust-explain
rustc --explain E0597
```

```output
This error occurs because a value was dropped while it was still borrowed.

Erroneous code example:

    struct Foo<'a> {
        x: Option<&'a u32>,
    }

    let mut x = Foo { x: None };
    {
        let y = 0;
        x.x = Some(&y); // error: `y` does not live long enough
    }
    println!("{:?}", x.x);

Here, `y` is dropped at the end of the inner scope, but it is borrowed by
`x` until the `println`. To fix the previous example, just remove the scope
so that `y` isn't dropped until after the println

    struct Foo<'a> {
        x: Option<&'a u32>,
    }

    let mut x = Foo { x: None };

    let y = 0;
    x.x = Some(&y);

    println!("{:?}", x.x);
```
