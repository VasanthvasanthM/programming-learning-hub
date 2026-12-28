---
title: String vs &str
description: Why Rust has two string types, which one to use in every position, and the conversion table that ends the guessing between to_string, as_str and ampersand.
kind: lesson
track: rust
block: F · Collections
order: 22
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: String owns a growable heap buffer; &str borrows a view of text someone else owns. Take &str in parameters and store String in structs. That one rule resolves almost every case, because a String converts to &str automatically and the reverse costs an allocation.
faq:
  - question: Which should a function parameter be?
    answer: &str, almost always. It accepts a borrowed String, a literal and a slice of either, so one signature serves every caller and nothing has to allocate to call it.
  - question: Which should a struct field be?
    answer: String. Owning avoids a lifetime parameter on the struct, which would spread to every impl block and to everything holding it. Borrow in a field only for a genuine short-lived view.
  - question: Why does a String work where &str is expected?
    answer: Deref coercion. The compiler inserts the conversion automatically when it needs a &str and has a &String, which is why you can pass an ampersand-String to a &str parameter.
  - question: Why can I not index a string by number?
    answer: Because an index would be a byte offset, and cutting inside a multi-byte character would produce invalid text. Use chars, or slice at offsets that char_indices gave you.
  - question: What is the difference between to_string and to_owned and String::from?
    answer: Nothing meaningful for a string literal. All three allocate and copy. to_string is the most idiomatic for display-like conversions and String::from reads best when the source is already text.
---

`String` **owns** text. `&str` **borrows** a view of text someone else owns.

```rust main.rs
fn main() {
    // A literal is a &str: it points into the compiled binary.
    let borrowed: &str = "api";

    // A String owns a heap buffer and can grow.
    let mut owned: String = String::from("web");
    owned.push_str("-service");

    // One function serves both, because String converts to &str for free.
    announce(borrowed);
    announce(&owned);
    announce(&owned[0..3]);

    println!("{owned}");
}

fn announce(text: &str) {
    println!("-> {text}");
}
```

```output
-> api
-> web-service
-> web
web-service
```

On this page you will learn:

- the one rule that settles most cases
- why a `String` works where a `&str` is wanted
- every conversion, in a table you can keep
- why indexing a string by number is refused

## The one rule

:::syntax
```text
PARAMETERS   take &str      — accepts everything, allocates nothing
STRUCT FIELDS store String  — owns its data, so the struct needs no lifetime
RETURNING    String if you built it, &str if you found it
```
:::

That covers the great majority of decisions. The rest of this page is why.

## What each one is

```text
let owned = String::from("hello");

          ┌──────────────┐
owned ──► │ ptr ─────────┼───► [ h e l l o ]   on the HEAP
          │ len  5       │
          │ cap  5       │   exactly fitted; it grows when pushed to
          └──────────────┘        3 words

let borrowed: &str = "hello";

          ┌──────────────┐
borrowed ─│ ptr ─────────┼───► [ h e l l o ]   in the BINARY, read-only
          │ len  5       │
          └──────────────┘        2 words
```

```rust main.rs
fn main() {
    let owned = String::from("hello");
    let borrowed: &str = "hello";

    println!("String is {} bytes", size_of::<String>());
    println!("&str   is {} bytes", size_of::<&str>());

    println!("{} {}", owned.len(), borrowed.len());
    println!("the String was allocated with capacity {}", owned.capacity());

    // A String can grow. A &str cannot — there is nothing to grow.
    let mut growing = owned;
    growing.push('!');
    println!("{growing}");
}
```

```output
String is 24 bytes
&str   is 16 bytes
5 5
the String was allocated with capacity 5
hello!
```

| | `String` | `&str` |
| --- | --- | --- |
| Owns the bytes | **yes** | no |
| Can grow | yes | no |
| Size of the value | 3 words | 2 words |
| Where the bytes live | the heap | anywhere — binary, heap, stack |
| Created by | `String::from`, `to_string`, `format!` | a literal, or slicing |
| Costs to make | an allocation | nothing |

## Why &str accepts a String

```rust main.rs
fn main() {
    let owned = String::from("deploy");

    // All three call the same &str function.
    shout(&owned);       // &String -> &str, automatically
    shout(owned.as_str()); // the explicit form of the same thing
    shout("literal");

    println!("{owned} survived all three");
}

fn shout(text: &str) {
    println!("{}", text.to_uppercase());
}
```

```output
DEPLOY
DEPLOY
LITERAL
deploy survived all three
```

`&owned` is a `&String`, and the parameter wants `&str`. The compiler inserts
the conversion itself. This is called **deref coercion**, and it is why the
"take `&str`" rule costs callers nothing.

It does not work the other way:

```rust-errors main.rs
fn main() {
    keep("literal");
}

fn keep(text: String) {
    println!("{text}");
}
```

```output
error[E0308]: mismatched types
 --> main.rs:2:10
  |
2 |     keep("literal");
  |     ---- ^^^^^^^^^ expected `String`, found `&str`
  |     |
  |     arguments to this function are incorrect
  |
note: function defined here
 --> main.rs:5:4
  |
5 | fn keep(text: String) {
  |    ^^^^ ------------
help: try using a conversion method
  |
2 |     keep("literal".to_string());
  |                   ++++++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0308`.
```

:::tip
This asymmetry is the whole argument. A `&str` parameter accepts both kinds of
caller for free; a `String` parameter forces every `&str` caller to allocate.
Taking `&str` is strictly more useful.
:::

## Every conversion

```rust main.rs
fn main() {
    let literal: &str = "text";
    let owned: String = String::from("text");

    // &str -> String. All three allocate and copy; pick on readability.
    let a: String = literal.to_string();
    let b: String = literal.to_owned();
    let c: String = String::from(literal);
    let d: String = format!("{literal}!");

    println!("{a} {b} {c} {d}");

    // String -> &str. All free.
    let e: &str = &owned;
    let f: &str = owned.as_str();
    let g: &str = &owned[1..3];

    println!("{e} {f} {g}");

    // Building up a String.
    let mut built = String::new();
    built.push_str("deploy");
    built.push(' ');
    built.push_str("finished");
    built += "!";

    println!("{built}");

    // Joining, which is usually better than a loop of pushes.
    let parts = vec!["a", "b", "c"];
    println!("{}", parts.join("-"));
    println!("{}", parts.concat());
}
```

```output
text text text text!
text text ex
deploy finished!
a-b-c
abc
```

| From | To | Written | Cost |
| --- | --- | --- | --- |
| `&str` | `String` | `.to_string()` | allocates |
| `&str` | `String` | `.to_owned()` | allocates |
| `&str` | `String` | `String::from(s)` | allocates |
| `String` | `&str` | `&s` | free |
| `String` | `&str` | `.as_str()` | free |
| `&String` | `&str` | automatic | free |
| `Vec<&str>` | `String` | `.join("-")` | one allocation |
| anything `Display` | `String` | `format!("{x}")` | allocates |

:::note
`to_string()` and `to_owned()` do exactly the same thing for a `&str`.
`to_owned` is the more precise name — it is the generic "give me the owned
version" — and `to_string` is what most code uses. Neither is wrong.
:::

## Why you cannot index a string

```rust-errors main.rs
fn main() {
    let text = String::from("hello");

    let first = text[0];

    println!("{first}");
}
```

```output
error[E0277]: the type `str` cannot be indexed by `{integer}`
 --> main.rs:4:22
  |
4 |     let first = text[0];
  |                      ^ string indices are ranges of `usize`
  |
  = help: the trait `SliceIndex<str>` is not implemented for `{integer}`
  = note: you can use `.chars().nth()` or `.bytes().nth()`
          for more information, see chapter 8 in The Book: <https://doc.rust-lang.org/book/ch08-02-strings.html#indexing-into-strings>
help: `usize` implements trait `SliceIndex<T>`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/slice/index.rs:179:0
  |
  = note: `SliceIndex<[T]>`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/byte_str/traits.rs:201:0
  |
  = note: `SliceIndex<ByteStr>`
  = note: required for `String` to implement `Index<{integer}>`

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
```

There is deliberately no `Index<usize>` for strings. A number would mean a
**byte** offset, and a byte is not a character:

```rust main.rs
fn main() {
    let text = String::from("café");

    println!("{} bytes, {} chars", text.len(), text.chars().count());

    // The ways that actually work.
    println!("{:?}", text.chars().next());
    println!("{:?}", text.chars().nth(3));
    println!("{:?}", text.chars().last());

    // Ranges are allowed, because you are stating a byte range explicitly.
    println!("{}", &text[0..3]);

    // char_indices gives the offsets that are safe to cut at.
    let offsets: Vec<usize> = text.char_indices().map(|(i, _)| i).collect();
    println!("{offsets:?}");
}
```

```output
5 bytes, 4 chars
Some('c')
Some('é')
Some('é')
caf
[0, 1, 2, 3]
```

The slices lesson covers the panic you get for cutting in the wrong place. The
summary: **indices are bytes, and `chars()` is how you ask for characters.**

## Where each one belongs

```rust main.rs
// Field: String. The struct owns its data and needs no lifetime parameter.
#[derive(Debug)]
struct Service {
    name: String,
    image: String,
}

impl Service {
    // Parameter: &str. Every caller works, nothing allocates to call it.
    fn new(name: &str, image: &str) -> Service {
        Service {
            // The allocation happens HERE, once, where ownership begins.
            name: name.to_string(),
            image: image.to_string(),
        }
    }

    // Returning something we FOUND: &str, borrowed from self.
    fn name(&self) -> &str {
        &self.name
    }

    // Returning something we BUILT: String, because it is new.
    fn tag(&self, version: &str) -> String {
        format!("{}:{}", self.image, version)
    }
}

fn main() {
    let service = Service::new("api", "registry/api");

    println!("{}", service.name());
    println!("{}", service.tag("1.4.0"));
    println!("{service:?}");
}
```

```output
api
registry/api:1.4.0
Service { name: "api", image: "registry/api" }
```

| Position | Use | Because |
| --- | --- | --- |
| parameter | `&str` | accepts every caller, allocates nothing |
| struct field | `String` | no lifetime parameter to spread |
| return, found in `self` | `&str` | free, and tied to `self` |
| return, newly built | `String` | it has no other owner |
| a short-lived view type | `&'a str` | a parser or iterator, where copying would be waste |

:::warning
A `&str` field means a lifetime parameter on the struct, on every `impl` block,
and on everything that holds it. Pay one allocation and store a `String` unless
the type is genuinely a temporary view.
:::

## Why it works

Two types exist because **ownership and text are separate questions**.

Other languages answer only one of them, and pay for it elsewhere:

| Language | One type | The cost |
| --- | --- | --- |
| Java, C#, Python | immutable string, GC'd | every substring allocates, or holds the parent alive |
| C | `char*` | no length, no owner, no bounds — the famous consequences |
| Go | `string` + `[]byte` | two types as well, with a copy to cross between |
| **Rust** | `String` + `&str` | a slice is free, and the compiler proves it is valid |

The payoff is that a substring costs nothing:

```text
let text = String::from("deploy finished");
let word = &text[0..6];

                 one heap buffer, one owner
text  ──► ptr ──► [ d e p l o y   f i n i s h e d ]
word  ──► ptr ────^  len 6
```

`word` is two words on the stack. No copy, no allocation, and the borrow
checker guarantees `text` outlives it.

A language with one immutable string type cannot do that. The substring either
allocates and copies, or silently keeps the whole parent alive. The second is a
well-known source of memory retention bugs.

:::note
So the awkwardness is not a wart. It is the price of being able to say
"a view into text I do not own" at all, which is what makes slicing free.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `fn f(s: String)` for a function that only reads | every caller must allocate or give up ownership | take `&str` |
| `fn f(s: &String)` | literals and slices cannot call it | take `&str` |
| A `&str` field in a struct | a lifetime parameter spreads everywhere | store `String` |
| `text[0]` | there is no `Index<usize>` for strings | `.chars().next()` |
| `.len()` as a character count | it counts bytes | `.chars().count()` |
| `+` between two `String`s | the left side is moved | `format!`, or `push_str` |
| Building a `String` with `+` in a loop | an allocation per step | `push_str`, or `join` |
| `.clone()` to pass to a `&str` parameter | a needless allocation | pass `&value` |

## Practice

<details><summary>Write functions that read, build and borrow text, and allocate exactly once per value.</summary>

```rust main.rs
#[derive(Debug)]
struct Release {
    service: String,
    version: String,
}

impl Release {
    // &str parameters: callers pass literals or borrowed Strings.
    fn new(service: &str, version: &str) -> Release {
        Release {
            service: service.to_string(),
            version: version.to_string(),
        }
    }

    // Found in self, so borrowed and free.
    fn service(&self) -> &str {
        &self.service
    }

    // Built here, so owned.
    fn image(&self) -> String {
        format!("registry/{}:{}", self.service, self.version)
    }
}

fn main() {
    let owned_name = String::from("api");

    // One signature, two kinds of caller.
    let a = Release::new(&owned_name, "1.4.0");
    let b = Release::new("web", "2.0.1");

    for release in [&a, &b] {
        println!("{} -> {}", release.service(), release.image());
    }

    // Reading never allocates.
    println!("{}", longest_service(&[&a, &b]));

    // The original String was only borrowed, so it is still here.
    println!("{owned_name}");
}

// Takes a slice, returns a borrowed view: no allocation anywhere.
fn longest_service<'a>(releases: &'a [&Release]) -> &'a str {
    let mut best = "";
    for release in releases {
        if release.service().len() > best.len() {
            best = release.service();
        }
    }
    best
}
```

```output
api -> registry/api:1.4.0
web -> registry/web:2.0.1
api
api
```

Three decisions make this work:

- **`new` takes `&str` and allocates inside.** Both callers work, and the
  allocation happens once, at the point ownership actually begins.
- **`service()` borrows and `image()` owns.** One was found in `self`, the
  other was built — which is exactly the rule for choosing a return type.
- **`longest_service` returns `&'a str`.** It only reads, so it allocates
  nothing and the result borrows from the input it came from.

</details>

:::keypoints
- `String` owns a growable heap buffer; `&str` is a borrowed view, two words wide.
- Take `&str` in parameters and store `String` in struct fields.
- `&String` coerces to `&str` automatically, which is why the rule costs callers nothing.
- A `&str` field forces a lifetime parameter onto the struct and everything holding it.
- `to_string`, `to_owned` and `String::from` all allocate; `&s` and `.as_str()` are free.
- Strings cannot be indexed by number, because an index would be a byte offset.
- Return `&str` for text you found, `String` for text you built.
:::
