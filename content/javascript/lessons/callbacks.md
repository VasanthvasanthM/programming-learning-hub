---
title: Callbacks
description: What a callback is, why asynchronous ones run after everything else, and the two problems that led to promises.
kind: lesson
track: javascript
block: E · Errors and async
order: 32
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A callback is a function you hand to another function to be called later. Synchronous ones run immediately; asynchronous ones run after the current code finishes — which is why a value set inside one is not available on the next line.
faq:
  - question: Why is my variable still undefined after the callback?
    answer: Because the callback has not run yet. Asynchronous work is scheduled and your code continues; the callback runs when the current stack is empty. Use the value inside the callback, or switch to promises.
  - question: What is callback hell?
    answer: Nesting callbacks inside callbacks until the code marches off the right of the screen. Each level adds its own error handling, which is what promises and async/await were created to flatten.
  - question: Why does Node put the error first?
    answer: Convention from before promises — callback(error, result) means every callback checks error first. It is consistent rather than elegant, and you will still meet it in older APIs.
  - question: Are callbacks obsolete?
    answer: No. Event handlers, array methods and observers are all callbacks and always will be. It is specifically the asynchronous result-returning kind that promises replaced.
---

A **callback** is a function you hand to another function, to be called later.

| Kind | Runs | Is the result ready on the next line? |
| --- | --- | --- |
| Synchronous — `map`, `sort` | Immediately | Yes |
| Asynchronous — `setTimeout`, a request | After the current code finishes | **No** |

That second row is the whole difficulty, and the reason promises exist.

## A callback is just a function you pass

```javascript
const twice = (n, fn) => fn(fn(n));
console.log(twice(3, (n) => n + 1));

[1, 2].forEach((item) => console.log("forEach:", item));
console.log([1, 2].map((n) => n * 10));
```

```output
5
forEach: 1
forEach: 2
[ 10, 20 ]
```

Those run immediately. Nothing asynchronous is involved.

## Asynchronous callbacks run later

```javascript
console.log("1 — before");

setTimeout(() => console.log("3 — inside the callback"), 0);

console.log("2 — after");

await new Promise((r) => setTimeout(r, 10));
```

```output
1 — before
2 — after
3 — inside the callback
```

Even with a delay of `0`, the callback runs after the current code finishes.
That is the whole of the asynchronous model, and it explains the classic
confusion:

```javascript
let result = "not set";

setTimeout(() => {
  result = "set inside the callback";
}, 0);

console.log("immediately after:", result);

await new Promise((r) => setTimeout(r, 10));
console.log("later:", result);
```

```output
immediately after: not set
later: set inside the callback
```

There is no way to make the first line see the value. The value does not exist
yet — so the code that needs it has to live inside the callback, or the
function has to return a promise.

## Why it works — the stack must empty first

```javascript
const order = [];

order.push("sync 1");
setTimeout(() => order.push("timeout"), 0);
Promise.resolve().then(() => order.push("promise"));
queueMicrotask(() => order.push("microtask"));
order.push("sync 2");

await new Promise((r) => setTimeout(r, 10));
console.log(order);
```

```output
[ 'sync 1', 'sync 2', 'promise', 'microtask', 'timeout' ]
```

Both synchronous lines ran first. Then the **microtasks** — promise callbacks
and `queueMicrotask` — and only then the timer. The event-loop lesson covers
why that ordering exists; what matters here is that *nothing* scheduled runs
until your current code has finished.

## The error-first convention

```javascript
const readConfig = (name, callback) => {
  setTimeout(() => {
    if (!name) return callback(new Error("name is required"));
    callback(null, { name, ok: true });
  }, 0);
};

readConfig("app", (error, config) => {
  if (error) return console.log("failed:", error.message);
  console.log("loaded:", config);
});

readConfig("", (error, config) => {
  if (error) return console.log("failed:", error.message);
  console.log("loaded:", config);
});

await new Promise((r) => setTimeout(r, 20));
```

```output
loaded: { name: 'app', ok: true }
failed: name is required
```

Error first, result second. Every callback starts with the same `if (error)`
line, which is consistent and tedious in equal measure.

## The nesting problem

```javascript
const step = (name, value, callback) =>
  setTimeout(() => callback(null, `${value}+${name}`), 0);

step("a", "start", (e1, r1) => {
  if (e1) return;
  step("b", r1, (e2, r2) => {
    if (e2) return;
    step("c", r2, (e3, r3) => {
      if (e3) return;
      console.log(r3);
    });
  });
});

await new Promise((r) => setTimeout(r, 30));
```

```output
start+a+b+c
```

Three steps, three levels of indentation and three error checks. Ten steps
would be unreadable — that shape is what gave "callback hell" its name.

The same thing with promises, which the next lesson covers:

```javascript
const step = (name, value) =>
  new Promise((resolve) => setTimeout(() => resolve(`${value}+${name}`), 0));

const result = await step("a", "start").then((r) => step("b", r)).then((r) => step("c", r));
console.log(result);
```

```output
start+a+b+c
```

Flat, and one place to handle failure.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading the result on the next line | It is not set yet | Do the work **inside** the callback |
| No `return` before the callback in an error branch | Both paths run | `return callback(error)` |
| Calling the callback twice | The caller assumes once | Return after calling it |
| Mixing callbacks and promises in one API | Two styles for every caller | Pick one; wrap the other at the boundary |

## Practice

```javascript
const results = [];
results.push("a");
setTimeout(() => results.push("b"), 0);
Promise.resolve().then(() => results.push("c"));
results.push("d");

await new Promise((r) => setTimeout(r, 10));
console.log(results.join(""));
```

<details><summary>Answer</summary>

`adcb`. The two synchronous pushes happen first, then the promise callback as a
microtask, then the timer. Changing the timeout to 1000 would not change the
order — only how long the last one takes.

</details>

:::keypoints
- A callback is an ordinary function passed as an argument.
- A synchronous callback runs now; an asynchronous one runs after the stack empties.
- So a value set inside an async callback is not available on the next line.
- The error-first convention — `callback(error, result)` — is the Node standard.
- Deep nesting is what promises and `async`/`await` were invented to flatten.
:::
