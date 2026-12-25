---
title: "SyntaxError: await is only valid in async functions"
description: Where await is allowed, why the top level of a module is special, and the four callback shapes that quietly make await illegal again.
kind: error
track: javascript
slug: await-only-valid-in-async
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: await is allowed only inside an async function and at the top level of an ES module. The usual cause is a callback that is not marked async, or a CommonJS file where top-level await is not available at all.
related:
  - cannot-use-import-outside-module
  - promise-pending
faq:
  - question: Why does top-level await work in some files and not others?
    answer: Because it is an ES-module feature. A module can await at the top level; a CommonJS file cannot, and neither can a plain script tag without type="module".
  - question: Why is await illegal inside my forEach callback?
    answer: Because the callback is its own function and is not marked async. Marking it async makes the syntax legal, but forEach still ignores the promise — use for-of instead.
  - question: Can I await inside a constructor?
    answer: No. A constructor must return the instance, not a promise. Use a static async factory method that constructs the object and then awaits the setup.
  - question: Is top-level await slow?
    answer: It delays every module that imports yours until it resolves. That is fine for configuration read once at startup and a bad idea for anything that might hang.
---

```text app.js
function loadUser() {
  const response = await fetch("/api/user");
  return response.json();
}
```

```text
SyntaxError: await is only valid in async functions and the top level bodies of modules
```

The message names both places it *is* allowed, which makes it one of the more
useful errors in the language. Its one weakness is that you may not get it: in
an ES module the same mistake is reported as the much terser
`SyntaxError: Unexpected reserved word`, which is the next section's subject.

**Which cause is yours?**

| Where the `await` is | Likely cause | Jump to |
| --- | --- | --- |
| In a plain `function` | The enclosing function is not `async` | [Cause 1](#cause-1-the-enclosing-function-is-not-async) |
| Inside `map`, `forEach`, `then` | The **callback** is not `async` | [Cause 2](#cause-2-a-callback-that-is-not-async) |
| In a `constructor` | Constructors cannot be async | [Cause 3](#cause-3-a-constructor) |
| In a getter, or a comparator | Those must stay synchronous | [Cause 4](#cause-4-a-getter-or-an-array-callback-that-must-be-synchronous) |
| At the top of a file | [Needs a module](#top-level-await-and-what-it-costs) | — |

## Where await is legal

```javascript
import { spawnSync } from "node:child_process";

const run = (label, type, code) => {
  const result = spawnSync(
    process.execPath,
    ["--no-warnings", `--input-type=${type}`, "-e", code],
    { encoding: "utf8" },
  );
  const problem = result.stderr.split("\n").find((line) => line.includes("Error")) ?? "";
  console.log(`${label.padEnd(34)} ${result.stdout.trim() || problem.trim()}`);
};

run("top level of a module", "module", 'console.log(await Promise.resolve("ok"));');
run("top level of CommonJS", "commonjs", 'console.log(await Promise.resolve("ok"));');
run("plain function in a module", "module", 'function f() { return await Promise.resolve("ok"); } f();');
run("plain function in CommonJS", "commonjs", 'function f() { return await Promise.resolve("ok"); } f();');
run("async function", "module", 'const f = async () => console.log(await Promise.resolve("ok")); await f();');
run("async method", "module", 'const o = { async m() { return await Promise.resolve("ok"); } }; console.log(await o.m());');
```

```output
top level of a module              ok
top level of CommonJS              SyntaxError: missing ) after argument list
plain function in a module         SyntaxError: Unexpected reserved word
plain function in CommonJS         SyntaxError: await is only valid in async functions and the top level bodies of modules
async function                     ok
async method                       ok
```

Two rules, and that is the whole feature: inside something marked `async`, or
at the top level of an ES module. Everything else is a syntax error.

What is worth a second look is that the *same mistake* produces three different
messages depending on where it is made, and only one of them is the message in
this page's title.

The reason is that `await` is a reserved word in a module and an ordinary
identifier in CommonJS. In a module the parser sees a reserved word where a
value belongs and says so. In CommonJS it first tries to read `await` as a
variable name — which is why `await Promise.resolve("ok")` becomes
`missing ) after argument list`, the parser having given up on two identifiers
in a row — and only produces the helpful message once it can tell what you
meant.

So treat all three as the same problem. `Unexpected reserved word` next to an
`await` means exactly what the longer message spells out.

## Cause 1 · the enclosing function is not async

```javascript
const fetchName = async () => "ana";

const wrong = () => {
  // return await fetchName();   <- SyntaxError
  return fetchName();
};

const right = async () => await fetchName();

console.log("not async, returns a promise:", wrong() instanceof Promise);
console.log("async, awaited:", await right());
```

```output
not async, returns a promise: true
async, awaited: ana
```

Adding `async` to the function is the whole fix. Note what it costs: the
function now returns a promise, so every caller needs an `await` too. That
propagation upwards is normal and is why it stops at the top level of a module.

## Cause 2 · a callback that is not async

```javascript
const load = async (n) => `item ${n}`;

const results = [];
[1, 2].forEach(async (n) => {
  results.push(await load(n));
});
console.log("immediately after forEach:", results);

await new Promise((resolve) => setTimeout(resolve, 0));
console.log("one tick later:", results);

const inOrder = [];
for (const n of [1, 2]) inOrder.push(await load(n));
console.log("with for-of:", inOrder);

console.log("with Promise.all:", await Promise.all([1, 2].map(load)));
```

```output
immediately after forEach: []
one tick later: [ 'item 1', 'item 2' ]
with for-of: [ 'item 1', 'item 2' ]
with Promise.all: [ 'item 1', 'item 2' ]
```

Marking the `forEach` callback `async` makes the syntax legal and leaves a
worse bug behind: the array is still empty on the next line, because `forEach`
does not wait. The errors on this page are the easy half — a `forEach` that
*compiles* is the half that reaches production.

Use `for…of` when the steps must happen in order, and `Promise.all` over a
`map` when they can overlap.

## Cause 3 · a constructor

```javascript
class Config {
  static async load(source) {
    const data = await source();
    return new Config(data);
  }

  constructor(data) {
    this.data = data;
  }

  get(key) {
    return this.data[key];
  }
}

const config = await Config.load(async () => ({ theme: "dark" }));
console.log(config.get("theme"), config instanceof Config);
```

```output
dark true
```

A constructor cannot be `async`, because it must return the instance rather
than a promise. A static factory method is the standard answer: it does the
awaiting, then constructs.

## Cause 4 · a getter, or an array callback that must be synchronous

```javascript
const check = async (n) => n % 2 === 0;

const flags = await Promise.all([1, 2, 3, 4].map(check));
console.log("evens:", [1, 2, 3, 4].filter((_, i) => flags[i]));

const totals = [1, 2, 3].reduce(async (previous, n) => (await previous) + n, Promise.resolve(0));
console.log("reduce with an async callback:", await totals);
```

```output
evens: [ 2, 4 ]
reduce with an async callback: 6
```

`filter` cannot take an async predicate at all — compute the flags first.
`reduce` can be made to work by threading a promise through the accumulator,
which works and is hard to read; a `for…of` loop is usually better.

## Top-level await, and what it costs

```javascript
import { spawnSync } from "node:child_process";

const code = `
  const slow = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return "config loaded";
  };
  const config = await slow();
  console.log(config);
  console.log("everything after this line waited for it");
`;

const result = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", code], {
  encoding: "utf8",
});
console.log(result.stdout.trim());
```

```output
config loaded
everything after this line waited for it
```

Top-level `await` blocks the module's own evaluation **and** every module that
imports it. For reading configuration once at startup that is exactly what you
want. For anything that might hang — a network call with no timeout — it means
your application never starts, with no error to explain why.

## How to fix it, in 20 seconds

1. Find the function containing the `await`. Is it marked `async`?
2. Is the `await` inside a callback? That callback is a separate function and
   needs its own `async`.
3. In a `forEach`? Change it to `for…of`, or wrap a `map` in `Promise.all`.
4. At the top level of a file? The file must be an ES module — see
   [Cannot use import statement outside a module](/javascript/errors/cannot-use-import-outside-module/).
5. In a constructor? Move the awaiting into a `static async` factory method.

:::keypoints
- `await` is legal only inside an `async` function, or at the top level of a module.
- Marking the **outer** function async does not help a callback inside it.
- A constructor cannot be async; use a static async factory method instead.
- Getters and `sort` comparators must stay synchronous — do the work before.
- Top-level `await` delays every importer of that module.
:::
