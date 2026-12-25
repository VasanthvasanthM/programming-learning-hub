---
title: Scope and hoisting
description: Which names a function can see, what hoisting actually moves, and why var and let behave differently in a loop that creates callbacks.
kind: lesson
track: javascript
block: D · Functions
order: 26
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Names are looked up outwards through enclosing scopes. Declarations are hoisted, but only var is initialised to undefined — let and const exist unreadable until their line runs, which turns a silent bug into an error.
faq:
  - question: What exactly is hoisted?
    answer: The declaration, not the assignment. For var the name exists as undefined from the top of the function. For let and const the name exists but cannot be read until its line. Function declarations are hoisted whole.
  - question: Why do all my loop callbacks see the last value?
    answer: Because var has one binding for the whole function, so every callback shares it. let creates a fresh binding per iteration, which is why the same loop behaves differently.
  - question: Is there a global scope?
    answer: Yes, but in a module your top-level names are module-scoped, not global. That is one of the main reasons to use modules — nothing leaks between files.
  - question: What is a block scope?
    answer: Any pair of braces — an if, a for, or a bare block. let and const are confined to it; var ignores it and belongs to the whole function.
---

**What hoisting actually does**

| Declaration | Hoisted | Readable before its line |
| --- | --- | --- |
| `function f() {}` | Yes, whole body | Yes |
| `var x` | Yes, as `undefined` | Yes — and that is the bug |
| `let x` / `const x` | Yes, uninitialised | **No** — `ReferenceError` |

That gap, where the name exists but cannot be read, is the **temporal dead
zone**. It turns a silent `undefined` into an error on the line that is wrong.

## Scopes nest outwards

```javascript
const outer = "module level";

function middle() {
  const inner = "function level";

  if (true) {
    const deepest = "block level";
    console.log(outer, inner, deepest);
  }

  try {
    console.log(deepest);
  } catch (error) {
    console.log(error.constructor.name + ":", error.message);
  }
}

middle();
```

```output
module level function level block level
ReferenceError: deepest is not defined
```

A name is searched for in the current scope, then the one around it, and so on
outwards. Nothing searches inwards.

## Why it works — what hoisting moves

Hoisting moves the **declaration**, never the assignment.

```javascript
console.log(typeof hoistedFunction, hoistedFunction(2));

function hoistedFunction(n) {
  return n + 1;
}

console.log(withVar);                  // declared, not yet assigned

try {
  console.log(withLet);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

var withVar = 1;
let withLet = 2;
```

```output
function 3
undefined
ReferenceError: Cannot access 'withLet' before initialization
```

Three different behaviours in one example. A function declaration is hoisted
**whole**. `var` is hoisted and set to `undefined`. `let` and `const` are
hoisted but left unreadable — the **temporal dead zone**.

That dead zone is a feature. `undefined` travels silently into arithmetic and
becomes `NaN` three steps later; the `ReferenceError` points at the line that
is actually wrong.

## var ignores blocks

```javascript
function test() {
  if (true) {
    var escapes = "var belongs to the function";
    let contained = "let belongs to the block";
    console.log(contained);
  }
  console.log(escapes);
  console.log(typeof contained);
}

test();
```

```output
let belongs to the block
var belongs to the function
undefined
```

## The loop that creates callbacks

This is the single most quoted consequence:

```javascript
const withVar = [];
for (var i = 0; i < 3; i += 1) {
  withVar.push(() => i);
}

const withLet = [];
for (let j = 0; j < 3; j += 1) {
  withLet.push(() => j);
}

console.log(withVar.map((f) => f()));
console.log(withLet.map((f) => f()));
```

```output
[ 3, 3, 3 ]
[ 0, 1, 2 ]
```

With `var` there is **one** `i` for the whole function, and all three arrows
read it after the loop has finished. With `let` the language creates a fresh
binding for each iteration, so each arrow closed over its own.

Before `let` existed, the fix was an IIFE to make a scope by hand:

```javascript
const fixed = [];
for (var i = 0; i < 3; i += 1) {
  ((captured) => fixed.push(() => captured))(i);
}
console.log(fixed.map((f) => f()));
```

```output
[ 0, 1, 2 ]
```

You will still see that shape in older code. `let` replaces it entirely.

## Shadowing

```javascript
const name = "outer";

function show() {
  const name = "inner";        // shadows, does not overwrite
  return name;
}

console.log(show(), name);

function sloppy() {
  undeclared = "no keyword";   // throws in a module (strict mode)
}

try {
  sloppy();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
inner outer
ReferenceError: undeclared is not defined
```

Assigning without a keyword used to create a global silently. In a module it
throws — one more reason modules are the default.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading a `let` before its line | `ReferenceError` | Move the declaration above the use |
| `var` in a loop that creates functions | All of them share **one** variable | `let` |
| Expecting an inner name to be visible outside | Scopes look outwards only | Return it, or declare it higher |
| Assigning with no declaration | A global in an old script, a throw in a module | Always declare |

## Practice

```javascript
let value = "outer";

function test() {
  console.log(typeof value);
  let value = "inner";
  return value;
}

try {
  test();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

<details><summary>Answer</summary>

It throws `ReferenceError: Cannot access 'value' before initialization`. Even
though an outer `value` exists, the inner `let` makes the name local to the
whole function, so the `typeof` on the line above hits the dead zone. This is
the JavaScript version of Python's `UnboundLocalError`.

</details>

:::keypoints
- Names are looked up outwards through enclosing scopes, never inwards.
- All declarations are hoisted; only `var` is pre-filled with `undefined`.
- `let` and `const` exist but are unreadable until their line runs.
- `var` ignores blocks, which is why it leaks out of `if` and `for`.
- `let` in a loop head gives each pass its own binding.
:::
