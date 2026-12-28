---
title: Why lifetimes exist
description: What a lifetime annotation actually says, the dangling reference it prevents, and why the compiler cannot work it out for you across a function boundary.
kind: lesson
track: rust
block: E · Lifetimes
order: 18
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A lifetime does not make anything live longer. It is a name for a relationship the compiler must check — that a reference never outlives the value it points at. You write one only when a signature leaves that relationship ambiguous.
faq:
  - question: Does a lifetime annotation change how long a value lives?
    answer: No. It changes nothing at run time. It only tells the compiler which references are related, so it can reject any arrangement where one would dangle.
  - question: Why does the compiler need me to say it?
    answer: It checks each function against its signature alone, never against the bodies of its callers. If the signature does not say which input the output borrows from, no amount of analysis can supply it.
  - question: Is a lifetime the same as a scope?
    answer: Closely related but not identical. A scope is a region of code; a lifetime is the span during which a reference must stay valid, which ends at its last use rather than at the closing brace.
  - question: What does the tick in 'a mean?
    answer: Nothing on its own. It is just the syntax for naming a lifetime, the way a capital T names a type parameter. The name 'a is a convention, not a keyword.
  - question: Do lifetimes slow my program down?
    answer: Not at all. Every lifetime is erased after checking. The compiled program contains no lifetime information and performs no checks related to them.
---

A lifetime does not make anything live longer. It is a **name for a
relationship** that the compiler checks.

```rust main.rs
fn main() {
    let first = String::from("deploy");
    let second = String::from("rollback");

    // The result borrows from one of the arguments — the signature says which.
    let winner = longest(&first, &second);

    println!("{winner}");
}

// 'a says: the result borrows from BOTH inputs, so it may not outlive either.
fn longest<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}
```

```output
rollback
```

Nothing in that program is slower, bigger, or different at run time because of
`'a`. It is a claim the compiler verifies and then throws away.

On this page you will learn:

- the bug lifetimes exist to prevent
- what an annotation actually asserts
- why the compiler cannot infer it across a function boundary
- why none of it costs anything at run time

## The bug they prevent

A reference is an address. If the value behind it is freed, the reference
points at memory that belongs to something else now.

```rust-errors main.rs
fn main() {
    let reference;

    {
        let value = String::from("temporary");
        reference = &value;
    } // `value` is dropped here, and its buffer is freed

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
7 |     } // `value` is dropped here, and its buffer is freed
  |     - `value` dropped here while still borrowed
8 |
9 |     println!("{reference}");
  |                --------- borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

:::warning
This is a **dangling reference**. In C the same shape compiles, and prints
whatever happens to be at that address — often the right answer in testing and
the wrong one in production.
:::

The compiler's message is the whole lesson: *"borrowed value does not live long
enough"*. The reference was asked to survive the value.

## What an annotation asserts

:::syntax
```rust
fn pick<'a>(left: &'a str, right: &'a str) -> &'a str
//      ^^^^        ^^           ^^              ^^
//      declare     input        input           output
```

Read it as: *for some region `'a`, both inputs are valid, and the result is
valid for that same region.*
:::

So an annotation is a **promise about where the output came from**. It does not
say how long anything lives; it says what must outlive what.

| Written | Means |
| --- | --- |
| `&'a str` | a reference valid for at least region `'a` |
| two inputs sharing `'a` | the result is tied to the shorter of the two |
| `&'static str` | valid for the whole program, e.g. a literal |
| no annotation | the compiler filled it in — see the elision rules |

## Why the compiler cannot guess

This is the part most explanations skip, and it is the reason the feature
exists at all.

**The compiler checks every function against its signature, never against its
callers.** That is a deliberate design decision with large benefits: a change
inside a function body can never break a caller, and the two can be compiled
separately.

Now look at an unannotated signature:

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

Two references in, one out. The body picks one at run time, so the output
borrows from `left` **or** from `right` — and the signature does not say.

The caller needs to know which, to decide how long the result may be held. The
compiler refuses to guess, because guessing wrongly is a dangling reference.

:::note
Notice what the error offers: it suggests the annotation rather than analysing
the body. It will not look inside, on principle. The signature is the contract,
and an incomplete contract is a compile error.
:::

## The shorter of the two

When two inputs share a lifetime, the result is bounded by whichever ends
first.

```rust-errors main.rs
fn main() {
    let long_lived = String::from("deploy");
    let result;

    {
        let short_lived = String::from("rollback-sequence");
        result = longest(&long_lived, &short_lived);
    }

    println!("{result}");
}

fn longest<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}
```

```output
error[E0597]: `short_lived` does not live long enough
  --> main.rs:7:39
   |
 6 |         let short_lived = String::from("rollback-sequence");
   |             ----------- binding `short_lived` declared here
 7 |         result = longest(&long_lived, &short_lived);
   |                                       ^^^^^^^^^^^^ borrowed value does not live long enough
 8 |     }
   |     - `short_lived` dropped here while still borrowed
 9 |
10 |     println!("{result}");
   |                ------ borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

The actual longest string here is `short_lived`, and it is gone by the
`println!`. The compiler does not need to know which branch ran — sharing `'a`
means the result is only valid while **both** inputs are.

And that is the correct answer. A rule that depended on which branch ran would
have to be checked at run time.

## Why it works

Lifetimes are a **static** approach to a problem other languages solve at run
time, or do not solve.

| Language | How it stops a dangling reference |
| --- | --- |
| C / C++ | nothing — it is your job |
| Java, Go, Python | a garbage collector keeps the value alive |
| Swift | reference counting, at run time |
| **Rust** | the compiler refuses the program |

The cost is paid at compile time, in annotations you occasionally write. What
you get back:

- **no garbage collector**, so no pauses and no runtime
- **no reference counting**, so no atomic increments on every copy
- **no checks in the binary** — every lifetime is erased after checking

```text
you write      fn longest<'a>(l: &'a str, r: &'a str) -> &'a str
compiler sees  a constraint system: 'a outlives the result
binary gets    two pointers and a branch
```

The region `'a` is not stored anywhere. It is solved like an equation and
discarded.

:::tip
When an annotation feels arbitrary, ask the caller's question: *how long may I
hold the thing this returns?* The annotation is the answer, written down. That
reframing turns most lifetime errors into obvious ones.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `'a` as "make this live longer" | you add annotations hoping to extend a value | it only describes; extend the value's scope instead |
| Expecting the compiler to read the function body | you fight E0106 | the signature is the contract; annotate it |
| Returning a reference to a local | E0515, which no annotation can fix | return the owned value |
| Assigning a reference to an outer variable in an inner block | E0597, the value dies first | declare the value in the outer scope |
| Adding `'static` to silence an error | you now demand the caller pass something immortal | tie the output to the right input instead |
| Annotating everything, just in case | unreadable signatures, and callers you have over-constrained | let elision do its job; annotate when told to |
| Believing lifetimes cost performance | you avoid references and clone instead | they are erased; cloning is the real cost |

## Practice

<details><summary>Return a borrowed field, and see what the annotation commits you to.</summary>

```rust main.rs
struct Config {
    name: String,
    fallback: String,
}

impl Config {
    // Returning a reference tied to &self: the result may not outlive the Config.
    fn active<'a>(&'a self, prefer_fallback: bool) -> &'a str {
        if prefer_fallback { &self.fallback } else { &self.name }
    }
}

fn main() {
    let config = Config {
        name: String::from("primary"),
        fallback: String::from("secondary"),
    };

    println!("{}", config.active(false));
    println!("{}", config.active(true));

    // Still valid, because `config` is still alive.
    let chosen = config.active(false);
    println!("chosen: {chosen}");
}
```

```output
primary
secondary
chosen: primary
```

Three things this signature settles:

- **The result borrows from `self`.** Both branches return a field, so tying
  the output to `&self` covers either one.
- **The caller cannot outlive the `Config`.** Drop `config` while `chosen` is
  alive and the compiler rejects it — which is the guarantee, not a limitation.
- **`'a` here is optional.** One input reference means elision infers exactly
  this, so `fn active(&self, ..) -> &str` compiles identically. It is written
  out to show what elision is doing.

</details>

:::keypoints
- A lifetime names a relationship between references. It never changes how long a value lives.
- They exist to make a dangling reference a compile error rather than a production bug.
- The compiler checks a function against its **signature alone**, which is why it cannot infer what the signature leaves out.
- Two inputs sharing `'a` tie the result to the shorter of the two, with no run-time check.
- `'static` means valid for the whole program — a promise, not a fix.
- Everything is erased after checking: no GC, no refcount, nothing in the binary.
- When stuck, ask the caller's question: how long may I hold what this returns?
:::
