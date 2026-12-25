---
title: Callback vs promise vs async/await
description: The same task written three ways, with the error handling that each one forces on you, and why await is not always the right default.
kind: concept
track: javascript
slug: callback-vs-promise-vs-async-await
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: All three do the same thing. A callback is a function you pass in, a promise is an object representing a future value, and async/await is syntax over promises. Write async/await, and understand promises because that is what it is.
related:
  - what-the-event-loop-does
  - promise-pending
faq:
  - question: Is async/await just syntax?
    answer: Yes, over promises. An async function returns a promise and await consumes one, so the two always mix freely.
  - question: When should I still use .then?
    answer: When you are not in an async function, when you want to attach a handler without waiting, and when a one-line chain reads better than three lines of await.
  - question: Does await make code sequential?
    answer: Yes, which is often wrong. Two independent requests awaited on separate lines run one after the other. Start both, then await both with Promise.all.
  - question: What is callback hell?
    answer: Nesting callbacks so each one indents further, with error handling repeated at every level. Promises flatten it and async/await removes it.
---

```javascript three-ways.js
const delay = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

// 1. callback
const withCallback = (cb) => setTimeout(() => cb(null, "done"), 1);

// 2. promise
const withPromise = () => delay(1, "done");

// 3. async/await
const withAsync = async () => await delay(1, "done");

withCallback((error, value) => console.log("callback:", value));
withPromise().then((value) => console.log("promise: ", value));
console.log("async:   ", await withAsync());
```

```output
callback: done
promise:  done
async:    done
```

Three styles, one result.

The order is worth a second look: the `await` on the last line finished
**last**, even though its timer was identical. The first two started their
timers and let the script continue; the `await` suspended the script until
its own timer fired, by which time the other two had already resolved.

**The short version**

| | Callback | Promise | `async`/`await` |
| --- | --- | --- | --- |
| What it is | A function you pass in | An object for a future value | Syntax over promises |
| Error handling | An `error` first argument | `.catch` | `try`/`catch` |
| Nesting | Grows sideways | Flattens into a chain | Reads top to bottom |
| Write this today | Only for event APIs | When composing | **Yes, by default** |

## Callbacks, and why they stopped being enough

```javascript
const step = (name, cb) => setTimeout(() => cb(null, name), 1);

step("one", (err1, a) => {
  if (err1) return console.log("failed:", err1);
  step("two", (err2, b) => {
    if (err2) return console.log("failed:", err2);
    step("three", (err3, c) => {
      if (err3) return console.log("failed:", err3);
      console.log("nested result:", [a, b, c].join(" -> "));
    });
  });
});
```

```output
nested result: one -> two -> three
```

Three steps, three levels of indentation, and the error check written three
times. Add a fourth step and it gets worse — that shape is what people mean
by callback hell.

Two other problems are less obvious. The error is the **first argument** by
convention only, so nothing enforces it. And a `throw` inside one of those
callbacks cannot be caught by a `try` around the outer call, because by the
time it runs the outer call has long since returned.

```javascript
const broken = (cb) => setTimeout(() => cb(new Error("boom")), 1);

try {
  broken((error) => {
    console.log("the error arrives here:", error.message);
  });
} catch {
  console.log("this catch can never fire");
}
```

```output
the error arrives here: boom
```

## Promises flatten it

```javascript
const step = (name) => new Promise((resolve) => setTimeout(() => resolve(name), 1));

step("one")
  .then((a) => step("two").then((b) => [a, b]))
  .then(([a, b]) => step("three").then((c) => [a, b, c]))
  .then((all) => console.log("chained:", all.join(" -> ")))
  .catch((error) => console.log("one catch for all of it:", error.message));
```

```output
chained: one -> two -> three
```

One `.catch` covers every step in the chain. That is the real improvement —
not the indentation, but that errors propagate instead of needing a check at
each level.

The awkward part is carrying earlier values forward, which is why those
`.then` callbacks return arrays.

## async/await removes the ceremony

```javascript
const step = (name) => new Promise((resolve) => setTimeout(() => resolve(name), 1));

const run = async () => {
  try {
    const a = await step("one");
    const b = await step("two");
    const c = await step("three");
    return [a, b, c].join(" -> ");
  } catch (error) {
    return `failed: ${error.message}`;
  }
};

console.log(await run());
```

```output
one -> two -> three
```

Same behaviour, and `a`, `b` and `c` are ordinary variables in one scope. The
`try`/`catch` is the one you already know.

## They are the same thing underneath

```javascript
const asPromise = () => Promise.resolve(1);
const asAsync = async () => 1;

console.log("async returns a promise:", asAsync() instanceof Promise);
console.log("await works on either:   ", await asPromise(), await asAsync());

console.log("then works on async too: ");
asAsync().then((v) => console.log("  ", v));

const toPromise = (cb) => new Promise((resolve, reject) =>
  cb((error, value) => (error ? reject(error) : resolve(value))),
);

const legacy = (cb) => setTimeout(() => cb(null, "wrapped"), 1);
console.log(await toPromise(legacy));
```

```output
async returns a promise: true
await works on either:    1 1
then works on async too: 
   1
wrapped
```

`toPromise` is the standard way to bring a callback API into modern code.
Node ships it as `util.promisify`.

Note where the `1` printed: between the label and `wrapped`. The `.then`
callback is a microtask, so it ran as soon as the synchronous code reached
its first `await` — before the timer inside `legacy` had fired.

## The mistake await makes easy

```javascript
const fetchThing = (name, ms) =>
  new Promise((resolve) => setTimeout(() => resolve(name), ms));

const start = Date.now();
const a = await fetchThing("a", 30);
const b = await fetchThing("b", 30);
const sequential = Date.now() - start;

const start2 = Date.now();
const [c, d] = await Promise.all([fetchThing("c", 30), fetchThing("d", 30)]);
const parallel = Date.now() - start2;

console.log("results:", a, b, c, d);
console.log("sequential took about twice as long:", sequential > parallel * 1.5);
```

```output
results: a b c d
sequential took about twice as long: true
```

Two independent requests, awaited on separate lines, run **one after the
other**. Nothing about the code says they depend on each other — only the
`await` placement does.

`await` each one only when the second genuinely needs the first. Otherwise
start them both, then await together.

## Picking the right combinator

```javascript
const ok = (v) => Promise.resolve(v);
const bad = (m) => Promise.reject(new Error(m));

console.log("all (success):", await Promise.all([ok(1), ok(2)]));

try {
  await Promise.all([ok(1), bad("first failure"), bad("second")]);
} catch (error) {
  console.log("all (failure):", error.message);
}

const settled = await Promise.allSettled([ok(1), bad("nope")]);
console.log("allSettled:", settled.map((r) => r.status));

console.log("any:", await Promise.any([bad("x"), ok("winner")]));
console.log("race:", await Promise.race([ok("fast"), new Promise(() => {})]));
```

```output
all (success): [ 1, 2 ]
all (failure): first failure
allSettled: [ 'fulfilled', 'rejected' ]
any: winner
race: fast
```

`Promise.all` rejects with only the **first** failure and discards the rest,
including the successes. When you need to know what happened to each one, use
`allSettled`.

## A timeout, which needs race

```javascript
const slow = new Promise((resolve) => setTimeout(() => resolve("slow"), 100));

const timeout = (ms) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms));

try {
  await Promise.race([slow, timeout(20)]);
} catch (error) {
  console.log(error.message);
}

console.log("or use the built-in:", typeof AbortSignal.timeout === "function");
```

```output
timed out after 20ms
or use the built-in: true
```

`Promise.race` settles with whichever finishes first. For `fetch`, prefer
`AbortSignal.timeout`, which actually cancels the request rather than
ignoring it.

## Choosing

| Situation | Use |
| --- | --- |
| Almost all new code | `async`/`await` |
| Several independent operations | `Promise.all` over a `map` |
| You need every result, failures included | `Promise.allSettled` |
| A timeout or a first-wins race | `Promise.race` |
| Attaching a handler without waiting | `.then` / `.catch` |
| Top level of a CommonJS file | `.then`, or an async IIFE |
| An old callback API | wrap it once with `util.promisify` |

Write `async`/`await`. Reach for the promise methods when you need
concurrency, and keep callbacks only at the boundary with code that predates
them.

:::keypoints
- All three express the same thing; only the readability differs.
- Write `async`/`await` by default — it reads in the order it happens.
- Promises are still what you compose with: `all`, `race`, `any`, `allSettled`.
- Callbacks remain correct for event APIs, which fire many times.
- You can always wrap a callback API in a promise at the boundary.
:::
