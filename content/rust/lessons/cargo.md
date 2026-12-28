---
title: Cargo and Cargo.toml
description: What cargo runs underneath, how a version requirement is actually resolved, which files belong in git, and the two profile differences that change your program.
kind: lesson
track: rust
block: G · Practical
order: 27
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-28
answer: Cargo is the build tool, the package manager and the test runner. It reads Cargo.toml for your dependencies and settings, records the exact versions it chose in Cargo.lock, and drives rustc for you. Its dev and release profiles produce programs that behave differently.
related:
  - modules
  - error-handling
  - functions
faq:
  - question: What does a caret version requirement allow?
    answer: Any version that is semver-compatible with the one you wrote. For 1.2.3 that means anything below 2.0.0, so new features and fixes arrive automatically but a breaking release never does.
  - question: Should Cargo.lock be committed?
    answer: Yes, for anything you deploy or ship, so every build uses the versions you tested. Current guidance is to commit it for libraries too, since it only affects that library's own builds and never its users.
  - question: Why is my release build so much slower to compile?
    answer: Because optimisation is the work. The release profile turns it on, so the compiler does far more per crate. Development builds stay fast on purpose, which is why the two profiles exist at all.
  - question: What is the difference between cargo build and cargo check?
    answer: Check stops after type checking and never produces a binary, so it is much faster. Use it while writing code, and build when you actually need something to run.
  - question: Does the dev profile really change how my program behaves?
    answer: Yes, in two ways that matter. Integer overflow panics instead of wrapping, and debug assertions are compiled in. A bug that only appears in production may simply be overflow that was panicking for you all along.
---

Cargo is the build tool, the package manager and the test runner. One file
describes the project.

```toml Cargo.toml
[package]
name = "deployer"
version = "0.1.0"
edition = "2024"

[dependencies]
# ^1.0.228 — anything semver-compatible with 1.0.228, below 2.0.0.
serde = { version = "1.0.228", features = ["derive"] }

[dev-dependencies]
# Only compiled for tests and benchmarks, never for the shipped binary.
tempfile = "3"

[profile.release]
# Smaller binary: one code generation unit, no unwinding machinery.
codegen-units = 1
panic = "abort"
```

```bash
cargo new deployer     # create the project, with a git repo and a .gitignore
cargo check            # type-check only. The one to run while writing code.
cargo build            # dev profile  -> target/debug/deployer
cargo build --release  # release profile -> target/release/deployer
cargo run -- --dry-run # build, then run, passing everything after -- to it
cargo test             # build the test harness and run every test
cargo fmt              # format. No options worth arguing about.
cargo clippy           # lints that catch real mistakes, not style
```

:::note
**No captured command output on this page.** Every other page on this track
shows bytes the compiler actually printed, and this one cannot: examples here
compile a single file with `rustc`, not a cargo project, so a `cargo build`
transcript would be transcribed rather than captured. The two `rust` blocks
further down ARE captured — they show the part of cargo that changes your
program rather than its console output.
:::

On this page you will learn:

- what each cargo command actually does, and which one to live in
- how a version requirement is resolved, and what the lockfile is for
- which files belong in git
- the two profile differences that change how your code behaves

## The commands worth knowing

| Command | What it does | When |
| --- | --- | --- |
| `cargo check` | type-checks, emits no binary | constantly, while writing |
| `cargo build` | builds with the dev profile | when you need to run it |
| `cargo build --release` | builds optimised | shipping, or measuring speed |
| `cargo run` | build, then execute | a binary crate |
| `cargo test` | builds and runs every test | before every commit |
| `cargo fmt` | formats to one standard | before every commit |
| `cargo clippy` | lints beyond the compiler's | before every commit |
| `cargo add serde` | adds a dependency and picks a version | instead of editing by hand |
| `cargo tree` | prints the dependency graph | "why is this crate here?" |
| `cargo doc --open` | builds your docs and opens them | checking what you published |

:::tip
`cargo check` is the one to keep in a terminal or on a key binding. It skips
code generation and linking entirely, which is most of the time a build costs,
and it still reports every error this track teaches.
:::

## Version requirements

The bare string in `[dependencies]` is not an exact version. It is a range.

```toml Cargo.toml
[dependencies]
serde = "1.0.228"        # same as ^1.0.228 : >=1.0.228, <2.0.0
rand  = "^0.8.5"         #                    >=0.8.5,  <0.9.0
regex = "~1.10.2"        #                    >=1.10.2, <1.11.0
once  = "=1.19.0"        # exactly 1.19.0, and nothing else
anyhow = ">=1.0, <2.0"   # spelled out
```

The caret is the default and is implied when you write nothing. What counts as
"compatible" changes below 1.0, which is the part people get wrong:

| You write | Cargo accepts | Note |
| --- | --- | --- |
| `"1.2.3"` | `>=1.2.3, <2.0.0` | the usual case |
| `"0.8.5"` | `>=0.8.5, <0.9.0` | **the minor becomes the breaking slot** |
| `"0.0.3"` | `>=0.0.3, <0.0.4` | nothing is compatible below 0.1 |
| `"1"` | `>=1.0.0, <2.0.0` | fine, and common |

:::warning
Below 1.0 a minor bump is a breaking change. `0.8` to `0.9` is the same kind of
event as `1.0` to `2.0`, and cargo will not take it for you. That is why
upgrading a pre-1.0 dependency is an edit to `Cargo.toml`, not a `cargo update`.
:::

## Cargo.lock, and what to commit

`Cargo.toml` says what you will accept. `Cargo.lock` records what you got.

```text
Cargo.toml   serde = "1.0.228"     a RANGE, written by you
Cargo.lock   serde 1.0.231         one EXACT version, written by cargo
```

| File or directory | In git | Why |
| --- | --- | --- |
| `Cargo.toml` | yes | it is the project |
| `Cargo.lock` | **yes** | everyone builds the versions you tested |
| `src/` | yes | — |
| `target/` | **no** | build output, large, machine-specific |
| `.cargo/config.toml` | usually | shared build settings for the team |

The lockfile advice used to be "binaries yes, libraries no". It is now **commit
it either way**: a library's lockfile governs that library's own test and CI
builds, and is ignored entirely by anyone who depends on it. Leaving it out
only means your CI tests a different set of versions each week.

```bash
cargo update                  # move within the ranges, rewrite the lockfile
cargo update -p serde         # just that one
cargo build --locked          # fail if the lockfile would change. Use in CI.
```

:::tip
`--locked` in CI is the check that makes a committed lockfile mean something.
Without it a stale lockfile is silently updated during the build, and the
versions you tested are not the versions you shipped.
:::

## The profiles change your program

This is the part that is not about convenience. The dev and release profiles
produce code that **behaves differently**.

```rust main.rs
fn main() {
    // cargo build          -> this is true
    // cargo build --release -> this is false
    println!("debug_assertions: {}", cfg!(debug_assertions));

    #[cfg(debug_assertions)]
    println!("compiled with the dev profile");

    #[cfg(not(debug_assertions))]
    println!("compiled with the release profile");
}
```

```output
debug_assertions: true
compiled with the dev profile
```

That is a debug build — the same settings `cargo build` gives you. The second
difference is the one that catches people out.

```rust main.rs
fn replicas_per_node(total: u8, nodes: u8) -> u8 {
    total * nodes
}

fn main() {
    println!("small: {}", replicas_per_node(3, 4));

    // 200 * 2 does not fit in a u8. What happens next depends on the PROFILE.
    println!("big: {}", replicas_per_node(200, 2));
}
```

```output
small: 12

thread 'main' (<tid>) panicked at main.rs:2:5:
attempt to multiply with overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
[exit status 101]
```

`200 * 2` is 400, and a `u8` holds up to 255. Under the dev profile that
**panics**, as captured above. Under the release profile the same line wraps
around to 144 and the program keeps going.

| | `dev` (`cargo build`) | `release` (`--release`) |
| --- | --- | --- |
| `opt-level` | 0 | 3 |
| `debug_assertions` | **on** | off |
| Integer overflow | **panics** | wraps |
| `debug` info | full | none by default |
| Compile speed | fast | slow |
| Run speed | slow — often 10x or worse | fast |

:::warning
"It works on my machine and breaks in production" is sometimes exactly this.
Overflow that panicked loudly in development becomes a silently wrong number in
release. If a value can legitimately exceed its type, say so in the code with
`checked_mul`, `saturating_mul` or `wrapping_mul` — all three behave the same
in both profiles.
:::

Both profiles are adjustable, and two settings earn their place:

```toml Cargo.toml
[profile.release]
codegen-units = 1       # slower build, faster and smaller output
panic = "abort"         # no unwinding: smaller binary, no catch_unwind

[profile.dev]
opt-level = 1           # when debug builds are too slow to use

[profile.dev.package."*"]
opt-level = 3           # optimise DEPENDENCIES only, keep your crate debuggable
```

That last one is the trick worth remembering. Your own crate stays unoptimised
and debuggable while the libraries it leans on are compiled properly.

## Workspaces

Several crates, one lockfile, one `target/` directory.

```text
deployer/
├── Cargo.toml          [workspace] members = ["cli", "core"]
├── Cargo.lock          ONE lockfile for every member
├── target/             ONE build directory, shared
├── cli/
│   ├── Cargo.toml      depends on core by path
│   └── src/main.rs
└── core/
    ├── Cargo.toml
    └── src/lib.rs
```

```toml Cargo.toml
[workspace]
members = ["cli", "core"]
resolver = "3"

# Versions declared once, inherited by every member.
[workspace.dependencies]
serde = { version = "1.0.228", features = ["derive"] }
```

```toml cli/Cargo.toml
[dependencies]
core = { path = "../core" }
serde = { workspace = true }
```

A shared `target/` is the real benefit: a dependency compiled for one member is
not compiled again for the next.

## Why it works

Cargo does not compile anything. It is a **front end that decides what to pass
to rustc**, and everything on this page follows from that.

```text
Cargo.toml  ──► resolve versions ──► Cargo.lock
                                        │
                                        ▼
                     for each crate, in dependency order:
                     rustc --edition 2024 -C opt-level=0 --extern serde=... src/lib.rs
                                        │
                                        ▼
                                    target/debug/
```

**Why the lockfile exists.** Resolution has to pick one version per crate from
a graph of ranges, and the answer depends on when you asked. Recording it is
the only way for two builds to be the same build.

**Why `target/` must not be committed.** It holds the output of that rustc
invocation for your exact compiler, profile and platform. It is regenerated,
large, and wrong on anyone else's machine.

**Why `cargo check` is so much faster.** It stops after type checking and never
asks rustc to generate code or to link. On this very site, that same split is
why error pages compile with `--emit=metadata` and only the running examples
pay for a full build.

**Why a profile changes behaviour.** `debug_assertions` and overflow checks are
flags passed to rustc, and rustc compiles different code with them. The
overflow panic is not a runtime option being read — it is a check that is in
the binary or is not.

| What cargo adds over bare rustc | |
| --- | --- |
| Dependency resolution | finds, downloads and version-matches crates |
| Build ordering | compiles the graph bottom-up, in parallel |
| Incremental state | reuses what has not changed, in `target/` |
| Conventions | `src/main.rs`, `src/lib.rs`, `tests/`, `benches/` |
| Uniform commands | the same five commands work on every Rust project |

That last row is underrated. Any Rust project you clone builds with
`cargo build` and tests with `cargo test`, with no build file to read first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Committing `target/` | an enormous repository full of machine-specific output | `cargo new` writes the `.gitignore`; keep it |
| Leaving `Cargo.lock` out of git | CI tests versions you never ran | commit it, for libraries too |
| No `--locked` in CI | the lockfile is quietly updated mid-build | `cargo build --locked` |
| Expecting `"0.8"` to accept `0.9` | it does not — a pre-1.0 minor is breaking | edit `Cargo.toml` to upgrade |
| Benchmarking a debug build | the numbers are meaningless, often 10x out | measure `--release` only |
| Shipping a debug build | slow, and large | `cargo build --release` |
| Relying on overflow panicking | release wraps instead, silently | `checked_mul` and friends say what you meant |
| Running `cargo build` for feedback | you wait for codegen you do not need | `cargo check` while writing |
| A dependency added for one function | compile time and audit surface for a two-line helper | write the two lines |

## Practice

<details><summary>Make overflow behave the same in both profiles, and show the three ways to choose.</summary>

```rust main.rs
fn main() {
    let total: u8 = 200;
    let nodes: u8 = 2;

    // 1. checked_: ask whether it fits, and handle the case where it does not.
    match total.checked_mul(nodes) {
        Some(value) => println!("checked:    {value}"),
        None => println!("checked:    too big for a u8, handled"),
    }

    // 2. saturating_: clamp to the maximum. Right for limits and counters.
    println!("saturating: {}", total.saturating_mul(nodes));

    // 3. wrapping_: wrap on purpose. Right for hashes and checksums.
    println!("wrapping:   {}", total.wrapping_mul(nodes));

    // And the one that always fits, by choosing a bigger type.
    let wide = u16::from(total) * u16::from(nodes);
    println!("u16:        {wide}");

    // All four lines above behave identically in dev and in release.
    println!("profile-independent: true");
}
```

```output
checked:    too big for a u8, handled
saturating: 255
wrapping:   144
u16:        400
profile-independent: true
```

Four decisions make this work:

- **`checked_mul` returns an `Option`.** The overflow becomes a case you
  handle, which is the only version that lets you report it.
- **`saturating_mul` clamps at 255.** For a replica count or a retry budget,
  clamping is usually the behaviour you actually want.
- **`wrapping_mul` wraps to 144.** The same number release mode would have
  produced silently — but here it is asked for, so a reader knows it is meant.
- **`u16::from` sidesteps the question.** If the value genuinely needs more
  range, the type was wrong, and widening is cheaper than handling overflow.

</details>

:::keypoints
- Cargo resolves dependencies and drives rustc; it compiles nothing itself.
- `cargo check` skips code generation and linking, so keep it open while you write.
- A bare version string means caret: `"1.2.3"` accepts anything below `2.0.0`.
- Below 1.0 the minor is the breaking slot, so `"0.8"` will never take `0.9`.
- Commit `Cargo.toml` and `Cargo.lock`, never `target/`, and pass `--locked` in CI.
- The dev profile panics on integer overflow; release wraps. Same source, different program.
- `checked_`, `saturating_` and `wrapping_` behave identically in both profiles.
- A workspace shares one lockfile and one `target/`, so shared dependencies compile once.
:::
