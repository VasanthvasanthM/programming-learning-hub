---
title: HashMap and BTreeMap
description: Why HashMap iteration order is randomised on purpose, when BTreeMap is the right answer, and the entry API that replaces check-then-insert.
kind: lesson
track: rust
block: F · Collections
order: 23
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: HashMap gives fast lookup in no particular order, and that order is deliberately randomised per process. BTreeMap keeps keys sorted and iterates predictably. Use the entry API rather than checking for a key and then inserting it.
faq:
  - question: Why is HashMap iteration order random?
    answer: Because the hasher is seeded randomly at program start, which defends against attackers feeding colliding keys. A side effect is that iteration order differs between runs, so you cannot rely on it.
  - question: When should I use BTreeMap instead?
    answer: Whenever order matters — printing, reproducible output, range queries, or tests that compare whole structures. It is slightly slower per lookup and sorts for free.
  - question: What does the entry API do?
    answer: It looks the key up once and gives you a handle to the slot, so you can insert a default or modify what is there without a second lookup and without a borrow conflict.
  - question: Why does get return an Option?
    answer: Because the key may be absent, and that is ordinary rather than exceptional. There is no null to return, so absence is modelled as None and you must handle it.
  - question: Can I use my own type as a key?
    answer: Yes, if it implements Hash and Eq for a HashMap, or Ord for a BTreeMap. Deriving those is usually enough, and the derive requires every field to implement them too.
---

`HashMap` is fast and **unordered**. `BTreeMap` keeps keys **sorted**.

```rust main.rs
use std::collections::BTreeMap;

fn main() {
    let mut ports = BTreeMap::new();

    ports.insert("https", 443);
    ports.insert("http", 80);
    ports.insert("ssh", 22);

    // Absent keys are an Option, not a null and not a panic.
    println!("{:?}", ports.get("https"));
    println!("{:?}", ports.get("gopher"));

    // A BTreeMap iterates in key order, every time.
    for (name, port) in &ports {
        println!("{name} {port}");
    }
}
```

```output
Some(443)
None
http 80
https 443
ssh 22
```

The keys came out alphabetically, not in insertion order. That is what
`BTreeMap` gives you.

On this page you will learn:

- why `HashMap` order is randomised on purpose
- which of the two to reach for
- the entry API, which replaces check-then-insert
- how to iterate a `HashMap` reproducibly

## HashMap order is randomised, deliberately

This is the single most important fact on the page.

```rust main.rs
use std::collections::HashMap;

fn main() {
    let mut ports = HashMap::new();
    ports.insert("https", 443);
    ports.insert("http", 80);
    ports.insert("ssh", 22);

    // Lookup is what a HashMap is for, and it is fully deterministic.
    println!("{:?}", ports.get("ssh"));
    println!("{}", ports.len());
    println!("{}", ports.contains_key("http"));

    // To PRINT the contents, sort them first.
    let mut pairs: Vec<(&&str, &i32)> = ports.iter().collect();
    pairs.sort();

    for (name, port) in pairs {
        println!("{name} {port}");
    }
}
```

```output
Some(22)
3
true
http 80
https 443
ssh 22
```

Now the version with no output block, and the reason why:

```rust main.rs
use std::collections::HashMap;

fn main() {
    let mut ports = HashMap::new();
    ports.insert("https", 443);
    ports.insert("http", 80);
    ports.insert("ssh", 22);

    // The order of these three lines CHANGES BETWEEN RUNS.
    for (name, port) in &ports {
        println!("{name} {port}");
    }
}
```

> **No output block here, on purpose.** `HashMap`'s hasher is seeded randomly
> when the process starts, so those three lines come out in a different order
> each time you run it. Every other example on this site shows captured output
> because the output is reproducible. This one has none because it genuinely
> is not, and printing one run would imply a guarantee that does not exist.

:::warning
This bites hardest in tests and in generated files. A test that compares a
whole printed `HashMap` passes locally and fails in CI, intermittently, which
is the worst failure mode available. Sort, or use a `BTreeMap`.
:::

## Which one to use

| | `HashMap` | `BTreeMap` |
| --- | --- | --- |
| Lookup | O(1) average | O(log n) |
| Iteration order | **randomised per process** | sorted by key |
| Key requirement | `Hash + Eq` | `Ord` |
| Range queries | no | **yes** |
| First / last key | no | yes |
| Good for | lookup-heavy work | printing, tests, ordered data |

:::tip
Default to `BTreeMap` when the map is small or when you will ever print it,
compare it or serialise it. Reach for `HashMap` when lookup volume is the
point. The performance difference is irrelevant below a few hundred keys, and
reproducibility is not.
:::

```rust main.rs
use std::collections::BTreeMap;

fn main() {
    let mut scores = BTreeMap::new();
    scores.insert(30, "thirty");
    scores.insert(10, "ten");
    scores.insert(20, "twenty");

    // Things only a sorted map can do:
    println!("{:?}", scores.first_key_value());
    println!("{:?}", scores.last_key_value());

    // A range query.
    for (key, value) in scores.range(15..=30) {
        println!("{key} {value}");
    }
}
```

```output
Some((10, "ten"))
Some((30, "thirty"))
20 twenty
30 thirty
```

## The entry API

Checking for a key and then inserting looks natural and is two lookups — and
on a `HashMap` it often will not even compile.

```rust main.rs
use std::collections::BTreeMap;

fn main() {
    let text = "the quick the lazy the end";
    let mut counts: BTreeMap<&str, u32> = BTreeMap::new();

    for word in text.split_whitespace() {
        // One lookup. Inserts 0 if absent, then adds 1 either way.
        *counts.entry(word).or_insert(0) += 1;
    }

    for (word, count) in &counts {
        println!("{word} {count}");
    }

    // or_insert_with, when the default costs something to build.
    let mut groups: BTreeMap<char, Vec<&str>> = BTreeMap::new();
    for word in text.split_whitespace() {
        let initial = word.chars().next().unwrap_or('?');
        groups.entry(initial).or_insert_with(Vec::new).push(word);
    }

    println!("{groups:?}");

    // and_modify, when present and absent need different handling.
    let mut seen: BTreeMap<&str, u32> = BTreeMap::new();
    for word in ["a", "b", "a"] {
        seen.entry(word).and_modify(|n| *n += 100).or_insert(1);
    }

    println!("{seen:?}");
}
```

```output
end 1
lazy 1
quick 1
the 3
{'e': ["end"], 'l': ["lazy"], 'q': ["quick"], 't': ["the", "the", "the"]}
{"a": 101, "b": 1}
```

| Method | Does |
| --- | --- |
| `.or_insert(v)` | returns `&mut` to the value, inserting `v` if absent |
| `.or_insert_with(f)` | the same, but only calls `f` when needed |
| `.or_default()` | inserts the type's `Default` |
| `.and_modify(f)` | runs `f` on the value if it is already there |

## Reading, updating and removing

```rust main.rs
use std::collections::BTreeMap;

fn main() {
    let mut settings = BTreeMap::new();
    settings.insert("host", String::from("localhost"));
    settings.insert("port", String::from("8080"));

    // get returns Option<&V>; get_mut returns Option<&mut V>.
    println!("{:?}", settings.get("host"));

    if let Some(port) = settings.get_mut("port") {
        port.push_str("0");
    }
    println!("{:?}", settings.get("port"));

    // insert returns the OLD value, if there was one.
    println!("{:?}", settings.insert("host", String::from("example")));
    println!("{:?}", settings.insert("extra", String::from("new")));

    // remove returns the value it took out.
    println!("{:?}", settings.remove("extra"));
    println!("{:?}", settings.remove("missing"));

    // Keys, values, and both.
    let keys: Vec<&&str> = settings.keys().collect();
    println!("{keys:?}");

    for value in settings.values_mut() {
        *value = value.to_uppercase();
    }
    println!("{settings:?}");
}
```

```output
Some("localhost")
Some("80800")
Some("localhost")
None
Some("new")
None
["host", "port"]
{"host": "EXAMPLE", "port": "80800"}
```

## Your own type as a key

```rust main.rs
use std::collections::BTreeMap;

// Ord is what a BTreeMap needs. The derive orders by field, in order.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct Version {
    major: u32,
    minor: u32,
}

fn main() {
    let mut releases = BTreeMap::new();

    releases.insert(Version { major: 1, minor: 4 }, "stable");
    releases.insert(Version { major: 0, minor: 9 }, "beta");
    releases.insert(Version { major: 1, minor: 0 }, "first");

    // Sorted by major, then minor — because that is the field order.
    for (version, label) in &releases {
        println!("{}.{} {label}", version.major, version.minor);
    }
}
```

```output
0.9 beta
1.0 first
1.4 stable
```

For a `HashMap` the derives are `Hash`, `PartialEq` and `Eq` instead. Either
way, every field must implement them too.

## Why it works

The randomisation is a security feature, and it is worth knowing why.

A hash map degrades to a linear scan when many keys land in the same bucket.
If an attacker can choose your keys — form fields, JSON keys, headers — and the
hash function is fixed and public, they can pick thousands of colliding keys
and turn every lookup into a scan.

```text
fixed hasher     attacker computes colliding keys offline
                 → every insert collides → O(n) per operation → the server stalls

random seed      the mapping differs per process
                 → collisions cannot be computed in advance
```

This is a real, named attack class, and the defence is to seed the hasher
randomly at program start. The iteration order you see is a **side effect** of
that defence, not an oversight.

| Decision | Consequence |
| --- | --- |
| random seed per process | collision attacks do not work |
| SipHash by default | strong, and not the fastest |
| no stable iteration order | you must sort when order matters |
| swappable hasher | a faster one can be chosen when input is trusted |

:::note
Rust chose a safe default and made it replaceable, rather than a fast default
with a footnote. If your keys are not attacker-controlled you can plug in a
faster hasher and get the speed back — but you still do not get an order.
:::

And `BTreeMap` is not a fallback. It is a B-tree, which keeps keys sorted, gives
range queries, and has better cache behaviour than a binary tree. "Sorted
iteration" is a feature you are choosing, not a consolation prize.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Printing a `HashMap` and expecting a stable order | output differs between runs | sort, or use `BTreeMap` |
| Asserting on a printed `HashMap` in a test | intermittent CI failures | compare the map itself, or use `BTreeMap` |
| `if !map.contains_key(k) { map.insert(..) }` | two lookups, and often a borrow error | `map.entry(k).or_insert(..)` |
| `map[key]` on a `HashMap` | panics when absent | `.get(key)` and handle the `None` |
| Expecting `insert` to return the new value | it returns the **old** one | read it back, or keep what you inserted |
| A key type without `Eq` | it will not compile | derive `Hash, PartialEq, Eq`, or `Ord` |
| A mutable key, changed after insertion | the entry becomes unfindable | never mutate a key in place |
| Using `HashMap` for 10 items you will print | randomised output for no gain | `BTreeMap` |

## Practice

<details><summary>Count and group words, producing output that is identical on every run.</summary>

```rust main.rs
use std::collections::BTreeMap;

fn main() {
    let log = "deploy ok deploy ok rollback deploy fail";

    // BTreeMap, because this output is printed and must be reproducible.
    let mut counts: BTreeMap<&str, u32> = BTreeMap::new();
    for word in log.split_whitespace() {
        *counts.entry(word).or_insert(0) += 1;
    }

    for (word, count) in &counts {
        println!("{word:10} {count}");
    }

    // Invert it: count -> the words with that count.
    let mut by_count: BTreeMap<u32, Vec<&str>> = BTreeMap::new();
    for (word, count) in &counts {
        by_count.entry(*count).or_default().push(word);
    }

    println!("{by_count:?}");

    // The most frequent word, read off the end of a sorted map.
    if let Some((count, words)) = by_count.last_key_value() {
        println!("most frequent: {words:?} at {count}");
    }
}
```

```output
deploy     3
fail       1
ok         2
rollback   1
{1: ["fail", "rollback"], 2: ["ok"], 3: ["deploy"]}
most frequent: ["deploy"] at 3
```

Three decisions make this work:

- **`BTreeMap` throughout, because every result is printed.** A `HashMap`
  would give the same counts in an order that changes each run.
- **`or_insert(0)` and `or_default()` do one lookup each.** The counting loop
  never asks whether a key exists.
- **`last_key_value` replaces a max-finding loop.** The map is already sorted
  by count, so the answer is at the end.

</details>

:::keypoints
- `HashMap` is unordered and its iteration order is **randomised per process**, on purpose.
- That randomisation defends against hash-collision denial of service; the unstable order is a side effect.
- Never print, assert on, or serialise a `HashMap`'s iteration order. Sort it, or use `BTreeMap`.
- `BTreeMap` keeps keys sorted and adds range queries, `first_key_value` and `last_key_value`.
- `entry(k).or_insert(v)` does one lookup where check-then-insert does two.
- `get` returns an `Option`; indexing a `HashMap` panics when the key is absent.
- A key type needs `Hash + Eq` for `HashMap`, or `Ord` for `BTreeMap`.
:::
