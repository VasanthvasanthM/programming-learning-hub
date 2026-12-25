---
title: async and await
description: How await pauses without blocking, why awaiting in a loop is slower than you think, and the error handling that actually works.
kind: lesson
track: javascript
block: E · Errors and async
order: 34
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: An async function always returns a promise, and await pauses that function until a promise settles while the rest of the program carries on. Awaiting one call after another is sequential — use Promise.all when the calls do not depend on each other.
faq:
  - question: Does await block the page?
    answer: No. It pauses only the async function it is in and hands the thread back, so clicks and rendering continue. A long synchronous loop blocks; await does not.
  - question: Why is my loop with await so slow?
    answer: Because each iteration waits for the previous one. If the calls are independent, start them all first and await Promise.all, which overlaps the waiting.
  - question: Do I need try/catch around every await?
    answer: No — one try around the block is usually right. What you must not do is call an async function without await inside a try, because the rejection escapes it.
  - question: Can I use await at the top level?
    answer: Yes in a module, no in a plain script or a CommonJS file. That is one more reason to write modules.
---

:::syntax
```javascript
async function f() {        // always returns a promise
  const x = await g();      // pauses THIS function, not the program
}
```
:::

| Written | Three 100 ms calls take |
| --- | --- |
| `for (const x of xs) await f(x)` | ~300 ms — sequential |
| `await Promise.all(xs.map(f))` | ~100 ms — parallel |

:::warning
Use the loop only when each call genuinely needs the previous one's result.
:::

## The basics

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

async function load() {
  const value = await delay(5, "loaded");
  return value.toUpperCase();
}

console.log(load() instanceof Promise);
console.log(await load());
```

```output
true
LOADED
```

An `async` function **always** returns a promise, even when its body returns a
plain value.

## await pauses the function, not the program

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

const order = [];

async function slow() {
  order.push("slow: start");
  await delay(10);
  order.push("slow: finished");
}

slow();
order.push("main: still running");
await delay(30);
console.log(order);
```

```output
[ 'slow: start', 'main: still running', 'slow: finished' ]
```

The function paused; the program did not. In a browser that is the difference
between a responsive page and a frozen one.

## Why it works — sequential versus parallel

This is the mistake that matters most:

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));
const fetchOne = (name) => delay(20, name);

const sequentialStart = Date.now();
const a = await fetchOne("a");
const b = await fetchOne("b");
const c = await fetchOne("c");
const sequential = Date.now() - sequentialStart;

const parallelStart = Date.now();
const all = await Promise.all([fetchOne("a"), fetchOne("b"), fetchOne("c")]);
const parallel = Date.now() - parallelStart;

console.log([a, b, c], all);
console.log("sequential waited for all three in turn:", sequential >= 55);
console.log("parallel is faster:", parallel < sequential);
```

```output
[ 'a', 'b', 'c' ] [ 'a', 'b', 'c' ]
sequential waited for all three in turn: true
parallel is faster: true
```

Both assertions above are one-sided on purpose. `sequential >= 55` is safe
because a timer can only fire **late**, never early, so three twenty-millisecond
waits always total at least sixty. An upper bound such as `parallel < 45`
would be a different matter: on a loaded machine the parallel run can take
longer than that and the example would fail for a reader who did nothing
wrong.

Identical results, three times the wait. The rule: **await in a loop only when
each step needs the previous one's result.**

The same thing inside a loop:

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));
const names = ["a", "b", "c"];

const slowStart = Date.now();
const slow = [];
for (const name of names) {
  slow.push(await delay(15, name));          // one at a time
}
const slowMs = Date.now() - slowStart;

const fastStart = Date.now();
const fast = await Promise.all(names.map((name) => delay(15, name)));
const fastMs = Date.now() - fastStart;

console.log(slow, fast);
console.log("loop is slower:", slowMs > fastMs);
```

```output
[ 'a', 'b', 'c' ] [ 'a', 'b', 'c' ]
loop is slower: true
```

Note what `.map` does there: it **starts** all three immediately, because a
promise begins its work when it is created. `Promise.all` then waits for the
set.

## Error handling

```javascript
const failing = async () => {
  throw new Error("could not load");
};

try {
  await failing();
} catch (error) {
  console.log("caught:", error.message);
}

const result = await failing().catch((error) => `recovered: ${error.message}`);
console.log(result);

const [one] = await Promise.allSettled([failing()]);
console.log(one.status, one.reason.message);
```

```output
caught: could not load
recovered: could not load
rejected could not load
```

All three work. The one that does **not**:

```javascript
const failing = async () => { throw new Error("escaped"); };

let state = "none";
try {
  failing();                              // no await
  state = "try finished without catching";
} catch {
  state = "caught";
}
console.log(state);

await failing().catch(() => {});          // handled so the process survives
```

```output
try finished without catching
/path/to/example.mjs:1
const failing = async () => { throw new Error("escaped"); };
                                    ^

Error: escaped
    at failing (/path/to/example.mjs:1:37)
    at /path/to/example.mjs:5:3
```

Two things happened. The `try` finished before the rejection existed, so the
`catch` never ran — and that unhandled rejection then **terminated the
process**, which is why the error appears after the log line.

Without `await`, a failure inside an async function cannot reach the `try`
around the call.

## Sequential when it must be

```javascript
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

const getUser = async (id) => ({ id, teamId: id * 10 });
const getTeam = async (teamId) => ({ teamId, name: `team-${teamId}` });

const user = await getUser(1);
const team = await getTeam(user.teamId);    // genuinely needs the first result
console.log(user, team);
```

```output
{ id: 1, teamId: 10 } { teamId: 10, name: 'team-10' }
```

That is a correct sequential await: the second call cannot start without the
first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `await` in a loop for independent work | Three waits add up | `Promise.all` |
| Calling an async function without `await` | The rejection escapes and goes unhandled | `await` it, or `.catch` it |
| `forEach` with an async callback | It ignores the returned promises, so nothing is awaited | `for...of`, or `Promise.all(map(...))` |
| Marking a function `async` that awaits nothing | Callers now get a promise they did not expect | Drop the `async` |

The `forEach` row is worth seeing run:

```javascript
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const done = [];

[1, 2].forEach(async (n) => {
  await delay(5);
  done.push(n);
});
console.log("right after forEach:", done);

await delay(30);
console.log("later:", done);
```

```output
right after forEach: []
later: [ 1, 2 ]
```

## Practice

```javascript
const delay = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

const start = Date.now();
const results = await Promise.all([delay(20, 1), delay(20, 2)]);
const elapsed = Date.now() - start;

console.log(results, elapsed >= 20);
```

<details><summary>Answer</summary>

`[ 1, 2 ] true`. Two twenty-millisecond waits overlapped into roughly twenty
milliseconds, so the elapsed time is at least twenty and nothing like forty.
Replacing the `Promise.all` with two separate awaits would take about forty
milliseconds for exactly the same result.

</details>

:::keypoints
- An `async` function always returns a promise, whatever you return inside it.
- `await` pauses that function only; the rest of the program keeps running.
- Awaiting one call after another is sequential — `Promise.all` is what overlaps.
- `try`/`catch` around `await` works exactly as it does for synchronous code.
- `forEach` cannot await anything; use `for...of` or `Promise.all`.
:::
