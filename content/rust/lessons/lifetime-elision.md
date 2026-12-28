---
title: Lifetime elision
description: The three rules that let you leave lifetimes out, how to apply them by hand to any signature, and the one case where they deliberately give up.
kind: lesson
track: rust
block: E · Lifetimes
order: 19
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Elision is the compiler filling in lifetimes you did not write, using three fixed rules. Each parameter gets its own lifetime, a single input lifetime is given to every output, and a method taking self gives the output self's lifetime. If the rules do not settle it, you get an error rather than a guess.
faq:
  - question: Why do most functions need no lifetime annotations?
    answer: Because the three elision rules cover the common shapes — one reference in, or a method taking self. Those are the majority of real signatures, so the annotation is usually redundant.
  - question: Are the elision rules a guess?
    answer: No. They are fixed, published rules applied mechanically. When they do not determine an answer the compiler stops and asks, rather than picking something plausible.
  - question: Does elision ever produce the wrong lifetime?
    answer: It can produce one that is correct but more restrictive than you wanted, usually by tying an output to self when you meant to tie it to another parameter. Writing the annotation explicitly overrides it.
  - question: Do the rules apply to structs?
    answer: No. A struct holding a reference must always name its lifetime. Elision applies to function and method signatures only.
  - question: How do I see what the compiler inferred?
    answer: Apply the three rules by hand, or remove an annotation and read the error. The compiler names the lifetime it expected, which tells you what it had inferred.
---

Elision is the compiler **writing the lifetimes for you**, by three fixed
rules.

```rust main.rs
fn main() {
    let text = String::from("deploy finished cleanly");

    println!("{}", first_word(&text));
    println!("{}", first_word("cache cleared"));
}

// What you write:
fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(at) => &text[..at],
        None => text,
    }
}

// What the compiler reads:
//   fn first_word<'a>(text: &'a str) -> &'a str
```

```output
deploy
cache
```

One reference in, one out. There is only one place the output could have come
from, so the compiler fills it in.

On this page you will learn:

- the three rules, in the order they are applied
- how to run them by hand on any signature
- which common signatures they cover
- the case where they deliberately stop

## The three rules

:::syntax
```text
1. Every elided lifetime in the PARAMETERS gets its own fresh lifetime.
2. If there is exactly ONE input lifetime, it is given to every output.
3. If one of the parameters is &self or &mut self, SELF's lifetime
   is given to every output. (Rule 3 beats rule 2.)
```

They are applied in order. If an output lifetime is still unassigned
afterwards, the compiler stops and reports E0106.
:::

That is the complete specification. Nothing else is involved.

## Running them by hand

Work through a signature left to right and the result is never surprising.

**One input.**

```text
you write   fn trim(text: &str) -> &str
rule 1      fn trim<'a>(text: &'a str) -> &str
rule 2      fn trim<'a>(text: &'a str) -> &'a str      ✓ settled
```

**A method.**

```text
you write   fn name(&self) -> &str
rule 1      fn name<'a>(&'a self) -> &str
rule 3      fn name<'a>(&'a self) -> &'a str           ✓ settled
```

**Two inputs, no self.**

```text
you write   fn longest(l: &str, r: &str) -> &str
rule 1      fn longest<'a, 'b>(l: &'a str, r: &'b str) -> &str
rule 2      does not apply — there are two input lifetimes
rule 3      does not apply — no self
                                                        ✗ E0106
```

The third one is the error from the previous page, and now you can predict it.

## What is covered

In practice the rules cover nearly everything.

```rust main.rs
struct Document {
    title: String,
    body: String,
}

impl Document {
    // Rule 3: output borrows from &self.
    fn title(&self) -> &str {
        &self.title
    }

    // Rule 3 again, even with an extra reference parameter.
    fn section(&self, _marker: &str) -> &str {
        &self.body
    }
}

// Rule 2: one input lifetime.
fn shout(text: &str) -> String {
    text.to_uppercase()
}

// No output reference at all — nothing to settle.
fn length(text: &str) -> usize {
    text.len()
}

fn main() {
    let doc = Document {
        title: String::from("nightly report"),
        body: String::from("all green"),
    };

    println!("{}", doc.title());
    println!("{}", doc.section("body"));
    println!("{}", shout(doc.title()));
    println!("{}", length(doc.title()));
}
```

```output
nightly report
all green
NIGHTLY REPORT
14
```

Four signatures, no annotations, and none of them ambiguous.

| Signature shape | Settled by | Annotation needed |
| --- | --- | --- |
| `fn f(a: &T) -> &U` | rule 2 | no |
| `fn f(&self) -> &U` | rule 3 | no |
| `fn f(&self, b: &T) -> &U` | rule 3 | no |
| `fn f(a: &T) -> Owned` | nothing to settle | no |
| `fn f(a: &T, b: &T) -> &U` | nothing | **yes** |
| `struct S { f: &T }` | rules do not apply | **yes** |

## Where rule 3 is too generous

Rule 3 is a convenience that is occasionally wrong — not unsafe, but more
restrictive than you meant.

```rust-errors main.rs
struct Finder {
    prefix: String,
}

impl Finder {
    // Elision ties the output to &self, NOT to `haystack`.
    fn find_in(&self, haystack: &str) -> &str {
        &haystack[..self.prefix.len()]
    }
}

fn main() {
    let finder = Finder { prefix: String::from("abc") };
    println!("{}", finder.find_in("abcdef"));
}
```

```output
error: lifetime may not live long enough
 --> main.rs:8:9
  |
7 |     fn find_in(&self, haystack: &str) -> &str {
  |                -                - let's call the lifetime of this reference `'1`
  |                |
  |                let's call the lifetime of this reference `'2`
8 |         &haystack[..self.prefix.len()]
  |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ method was supposed to return data with lifetime `'2` but it is returning data with lifetime `'1`
  |
help: consider introducing a named lifetime parameter and update trait if needed
  |
7 |     fn find_in<'a>(&self, haystack: &'a str) -> &'a str {
  |               ++++                   ++          ++

error: aborting due to 1 previous error
```

The body returns a slice of `haystack`, but rule 3 already promised the output
borrows from `self`. The two disagree, so it does not compile.

Notice there is **no error code** on that one. Region errors from the borrow
checker often carry none, which also means `rustc --explain` has nothing to
offer. The `'1` and `'2` labels are the compiler naming the two lifetimes it
invented under rule 1, so it can tell you which one it expected.

Say what you meant:

```rust main.rs
struct Finder {
    prefix: String,
}

impl Finder {
    // Tie the output to `haystack`, where it actually comes from.
    fn find_in<'h>(&self, haystack: &'h str) -> &'h str {
        &haystack[..self.prefix.len()]
    }
}

fn main() {
    let finder = Finder { prefix: String::from("abc") };

    println!("{}", finder.find_in("abcdef"));

    // And because the result is tied to the argument, not to the Finder,
    // this is fine even after the Finder is gone.
    let found = {
        let temporary = Finder { prefix: String::from("ab") };
        temporary.find_in("abcdef")
    };

    println!("{found}");
}
```

```output
abc
ab
```

That last block is the payoff. The explicit `'h` lets the result outlive the
`Finder`, which rule 3's version would have forbidden.

:::note
This is the one place elision regularly needs overriding: a method whose
output borrows from a **parameter** rather than from `self`. The rule is not
wrong — it is a default, and defaults are sometimes not what you meant.
:::

## Why it works

Elision is **not inference**. Nothing is deduced from the function body.

That distinction matters, and it is why the rules can be so simple:

| | Looks at the body | Can surprise you |
| --- | --- | --- |
| Type inference | yes | occasionally |
| **Lifetime elision** | **no** | no — the rules are fixed |

Because elision is purely syntactic, two things follow.

**A signature means exactly one thing.** You can read any Rust signature and
know the lifetimes without seeing the implementation. So can the compiler, and
so can every caller.

**Changing a body can never change a signature.** Rewriting `first_word` to
return `&text[..1]` instead of `&text[..at]` cannot alter what callers are
allowed to do, because the lifetime came from the signature, not the body.

:::tip
If you cannot tell what the compiler inferred, delete the annotation and read
the error. It names the lifetime it expected, which is a direct readout of
what the rules produced.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting elision to read the body | you are surprised by E0106 | it is syntactic; it never looks inside |
| Assuming two input references will work out | E0106 on the output | name the lifetime the output borrows from |
| Letting rule 3 tie an output to `self` by accident | the result cannot outlive the receiver | annotate the parameter it really borrows from |
| Annotating a struct's reference field as elided | structs are not covered | always name a struct's lifetime |
| Adding `'a` to a function with no output reference | noise, and a harder signature to read | nothing to settle, so write nothing |
| Writing `'static` when rule 2 would have worked | callers must now pass immortal data | leave it elided |
| Believing elision changes behaviour | you look for run-time differences | it is shorthand; the compiled result is identical |

## Practice

<details><summary>Predict the elided signature, then make the compiler confirm it.</summary>

```rust main.rs
struct Buffer {
    data: String,
}

impl Buffer {
    // Rule 3 → fn head<'a>(&'a self) -> &'a str
    fn head(&self) -> &str {
        &self.data[..3]
    }

    // Rule 3 → the output borrows from self, and `extra` is independent.
    // That is correct here: the result IS from self.
    fn with_note(&self, extra: &str) -> &str {
        let _ = extra;
        &self.data
    }

    // Written out, because the output comes from the PARAMETER.
    fn echo<'p>(&self, phrase: &'p str) -> &'p str {
        phrase
    }
}

fn main() {
    let buffer = Buffer { data: String::from("deploy finished") };

    println!("{}", buffer.head());
    println!("{}", buffer.with_note("ignored"));

    // Tied to the argument, so it outlives the Buffer it came from.
    let echoed = {
        let temporary = Buffer { data: String::from("gone soon") };
        temporary.echo("survives")
    };

    println!("{echoed}");
}
```

```output
dep
deploy finished
survives
```

Three decisions make this work:

- **`head` and `with_note` leave it elided.** Both really do return something
  borrowed from `self`, so rule 3 gives the right answer.
- **`echo` names `'p`.** Its result comes from the parameter, so rule 3's
  default would have been wrong — not unsafe, just needlessly tight.
- **The inner block proves the difference.** `echoed` outlives the `Buffer`
  that produced it, which is only legal because the lifetime was written out.

</details>

:::keypoints
- Elision fills in lifetimes by three fixed rules: fresh lifetime per parameter, one input lifetime goes to every output, and `self` wins when present.
- The rules are applied in order, and rule 3 beats rule 2.
- They are **syntactic**: nothing is inferred from the function body, ever.
- If the rules leave an output unassigned, you get E0106 instead of a guess.
- They cover one-reference functions and `&self` methods, which is most real code.
- Override rule 3 when a method's output borrows from a parameter rather than from `self`.
- Structs are never covered. A reference field always names its lifetime.
:::
