---
title: "Why I got Promise { <pending> } instead of my data"
description: What a pending promise means, the four places a missing await produces one, and why an async function always returns a promise.
kind: error
track: javascript
slug: promise-pending
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: You printed the promise rather than its result. An async function always returns a promise, so the value only appears after await or inside then — there is no way to read it synchronously.
related:
  - unhandled-promise-rejection
  - undefined-is-not-iterable
  - maximum-call-stack-size-exceeded
faq:
  - question: Can I get the value out without await?
    answer: No. The value does not exist yet, so nothing can return it. Either await it, or do the work inside then — those are the only two options the language offers.
  - question: Why does my function return a promise when I did not ask it to?
    answer: Because async makes it do so. Marking a function async wraps its return value in a resolved promise, which is the whole point: the caller can await it.
  - question: Why does array.map with an async function give me promises?
    answer: Because map calls the function and stores what it returns, which is a promise. Wrap the result in Promise.all and await that.
  - question: Why is my promise pending and not rejected when the request fails?
    answer: Check whether anything is awaiting it. A promise nobody awaits stays pending as far as your logs are concerned, and a rejection nobody handles terminates the process.
---

```javascript app.js
const getUser = async () => {
  await new Promise((resolve) => setTimeout(resolve, 10));
  return { name: "ana" };
};

console.log(getUser());
```

```output
Promise { <pending> }
```

`<pending>` means the work has started and not finished. The object you printed
is the receipt, not the result.

`Promise { <pending> }` means you logged the **promise**, not its value.

**Which cause is yours?**

| What you wrote | Likely cause | Jump to |
| --- | --- | --- |
| `console.log(getData())` | A missing `await` on the call | [Cause 1](#cause-1-a-missing-await-on-the-call) |
| `await` on the wrong expression | Awaiting the container, not the call | [Cause 2](#cause-2-await-on-the-wrong-thing) |
| `items.map(async ...)` | An array of promises | [Cause 3](#cause-3-map-with-an-async-callback) |
| Stored, logged, then used | The log happened before it settled | [Cause 4](#cause-4-a-promise-stored-logged-then-used) |

## The fix, and what each form prints

```javascript
const getUser = async () => {
  await new Promise((resolve) => setTimeout(resolve, 10));
  return { name: "ana" };
};

console.log("without await:", getUser());
console.log("with await:", await getUser());

getUser().then((user) => console.log("inside then:", user));

const immediate = async () => 42;
console.log("already resolved:", immediate());
```

```output
without await: Promise { <pending> }
with await: { name: 'ana' }
already resolved: Promise { 42 }
inside then: { name: 'ana' }
```

Two details worth noticing. The last `console.log` printed `Promise { 42 }`
rather than `<pending>`, because an async function with no `await` in it
resolves immediately — Node shows the value inside. And `inside then:` appears
**last**, after a line written below it, because callbacks run after the
current script finishes.

## Cause 1 · a missing await on the call

```javascript
const fetchUser = async () => ({ name: "ana", age: 30 });

const withoutAwait = fetchUser();
console.log(withoutAwait.name, withoutAwait.age);

const withAwait = await fetchUser();
console.log(withAwait.name, withAwait.age);

console.log(Object.keys(withoutAwait));
```

```output
undefined undefined
ana 30
[]
```

A promise has no properties of its own, so every field reads as `undefined`.
This is the version that produces the *other* famous error one line later:
`Cannot read properties of undefined`.

## Cause 2 · await on the wrong thing

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
});
await new Promise((resolve) => server.listen(0, resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const response = await fetch(url);
console.log("the body is a promise too:", response.json());
console.log("awaited:", await (await fetch(url)).json());

server.close();
```

```output
the body is a promise too: Promise { <pending> }
awaited: { ok: true }
```

`fetch` needs **two** awaits: one for the response headers and one for the
body. Awaiting only the first is the single most common version of this
mistake.

## Cause 3 · map with an async callback

```javascript
const double = async (n) => n * 2;

const promises = [1, 2, 3].map(double);
console.log(promises);

console.log(await Promise.all(promises));

const sequential = [];
for (const n of [1, 2, 3]) sequential.push(await double(n));
console.log(sequential);
```

```output
[ Promise { 2 }, Promise { 4 }, Promise { 6 } ]
[ 2, 4, 6 ]
[ 2, 4, 6 ]
```

`map` has no idea the callback is async — it stores whatever came back, which
is a promise. `Promise.all` runs them together; the `for…of` loop runs them one
at a time. Both answers are right, and which you want depends on whether the
work can overlap.

Note what `filter` does with an async callback, which is worse than useless:

```javascript
const isEven = async (n) => n % 2 === 0;

console.log([1, 2, 3, 4].filter(isEven));

const flags = await Promise.all([1, 2, 3, 4].map(isEven));
console.log([1, 2, 3, 4].filter((_, i) => flags[i]));
```

```output
[ 1, 2, 3, 4 ]
[ 2, 4 ]
```

Every promise is truthy, so `filter` keeps everything. It does not fail — it
silently returns the whole array, which is the kind of bug that survives review.

## Cause 4 · a promise stored, logged, then used

```javascript
const load = async () => ({ items: [1, 2, 3] });

const cache = { data: load() };
console.log("stored:", cache.data);
console.log("length:", cache.data.items?.length);

cache.data = await cache.data;
console.log("after awaiting:", cache.data, cache.data.items.length);
```

```output
stored: Promise { { items: [ 1, 2, 3 ] } }
length: undefined
after awaiting: { items: [ 1, 2, 3 ] } 3
```

Storing a promise is a legitimate caching technique — it means concurrent
callers share one request. The rule is that whoever reads it must `await` it,
every time.

## An async function always returns a promise

```javascript
const plain = () => 1;
const marked = async () => 1;
const explicit = async () => Promise.resolve(1);
const thrown = async () => {
  throw new Error("rejected, not thrown");
};

console.log(typeof plain(), plain());
console.log(marked() instanceof Promise, await marked());
console.log(explicit() instanceof Promise, await explicit());

try {
  await thrown();
} catch (error) {
  console.log("an async throw becomes a rejection:", error.message);
}
```

```output
number 1
true 1
true 1
an async throw becomes a rejection: rejected, not thrown
```

`async` does two things: it wraps the return value in a promise and it turns a
`throw` into a rejection. Those are the same mechanism viewed from both sides.

## JSON.stringify will not help you

```javascript
const pending = new Promise(() => {});
const resolved = Promise.resolve({ a: 1 });

console.log(JSON.stringify({ pending, resolved }));
console.log(String(resolved));
console.log(await resolved);
```

```output
{"pending":{},"resolved":{}}
[object Promise]
{ a: 1 }
```

A promise stringifies to `{}` and converts to the string `[object Promise]`,
neither of which hints that a value is on its way. A pending promise and a
resolved one are indistinguishable once they go through `JSON.stringify`, which
is how one reaches a server or a log file unnoticed. Log the awaited value,
never the promise.

## How to fix it, in 20 seconds

1. Find the call that produced the promise.
2. Put `await` in front of it — and check the function you are in is `async`.
3. For `fetch`, make sure you have two awaits: the response and the body.
4. For `map`, wrap the result in `await Promise.all(...)`.
5. If you are at the top level of a CommonJS file, `await` is not allowed —
   see [await is only valid in async functions](/javascript/errors/await-only-valid-in-async/).

:::keypoints
- A pending promise in your output means the `await` is missing or misplaced.
- An `async` function **always** returns a promise, even when it returns a plain value.
- `map` with an async callback gives an array of promises — wrap it in `Promise.all`.
- `JSON.stringify` on a promise gives `{}`, which hides the problem.
- Check the call site: the `await` belongs on the call that returns the promise.
:::
