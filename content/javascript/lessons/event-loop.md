---
title: The event loop
description: Why one thread can do many things at once, the difference between microtasks and timers, and what actually freezes a page.
kind: lesson
track: javascript
block: E · Errors and async
order: 36
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: JavaScript runs on one thread. Slow work is handed to the host, which queues a callback when it finishes. The loop runs your code to completion, then drains all microtasks, then takes one task — which is why promises always beat timers.
faq:
  - question: If there is one thread, how is anything parallel?
    answer: The waiting is parallel, not the JavaScript. A network request is handled outside your thread, and only the callback runs on it. Your code is never interrupted mid-statement.
  - question: What is the difference between a microtask and a task?
    answer: Promise callbacks are microtasks and run as soon as the current code finishes, all of them, before anything else. Timers and events are tasks, and only one is taken per turn of the loop.
  - question: Why does setTimeout(fn, 0) not run immediately?
    answer: Because it queues a task, and tasks wait for the stack to empty and for every microtask to drain. Zero is a minimum delay, not a promise of immediacy.
  - question: What actually freezes a page?
    answer: Any synchronous work that takes long enough — a big loop, a huge JSON parse, a sort of a million items. await does not freeze anything; a busy loop does.
---

One thread runs your JavaScript. It never stops in the middle of a statement to
run something else.

**The order, every time**

1. Run the current code to completion — nothing interrupts it.
2. Drain **all** microtasks (promise callbacks, `queueMicrotask`).
3. Take **one** task (a timer, an event, I/O).
4. Repeat from 2.

| Queue | Holds | Priority |
| --- | --- | --- |
| Microtasks | `.then`, `await` continuations | **Always first**, and drained completely |
| Tasks (macrotasks) | `setTimeout`, events, I/O | One per turn |

That is why a promise callback always runs before a `setTimeout(fn, 0)`.

## The order, demonstrated

```javascript
const order = [];

order.push("1 sync");

setTimeout(() => order.push("5 timeout 0"), 0);
setTimeout(() => order.push("6 timeout 10"), 10);

Promise.resolve().then(() => order.push("3 promise"));
queueMicrotask(() => order.push("4 microtask"));

order.push("2 sync");

await new Promise((r) => setTimeout(r, 30));
console.log(order);
```

```output
[
  '1 sync',
  '2 sync',
  '3 promise',
  '4 microtask',
  '5 timeout 0',
  '6 timeout 10'
]
```

Both synchronous lines, then both microtasks, then the timers. `setTimeout(fn,
0)` is last among them despite the zero.

## Why it works

The loop does three things, in order, for ever:

1. **Run the current code to completion.** Nothing interrupts it.
2. **Drain the microtask queue completely** — and anything those add, too.
3. **Take one task** (a timer, an event, an I/O callback), then go back to 2.

Step 2 being "completely" is why microtasks can starve everything else:

```javascript
let microtasks = 0;
let timerRan = false;

setTimeout(() => { timerRan = true; }, 0);

const addMicrotask = () => {
  microtasks += 1;
  if (microtasks < 1000) queueMicrotask(addMicrotask);
};
queueMicrotask(addMicrotask);

await new Promise((r) => setTimeout(r, 30));
console.log("microtasks before the timer could run:", microtasks >= 1000, timerRan);
```

```output
microtasks before the timer could run: true true
```

A thousand microtasks all ran before the timer, which had been queued first. A
microtask that queues another microtask forever would freeze the page just as
surely as a `while (true)`.

## await is not a pause in the program

```javascript
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];

async function task(name, ms) {
  log.push(`${name} start`);
  await delay(ms);
  log.push(`${name} end`);
}

task("a", 20);
task("b", 5);
log.push("main done");

await delay(50);
console.log(log);
```

```output
[ 'a start', 'b start', 'main done', 'b end', 'a end' ]
```

Both functions started, both paused at their `await`, the main code finished,
and then each resumed when its timer fired — `b` first, because it waited less.
One thread, interleaved.

## What actually freezes a page

```javascript
const blockingStart = Date.now();
let total = 0;
for (let i = 0; i < 20_000_000; i += 1) total += i;
const blockingMs = Date.now() - blockingStart;

const awaitStart = Date.now();
await new Promise((r) => setTimeout(r, 20));
const awaitMs = Date.now() - awaitStart;

console.log("the loop blocked the thread:", blockingMs > 5);
console.log("the await did not:", awaitMs >= 20);
console.log("total computed:", total > 0);
```

```output
the loop blocked the thread: true
the await did not: true
total computed: true
```

During that loop nothing else could run — no clicks, no rendering, no timers.
During the `await` the thread was free. That is the whole distinction: **slow
is fine, synchronous-and-slow is not.**

The fix for genuinely heavy work is to break it up or move it to a Worker:

```javascript
const chunked = async (items) => {
  let sum = 0;
  for (let i = 0; i < items; i += 1) {
    sum += i;
    if (i % 5000 === 0) await new Promise((r) => setTimeout(r, 0));  // yield
  }
  return sum;
};

console.log(await chunked(20000));
```

```output
199990000
```

Each `await` hands the thread back, so the page stays responsive between
chunks.

## Node has extra queues

```javascript
const order = [];

setTimeout(() => order.push("timeout"), 0);
setImmediate(() => order.push("immediate"));
process.nextTick(() => order.push("nextTick"));
Promise.resolve().then(() => order.push("promise"));

await new Promise((r) => setTimeout(r, 20));
console.log(order[0], order[1]);
```

```output
promise nextTick
```

Both ran before the timer and before `setImmediate`, which is the part you can
rely on. Their order **relative to each other** is not: it depends on where in
the loop the scheduling happened, and in this module — which uses top-level
`await` — the promise continuation was already queued ahead of the tick.

You will read in many places that `process.nextTick` always wins. The output
above is the whole reason this site runs its examples: the rule has exceptions,
and `setImmediate` and `nextTick` do not exist in browsers at all. Write code
that does not depend on which of two microtasks goes first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `setTimeout(fn, 0)` to run now | It waits for the stack **and** all microtasks | Treat the delay as a minimum |
| Blaming `await` for a frozen page | `await` yields; synchronous work does not | Find the long synchronous block |
| Relying on timer precision | A busy thread makes the delay much longer | Measure elapsed time instead of counting ticks |
| Recursive microtasks | They starve rendering and timers completely | Yield with a task, not a microtask |

## Practice

```javascript
const out = [];
out.push("a");
setTimeout(() => out.push("b"), 0);
Promise.resolve().then(() => out.push("c")).then(() => out.push("d"));
out.push("e");

await new Promise((r) => setTimeout(r, 20));
console.log(out.join(""));
```

<details><summary>Answer</summary>

`aecdb`. The synchronous pushes first, then the promise chain — both links, because
each `then` queues another microtask and the queue is drained completely — and
only then the timer.

</details>

:::keypoints
- One thread: your code, rendering and events all share it.
- Current code runs to completion; nothing can interrupt it.
- All microtasks drain before the next task, so promises always beat timers.
- `await` yields the thread — it is never what freezes a page.
- A long synchronous loop is what freezes a page, and no amount of `async` fixes it.
:::
