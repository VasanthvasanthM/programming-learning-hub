---
title: When you must annotate
description: The four situations that need a written lifetime, how a struct holding a reference works, and why adding 'static to silence an error is almost always wrong.
kind: lesson
track: rust
block: E · Lifetimes
order: 20
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Four situations need a written lifetime: two or more input references where one is returned, a struct that holds a reference, the impl block for such a struct, and anywhere you genuinely mean 'static. Everything else is covered by elision.
faq:
  - question: When does a struct need a lifetime parameter?
    answer: Whenever any field is a reference. The struct borrows, so it must declare what it borrows from, and the compiler then stops it outliving that data.
  - question: Should I store a String or a &str in a struct?
    answer: Store a String unless you have a reason not to. Owning avoids the lifetime parameter entirely, and the cost is one allocation. Borrow only when copying would be genuinely wasteful.
  - question: What does 'static actually mean?
    answer: Valid for the entire run of the program. String literals are 'static because they live in the binary. It is a very strong requirement, not a way to make an error go away.
  - question: Why does adding 'static fix my error?
    answer: It usually does not fix it, it moves it. The function now compiles and every caller must supply immortal data instead, so the error reappears at the call site.
  - question: Why does impl need the lifetime written twice?
    answer: Because impl declares the parameter and the type uses it. The first is a declaration, like a generic parameter, and the second is the type being implemented.
---

Four situations need a written lifetime. Everything else, elision covers.

```rust main.rs
// 1. Two input references, one of them returned.
fn longest<'a>(left: &'a str, right: &'a str) -> &'a str {
    if left.len() > right.len() { left } else { right }
}

// 2. A struct that holds a reference.
struct Excerpt<'a> {
    text: &'a str,
}

// 3. The impl block for that struct.
impl<'a> Excerpt<'a> {
    fn text(&self) -> &str {
        self.text
    }
}

// 4. Where you genuinely mean "for the whole program".
const BANNER: &'static str = "deploy tool";

fn main() {
    let first = String::from("deploy");
    println!("{}", longest(&first, "rollback"));

    let source = String::from("all checks green");
    let excerpt = Excerpt { text: &source[..3] };
    println!("{}", excerpt.text());

    println!("{BANNER}");
}
```

```output
rollback
all
deploy tool
```

On this page you will learn:

- how a struct that borrows is declared and bounded
- why `impl` names the lifetime twice
- what `'static` really requires
- when to own instead of borrow

## A struct that holds a reference

A struct with a reference field **borrows**, so it must say what from.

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

Elision does not apply to structs, ever. The declaration must carry the
parameter:

```rust main.rs
struct Excerpt<'a> {
    text: &'a str,
}

fn main() {
    let source = String::from("all checks green");

    let excerpt = Excerpt { text: &source[..10] };

    println!("{}", excerpt.text);
    println!("the source is still here: {source}");
}
```

```output
all checks
the source is still here: all checks green
```

The annotation means: **an `Excerpt<'a>` may not outlive the `'a` it borrowed
from.** The compiler now enforces exactly that:

```rust-errors main.rs
struct Excerpt<'a> {
    text: &'a str,
}

fn main() {
    let excerpt;

    {
        let source = String::from("all checks green");
        excerpt = Excerpt { text: &source[..10] };
    }

    println!("{}", excerpt.text);
}
```

```output
error[E0597]: `source` does not live long enough
  --> main.rs:10:36
   |
 9 |         let source = String::from("all checks green");
   |             ------ binding `source` declared here
10 |         excerpt = Excerpt { text: &source[..10] };
   |                                    ^^^^^^ borrowed value does not live long enough
11 |     }
   |     - `source` dropped here while still borrowed
12 |
13 |     println!("{}", excerpt.text);
   |                    ------------ borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

Without the lifetime parameter there would be nothing to check. With it, the
struct is as safe as the reference inside it.

## Why impl names it twice

```text
impl<'a> Excerpt<'a> {
     ^^^^          ^^^^
     declares      uses it, because the type is Excerpt<'a>
```

The first is a declaration, exactly like `impl<T> Wrapper<T>`. The second is
the type being implemented, which happens to be generic over a lifetime.

```rust main.rs
struct Excerpt<'a> {
    text: &'a str,
}

impl<'a> Excerpt<'a> {
    // Rule 3 applies inside, so these need nothing.
    fn len(&self) -> usize {
        self.text.len()
    }

    fn shout(&self) -> String {
        self.text.to_uppercase()
    }

    // Returning the borrowed text with ITS lifetime, not self's.
    // This outlives &self, which is what makes it worth writing.
    fn into_text(self) -> &'a str {
        self.text
    }
}

fn main() {
    let source = String::from("all checks green");

    let text = {
        let excerpt = Excerpt { text: &source[..10] };
        println!("{} characters", excerpt.len());
        println!("{}", excerpt.shout());
        excerpt.into_text()
    };

    // The Excerpt is gone; the borrow of `source` is not.
    println!("{text}");
}
```

```output
10 characters
ALL CHECKS
all checks
```

`into_text` is the interesting one. It returns `&'a str` — the lifetime of the
**borrowed data**, not of `self` — so the result survives the struct.

:::note
This is the pattern behind iterator and parser types throughout the standard
library. The handle is temporary; the data it points at is not.
:::

## What 'static really means

`'static` means **valid for the entire run of the program**. Not "long", not
"global" — the whole program.

```rust main.rs
fn main() {
    // A literal lives in the binary, so it is 'static.
    let literal: &'static str = "deploy tool";

    // This is NOT 'static: it is owned, on the heap, and dropped at the brace.
    let owned = String::from("deploy tool");

    println!("{literal} / {owned}");
    println!("{}", needs_static("compiled in"));
}

fn needs_static(text: &'static str) -> usize {
    text.len()
}
```

```output
deploy tool / deploy tool
11
```

Now the trap. `'static` on a parameter looks like a fix and is a demand:

```rust-errors main.rs
fn main() {
    let runtime_value = String::from("built at run time");

    println!("{}", needs_static(&runtime_value));
}

fn needs_static(text: &'static str) -> usize {
    text.len()
}
```

```output
error[E0597]: `runtime_value` does not live long enough
 --> main.rs:4:33
  |
2 |     let runtime_value = String::from("built at run time");
  |         ------------- binding `runtime_value` declared here
3 |
4 |     println!("{}", needs_static(&runtime_value));
  |                    -------------^^^^^^^^^^^^^^-
  |                    |            |
  |                    |            borrowed value does not live long enough
  |                    argument requires that `runtime_value` is borrowed for `'static`
5 | }
  | - `runtime_value` dropped here while still borrowed

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0597`.
```

The function compiles perfectly. The **caller** is now impossible to satisfy
with anything computed at run time.

:::warning
If adding `'static` made an error go away, check where it went. Nine times out
of ten it moved to the call site, and the real fix was to tie the output to
the right input.
:::

| You wrote | You are requiring |
| --- | --- |
| `&str` | any reference, for as long as the call needs |
| `&'a str` | a reference tied to something else in the signature |
| `&'static str` | a literal, a leak, or something else immortal |
| `T: 'static` | a type containing no short-lived references — *not* the same thing |

The last row surprises people. `T: 'static` is satisfied by `String`,
`Vec<u8>` and any owned type, because owning nothing borrowed means nothing can
dangle.

## Own it instead

The best fix for a lifetime problem is often to not have a reference.

```rust main.rs
// Borrowing: zero copies, and a lifetime parameter to carry everywhere.
struct Borrowed<'a> {
    name: &'a str,
}

// Owning: one allocation, and no lifetime at all.
struct Owned {
    name: String,
}

fn main() {
    let owned = {
        let source = String::from("temporary source");
        // Copies the text, so it outlives `source`.
        Owned { name: source.clone() }
    };

    println!("{}", owned.name);

    let source = String::from("kept alive deliberately");
    let borrowed = Borrowed { name: &source };
    println!("{}", borrowed.name);
}
```

```output
temporary source
kept alive deliberately
```

| | Allocation | Lifetime parameter | Can outlive its source |
| --- | --- | --- | --- |
| `String` field | one, on creation | none | yes |
| `&'a str` field | none | **on the struct, its impls, and everything holding it** | no |

:::tip
Start with owned fields. Add a borrowing variant when profiling says the copy
matters, or when the type is genuinely a short-lived view — a parser, an
iterator, an excerpt. A lifetime parameter is contagious: everything that holds
your struct inherits it.
:::

## Why it works

Everything on this page is one rule applied consistently: **a reference may not
outlive what it points at.**

A struct containing a reference is a reference, as far as that rule is
concerned. So it needs the same machinery:

```text
&'a str                 cannot outlive 'a
Excerpt<'a>             cannot outlive 'a, because it contains one
Vec<Excerpt<'a>>        cannot outlive 'a, because it contains those
```

The parameter propagates upward through every type that holds it. That is why
`'static` sits at the top: a type with no borrowed parts has no constraint to
propagate, so it satisfies `T: 'static` trivially.

And the four situations on this page are exactly the four places the compiler
cannot work it out from local information:

| Situation | Missing information |
| --- | --- |
| two input references, one returned | which one the output came from |
| a struct field | what the struct borrows from |
| the `impl` block | the parameter the type was declared with |
| `'static` | that you meant the whole program |

:::note
There is no fifth case hiding. If you are annotating somewhere else, elision
would almost certainly have handled it — and a redundant annotation makes a
signature harder to read while over-constraining your callers.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A reference field with no lifetime | E0106 on the struct | declare `struct S<'a>` and use `&'a T` |
| Writing `impl Excerpt<'a>` without `impl<'a>` | undeclared lifetime | `impl<'a> Excerpt<'a>` |
| Adding `'static` to silence an error | the error reappears at the call site | tie the output to the right input |
| Storing `&str` to avoid an allocation | a lifetime parameter spreads through the codebase | store `String` until profiling says otherwise |
| Returning `&self`-lifetime data that should outlive `self` | the result dies with the handle | return `&'a T`, the borrowed data's lifetime |
| Reading `T: 'static` as "must be a literal" | you avoid a perfectly good bound | owned types satisfy it |
| Annotating signatures elision already covers | noisy, and over-constrains callers | remove it and see if it still compiles |

## Practice

<details><summary>Build a view type over borrowed text, then a method whose result outlives it.</summary>

```rust main.rs
struct Field<'a> {
    key: &'a str,
    value: &'a str,
}

impl<'a> Field<'a> {
    // Parses "key=value" without copying either half.
    fn parse(line: &'a str) -> Option<Field<'a>> {
        let at = line.find('=')?;
        Some(Field {
            key: &line[..at],
            value: &line[at + 1..],
        })
    }

    // Tied to 'a, not to &self, so the result outlives the Field.
    fn value(&self) -> &'a str {
        self.value
    }
}

fn main() {
    let config = String::from("region=europe-west1");

    let value = {
        let field = Field::parse(&config).unwrap();
        println!("key is {}", field.key);
        field.value()
    };

    // The Field is gone. The borrow of `config` is still valid.
    println!("value is {value}");

    println!("original untouched: {config}");
}
```

```output
key is region
value is europe-west1
original untouched: region=europe-west1
```

Three decisions make this work:

- **`parse` takes `&'a str` and returns `Field<'a>`.** Both halves borrow from
  the same line, so one lifetime covers the whole type.
- **`value` returns `&'a str`, not `&str`.** Elision would have given it
  `&self`'s lifetime, and the result would have died with the `Field`.
- **Nothing is copied.** Two slices into `config`, four words in total, and the
  compiler guarantees `config` outlives them.

</details>

:::keypoints
- Four situations need an annotation: two input references with one returned, a struct field, that struct's `impl`, and a genuine `'static`.
- Elision never applies to structs. A reference field always names its lifetime.
- `impl<'a> Excerpt<'a>` declares then uses — the same shape as `impl<T> Wrapper<T>`.
- `'static` means the whole program. On a parameter it is a demand on every caller, not a fix.
- `T: 'static` is satisfied by any owned type, including `String` and `Vec<T>`.
- Return `&'a T` rather than `&self`-lifetime data when the result should outlive the handle.
- Prefer owned fields. A lifetime parameter spreads to everything that holds your type.
:::
