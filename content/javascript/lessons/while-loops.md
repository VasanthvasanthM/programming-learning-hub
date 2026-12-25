---
title: while and do...while
description: When to use while instead of for, how to avoid an infinite loop that freezes the page, and the two patterns that cover almost every real use.
kind: lesson
track: javascript
block: B · Control flow
order: 10
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A while loop repeats while its condition is truthy. Use it when the number of repetitions is unknown. In a browser an infinite while loop freezes the whole tab, because your code and the page share one thread.
faq:
  - question: What happens if I write an infinite loop in a browser?
    answer: The tab freezes — no clicks, no rendering, no scrolling — because JavaScript is single-threaded and your loop never gives the thread back. Eventually the browser offers to kill the page.
  - question: What is do...while for?
    answer: Running the body at least once before the first test. It is rare; the usual shape for that is while (true) with a break where the exit condition naturally falls.
  - question: Should I use while or for?
    answer: for when you are walking a collection or counting a known number of times. while when the end depends on something discovered inside the loop, such as a queue emptying.
  - question: How do I loop with a delay?
    answer: Not with a while loop — blocking the thread freezes everything. Use setInterval, or an async function awaiting a timer, which hands the thread back between steps.
---

```javascript
let n = 3;
while (n > 0) {
  console.log(n);
  n -= 1;
}
console.log("go");
```

```output
3
2
1
go
```

The condition is tested **before** each pass, including the first — set `n = 0`
and the body never runs.

:::syntax
```javascript
while (condition) { ... }      // test, then run
do { ... } while (condition);  // run once, then test
```
:::

:::warning
In a browser your code and the page share **one thread**. An infinite `while`
loop does not just hang your function — it freezes the whole tab, including the
button the user would click to stop it.
:::

## Draining a queue

```javascript
const queue = ["a", "b", "c"];

while (queue.length > 0) {
  const item = queue.shift();
  console.log("handling", item);
}
console.log("queue empty:", queue.length === 0);
```

```output
handling a
handling b
handling c
queue empty: true
```

This is the case `for` cannot express cleanly: the number of passes is not
known in advance, and the body itself decides when the work runs out.

## while (true) with a break

```javascript
const attempts = ["", "abc", "42"];
let i = 0;

while (true) {
  const raw = attempts[i];
  i += 1;
  if (/^\d+$/.test(raw)) {
    console.log("got", Number(raw));
    break;
  }
  console.log("not a number:", JSON.stringify(raw));
}
```

```output
not a number: ""
not a number: "abc"
got 42
```

The natural shape for validation: the test that ends the loop sits where it
belongs rather than being forced to the top.

## do...while

```javascript
let tries = 0;
do {
  tries += 1;
  console.log("attempt", tries);
} while (tries < 3);

let never = 10;
do {
  console.log("runs once even though the condition is false");
} while (never < 5);
```

```output
attempt 1
attempt 2
attempt 3
runs once even though the condition is false
```

The body runs before the first test. Genuinely useful occasionally, rare in
practice.

## Why it works — and why this matters more in a browser

A `while` loop is the simplest control structure there is: test, run, test
again. Nothing advances on its own, which is the whole difference from `for`
and the source of the classic bug:

```javascript
let n = 3;
let guard = 0;
while (n > 0) {
  console.log(n);
  // n -= 1 is missing
  guard += 1;
  if (guard > 2) {
    console.log("stopped by a guard — without it this never ends");
    break;
  }
}
```

```output
3
3
3
stopped by a guard — without it this never ends
```

In Python an infinite loop spins a terminal you can Ctrl-C. In a **browser** it
is worse: your code and the page's rendering share one thread, so nothing
repaints, no click is handled, and the tab appears to have crashed until the
browser offers to kill it.

That single-threaded model is also why you cannot "wait" inside a loop:

```javascript
const sleepBadly = (ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // burns the thread doing nothing — in a browser the page is frozen
  }
};

const start = Date.now();
sleepBadly(20);
console.log("blocked for at least 20ms:", Date.now() - start >= 20);
```

```output
blocked for at least 20ms: true
```

That is the wrong way. The right way hands the thread back:

```javascript
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const start = Date.now();
await sleep(20);
console.log("waited without blocking:", Date.now() - start >= 20);
```

```output
waited without blocking: true
```

The async lessons cover that properly. The rule for now: **never busy-wait**.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting to advance | The loop never ends and the page freezes | Check the condition's variable changes in the body |
| Changing the wrong variable | The same hang, in disguise | Read condition and body together |
| `while (i < items.length)` with manual indexing | More code, more risk | `for...of` |
| Busy-waiting for time to pass | Blocks everything, including rendering | `setTimeout`, or `await` a promise |

## Practice

```javascript
let total = 0;
let n = 5;
while (n) {
  total += n;
  n -= 1;
}
console.log(total);
```

<details><summary>Answer</summary>

`15` — that is 5+4+3+2+1. `while (n)` relies on truthiness, so the loop ends
when `n` reaches `0`. Starting from a negative number would never end, because
`-1` is truthy.

</details>

:::keypoints
- `while` tests before each pass; `do...while` runs the body once first.
- Use it when the number of repetitions is unknown, otherwise prefer `for...of`.
- Nothing advances on its own — the body must change what the condition reads.
- An infinite loop in a browser freezes the entire tab, not just your code.
- Never wait for time by spinning; use a timer or `await`.
:::
