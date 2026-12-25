---
title: "Error: Unhandled promise rejection"
description: Why an un-awaited rejection terminates a Node process, where rejections get lost silently, and the four ways to make sure one is handled.
kind: error
track: javascript
slug: unhandled-promise-rejection
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A promise rejected and nothing was attached to handle it. In Node this terminates the process with exit code 1. The cause is almost always a missing await, or an async callback passed to something that ignores what it returns.
related:
  - promise-pending
  - undefined-is-not-iterable
faq:
  - question: Why does my process exit with code 1 and no obvious error?
    answer: Because an unhandled rejection kills the process in modern Node. It prints the reason to stderr and exits, which looks like a crash with no stack if you are only reading stdout.
  - question: Does try/catch catch a rejection?
    answer: Only if the await is inside the try. Calling an async function without awaiting it inside the try block catches nothing, because the rejection happens after the block has finished.
  - question: Why do rejections vanish inside forEach?
    answer: Because forEach discards the return value of its callback. An async callback returns a promise, forEach throws it away, and nothing is left to handle the rejection.
  - question: What is the difference between Promise.all and Promise.allSettled?
    answer: Promise.all rejects on the first failure and discards the other results. Promise.allSettled always resolves, giving you a status for each one, so nothing is unhandled.
---

```javascript app.js
const save = async () => {
  throw new Error("could not save");
};

save();
console.log("this line still runs");
```

```output
this line still runs
/path/to/example.mjs:2
  throw new Error("could not save");
        ^

Error: could not save
    at save (/path/to/example.mjs:2:9)
    at /path/to/example.mjs:5:1
```

The order matters. `console.log` printed **first**, then the process died. A
rejection is reported after the current script finishes, so the traceback
arrives under output that looked like success.

**At a glance**

| | |
| --- | --- |
| What it means | A promise rejected and nothing was attached to handle it |
| In Node | **Terminates the process** by default |
| In a browser | Logged, and reported to `unhandledrejection` |
| The usual cause | An `await` outside the `try`, or a promise nothing awaits |

| Which cause | Jump to |
| --- | --- |
| The `await` sits outside the `try` | [Cause 1](#cause-1-try-catch-with-the-await-outside-it) |
| An async callback nothing awaits | [Cause 2](#cause-2-an-async-callback-nothing-awaits) |

## Which forms terminate the process

```javascript
import { spawnSync } from "node:child_process";

const run = (label, code) => {
  const result = spawnSync(
    process.execPath,
    ["--no-warnings", "--input-type=module", "-e", code],
    { encoding: "utf8" },
  );
  console.log(
    `${label.padEnd(30)} exit ${result.status} · reason reached stderr: ${result.stderr.includes("boom")}`,
  );
};

run("bare Promise.reject", 'Promise.reject(new Error("boom"));');
run("with .catch", 'Promise.reject(new Error("boom")).catch(() => {});');
run("async call, not awaited", 'const f = async () => { throw new Error("boom"); }; f();');
run("async call, awaited", 'const f = async () => { throw new Error("boom"); }; try { await f(); } catch {}');
run("forEach async callback", '[1].forEach(async () => { throw new Error("boom"); });');
run("for-of with await", 'const f = async () => { throw new Error("boom"); }; for (const n of [1]) { try { await f(); } catch {} }');
```

```output
bare Promise.reject            exit 1 · reason reached stderr: true
with .catch                    exit 0 · reason reached stderr: false
async call, not awaited        exit 1 · reason reached stderr: true
async call, awaited            exit 0 · reason reached stderr: false
forEach async callback         exit 1 · reason reached stderr: true
for-of with await              exit 0 · reason reached stderr: false
```

Three of those six kill the process, and the difference is always the same
thing: whether anything is attached to the promise.

## Cause 1 · try/catch with the await outside it

```javascript
const fail = async () => {
  throw new Error("inner failure");
};

const wrong = async () => {
  try {
    const promise = fail();        // rejects later, outside this block
    return promise;
  } catch (error) {
    return `caught: ${error.message}`;
  }
};

const right = async () => {
  try {
    return await fail();
  } catch (error) {
    return `caught: ${error.message}`;
  }
};

console.log("right:", await right());
try {
  await wrong();
} catch (error) {
  console.log("wrong: the caller had to catch it instead —", error.message);
}
```

```output
right: caught: inner failure
wrong: the caller had to catch it instead — inner failure
```

`return promise` hands the rejection to the caller; `return await promise`
keeps it inside the `try`. That single keyword decides which function's
`catch` runs.

## Cause 2 · an async callback nothing awaits

```javascript
const save = async (n) => {
  if (n === 2) throw new Error(`cannot save ${n}`);
  return `saved ${n}`;
};

const results = [];
for (const n of [1, 2, 3]) {
  try {
    results.push(await save(n));
  } catch (error) {
    results.push(error.message);
  }
}
console.log(results);

const settled = await Promise.allSettled([1, 2, 3].map(save));
console.log(settled.map((r) => (r.status === "fulfilled" ? r.value : r.reason.message)));
```

```output
[ 'saved 1', 'cannot save 2', 'saved 3' ]
[ 'saved 1', 'cannot save 2', 'saved 3' ]
```

Both work. The loop runs them one at a time; `allSettled` runs them together.
What neither does is lose the failure, which is what `forEach(save)` would do.

## Promise.all versus Promise.allSettled

```javascript
const tasks = [
  async () => "first",
  async () => {
    throw new Error("second failed");
  },
  async () => "third",
];

try {
  await Promise.all(tasks.map((t) => t()));
} catch (error) {
  console.log("Promise.all threw away two results to report:", error.message);
}

for (const result of await Promise.allSettled(tasks.map((t) => t()))) {
  console.log(result.status.padEnd(9), result.status === "fulfilled" ? result.value : result.reason.message);
}

const any = await Promise.any(tasks.map((t) => t()));
console.log("Promise.any took the first success:", any);
```

```output
Promise.all threw away two results to report: second failed
fulfilled first
rejected  second failed
fulfilled third
Promise.any took the first success: first
```

`Promise.all` is right when you need every result and a single failure makes
the whole job pointless. `Promise.allSettled` is right when you want to report
on each one. Neither leaves a rejection unhandled — but note that `Promise.all`
rejects with only the **first** failure, so a second failure in the same batch
is silently discarded.

## A last-resort reporter

```javascript
process.on("unhandledRejection", (reason) => {
  console.log("reported by the handler:", reason instanceof Error ? reason.message : reason);
});

Promise.reject(new Error("nothing caught this"));
await new Promise((resolve) => setTimeout(resolve, 10));
console.log("the process is still alive");
```

```output
reported by the handler: nothing caught this
the process is still alive
```

Registering a handler stops the process dying, which is why it belongs in a
server's startup code — one lost rejection should not take the whole service
down. It is a safety net and not a fix: log it, report it, and go and find the
promise that was missing a `catch`.

## Rejecting with something that is not an Error

```javascript
const reasons = [new Error("a real error"), "just a string", { code: 42 }, undefined];

for (const reason of reasons) {
  try {
    await Promise.reject(reason);
  } catch (caught) {
    console.log(
      `${String(caught).padEnd(22)} has a stack: ${Boolean(caught?.stack)}`,
    );
  }
}
```

```output
Error: a real error    has a stack: true
just a string          has a stack: false
[object Object]        has a stack: false
undefined              has a stack: false
```

Only an `Error` carries a stack. Rejecting with a string gives you a message
and no idea where it came from, which is why `throw new Error(...)` is worth the
extra characters every time.

## How to fix it, in 20 seconds

1. Read the reason printed to stderr — it is the error that was never caught.
2. Find the call that produced it. Is there an `await` in front of it?
3. Inside a `try`, make sure the `await` is **inside** the block, not the
   `return` of a promise.
4. If it is in a `forEach`, change it to a `for…of` loop with `await`, or wrap
   the `map` in `Promise.all` / `Promise.allSettled`.
5. For a long-running service, add a `process.on("unhandledRejection")` handler
   so the next one is reported instead of fatal.

:::keypoints
- An unhandled rejection terminates a Node process by default.
- The `await` must be **inside** the `try`, not outside it.
- An async callback passed to `forEach` or an event listener is awaited by nobody.
- `Promise.all` rejects on the first failure; `allSettled` reports every outcome.
- Always reject with an `Error`, so there is a stack to read.
:::
