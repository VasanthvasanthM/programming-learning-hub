---
title: Closures
description: What a closure actually is, why it keeps the variable rather than a copy, and the three patterns you will genuinely use.
kind: lesson
track: javascript
block: D · Functions
order: 28
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A closure is a function that remembers the variables where it was defined, even after that outer function has returned. It keeps the variable itself, not a snapshot — which is both the power and the trap.
faq:
  - question: Is every function a closure?
    answer: Technically yes, since every function can see the scope it was written in. The word is normally used for the interesting case — a function that outlives the scope it captured.
  - question: Does a closure copy the variable?
    answer: No, it keeps a live link. Two closures over the same variable see each other's changes, and a closure over a loop variable sees its final value unless each iteration has its own binding.
  - question: Do closures leak memory?
    answer: They keep their captured variables alive as long as the function is reachable. That is normal and fine; it only matters if you attach a closure over something large to a long-lived listener and never remove it.
  - question: What are they actually for?
    answer: Private state, function factories, and anything that must remember something between calls — a counter, a cache, a debounce, an event handler that knows which item it belongs to.
---

A **closure** is a function that remembers the variables where it was defined,
even after that outer function has returned.

| It captures | Not |
| --- | --- |
| The **variable** | A snapshot of its value |

That one distinction is both the power and the trap: the closure sees later
changes to the variable.

**What they are for**

| Pattern | Gives you |
| --- | --- |
| [Private state](#pattern-1-private-state) | Data nothing outside can reach |
| [A function factory](#pattern-2-a-function-factory) | Functions configured once, reused |
| [Remembering between calls](#pattern-3-remembering-between-calls) | Caches, counters, debounce |

## The shape

```javascript
function makeCounter() {
  let count = 0;                       // local to makeCounter

  return function () {
    count += 1;                        // still reachable after the return
    return count;
  };
}

const next = makeCounter();
console.log(next(), next(), next());

const separate = makeCounter();
console.log(separate());
```

```output
1 2 3
1
```

`count` outlived the call that created it, and the second counter got its own.

## Why it works — the variable, not a copy

A function keeps a live link to the scope it was written in:

```javascript
function makeShared() {
  let value = 0;
  return {
    get: () => value,
    set: (n) => { value = n; },
  };
}

const shared = makeShared();
console.log(shared.get());
shared.set(42);
console.log(shared.get());
```

```output
0
42
```

Both functions closed over the **same** `value`, so one sees the other's
change. If closures captured a copy, `get` would still report `0`.

That is exactly why the loop case behaves as it does:

```javascript
const sharedBinding = [];
for (var i = 0; i < 3; i += 1) sharedBinding.push(() => i);

const freshBinding = [];
for (let j = 0; j < 3; j += 1) freshBinding.push(() => j);

console.log(sharedBinding.map((f) => f()));
console.log(freshBinding.map((f) => f()));
```

```output
[ 3, 3, 3 ]
[ 0, 1, 2 ]
```

Three closures over one `var` binding all see its final value. `let` gives each
iteration its own binding, so each closure captured a different variable.

## Pattern 1 · private state

```javascript
function makeAccount(initial) {
  let balance = initial;

  return {
    deposit(amount) {
      if (amount <= 0) throw new Error("amount must be positive");
      balance += amount;
      return balance;
    },
    get balance() {
      return balance;
    },
  };
}

const account = makeAccount(100);
console.log(account.deposit(50), account.balance);
console.log(Object.keys(account), account.balanceRaw);
```

```output
150 150
[ 'deposit', 'balance' ] undefined
```

There is no way to reach `balance` except through the methods — a genuinely
private variable, which classes only gained later with `#` fields.

## Pattern 2 · a function factory

```javascript
const multiplyBy = (factor) => (n) => n * factor;

const double = multiplyBy(2);
const triple = multiplyBy(3);
console.log(double(5), triple(5));

const prefixer = (prefix) => (text) => `${prefix}${text}`;
const warn = prefixer("[warn] ");
console.log(warn("disk full"));
```

```output
10 15
[warn] disk full
```

## Pattern 3 · remembering between calls

```javascript
const memoise = (fn) => {
  const cache = new Map();
  return (n) => {
    if (cache.has(n)) return `${cache.get(n)} (cached)`;
    const result = fn(n);
    cache.set(n, result);
    return result;
  };
};

let calls = 0;
const slowSquare = (n) => { calls += 1; return n * n; };
const fast = memoise(slowSquare);

console.log(fast(4), fast(4), fast(5));
console.log("underlying calls:", calls);
```

```output
16 16 (cached) 25
underlying calls: 2
```

The cache lives in the closure: invisible to callers, and gone when the
memoised function is.

## A real-world one: debounce

```javascript
const debounce = (fn, ms) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

const log = debounce((text) => console.log("ran with:", text), 10);
log("first");
log("second");
log("third");                          // only this one survives

await new Promise((resolve) => setTimeout(resolve, 50));
```

```output
ran with: third
```

`timer` is remembered between calls, which is the whole mechanism.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a captured copy | The closure sees later changes | Capture a copy deliberately, or use `let` per pass |
| `var` in a loop that creates handlers | Every handler shares one variable | `let` |
| Capturing something large in a long-lived listener | The whole object stays alive | Remove the listener when done |
| A closure per row without needing one | Correct, but it allocates | Worth knowing at thousands of rows |

## Practice

```javascript
function counter() {
  let n = 0;
  return { inc: () => ++n, dec: () => --n, value: () => n };
}

const c = counter();
c.inc(); c.inc(); c.dec();
console.log(c.value(), typeof c.n);
```

<details><summary>Answer</summary>

`1 undefined`. All three functions share one `n`, so the increments and the
decrement act on the same variable — and `n` itself is unreachable from
outside, because it exists only in the closure.

</details>

:::keypoints
- A closure keeps the **variable**, not a copy of its value.
- The outer function returning does not destroy what the closure captured.
- That is how private state, function factories and debounce all work.
- `var` in a loop shares one binding; `let` gives one per pass.
- A long-lived closure keeps everything it captured alive — a real memory cost.
:::
