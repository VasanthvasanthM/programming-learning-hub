---
title: "ReferenceError: Cannot access before initialization"
description: Why let and const throw when read too early, what the temporal dead zone actually is, and why typeof is not a safe guard for them.
kind: error
track: javascript
slug: cannot-access-before-initialization
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: You read a let or const variable before the line that declares it. The name exists in the block from its first line but cannot be touched until the declaration runs — that gap is the temporal dead zone.
related:
  - x-is-not-defined
  - module-not-found
faq:
  - question: How is this different from "x is not defined"?
    answer: This means the name exists in the scope but its declaration has not run yet. "not defined" means there is no such name anywhere in scope.
  - question: Why does var not throw?
    answer: Because var declarations are initialised to undefined when the scope is entered. You get undefined instead of an error, which is quieter and usually worse.
  - question: Does typeof protect me?
    answer: Not for let and const. typeof on a variable in the temporal dead zone throws the same error. It is the one case where typeof is not safe.
  - question: What causes it in real code?
    answer: Usually a circular import, or a helper written as const near the bottom of a file and called by setup code near the top. Function declarations hoist completely and never have this problem.
---

```javascript app.js
console.log(count);
let count = 1;
```

```output
/path/to/example.mjs:1
console.log(count);
            ^

ReferenceError: Cannot access 'count' before initialization
    at /path/to/example.mjs:1:13
```

`count` is known to belong to this scope — that is why the message can name it
— but reading it before line 2 is forbidden.

**At a glance**

| Declaration | Before its line |
| --- | --- |
| `var x` | `undefined` — silent |
| `let x` / `const x` | **Throws** — the temporal dead zone |
| `class X` | Throws, same rule |
| `function f()` | Fully usable |

:::warning
`typeof` does **not** protect you here. On a `let` in its dead zone, `typeof x`
throws rather than returning `"undefined"`.
:::

## The three declaration styles, side by side

```javascript
console.log("var before declaration:", varName);
var varName = "var";

try {
  letName;
} catch (error) {
  console.log("let before declaration:", error.message);
}
let letName = "let";

console.log("function before declaration:", hoistedFn());
function hoistedFn() {
  return "a function declaration hoists completely";
}
```

```output
var before declaration: undefined
let before declaration: Cannot access 'letName' before initialization
function before declaration: a function declaration hoists completely
```

Three different behaviours for what looks like one rule:

- **`var`** is created *and set to `undefined`* when the scope is entered.
- **`let` and `const`** are created but left uninitialised. Touching one is an
  error until its declaration line executes.
- **A function declaration** is fully available from the top of the scope.

## typeof is not a safe guard here

```javascript
console.log(typeof neverDeclared);

try {
  console.log(typeof later);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

let later = 1;
console.log(typeof later);
```

```output
undefined
ReferenceError: Cannot access 'later' before initialization
number
```

`typeof` returns `"undefined"` for a name that does not exist anywhere, and
**throws** for a `let` or `const` that exists but has not been initialised. It
is the only place `typeof` can throw, and the reason `typeof x === "undefined"`
is not a universal guard.

## Classes follow the same rule

```javascript
try {
  new Thing();
} catch (error) {
  console.log(error.message);
}

class Thing {
  constructor() {
    this.ok = true;
  }
}

console.log(new Thing().ok);
```

```output
Cannot access 'Thing' before initialization
true
```

A `class` declaration hoists its name but not its body, exactly like `let`. So
a class cannot be used above where it is written, even though a function can.

## An arrow function assigned to const

```javascript
console.log(declared());
function declared() {
  return "callable from anywhere in the scope";
}

try {
  assigned();
} catch (error) {
  console.log(error.message);
}
const assigned = () => "only callable after this line";
console.log(assigned());
```

```output
callable from anywhere in the scope
Cannot access 'assigned' before initialization
only callable after this line
```

This is the version that bites in real files: a helper written as
`const helper = () => …` near the bottom, called by setup code near the top.
Rewriting it as `function helper() { … }` fixes it, because declarations hoist.

## Inside a switch, which has only one block

```javascript
try {
  switch (1) {
    case 1:
      inSwitch = "assigned";
      break;
    case 2:
      let inSwitch;
      break;
  }
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

switch (1) {
  case 1: {
    const scoped = "each case in its own braces";
    console.log(scoped);
    break;
  }
}
```

```output
ReferenceError: Cannot access 'inSwitch' before initialization
each case in its own braces
```

A `switch` has **one** block shared by every case, so a `let` in `case 2` is in
the dead zone while `case 1` runs. Wrap any case that declares something in its
own braces.

## How to fix it, in 20 seconds

1. Find the declaration of the named variable.
2. Is the line that reads it **above** that declaration, in the same block?
3. Move the declaration up, or move the use down — or make it a `function`
   declaration if it is a function.
4. If the two are in different files, you have a circular import.

## The circular-import version

```text
// a.js
import { b } from "./b.js";
export const a = "a";
console.log("a sees", b);

// b.js
import { a } from "./a.js";
export const b = "b";
console.log("b sees", a);     // Cannot access 'a' before initialization
```

Whichever module is reached second runs first, and reads a `const` from a
module that has not finished evaluating. The fix is structural: move the shared
value into a third module that both import, so neither depends on the other.

:::keypoints
- `let`, `const` and `class` are hoisted but left unreadable until their line runs.
- That gap is the temporal dead zone, and it turns a silent `undefined` into an error.
- `typeof` is not a safe guard for a name in its dead zone.
- A `switch` has one block, so a `let` in one case is in scope in all of them.
- Move the declaration above its first use; that is nearly always the fix.
:::
