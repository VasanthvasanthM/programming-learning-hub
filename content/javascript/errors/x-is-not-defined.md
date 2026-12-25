---
title: "ReferenceError: x is not defined"
description: Why JavaScript cannot find a name — a typo, a block scope you have already left, or a browser global that does not exist in Node.
kind: error
track: javascript
slug: x-is-not-defined
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The name you used does not exist in any scope visible from that line. It is a typo, a variable declared inside a block you have already left, or a browser global such as document that does not exist in Node.
related:
  - cannot-access-before-initialization
  - cannot-use-import-outside-module
faq:
  - question: What is the difference from "Cannot access before initialization"?
    answer: That one means the name exists in this scope but its declaration has not run yet. This one means there is no such name anywhere in scope.
  - question: Why does document work in the browser and not in Node?
    answer: Because document, window and alert belong to the browser, not to the language. Node has globalThis, process and fetch instead.
  - question: Is typeof safe to use on an undeclared name?
    answer: Yes. typeof missingName returns "undefined" without throwing, and it is the only operator that does. It is not safe for a let or const in its temporal dead zone.
  - question: Why does assigning to an undeclared variable throw instead of creating a global?
    answer: Because modules and class bodies are always in strict mode, which refuses the implicit global. An old non-strict script created one silently, which is the behaviour strict mode exists to remove.
---

```javascript app.js
console.log(total);
```

```output
/path/to/example.mjs:1
console.log(total);
            ^

ReferenceError: total is not defined
    at /path/to/example.mjs:1:13
```

The engine looked in the current scope, then each scope outside it, then the
globals, and found nothing called `total`.

**Which cause is yours?**

| What the name is | Likely cause | Jump to |
| --- | --- | --- |
| Nearly right | A typo, or the wrong case | [Cause 1](#cause-1-a-typo-or-the-wrong-case) |
| Declared inside a block you have left | Out of scope | [Cause 2](#cause-2-the-variable-lives-in-a-block-you-have-left) |
| `document`, `window`, `process`, `require` | The wrong host | [Cause 3](#cause-3-a-browser-global-in-node-or-a-node-global-in-the-browser) |
| Assigned but never declared | Strict mode refuses it | [Cause 4](#cause-4-assigning-without-declaring-in-strict-mode) |
| From a library | The script did not load | [Cause 5](#cause-5-a-script-that-did-not-load) |

## Cause 1 · a typo, or the wrong case

```javascript
const userName = "ana";

console.log(userName);
try {
  console.log(username);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
ana
ReferenceError: username is not defined
```

JavaScript is case sensitive in every name. An editor with a language server
underlines this before you run anything, which is the real fix.

## Cause 2 · the variable lives in a block you have left

```javascript
if (true) {
  const inner = "only visible inside the braces";
  console.log(inner);
}

try {
  console.log(inner);
} catch (error) {
  console.log(error.message);
}

let outer;
if (true) {
  outer = "declared outside, assigned inside";
}
console.log(outer);
```

```output
only visible inside the braces
inner is not defined
declared outside, assigned inside
```

`let` and `const` stop at the nearest `{ }`. If you need the value afterwards,
declare it before the block and assign inside it.

## Cause 3 · a browser global in Node, or a Node global in the browser

```javascript
console.log(typeof window, typeof document, typeof localStorage);
console.log(typeof globalThis, typeof process, typeof fetch);

try {
  document.querySelector("h1");
} catch (error) {
  console.log(error.message);
}
```

```output
undefined undefined undefined
object object function
document is not defined
```

`window`, `document`, `alert` and `localStorage` are browser features.
`process`, `__dirname` and `require` are Node ones. `fetch`, `console`,
`setTimeout`, `URL` and `structuredClone` exist in both.

## Cause 4 · assigning without declaring, in strict mode

```javascript
try {
  undeclared = 5;
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

let declared = 5;
console.log(declared);
```

```output
ReferenceError: undeclared is not defined
5
```

Modules, class bodies and any file with `"use strict"` refuse to invent a
global for you. Older non-strict scripts created one silently — exactly the bug
strict mode was added to stop.

## Cause 5 · a script that did not load

```text
<script src="./helpers.js"></script>
<script src="./app.js"></script>     <!-- uses something from helpers.js -->
```

If `helpers.js` returns 404, every name it defined is missing and the error
arrives from `app.js`. Open the Network tab first: a red line there explains a
`ReferenceError` faster than reading the code does.

## How to fix it, in 20 seconds

1. Read the name. Is it spelled and cased exactly as declared?
2. Is the declaration inside a `{ }` block that has already closed?
3. Is it a browser global, in Node — or the reverse?
4. Is it supposed to come from another file? Check that the file loaded and
   that the name is actually exported.

```javascript
const check = (name, value) =>
  `${name}: ${typeof value === "undefined" ? "missing" : `present (${typeof value})`}`;

console.log(check("console", globalThis.console));
console.log(check("document", globalThis.document));
console.log(check("fetch", globalThis.fetch));
```

```output
console: present (object)
document: missing
fetch: present (function)
```

Reading it off `globalThis` is the one way to ask about a global by name
without risking the error.

## The safe way to test for an optional global

```javascript
if (typeof localStorage === "undefined") {
  console.log("no localStorage here — using an in-memory fallback");
} else {
  console.log("using localStorage");
}

const storage = globalThis.localStorage ?? new Map();
console.log(storage instanceof Map);
```

```output
no localStorage here — using an in-memory fallback
true
```

`typeof` is the only operator that accepts a name which may not exist. Code
that has to run in both a browser and Node uses it.

:::keypoints
- The name in the message is exactly what was looked for and not found anywhere in scope.
- JavaScript is case-sensitive, so `getElementByID` is a different name.
- `let` and `const` are block-scoped: outside the braces, the name does not exist.
- `document` is the browser's and `process` is Node's — neither exists in the other.
- `typeof name === "undefined"` is the only safe way to test for an optional global.
:::
