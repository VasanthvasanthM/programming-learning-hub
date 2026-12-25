---
title: Promises
description: What a promise is, how then and catch chain, and the four combinators — all, allSettled, race and any — with what each is for.
kind: lesson
track: javascript
block: E · Errors and async
order: 33
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A promise is an object representing a value that is not ready yet. It settles once — fulfilled or rejected — and then is a fixed result. Chaining with then flattens nesting, and one catch at the end handles any failure in the chain.
faq:
  - question: Can a promise change its mind?
    answer: No. It settles exactly once and keeps that result forever. Calling resolve twice is ignored, which is a useful guarantee compared with a callback that might fire again.
  - question: What is the difference between all and allSettled?
    answer: all rejects as soon as any input rejects, giving you one error. allSettled always fulfils with a status for every input, which is what you want when partial success is acceptable.
  - question: Why does my then run even though the previous one failed?
    answer: Because catch returns a fulfilled promise, so the chain recovers and continues. Put the catch at the end, or use the second argument of then when you want to handle only that step.
  - question: Do I still need then if I have async await?
    answer: Rarely for sequencing, but the combinators are still the way to run things in parallel. await Promise.all([...]) is the normal modern shape.
---

A **promise** is an object standing for a value that is not ready yet.

| State | Means |
| --- | --- |
| Pending | Not finished |
| Fulfilled | Finished with a value |
| Rejected | Finished with an error |

It settles **once** and then never changes.

**The four combinators**

| Call | Settles when | Gives |
| --- | --- | --- |
| `Promise.all` | All succeed, or one fails | An array, or the first error |
| `Promise.allSettled` | All finish | Status and value for each |
| `Promise.race` | The first one settles | That result, success or failure |
| `Promise.any` | The first one **succeeds** | That value |

## Making and consuming

```javascript
const delay = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

const promise = delay(10, "done");
console.log(promise instanceof Promise);

promise.then((value) => console.log("then:", value));

console.log("this line runs first");
await delay(30);
```

```output
true
this line runs first
then: done
```

The `then` callback is scheduled; it never runs before the current code
finishes.

## Chaining flattens nesting

```javascript
const step = (name) => (value) =>
  new Promise((resolve) => setTimeout(() => resolve(`${value}+${name}`), 0));

const result = await Promise.resolve("start")
  .then(step("a"))
  .then(step("b"))
  .then(step("c"));

console.log(result);
```

```output
start+a+b+c
```

Each `then` returns a new promise, and returning a promise from inside one
waits for it — which is what keeps the chain flat instead of nested.

## Why it works — settled once, and errors fall through

```javascript
const once = new Promise((resolve, reject) => {
  resolve("first");
  resolve("second");       // ignored
  reject(new Error("too late"));
});

console.log(await once);
```

```output
first
```

A promise settles exactly once. That guarantee is the main thing a promise has
that a callback does not.

Rejections skip every `then` until a handler is found:

```javascript
const outcome = await Promise.resolve("start")
  .then(() => { throw new Error("step 1 failed"); })
  .then(() => "step 2 — skipped")
  .then(() => "step 3 — also skipped")
  .catch((error) => `recovered from: ${error.message}`)
  .then((value) => `${value} | and the chain continues`);

console.log(outcome);
```

```output
recovered from: step 1 failed | and the chain continues
```

Two things there. The failure skipped the intermediate steps — one `catch` at
the end covers the whole chain. And after `catch` the chain is **fulfilled
again**, so the following `then` runs. That is useful for recovery and
surprising if you expected everything after an error to stop.

An unhandled rejection is a real failure, not a silent one:

```javascript
const failing = Promise.reject(new Error("nobody is listening"));

failing.catch(() => {});   // handled, so the process survives
console.log("handled, no crash");

const settled = await Promise.allSettled([Promise.reject(new Error("x"))]);
console.log(settled.map((r) => [r.status, r.reason?.message]));
```

```output
handled, no crash
[ [ 'rejected', 'x' ] ]
```

## The four combinators

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));
const fail = (ms, message) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms));

console.log(await Promise.all([delay(5, "a"), delay(1, "b")]));

try {
  await Promise.all([delay(5, "a"), fail(1, "boom")]);
} catch (error) {
  console.log("all rejects on the first failure:", error.message);
}

const settled = await Promise.allSettled([delay(1, "ok"), fail(1, "bad")]);
console.log(settled.map((r) => r.status));

console.log(await Promise.race([delay(1, "fast"), delay(20, "slow")]));
console.log(await Promise.any([fail(1, "no"), delay(5, "yes")]));
```

```output
[ 'a', 'b' ]
all rejects on the first failure: boom
[ 'fulfilled', 'rejected' ]
fast
yes
```

| Combinator | Settles when | Use it for |
|---|---|---|
| `all` | all fulfil, or one rejects | several things that must all succeed |
| `allSettled` | all settle | partial success is acceptable |
| `race` | the first settles, either way | timeouts |
| `any` | the first **fulfils** | fallbacks across mirrors |

`Promise.all` preserves input order in its results, regardless of which
finished first — note `[ 'a', 'b' ]` above even though `b` was faster.

## A timeout, built from race

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms)),
  ]);

console.log(await withTimeout(delay(1, "quick"), 50));
try {
  await withTimeout(delay(50, "slow"), 5);
} catch (error) {
  console.log(error.message);
}
```

```output
quick
timed out after 5ms
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting to `return` inside `then` | The next step receives `undefined` | Return the value or the promise |
| `catch` in the middle of a chain | Everything after it runs as if nothing failed | Put `catch` at the end |
| Wrapping something already promise-based | Pointless extra layer | If it returns a promise, just use it |
| Expecting work to start at `await` | It started when the promise was **created** | Create first, await later, to run in parallel |

## Practice

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

const result = await Promise.resolve(1)
  .then((n) => n + 1)
  .then((n) => { n + 100; })
  .then((n) => `final: ${n}`);

console.log(result);
```

<details><summary>Answer</summary>

`final: undefined`. The third step has a block body with no `return`, so it
resolves to `undefined` and the rest of the chain carries that along — the same
missing-return trap as in `map`, one link further down.

</details>

:::keypoints
- A promise settles once, then holds a fixed result.
- `then` returns a new promise, which is what flattens nesting into a chain.
- An error falls through the chain to the first `catch` after it.
- A promise starts its work when **created**, not when awaited.
- `all`, `allSettled`, `race` and `any` cover almost every multi-promise case.
:::
