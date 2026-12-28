---
title: Iterators
description: Why an iterator chain does nothing until you consume it, which adapter to reach for, and how the whole chain compiles down to a single loop.
kind: lesson
track: rust
block: F · Collections
order: 24
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: An iterator is lazy. Adapters like map and filter build a description of work and run nothing, so a chain without a consumer does nothing at all. A consumer such as collect, sum or for_each is what drives it, and the whole chain compiles to one loop.
faq:
  - question: Why does my map not run?
    answer: Because adapters are lazy and do nothing on their own. Until something consumes the iterator — collect, sum, count, a for loop — the closure is never called.
  - question: Are iterator chains slower than a for loop?
    answer: No. They compile to the same machine code, with no intermediate collections and often no bounds checks, because the length is known to the loop.
  - question: Why does collect need a type annotation?
    answer: Because it can build many different collections. The annotation on the binding, or a turbofish on collect, is what tells it which one you want.
  - question: What is the difference between iter and into_iter?
    answer: iter yields references and leaves the collection usable. into_iter yields owned values and consumes it. iter_mut yields mutable references for changing items in place.
  - question: How do I stop at the first match?
    answer: find returns the first item matching a predicate, and position returns its index. Both stop as soon as they succeed, because the chain is lazy.
---

An iterator is **lazy**. Adapters describe work; a consumer runs it.

```rust main.rs
fn main() {
    let numbers = vec![1, 2, 3, 4, 5, 6];

    // Nothing has run yet — this is a description, not a result.
    let chain = numbers.iter().map(|n| n * 10).filter(|n| n > &20);

    println!("built the chain, nothing has happened");

    // collect is what drives it.
    let result: Vec<i32> = chain.collect();
    println!("{result:?}");
}
```

```output
built the chain, nothing has happened
[30, 40, 50, 60]
```

On this page you will learn:

- what laziness actually means, demonstrated
- the adapters and consumers worth knowing
- why `collect` needs to be told what to build
- how a chain becomes one loop

## Laziness, proved

```rust main.rs
fn main() {
    let numbers = vec![1, 2, 3];

    println!("-- building the chain --");
    let chain = numbers.iter().map(|n| {
        println!("   map called on {n}");
        n * 2
    });

    println!("-- chain built, nothing printed above this --");

    let doubled: Vec<i32> = chain.collect();

    println!("-- collected --");
    println!("{doubled:?}");
}
```

```output
-- building the chain --
-- chain built, nothing printed above this --
   map called on 1
   map called on 2
   map called on 3
-- collected --
[2, 4, 6]
```

The `map` closure printed nothing until `collect` ran. That is the whole
model.

:::warning
A chain with no consumer does nothing, and the compiler says so with
`unused_must_use`. `numbers.iter().map(|n| println!("{n}"));` prints nothing at
all — use `for_each`, or a `for` loop.
:::

## The adapters

Each one takes an iterator and returns another. None of them run.

```rust main.rs
fn main() {
    let numbers = vec![1, 2, 3, 4, 5, 6, 7, 8];

    println!("{:?}", numbers.iter().map(|n| n * n).collect::<Vec<i32>>());
    println!("{:?}", numbers.iter().filter(|n| *n % 2 == 0).collect::<Vec<&i32>>());
    println!("{:?}", numbers.iter().take(3).collect::<Vec<&i32>>());
    println!("{:?}", numbers.iter().skip(5).collect::<Vec<&i32>>());
    println!("{:?}", numbers.iter().rev().take(2).collect::<Vec<&i32>>());
    println!("{:?}", numbers.iter().step_by(3).collect::<Vec<&i32>>());

    // filter_map does both at once, keeping only the Some results.
    let words = vec!["1", "two", "3"];
    println!("{:?}", words.iter().filter_map(|w| w.parse::<i32>().ok()).collect::<Vec<i32>>());

    // enumerate pairs each item with its index.
    for (index, value) in numbers.iter().take(3).enumerate() {
        println!("{index}:{value}");
    }

    // zip walks two iterators together, stopping at the shorter.
    let names = vec!["a", "b", "c"];
    println!("{:?}", names.iter().zip(numbers.iter()).collect::<Vec<(&&str, &i32)>>());

    // chain joins them end to end.
    println!("{:?}", names.iter().chain(["d"].iter()).collect::<Vec<&&str>>());
}
```

```output
[1, 4, 9, 16, 25, 36, 49, 64]
[2, 4, 6, 8]
[1, 2, 3]
[6, 7, 8]
[8, 7]
[1, 4, 7]
[1, 3]
0:1
1:2
2:3
[("a", 1), ("b", 2), ("c", 3)]
["a", "b", "c", "d"]
```

| Adapter | Gives |
| --- | --- |
| `map(f)` | each item transformed |
| `filter(p)` | only items where `p` is true |
| `filter_map(f)` | transform and keep only `Some` |
| `take(n)` / `skip(n)` | the first *n* / everything after the first *n* |
| `rev()` | back to front |
| `enumerate()` | `(index, item)` pairs |
| `zip(other)` | pairs from two iterators |
| `chain(other)` | one after the other |
| `flatten()` | one level of nesting removed |

## The consumers

These are the ones that actually run the chain.

```rust main.rs
fn main() {
    let numbers = vec![1, 2, 3, 4, 5];

    println!("{}", numbers.iter().sum::<i32>());
    println!("{}", numbers.iter().product::<i32>());
    println!("{}", numbers.iter().count());
    println!("{:?} {:?}", numbers.iter().max(), numbers.iter().min());

    // Questions that stop as soon as they can answer.
    println!("{} {}", numbers.iter().any(|n| *n > 4), numbers.iter().all(|n| *n > 0));
    println!("{:?}", numbers.iter().find(|n| **n > 3));
    println!("{:?}", numbers.iter().position(|n| *n == 3));

    // fold carries an accumulator. sum and count are folds underneath.
    let total = numbers.iter().fold(0, |acc, n| acc + n);
    let joined = numbers.iter().fold(String::new(), |mut acc, n| {
        if !acc.is_empty() {
            acc.push('-');
        }
        acc.push_str(&n.to_string());
        acc
    });

    println!("{total} {joined}");

    // for_each, when you want the side effect and no result.
    numbers.iter().take(2).for_each(|n| println!("saw {n}"));
}
```

```output
15
120
5
Some(5) Some(1)
true true
Some(4)
Some(2)
15 1-2-3-4-5
saw 1
saw 2
```

| Consumer | Returns |
| --- | --- |
| `collect()` | a collection — you say which |
| `sum()` / `product()` | one number |
| `count()` | how many |
| `max()` / `min()` | `Option` of the extreme |
| `any(p)` / `all(p)` | `bool`, short-circuiting |
| `find(p)` / `position(p)` | the first match / its index |
| `fold(init, f)` | whatever you accumulate |
| `for_each(f)` | nothing — side effects only |

## collect builds what you ask for

```rust main.rs
use std::collections::BTreeMap;
use std::collections::BTreeSet;

fn main() {
    let pairs = vec![("a", 1), ("b", 2), ("a", 3)];

    // The annotation is what chooses the collection.
    let as_vec: Vec<(&str, i32)> = pairs.iter().copied().collect();
    let as_map: BTreeMap<&str, i32> = pairs.iter().copied().collect();
    let keys: BTreeSet<&str> = pairs.iter().map(|(k, _)| *k).collect();
    let text: String = vec!["a", "b", "c"].into_iter().collect();

    println!("{as_vec:?}");
    println!("{as_map:?}");     // the later "a" wins
    println!("{keys:?}");
    println!("{text}");

    // collect can also gather Results into a single Result.
    let all_good: Result<Vec<i32>, _> = vec!["1", "2"].iter().map(|s| s.parse::<i32>()).collect();
    let one_bad: Result<Vec<i32>, _> = vec!["1", "x"].iter().map(|s| s.parse::<i32>()).collect();

    println!("{all_good:?}");
    println!("{one_bad:?}");
}
```

```output
[("a", 1), ("b", 2), ("a", 3)]
{"a": 3, "b": 2}
{"a", "b"}
abc
Ok([1, 2])
Err(ParseIntError { kind: InvalidDigit })
```

That last pair is the trick worth remembering. Collecting an iterator of
`Result` into a `Result<Vec<_>, _>` stops at the first error and returns it.

```rust-errors main.rs
fn main() {
    let numbers = vec![1, 2, 3];

    // Which collection? The compiler cannot guess.
    let doubled = numbers.iter().map(|n| n * 2).collect();

    println!("{doubled:?}");
}
```

```output
error[E0283]: type annotations needed
 --> main.rs:5:9
  |
5 |     let doubled = numbers.iter().map(|n| n * 2).collect();
  |         ^^^^^^^                                 ------- type must be known at this point
  |
  = note: the type must implement `FromIterator<i32>`
note: required by a bound in `collect`
 --> /rustc/4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25/library/core/src/iter/traits/iterator.rs:2073:4
help: consider giving `doubled` an explicit type
  |
5 |     let doubled: Vec<_> = numbers.iter().map(|n| n * 2).collect();
  |                ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0283`.
```

## Three ways in, again

```rust main.rs
fn main() {
    let mut words = vec![String::from("api"), String::from("web")];

    // iter: references. The Vec survives.
    let lengths: Vec<usize> = words.iter().map(|w| w.len()).collect();
    println!("{lengths:?}");

    // iter_mut: mutable references. Changed in place.
    words.iter_mut().for_each(|w| w.push('!'));
    println!("{words:?}");

    // into_iter: owned values. The Vec is consumed.
    let shouted: Vec<String> = words.into_iter().map(|w| w.to_uppercase()).collect();
    println!("{shouted:?}");
}
```

```output
[3, 3]
["api!", "web!"]
["API!", "WEB!"]
```

:::tip
The `*` and `&` noise in closures comes from this. `iter()` yields `&T`, so a
closure sees `&i32` and comparisons need a `*`. `copied()` or `cloned()` turns
a `&T` stream into a `T` stream and removes the noise for small types.
:::

## Why it works

An iterator is a trait with **one required method**.

```text
trait Iterator {
    type Item;
    fn next(&mut self) -> Option<Self::Item>;
}
```

Everything else is a default method built on `next`. An adapter is a struct
holding the previous iterator, whose `next` calls the inner `next` and does
one thing to the result.

```text
numbers.iter().map(f).filter(p).collect()

becomes, roughly:

    Collect { Filter { p, Map { f, Iter { slice, position } } } }

and collect() calls next() on the outside, which calls next() on Filter,
which calls next() on Map, which calls next() on Iter.
```

Each of those calls is tiny and non-virtual, so the optimiser inlines the lot
and the whole stack collapses into one loop:

| | Chain | Hand-written loop |
| --- | --- | --- |
| Intermediate collections | none | none |
| Function calls at run time | none, after inlining | none |
| Bounds checks | often eliminated | usually present |
| Machine code | **the same** | the same |

That last row is the claim behind "zero-cost abstraction". The chain is not
*nearly* as fast as the loop; it is the same code.

:::note
Bounds checks can actually come out better in the chain. An index loop has to
prove `i < len` on each access, while an iterator holds a pointer it knows is
in range, so there is nothing to check.
:::

And laziness is what makes the composition free. A chain of five adapters
builds five nested structs and allocates nothing, because no step produces a
collection — only the final consumer does.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A chain with no consumer | nothing runs, with an `unused_must_use` warning | `collect`, `for_each`, or a `for` loop |
| `collect()` with no type | E0282, type annotations needed | annotate the binding or use `collect::<Vec<_>>()` |
| Expecting `map` to mutate in place | it produces a new iterator | `iter_mut().for_each(..)` |
| `into_iter()` when the collection is needed later | it is consumed | `iter()` |
| Fighting `&` and `*` in closures | `iter()` yields references | `copied()` or `cloned()` for small types |
| `collect()` into a `Vec` just to loop over it | a needless allocation | iterate the chain directly |
| `dedup` on an iterator | it is a `Vec` method, not an adapter | `collect`, then `dedup`, or use a set |
| `.len()` on an iterator | iterators have no length | `count()`, which consumes it |

## Practice

<details><summary>Turn raw text into a summary with one chain and no intermediate collections.</summary>

```rust main.rs
#[derive(Debug)]
struct Entry {
    level: String,
    message: String,
}

fn main() {
    let log = vec![
        "warn disk nearly full",
        "info deploy started",
        "error disk full",
        "info deploy finished",
        "error timeout",
    ];

    // Parse, keeping only the lines that have both halves.
    let entries: Vec<Entry> = log
        .iter()
        .filter_map(|line| line.split_once(' '))
        .map(|(level, message)| Entry {
            level: level.to_string(),
            message: message.to_string(),
        })
        .collect();

    println!("{} entries parsed", entries.len());

    // Borrowed from here on, so `entries` stays usable.
    let errors: Vec<&Entry> = entries.iter().filter(|e| e.level == "error").collect();
    println!("{} errors", errors.len());

    // Short-circuits: stops at the first match.
    println!("{:?}", entries.iter().find(|e| e.level == "warn").map(|e| &e.message));
    println!("{:?}", entries.iter().position(|e| e.level == "error"));

    // any and all stop as soon as the answer is known.
    println!("{} {}", entries.iter().any(|e| e.level == "error"), entries.iter().all(|e| !e.message.is_empty()));

    // fold to a single summary string, with no intermediate Vec.
    let summary = entries
        .iter()
        .filter(|e| e.level == "error")
        .fold(String::new(), |mut acc, e| {
            if !acc.is_empty() {
                acc.push_str("; ");
            }
            acc.push_str(&e.message);
            acc
        });

    println!("{summary}");
}
```

```output
5 entries parsed
2 errors
Some("disk nearly full")
Some(2)
true true
disk full; timeout
```

Three decisions make this work:

- **`filter_map` with `split_once` parses and filters in one step.** A line
  with no space yields `None` and is dropped, so there is no separate
  validation pass.
- **Everything after the parse borrows.** `iter()` throughout means `entries`
  is still owned by `main` at the last line.
- **`fold` builds the summary with no intermediate collection.** A
  `collect::<Vec<_>>().join("; ")` would allocate a vector first; this
  allocates only the string.

</details>

:::keypoints
- Adapters are **lazy**: `map` and `filter` run nothing until a consumer drives the chain.
- A chain with no consumer does nothing, and the compiler warns about it.
- `collect` can build many collections, so it needs the type from an annotation or a turbofish.
- Collecting an iterator of `Result` into `Result<Vec<_>, _>` stops at the first error.
- `iter()` borrows, `iter_mut()` lends for writing, `into_iter()` **consumes**.
- `find`, `position`, `any` and `all` short-circuit as soon as they can answer.
- A whole chain inlines into one loop with no intermediate allocations — the same machine code as a hand-written loop.
:::
