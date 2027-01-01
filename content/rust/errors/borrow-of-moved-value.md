---
title: "Rust error: borrow of moved value (E0382)"
description: Why Rust says borrow of moved value, what the borrow checker is protecting you from, and the three fixes — borrow it, clone it, or give the value back.
kind: error
track: rust
slug: borrow-of-moved-value
runtime: rust
version: Rust 1.101.0
tested: yes
reviewed: 2026-12-27
answer: You used a variable after its value was given away. Assigning a String to another variable does not copy it, it MOVES it, and the old name stops working. Borrow it with an ampersand if you only need to read it, or call .clone() if you genuinely need a second copy.
related:
  - cannot-move-out-of-borrowed-content
  - mismatched-types
faq:
  - question: What is the difference between "borrow of moved value" and "use of moved value"?
    answer: Only how you touched it afterwards. Printing or taking a reference is a borrow; passing it on by value is a use. Both are E0382 and both have the same cause, so the fixes are identical.
  - question: Why does this not happen with integers?
    answer: Because i32 implements the Copy trait. A Copy type is duplicated on assignment instead of moved, so the original stays usable. String, Vec and most types that own heap memory are deliberately not Copy.
  - question: Is clone() the normal fix?
    answer: No, borrowing is. Reach for an ampersand first, because most code only needs to read the value. clone() is correct when you genuinely need a second independent copy, and the compiler says so in those words.
  - question: Can I get the value back after moving it into a function?
    answer: Yes. Have the function return it, and rebind it at the call site. That was the common pattern before people learned to borrow, and it is still right when the function genuinely needs ownership.
  - question: Does the move actually copy the bytes?
    answer: It copies the pointer, length and capacity, which is three machine words. The heap buffer is not touched. The move is about who is responsible for freeing it, not about the cost of the assignment.
---

Rust moved the value out of the first variable, and you used that variable
afterwards.

```rust-errors main.rs
fn main() {
    let s1 = String::from("hello");
    let s2 = s1;

    println!("{s1}");
    println!("{s2}");
}
```

```output
error[E0382]: borrow of moved value: `s1`
 --> main.rs:5:16
  |
2 |     let s1 = String::from("hello");
  |         -- move occurs because `s1` has type `String`, which does not implement the `Copy` trait
3 |     let s2 = s1;
  |              -- value moved here
4 |
5 |     println!("{s1}");
  |                ^^ value borrowed here after move
  |
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let s2 = s1.clone();
  |                ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

Read the diagnostic bottom to top and it tells you the whole story. Line 3 moved
the value. Line 5 tried to borrow it. Line 2 says why: `String` is not `Copy`.

## The fix

Pick by what you actually need, not by what makes the error go away.

| You need to | Fix | Cost |
| --- | --- | --- |
| only read the value | borrow it with `&` | nothing |
| a second, independent value | `.clone()` | a heap allocation |
| the function to own it, then carry on | return it and rebind | nothing |

**Borrowing is the usual answer.** Most code only reads.

```rust main.rs
fn main() {
    let name = String::from("Ada");

    greet(&name);
    greet(&name);

    println!("{name} is still here.");
}

fn greet(who: &String) {
    println!("Hello, {who}!");
}
```

```output
Hello, Ada!
Hello, Ada!
Ada is still here.
```

`&name` lends the value. `greet` reads it and gives it back, so `name` is still
yours on the next line.

## Why the compiler refuses

A `String` owns a buffer on the heap. The variable holds three words: a pointer
to that buffer, a length, and a capacity.

```text
s1 ──► ptr ──────────────► [ h e l l o ]      the heap buffer
       len 5
       cap 5
```

When the owner goes out of scope, Rust frees the buffer. That is the whole
memory model, and it needs exactly one owner.

Now suppose `let s2 = s1;` copied those three words and left `s1` usable. Both
variables would point at the same buffer. Both would go out of scope. Both
would free it.

:::warning
That is a **double free** — the bug class behind a long history of exploitable
crashes in C and C++. Rust does not detect it at run time and does not
garbage-collect around it. It makes the second variable's existence impossible
to express.
:::

So the assignment transfers ownership rather than duplicating it. `s1` is not
emptied or zeroed. It is simply no longer a name you may use.

## Which types move and which copy

The same code with an integer compiles fine.

```rust main.rs
fn main() {
    let a = 5;
    let b = a;

    println!("a = {a}, b = {b}");
}
```

```output
a = 5, b = 5
```

Nothing moved, because `i32` implements `Copy`. A `Copy` type is duplicated on
assignment.

The dividing line is **owned heap memory**.

| Type | Moves or copies | Why |
| --- | --- | --- |
| `i32`, `f64`, `bool`, `char` | copies | a fixed number of bytes, nothing owned |
| `&str`, `&T` | copies | a reference is just an address |
| `(i32, bool)` | copies | a tuple is `Copy` when every field is |
| `String` | **moves** | owns a heap buffer |
| `Vec<T>` | **moves** | owns a heap buffer |
| `Box<T>` | **moves** | owns a heap allocation |
| a struct you wrote | **moves**, unless you derive `Copy` | the default is ownership |

:::tip
The error message names the trait for you: *"does not implement the `Copy`
trait"*. That clause is the diagnosis, and it is the thing to search for when
the type is one you have never heard of.
:::

## The same error from a function call

This is where it bites in real code, and the message changes slightly.

```rust-errors main.rs
fn main() {
    let name = String::from("Ada");

    greet(name);
    greet(name);
}

fn greet(who: String) {
    println!("Hello, {who}!");
}
```

```output
error[E0382]: use of moved value: `name`
 --> main.rs:5:11
  |
2 |     let name = String::from("Ada");
  |         ---- move occurs because `name` has type `String`, which does not implement the `Copy` trait
3 |
4 |     greet(name);
  |           ---- value moved here
5 |     greet(name);
  |           ^^^^ value used here after move
  |
note: consider changing this parameter type in function `greet` to borrow instead if owning the value isn't necessary
 --> main.rs:8:15
  |
8 | fn greet(who: String) {
  |    -----      ^^^^^^ this parameter takes ownership of the value
  |    |
  |    in this function
help: consider cloning the value if the performance cost is acceptable
  |
4 |     greet(name.clone());
  |               ++++++++

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0382`.
```

**"use of moved value"**, not "borrow of". Same error code, same cause. The
first version printed the variable, which is a borrow; this one passes it on,
which is a use.

Note what the compiler points at. It is not blaming the call — it is blaming the
*signature*, and telling you to change `who: String` to `who: &String`.

A parameter taken by value is a parameter that consumes its argument. That is a
design decision, and `greet` did not need to make it.

## clone, and when it is right

```rust main.rs
fn main() {
    let s1 = String::from("hello");
    let s2 = s1.clone();

    println!("s1 = {s1}, s2 = {s2}");
}
```

```output
s1 = hello, s2 = hello
```

Two buffers now, each with one owner, each freed once. No rule is bent.

`.clone()` is the right fix when you genuinely need two independent values.
It is the wrong fix when you reached for it to silence the compiler — and the
suggestion says so, in those words: *"if the performance cost is acceptable"*.

:::note
The compiler offers `.clone()` rather than `&` because cloning always works.
Borrowing is usually better and sometimes needs the surrounding code to change,
so it cannot be suggested blind.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `let s2 = s1;` as a copy | `s1` is unusable from the next line on | it is a move; borrow with `&s1` if you only wanted to read |
| Adding `.clone()` everywhere the compiler suggests it | compiles, and allocates on every call | borrow instead; clone only when you need a second value |
| Taking `String` in a parameter that only reads it | every caller loses its value | take `&str`, or `&String` at worst |
| Expecting the variable to be reusable after a loop iteration moved it | the move happens on the first pass | borrow inside the loop, or clone per iteration |
| Assuming the data was copied because the struct is small | size has nothing to do with it | what matters is whether the type owns heap memory |
| Trying to assign something back into the moved variable | a fresh `let` is clearer than reviving a name | rebind, or return the value from the function |

## The compiler's own explanation

`rustc` ships a full write-up of every numbered error. It is official, it is
maintained alongside the compiler, and it is better than most blog posts.

```rust-explain
rustc --explain E0382
```

```output
A variable was used after its contents have been moved elsewhere.

Erroneous code example:

    struct MyStruct { s: u32 }

    fn main() {
        let mut x = MyStruct{ s: 5u32 };
        let y = x;
        x.s = 6;
        println!("{}", x.s);
    }

Since `MyStruct` is a type that is not marked `Copy`, the data gets moved out
of `x` when we set `y`. This is fundamental to Rust's ownership system: outside
of workarounds like `Rc`, a value cannot be owned by more than one variable.

Sometimes we don't need to move the value. Using a reference, we can let another
function borrow the value without changing its ownership. In the example below,
we don't actually have to move our string to `calculate_length`, we can give it
a reference to it with `&` instead.

    fn main() {
        let s1 = String::from("hello");

        let len = calculate_length(&s1);

        println!("The length of '{}' is {}.", s1, len);
    }

    fn calculate_length(s: &String) -> usize {
        s.len()
    }

A mutable reference can be created with `&mut`.

Sometimes we don't want a reference, but a duplicate. All types marked `Clone`
can be duplicated by calling `.clone()`. Subsequent changes to a clone do not
affect the original variable.

Most types in the standard library are marked `Clone`. The example below
demonstrates using `clone()` on a string. `s1` is first set to "many", and then
copied to `s2`. Then the first character of `s1` is removed, without affecting
`s2`. "any many" is printed to the console.

    fn main() {
        let mut s1 = String::from("many");
        let s2 = s1.clone();
        s1.remove(0);
        println!("{} {}", s1, s2);
    }

If we control the definition of a type, we can implement `Clone` on it ourselves
with `#[derive(Clone)]`.

Some types have no ownership semantics at all and are trivial to duplicate. An
example is `i32` and the other number types. We don't have to call `.clone()` to
clone them, because they are marked `Copy` in addition to `Clone`. Implicit
cloning is more convenient in this case. We can mark our own types `Copy` if
all their members also are marked `Copy`.

In the example below, we implement a `Point` type. Because it only stores two
integers, we opt-out of ownership semantics with `Copy`. Then we can
`let p2 = p1` without `p1` being moved.

    #[derive(Copy, Clone)]
    struct Point { x: i32, y: i32 }

    fn main() {
        let mut p1 = Point{ x: -1, y: 2 };
        let p2 = p1;
        p1.x = 1;
        println!("p1: {}, {}", p1.x, p1.y);
        println!("p2: {}, {}", p2.x, p2.y);
    }

Alternatively, if we don't control the struct's definition, or mutable shared
ownership is truly required, we can use `Rc` and `RefCell`:

    use std::cell::RefCell;
    use std::rc::Rc;

    struct MyStruct { s: u32 }

    fn main() {
        let mut x = Rc::new(RefCell::new(MyStruct{ s: 5u32 }));
        let y = x.clone();
        x.borrow_mut().s = 6;
        println!("{}", x.borrow().s);
    }

With this approach, x and y share ownership of the data via the `Rc` (reference
count type). `RefCell` essentially performs runtime borrow checking: ensuring
that at most one writer or multiple readers can access the data at any one time.

If you wish to learn more about ownership in Rust, start with the
[Understanding Ownership][understanding-ownership] chapter in the Book.

[understanding-ownership]: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html
```

:::note
The code samples above are indented rather than fenced. That is the only change
made to the compiler's output — markdown fences cannot be nested inside the
block that shows them. Every word of the prose is as `rustc` printed it.
:::
