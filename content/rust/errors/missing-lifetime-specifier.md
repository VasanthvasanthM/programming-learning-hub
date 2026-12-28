---
title: "Rust error: missing lifetime specifier (E0106)"
description: Why the compiler cannot work out which input a returned reference borrows from, what the three elision rules cover, and the fix for each place this appears.
kind: error
track: rust
slug: missing-lifetime-specifier
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A signature returns a reference and does not say what it borrows from. The compiler checks each function against its signature alone, never the body, so an ambiguous signature is an error rather than a guess. Name the lifetime, or return an owned value instead.
related:
  - borrowed-value-does-not-live-long-enough
  - cannot-return-reference-to-local-variable
faq:
  - question: Why will the compiler not just read my function body?
    answer: By design. Each function is checked against its signature only, so a change inside a body can never break a caller and the two can be compiled separately. An incomplete signature is therefore an error.
  - question: Why do most of my functions not need this?
    answer: Three elision rules cover the common shapes — a single input reference, or a method taking self. E0106 only appears when those rules leave the output unassigned.
  - question: Does a struct field need a lifetime too?
    answer: Always, if it is a reference. Elision never applies to structs, so a borrowing struct must declare a parameter and use it on the field.
  - question: Should I annotate or return an owned value?
    answer: If the caller needs to keep the result independently, return an owned value. If the result really is a view into an argument, annotate — it avoids the allocation.
  - question: What if the returned reference comes from neither input?
    answer: Then it comes from a local, and no annotation can help. That is E0515, and the fix is to return an owned value.
---

The signature returns a reference and does not say where it borrows from.

```rust-errors main.rs
fn main() {
    let first = String::from("deploy");
    println!("{}", longest(&first, "rollback"));
}

fn longest(left: &str, right: &str) -> &str {
    if left.len() > right.len() { left } else { right }
}
```

```output
error[E0106]: missing lifetime specifier
 --> main.rs:6:40
  |
6 | fn longest(left: &str, right: &str) -> &str {
  |                  ----         ----     ^ expected named lifetime parameter
  |
  = help: this function's return type contains a borrowed value, but the signature does not say whether it is borrowed from `left` or `right`
help: consider introducing a named lifetime parameter
  |
6 | fn longest<'a>(left: &'a str, right: &'a str) -> &'a str {
  |           ++++        ++              ++          ++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0106`.
```

Read the `help` line. The compiler states the problem precisely: it does not
know whether the result is borrowed from `left` or from `right`.

## Why it will not look at the body

The body clearly returns one or the other. The compiler refuses to look, and
that refusal is deliberate.

**Every function is checked against its signature alone.** Two large things
depend on it:

- a change inside a function body can never break a caller
- a function and its callers can be compiled separately, and in any order

So the signature is the contract. An incomplete contract is a compile error,
not an invitation to analyse.

:::note
This is the same principle as requiring parameter types. Rust could often
infer those from the body too, and refuses for the same reasons.
:::

## Fix 1 · name the lifetime

```rust main.rs
fn main() {
    let first = String::from("deploy");
    println!("{}", longest(&first, "rollback"));
}

// Both inputs and the output share 'a: the result is tied to the shorter one.
fn longest<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}
```

```output
rollback
```

Use this when the result genuinely is a **view** into an argument. It costs
nothing at run time.

## Fix 2 · return an owned value

```rust main.rs
fn main() {
    let first = String::from("deploy");
    println!("{}", longest(&first, "rollback"));
}

// No reference out, so nothing to annotate.
fn longest(left: &str, right: &str) -> String {
    if left.len() > right.len() { left.to_string() } else { right.to_string() }
}
```

```output
rollback
```

One allocation, no lifetime, and the caller may keep the result as long as it
likes. Often the better trade.

| | Cost | Caller may outlive the inputs |
| --- | --- | --- |
| `-> &'a str` | nothing | no |
| `-> String` | one allocation | yes |

## Fix 3 · when only one input is a reference

If the ambiguity is accidental, remove it.

```rust main.rs
fn main() {
    let text = String::from("deploy finished");
    println!("{}", prefix(&text, 6));
}

// One input lifetime, so elision assigns it. No annotation needed.
fn prefix(text: &str, upto: usize) -> &str {
    &text[..upto]
}
```

```output
deploy
```

`upto` is a `usize`, not a reference, so there is exactly one input lifetime
and rule 2 settles it.

:::tip
Before annotating, count the **reference** parameters. If there is only one,
elision already handles it and the error is coming from somewhere else.
:::

## On a struct field

Same code, different place, and elision never applies here.

```rust-errors main.rs
struct Excerpt {
    text: &str,
}

fn main() {
    let source = String::from("all checks green");
    let excerpt = Excerpt { text: &source[..3] };
    println!("{}", excerpt.text);
}
```

```output
error[E0106]: missing lifetime specifier
 --> main.rs:2:11
  |
2 |     text: &str,
  |           ^ expected named lifetime parameter
  |
help: consider introducing a named lifetime parameter
  |
1 ~ struct Excerpt<'a> {
2 ~     text: &'a str,
  |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0106`.
```

```rust main.rs
struct Excerpt<'a> {
    text: &'a str,
}

fn main() {
    let source = String::from("all checks green");
    let excerpt = Excerpt { text: &source[..10] };
    println!("{}", excerpt.text);
}
```

```output
all checks
```

A struct with a reference field borrows, so it must declare what from. The
parameter then spreads to every `impl` block and to anything that holds the
struct.

:::warning
A lifetime parameter is contagious. If `Excerpt<'a>` goes into a `Vec`, that
`Vec` carries `'a` too. Storing a `String` instead removes the parameter
entirely for the price of one allocation — usually the right call unless the
type is a genuine short-lived view.
:::

## Where E0106 appears

| Place | Covered by elision | Fix |
| --- | --- | --- |
| one reference parameter, reference returned | **yes** | nothing to do |
| `&self` method returning a reference | **yes** | nothing to do |
| two reference parameters, one returned | no | annotate, or return owned |
| struct field | never | declare `<'a>` on the struct |
| type alias with a reference | never | declare `<'a>` on the alias |
| trait with a method returning a reference | partly | annotate the trait method |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting the compiler to read the body | the error looks unreasonable | the signature is the contract, on purpose |
| Adding `'static` because it compiles | every caller must now pass immortal data | tie the output to the right input |
| Annotating a struct field without a parameter on the struct | undeclared lifetime | `struct S<'a>` first, then `&'a T` |
| Annotating when only one input is a reference | redundant noise | elision already did it |
| Giving each input its own lifetime, then returning either | the output cannot be both | share one lifetime across both inputs |
| Returning a reference built from a local | no annotation can fix it | that is E0515 — return an owned value |
| Reaching for `Box<dyn ..>` to dodge it | a heap allocation and an indirection | `String` is simpler and cheaper |

## The compiler's own explanation

```rust-explain
rustc --explain E0106
```

```output
This error indicates that a lifetime is missing from a type. If it is an error
inside a function signature, the problem may be with failing to adhere to the
lifetime elision rules (see below).

Erroneous code examples:

    struct Foo1 { x: &bool }
                  // ^ expected lifetime parameter
    struct Foo2<'a> { x: &'a bool } // correct

    struct Bar1 { x: Foo2 }
                  // ^^^^ expected lifetime parameter
    struct Bar2<'a> { x: Foo2<'a> } // correct

    enum Baz1 { A(u8), B(&bool), }
                      // ^ expected lifetime parameter
    enum Baz2<'a> { A(u8), B(&'a bool), } // correct

    type MyStr1 = &str;
               // ^ expected lifetime parameter
    type MyStr2<'a> = &'a str; // correct

Lifetime elision is a special, limited kind of inference for lifetimes in
function signatures which allows you to leave out lifetimes in certain cases.
For more background on lifetime elision see [the book][book-le].

The lifetime elision rules require that any function signature with an elided
output lifetime must either have:

 - exactly one input lifetime
 - or, multiple input lifetimes, but the function must also be a method with a
   `&self` or `&mut self` receiver

In the first case, the output lifetime is inferred to be the same as the unique
input lifetime. In the second case, the lifetime is instead inferred to be the
same as the lifetime on `&self` or `&mut self`.

Here are some examples of elision errors:

    // error, no input lifetimes
    fn foo() -> &str { }

    // error, `x` and `y` have distinct lifetimes inferred
    fn bar(x: &str, y: &str) -> &str { }

    // error, `y`'s lifetime is inferred to be distinct from `x`'s
    fn baz<'a>(x: &'a str, y: &str) -> &str { }

[book-le]: https://doc.rust-lang.org/book/ch10-03-lifetime-syntax.html#lifetime-elision
```
