---
title: Slices
description: What a slice really is, why &str and &[T] are the right parameter types, and the byte-index panic that catches everyone the first time they slice text.
kind: lesson
track: rust
block: B · Ownership
order: 8
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: A slice is a borrowed view into a run of values — a pointer plus a length, and nothing else. It owns nothing and copies nothing. A string slice is written &str and a slice of anything else is written &[T], and both are what you should take in a parameter.
faq:
  - question: What is the difference between a slice and a Vec?
    answer: A Vec owns its buffer and can grow. A slice is a borrowed window into a buffer someone else owns, so it is two words long and cannot be resized.
  - question: Why does slicing a string sometimes panic?
    answer: String indices are byte offsets, not character positions. Cutting through the middle of a multi-byte character would produce invalid text, so Rust panics rather than hand you broken data.
  - question: How do I get the first character instead of the first byte?
    answer: Use chars().next() for one character, or char_indices to walk positions that are safe to cut at. Indexing by number gives bytes and always will.
  - question: Should my function take a Vec or a slice?
    answer: A slice. Taking &[T] lets arrays, vectors and sub-ranges all call it, while taking &Vec<T> accepts only one of the three and forces callers to allocate.
  - question: Can a slice outlive the thing it points into?
    answer: No, and that is checked at compile time. A slice borrows, so the compiler refuses any arrangement where the owner is dropped while a slice into it is still live.
---

A slice is a **borrowed view** into a run of values. A pointer and a length.

```rust main.rs
fn main() {
    let text = String::from("deploy finished");
    let numbers = vec![10, 20, 30, 40, 50];

    let word = &text[0..6];
    let middle = &numbers[1..4];

    println!("{word}");
    println!("{middle:?}");

    // Both owners are untouched — a slice borrows.
    println!("{text} / {numbers:?}");
}
```

```output
deploy
[20, 30, 40]
deploy finished / [10, 20, 30, 40, 50]
```

Nothing was copied. `word` points into `text`'s buffer and `middle` points
into `numbers`'.

On this page you will learn:

- what the two words of a slice actually hold
- the range shorthands worth knowing
- why slicing text by number can panic
- which parameter type to take, and why it matters

## The shape of a slice

```text
text ──► ptr ─────────┐
         len 15       │
         cap 15       ▼
                      [ d e p l o y   f i n i s h e d ]
                        ▲         ▲
word ──► ptr ───────────┘         │
         len 6                    │
                                  │
                        &text[0..6] stops here
```

Two words. No capacity, because a slice cannot grow — it does not own the
buffer.

| | Owns the buffer | Can grow | Size of the value |
| --- | --- | --- | --- |
| `String` / `Vec<T>` | yes | yes | 3 words |
| `&str` / `&[T]` | **no** | no | 2 words |
| `&String` / `&Vec<T>` | no | no | 1 word, pointing at 3 |

## Range shorthands

```rust main.rs
fn main() {
    let letters = vec!['a', 'b', 'c', 'd', 'e'];

    println!("{:?}", &letters[1..3]);  // from 1, up to but not including 3
    println!("{:?}", &letters[..2]);   // from the start
    println!("{:?}", &letters[3..]);   // to the end
    println!("{:?}", &letters[..]);    // the whole thing
    println!("{:?}", &letters[1..=3]); // inclusive of 3
}
```

```output
['b', 'c']
['a', 'b']
['d', 'e']
['a', 'b', 'c', 'd', 'e']
['b', 'c', 'd']
```

The end is **exclusive** unless you write `..=`. That is the one to remember.

## Slicing text is slicing bytes

This is the trap, and it is worth meeting on purpose.

```rust main.rs
fn main() {
    let plain = String::from("cafe");
    let accented = String::from("café");

    println!("plain has {} bytes", plain.len());
    println!("accented has {} bytes", accented.len());

    println!("accented has {} chars", accented.chars().count());
}
```

```output
plain has 4 bytes
accented has 5 bytes
accented has 4 chars
```

Four characters, five bytes. `len()` counts **bytes**, and so do slice
indices.

So this compiles, runs, and dies:

```rust main.rs
fn main() {
    let accented = String::from("café");

    println!("about to slice");

    // Byte 4 is the MIDDLE of the two-byte é.
    let broken = &accented[0..4];

    println!("{broken}");
}
```

```output
about to slice

thread 'main' (<tid>) panicked at main.rs:7:27:
end byte index 4 is not a char boundary; it is inside 'é' (bytes 3..5 of string)
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

:::warning
This is a **run-time panic**, not a compile error. Byte offsets are data, and
the compiler cannot know what is in your string. It is one of the few places
on this track where Rust checks at run time instead.
:::

The panic is deliberate. The alternative is handing you bytes that are not
valid text, which is how the rest of the industry gets mangled output.

### Doing it safely

```rust main.rs
fn main() {
    let accented = String::from("café au lait");

    // One character at a time.
    let first: String = accented.chars().take(4).collect();
    println!("{first}");

    // Positions that are safe to cut at. Printed with {:?} so a space is
    // visible — and so the missing byte 4 stands out.
    for (index, character) in accented.char_indices().take(5) {
        println!("byte {index} starts {character:?}");
    }

    // Splitting never cuts a character in half.
    let words: Vec<&str> = accented.split(' ').collect();
    println!("{words:?}");
}
```

```output
café
byte 0 starts 'c'
byte 1 starts 'a'
byte 2 starts 'f'
byte 3 starts 'é'
byte 5 starts ' '
["café", "au", "lait"]
```

**There is no byte 4 in that list.** The `é` starts at 3 and occupies two
bytes, so the next character begins at 5. Those are the only offsets you may
cut at, and `char_indices` is how you get them.

| You want | Use |
| --- | --- |
| the first character | `.chars().next()` |
| the first *n* characters | `.chars().take(n).collect::<String>()` |
| safe cut positions | `.char_indices()` |
| words | `.split(' ')` or `.split_whitespace()` |
| a known-ASCII prefix | `&text[..n]` is fine |

## Slices are what parameters should take

```rust main.rs
fn main() {
    let owned = vec![3, 1, 2];
    let fixed = [9, 8, 7];

    // One signature, three callers.
    println!("{}", total(&owned));
    println!("{}", total(&fixed));
    println!("{}", total(&owned[1..]));
}

fn total(values: &[i32]) -> i32 {
    values.iter().sum()
}
```

```output
6
24
3
```

`&[i32]` accepted a `Vec`, an array and a sub-range. `&Vec<i32>` would have
accepted only the first, and the other two callers would have had to allocate
to call it.

:::tip
This is the same advice as `&str` over `&String`, and for the same reason.
**Take the slice.** Rust converts the owner to a slice automatically, so you
lose nothing and gain every other caller.
:::

## A slice is a borrow, so the rules apply

```rust-errors main.rs
fn main() {
    let mut numbers = vec![10, 20, 30];

    let view = &numbers[..];

    numbers.push(40);

    println!("{view:?}");
}
```

```output
error[E0502]: cannot borrow `numbers` as mutable because it is also borrowed as immutable
 --> main.rs:6:5
  |
4 |     let view = &numbers[..];
  |                 ------- immutable borrow occurs here
5 |
6 |     numbers.push(40);
  |     ^^^^^^^^^^^^^^^^ mutable borrow occurs here
7 |
8 |     println!("{view:?}");
  |                ---- immutable borrow later used here

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0502`.
```

Nothing new here — this is the borrowing rule from two pages ago. It is worth
seeing on a slice because the slice makes the danger concrete: `view` holds the
address of a buffer that `push` is allowed to free.

## Why it works

A slice carries its length. That is the entire design, and three useful things
fall out of it.

**1. Bounds are checkable.** The length travels with the pointer, so indexing
can be checked. In C a pointer carries no length, which is why
`memcpy(dst, src, n)` with a wrong `n` is a security advisory.

**2. It costs nothing to create.** Taking `&text[0..6]` writes two words on the
stack. No allocation, no copy, no matter how long the text is.

**3. Lifetimes make it safe.** A slice borrows, so the compiler already knows
how to stop the owner being dropped or resized underneath it. Slices needed no
new rules — they reuse the borrow checker.

```text
C:     char *p          — an address. Length is in your head.
Rust:  &[u8]            — an address AND a length, together, checked.
```

:::note
Bounds checks are not free, but they are nearly so: a compare and a branch the
predictor gets right every time. Where it matters, iterators remove the check
entirely, because the length is known to the loop.
:::

And the panic above is this same design being honest. The length is known, the
byte offset is legal, and the only thing wrong is that the result would not be
valid text — so that is exactly what it tells you.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Treating `len()` as a character count | wrong for anything non-ASCII | `len()` is bytes; use `.chars().count()` |
| Slicing text by a computed number | a panic on a character boundary | `char_indices`, or `.chars().take(n)` |
| Expecting `[1..3]` to include index 3 | one item short of what you wanted | the end is exclusive; `..=` includes it |
| Taking `&Vec<T>` in a parameter | arrays and sub-ranges cannot call it | take `&[T]` |
| Taking `&String` in a parameter | literals cannot call it | take `&str` |
| Holding a slice across a `push` | rejected, because `push` may reallocate | finish with the slice first |
| Returning a slice of a local `String` | rejected — the owner dies at the brace | return `String`, or borrow from a parameter |
| Reaching for `.clone()` to get a slice | allocates a whole copy to read a window | slice the original; it borrows |

## Practice

<details><summary>Find the first word of a string without copying it, and prove the result borrows.</summary>

```rust main.rs
fn main() {
    let sentence = String::from("deploy finished cleanly");

    let first = first_word(&sentence);

    println!("first word: {first}");
    println!("it is {} bytes of the original {}", first.len(), sentence.len());

    // Works on a literal too, because the parameter is &str.
    println!("{}", first_word("cache cleared"));

    // The owner is untouched.
    println!("{sentence}");
}

fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(position) => &text[..position],
        None => text,
    }
}
```

```output
first word: deploy
it is 6 bytes of the original 23
cache
deploy finished cleanly
```

Three decisions make this work:

- **It takes and returns `&str`.** No `String` is created anywhere, so calling
  it costs two words on the stack.
- **`find` returns a byte offset, and that offset is safe to cut at.** It is
  the index of a space, which is one byte, so the boundary is sound by
  construction.
- **The returned slice borrows from the argument.** The compiler ties the two
  together, so the result cannot outlive `sentence` — which is what the
  lifetimes block makes explicit.

</details>

:::keypoints
- A slice is a pointer and a length: a borrowed window, two words wide, owning nothing.
- `&str` and `&[T]` are slices; `String` and `Vec<T>` own buffers and are three words.
- Ranges exclude the end unless written `..=`.
- String indices are **bytes**. Slicing through a multi-byte character panics at run time.
- Use `.chars()` and `.char_indices()` for anything text-shaped that is not known ASCII.
- Take `&str` and `&[T]` in parameters — the owners convert automatically and every caller works.
- A slice is a borrow, so it cannot be held across a `push` and cannot outlive its owner.
:::
