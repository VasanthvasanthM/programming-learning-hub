---
title: What the event loop really does
description: The call stack, the microtask queue and the macrotask queue, shown by printing the order — and why a slow loop freezes the page.
kind: concept
track: javascript
slug: what-the-event-loop-does
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: JavaScript runs one piece of code at a time to completion, then drains every pending promise callback, then takes one timer or event. Nothing interrupts anything, which is why a long loop freezes everything.
related:
  - callback-vs-promise-vs-async-await
  - what-a-closure-is
faq:
  - question: Is JavaScript single-threaded?
    answer: Your code is. The runtime has other threads for timers, network and file work, but only one of them ever runs your JavaScript, so you never need a lock.
  - question: Why does setTimeout with 0 not run immediately?
    answer: Because it joins the timer queue, which is only checked after the current code and every pending promise callback have finished.
  - question: What is the difference between a microtask and a macrotask?
    answer: Microtasks are promise callbacks and queueMicrotask. The loop drains all of them before taking a single macrotask such as a timer, so microtasks always go first.
  - question: Does async/await change the order?
    answer: No. await is promise callbacks with nicer syntax, so everything after an await is a microtask.
---

```javascript order.js
console.log("1 synchronous");

setTimeout(() => console.log("4 timer"), 0);

Promise.resolve().then(() => console.log("3 promise"));

console.log("2 synchronous");
```

```output
1 synchronous
2 synchronous
3 promise
4 timer
```

The code was written in the order 1, timer, promise, 2. It ran in the order
1, 2, promise, timer. Three rules explain that, and they explain everything
else on this page.

**One turn of the loop**

1. Run the current code to completion. Nothing interrupts it.
2. Drain **every** microtask (promise callbacks).
3. Take **one** task (a timer, an event, I/O).
4. Render, if it is time.

| Queue | Examples | When |
| --- | --- | --- |
| Microtasks | `.then`, `await`, `queueMicrotask` | All of them, before anything else |
| Tasks | `setTimeout`, clicks, I/O | One per turn |

## The three rules

```text
1. Run the current script to completion. Nothing interrupts it.
2. Drain the ENTIRE microtask queue  (promise callbacks, queueMicrotask).
3. Take ONE macrotask            (timer, I/O, event) — then go back to 2.
```

That is the loop. The word "loop" is steps 2 and 3 repeating forever.

## Microtasks beat macrotasks, always

```javascript
setTimeout(() => console.log("macrotask 1"), 0);
setTimeout(() => console.log("macrotask 2"), 0);

Promise.resolve().then(() => console.log("  microtask 1"));
Promise.resolve().then(() => console.log("  microtask 2"));

queueMicrotask(() => console.log("  microtask 3"));

console.log("synchronous");
```

```output
synchronous
  microtask 1
  microtask 2
  microtask 3
macrotask 1
macrotask 2
```

Three microtasks queued after two macrotasks, and all three still ran first.
The loop will not touch a timer while any promise callback is pending.

## Microtasks can starve the loop

```javascript
let count = 0;

const spawn = () => {
  count += 1;
  if (count < 5) Promise.resolve().then(spawn);
};

setTimeout(() => console.log("the timer finally ran, after", count, "microtasks"), 0);
Promise.resolve().then(spawn);

console.log("synchronous done");
```

```output
synchronous done
the timer finally ran, after 5 microtasks
```

Each microtask queued another, and the loop drained all of them before
reaching the timer. With `count < 5` that is harmless. Without a limit, the
timer never runs at all — the page is frozen and the profiler shows idle CPU.

## await is a microtask

```javascript
const run = async () => {
  console.log("2 inside async, before await");
  await null;
  console.log("4 after await");
};

console.log("1 start");
run();
console.log("3 after calling run");

await new Promise((resolve) => setTimeout(resolve, 0));
console.log("5 after a timer");
```

```output
1 start
2 inside async, before await
3 after calling run
4 after await
5 after a timer
```

An `async` function runs **synchronously** until its first `await`. That is
why line 2 appears before line 3. Everything after the `await` is scheduled as
a microtask, which is why line 4 beats the timer.

`await null` is enough to cause this — there is no promise to wait for, and
the suspension still happens.

## Where the ordering is not dependable

```javascript
process.nextTick(() => console.log("nextTick"));
Promise.resolve().then(() => console.log("promise"));
```

```output
promise
nextTick
```

That output is the opposite of what almost every article about the Node event
loop says. The usual claim is that `process.nextTick` always runs before
promise callbacks; on Node 24 this example prints `promise` first.

Node has its own `nextTick` queue alongside the promise queue, and the order
in which the two are drained is a Node implementation detail that has changed
between versions. It is not a language guarantee, and `process.nextTick` does
not exist in browsers at all.

The practical rule: **the order of two different microtask sources is not
something to build on.** Within one source — two `.then` callbacks, two
`await`s — the order is guaranteed and you can rely on it.

## Why a long loop freezes the page

```javascript
const start = Date.now();

setTimeout(() => {
  console.log("timer was delayed by the loop:", Date.now() - start >= 50);
}, 0);

while (Date.now() - start < 50) {
  // a synchronous loop, standing in for heavy work
}

console.log("blocking work finished");
```

```output
blocking work finished
timer was delayed by the loop: true
```

The timer was due immediately and ran fifty milliseconds late, because rule 1
says the current code finishes first. In a browser that is fifty milliseconds
in which nothing scrolls, no button responds and no animation advances.

`setTimeout(fn, 0)` does not mean "in zero milliseconds". It means "as soon
as the stack is empty and the microtasks are drained, at the earliest".

## Breaking up work

```javascript
const chunk = (items, size) => {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const process = async (items) => {
  let total = 0;
  for (const batch of chunk(items, 100)) {
    total += batch.reduce((a, b) => a + b, 0);
    await new Promise((resolve) => setTimeout(resolve, 0));  // yield
  }
  return total;
};

console.log(await process([...Array(500).keys()]));
```

```output
124750
```

Each `await` on a timer ends the current task and lets the loop take
everything else that is waiting — a click, a repaint, a network callback.
In a browser this is the difference between a frozen tab and a responsive
one. For genuinely heavy work, a Web Worker is the real answer, because it
runs on another thread entirely.

## Timers are a floor, not a promise

```javascript
const start = Date.now();
await new Promise((resolve) => setTimeout(resolve, 10));
console.log("waited at least 10ms:", Date.now() - start >= 10);

const order = [];
setTimeout(() => order.push("100ms"), 100);
setTimeout(() => order.push("0ms"), 0);
await new Promise((resolve) => setTimeout(resolve, 150));
console.log(order);
```

```output
waited at least 10ms: true
[ '0ms', '100ms' ]
```

A timer fires **no earlier** than its delay and possibly much later. Nested
timers in browsers are also clamped to about four milliseconds after a few
levels, so a chain of `setTimeout(fn, 0)` is slower than it looks.

## The mental model

Keep these four in order and almost every surprise resolves:

1. **Synchronous code first**, all of it, with nothing interleaved.
2. **All microtasks next** — every `.then`, every resumption after `await`.
3. **One macrotask** — a timer, a click, a network response.
4. **Back to step 2.**

If something ran later than you expected, ask which of those three buckets it
was in. That is almost always the whole answer.

:::keypoints
- One thread runs your code, the rendering and the events.
- Current code always runs to completion — nothing pre-empts it.
- Microtasks drain completely before the next task, so promises beat timers.
- `setTimeout(fn, 0)` means "after the stack and all microtasks", not "now".
- A long synchronous loop is what freezes a page; `await` never does.
:::
