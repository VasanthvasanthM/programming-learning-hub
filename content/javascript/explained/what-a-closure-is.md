---
title: What a closure actually is
description: Not "a function inside a function" — a function plus the variables it kept alive, shown with counters, private state and the loop that catches everyone.
kind: concept
track: javascript
slug: what-a-closure-is
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: A closure is a function together with the variables from where it was written. Those variables stay alive as long as the function does, which is how JavaScript gets private state, and why a loop variable can surprise you.
related:
  - var-vs-let-vs-const
  - function-vs-arrow-this
faq:
  - question: Is every function a closure?
    answer: Technically yes, since every function can see the scope it was written in. The word is only useful for functions that outlive that scope and keep using it.
  - question: Does a closure copy the variable?
    answer: No. It keeps a reference to the live variable, which is why two closures over the same variable see each other's changes.
  - question: Do closures leak memory?
    answer: They keep their captured variables alive, which is correct but can be a leak if you store a closure forever and it captures something large. Null out what you no longer need.
  - question: Why do all my loop callbacks print the same number?
    answer: Because var gives the whole loop one variable and every callback captured that same one. let creates a fresh binding each iteration.
---

```javascript counter.js
function makeCounter() {
  let count = 0;
  return () => {
    count += 1;
    return count;
  };
}

const next = makeCounter();
console.log(next(), next(), next());

const other = makeCounter();
console.log(other());
```

```output
1 2 3
1
```

`makeCounter` has already returned. Its `count` should be gone — the function
call is over. It is not, because the returned function still refers to it.

That is a closure: **the function plus the variables it kept alive**.

A **closure** is a function together with the variables from where it was
written. Those variables stay alive as long as the function does.

| It captures | Not |
| --- | --- |
| The **variable itself** | A snapshot of the value |

| What you get from it | |
| --- | --- |
| Private state | Nothing outside can reach the variable |
| Function factories | Configure once, call many times |
| Memory cost | Everything captured stays alive |

## Each call makes a new one

```javascript
function makeCounter(start) {
  let count = start;
  return {
    next: () => (count += 1),
    peek: () => count,
  };
}

const a = makeCounter(0);
const b = makeCounter(100);

a.next();
a.next();
b.next();

console.log("a:", a.peek(), " b:", b.peek());
console.log("independent:", a.peek() !== b.peek());
```

```output
a: 2  b: 101
independent: true
```

Two calls, two separate `count` variables. But note that `next` and `peek`
from the **same** call share one — they were written in the same scope, so
they closed over the same variable.

## It is a reference, not a copy

```javascript
let shared = "first";

const read = () => shared;

console.log(read());
shared = "second";
console.log(read());
```

```output
first
second
```

The closure did not take a snapshot. It kept a link to the variable, so it
sees every later change. This is the single most important fact about
closures and the source of every surprise below.

## The loop

```javascript
const withVar = [];
for (var i = 0; i < 3; i++) {
  withVar.push(() => i);
}

const withLet = [];
for (let j = 0; j < 3; j++) {
  withLet.push(() => j);
}

console.log("var:", withVar.map((f) => f()));
console.log("let:", withLet.map((f) => f()));
```

```output
var: [ 3, 3, 3 ]
let: [ 0, 1, 2 ]
```

With `var` there is one `i` for the whole function. All three closures point
at it, and by the time they run it holds `3`.

With `let` each iteration creates a **new binding**, so there are three
variables and three answers. This is not a special case for loops — it is the
reference rule above, applied to one variable versus three.

## Private state, without a class

```javascript
function makeAccount(initial) {
  let balance = initial;

  const deposit = (amount) => {
    if (amount <= 0) throw new RangeError("amount must be positive");
    balance += amount;
    return balance;
  };

  const withdraw = (amount) => {
    if (amount > balance) throw new RangeError("insufficient funds");
    balance -= amount;
    return balance;
  };

  return { deposit, withdraw, get balance() { return balance; } };
}

const account = makeAccount(100);
console.log(account.deposit(50));
console.log(account.withdraw(30));
console.log(account.balance);

console.log("no way in:", account.balance === 120, Object.keys(account));

try {
  account.withdraw(1000);
} catch (error) {
  console.log(error.message);
}
```

```output
150
120
120
no way in: true [ 'deposit', 'withdraw', 'balance' ]
insufficient funds
```

`balance` is genuinely unreachable from outside. There is no property to
reassign and no `#private` syntax needed — the variable simply is not exposed.
This was the standard way to get privacy in JavaScript for twenty years, and
it still works.

## A closure remembers arguments too

```javascript
const multiplyBy = (factor) => (n) => n * factor;

const double = multiplyBy(2);
const triple = multiplyBy(3);

console.log(double(5), triple(5));
console.log([1, 2, 3].map(double));

const log = (prefix) => (message) => `[${prefix}] ${message}`;
const warn = log("WARN");
console.log(warn("disk almost full"));
```

```output
10 15
[ 2, 4, 6 ]
[WARN] disk almost full
```

The parameter `factor` is a variable like any other, and the inner function
closes over it. This is partial application, and it is why so much JavaScript
is written as a function that returns a function.

## Where it bites: a stale value

```javascript
const makeHandler = () => {
  let clicks = 0;
  const handlers = [];
  for (let i = 0; i < 3; i++) {
    handlers.push(() => {
      clicks += 1;
      return `handler ${i}, total clicks ${clicks}`;
    });
  }
  return handlers;
};

const [first, second] = makeHandler();
console.log(first());
console.log(second());
console.log(first());
```

```output
handler 0, total clicks 1
handler 1, total clicks 2
handler 0, total clicks 3
```

`i` differs per handler because of `let`. `clicks` is shared, because it was
declared once outside the loop. Both behaviours come from the same rule, and
knowing which variables are shared is the whole skill.

## Memory

```javascript
const makeLeaky = () => {
  const big = new Array(1000).fill("x");
  return () => big.length;
};

const leaky = makeLeaky();
console.log("still alive:", leaky());

const makeTidy = () => {
  const big = new Array(1000).fill("x");
  const size = big.length;
  return () => size;
};

console.log("only the number kept:", makeTidy()());
```

```output
still alive: 1000
only the number kept: 1000
```

Both return `1000`. The difference is invisible in the output and real in
memory: the first keeps the thousand-element array alive for as long as the
function exists, the second keeps one number.

This only matters when you store closures long-term — event listeners,
caches, timers. Capture what you need, not the thing you got it from.

## The definition, restated

A closure is not "a function inside a function". It is **a function plus a
reference to the scope where it was written**. Three consequences follow, and
they are the whole topic:

1. The captured variables stay alive after the outer call returns.
2. They are shared references, not copies — changes are visible.
3. Each call to the outer function creates a fresh set.

:::keypoints
- A closure keeps the variable, so it sees later changes to it.
- The outer function returning does not destroy what the closure captured.
- This is how JavaScript gets private state without any privacy syntax.
- `var` in a loop shares one binding across every closure; `let` gives one each.
- A long-lived closure keeps its captured objects alive — a real memory consideration.
:::
