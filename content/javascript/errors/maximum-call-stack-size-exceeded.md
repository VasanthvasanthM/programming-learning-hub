---
title: "RangeError: Maximum call stack size exceeded"
description: What a stack overflow means in JavaScript, the four ways recursion runs away, and how to rewrite a deep recursion as a loop.
kind: error
track: javascript
slug: maximum-call-stack-size-exceeded
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A function called itself, directly or in a circle, more times than the call stack can hold. Almost always the base case is missing or never reached — and occasionally the recursion is correct but the input is too deep for the stack.
related:
  - x-is-not-a-function
  - promise-pending
faq:
  - question: How deep can recursion go?
    answer: Around ten thousand frames in Node, but it is not a fixed number — it depends on the engine, the flags and how much each frame holds. Never write code that relies on a particular depth.
  - question: Does JavaScript have tail-call optimisation?
    answer: The standard specifies it, but only Safari implements it. In Node and Chrome a tail-recursive function still grows the stack, so rewrite it as a loop.
  - question: Why does it happen with no recursion in my code?
    answer: Look for a getter that reads its own property, a setter that assigns to itself, a toString that stringifies the object, or two functions that call each other. All four are recursion you did not write as recursion.
  - question: Can an infinite loop cause it?
    answer: No. A while loop with no calls runs forever and uses no extra stack — it hangs instead of throwing. This error always means calls.
---

```javascript app.js
const countdown = (n) => countdown(n - 1);
countdown(10);
```

```output
/path/to/example.mjs:1
const countdown = (n) => countdown(n - 1);
                         ^

RangeError: Maximum call stack size exceeded
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
    at countdown (/path/to/example.mjs:1:26)
```

The repeated line in the trace is the signature of this error: the same
function, over and over, with nothing that stops it. Node prints only the top
ten frames, which is plenty — they are all identical.

**Which cause is yours?**

| What your code does | Likely cause | Jump to |
| --- | --- | --- |
| Calls itself with no stopping condition | No base case | [Cause 1](#cause-1-no-base-case) |
| Has a base case that never matches | The argument never reaches it | [Cause 2](#cause-2-the-base-case-exists-but-is-never-reached) |
| Two functions call each other | Mutual recursion | [Cause 3](#cause-3-two-functions-calling-each-other) |
| A getter, `toString`, or a proxy | Recursion you did not write as recursion | [Cause 4](#cause-4-recursion-you-did-not-write-as-recursion) |
| Walks genuinely deep data | Correct, but too deep — [use a loop](#the-fix-for-correct-but-deep-recursion-a-loop) | — |

## Cause 1 · no base case

```javascript
const broken = (n) => broken(n - 1);
try {
  broken(10);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));
console.log(factorial(10));
```

```output
RangeError: Maximum call stack size exceeded
3628800
```

Every recursive function needs two things: a case that returns without
recursing, and an argument that moves towards it. `broken` has neither.

## Cause 2 · the base case exists but is never reached

```javascript
const countTo = (n) => (n === 10 ? "done" : countTo(n - 1));

console.log("countTo(10):", countTo(10));
try {
  countTo(5);
} catch (error) {
  console.log("countTo(5):", error.constructor.name);
}

const drain = (n) => (n === 0 ? "done" : drain(n - 0.1));
try {
  drain(1);
} catch (error) {
  console.log("drain(1):", error.constructor.name);
}

const safeDrain = (n) => (n <= 0 ? "done" : safeDrain(n - 0.1));
console.log("safeDrain(1):", safeDrain(1));
```

```output
countTo(10): done
countTo(5): RangeError
drain(1): RangeError
safeDrain(1): done
```

Two different ways to miss a base case that exists. `countTo(5)` counts
*downwards* away from `10`, so the test never becomes true. `drain` subtracts
`0.1` ten times and lands on `0.09999999999999998` rather than `0`, sails past
the test and keeps going negative.

Both are fixed the same way: compare with `<=` instead of `===`, so the test
catches the value on the way past rather than requiring an exact landing.

### An aside worth knowing

```javascript
let steps = 0;
let value = 10;
while (value !== 0) {
  value = value / 2;
  steps += 1;
}
console.log("halving 10 reaches exactly 0 after", steps, "steps");

const halve = (n) => (n === 0 ? "done" : halve(n / 2));
console.log("so this one happens to terminate:", halve(10));
```

```output
halving 10 reaches exactly 0 after 1078 steps
so this one happens to terminate: done
```

Repeatedly halving a number *does* reach exactly zero, because a double
eventually underflows past the smallest value it can hold. 1078 frames is
under the stack limit, so this particular runaway recursion quietly finishes.

That is a reason to distrust the test, not to trust the code: it depends on the
exact starting value and on a stack limit nobody promised you.

## Cause 3 · two functions calling each other

```javascript
const isEven = (n) => (n === 0 ? true : isOdd(n - 1));
const isOdd = (n) => (n === 0 ? false : isEven(n - 1));

console.log(isEven(10), isOdd(7));

try {
  isEven(100000);
} catch (error) {
  console.log("isEven(100000):", error.constructor.name);
}

console.log("with a loop:", 100000 % 2 === 0);
```

```output
true true
isEven(100000): RangeError
with a loop: true
```

Mutual recursion is correct here and still overflows, because correctness says
nothing about depth.

## Cause 4 · recursion you did not write as recursion

```javascript
const accessor = {
  get value() {
    return this.value;
  },
};
try {
  accessor.value;
} catch (error) {
  console.log("getter:", error.constructor.name);
}

const setter = {
  set width(w) {
    this.width = w;
  },
};
try {
  setter.width = 10;
} catch (error) {
  console.log("setter:", error.constructor.name);
}

const described = {
  toString() {
    return `object: ${this}`;
  },
};
try {
  String(described);
} catch (error) {
  console.log("toString:", error.constructor.name);
}
```

```output
getter: RangeError
setter: RangeError
toString: RangeError
```

Each of these reads or writes the very property it is defining. The fix is a
backing field with a different name:

```javascript
const box = {
  _value: 1,
  get value() {
    return this._value;
  },
  set value(v) {
    this._value = v;
  },
};

box.value = 42;
console.log(box.value, box._value);
```

```output
42 42
```

## How deep is the stack, actually

```javascript
let depth = 0;
const probe = () => {
  depth += 1;
  probe();
};
try {
  probe();
} catch {
  // the depth is what we wanted, not the error
}

console.log("reached more than 1000 frames:", depth > 1000);
console.log("reached more than 100000 frames:", depth > 100000);
```

```output
reached more than 1000 frames: true
reached more than 100000 frames: false
```

The exact number is deliberately not printed here: it changes with the engine
version, the flags and the size of each frame. Treat the limit as "a few
thousand", and never as a number you can rely on.

## The fix for correct but deep recursion: a loop

```javascript
const sumRecursive = (n) => (n === 0 ? 0 : n + sumRecursive(n - 1));
try {
  sumRecursive(100000);
} catch (error) {
  console.log("recursive:", error.constructor.name);
}

const sumLoop = (n) => {
  let total = 0;
  for (let i = 1; i <= n; i += 1) total += i;
  return total;
};
console.log("loop:", sumLoop(100000));
```

```output
recursive: RangeError
loop: 5000050000
```

For walking a tree, replace the recursion with an explicit stack — an array you
push to and pop from. It uses the heap, which is far larger:

```javascript
const tree = { id: 1, children: [{ id: 2, children: [{ id: 3, children: [] }] }] };

const ids = [];
const stack = [tree];
while (stack.length > 0) {
  const node = stack.pop();
  ids.push(node.id);
  stack.push(...node.children);
}

console.log(ids);
```

```output
[ 1, 2, 3 ]
```

## How to fix it, in 20 seconds

1. Read the repeated function name in the trace.
2. Find its base case. Is there one?
3. Does every path move the argument towards it? Prefer `<=` or `<` over `===`.
4. If the recursion is correct and the data is simply deep, rewrite it as a
   loop with an explicit stack.
5. If you wrote no recursion at all, look for a getter, setter or `toString`
   that mentions its own name.

:::keypoints
- The stack holds roughly 10,000 frames — the limit is a symptom, not the bug.
- Every recursion needs a base case **and** arguments that move towards it.
- Inside a getter, `this.x` calls the getter again — use a different internal name.
- JavaScript has no tail-call optimisation in practice, so deep recursion needs a loop.
- An explicit stack array turns any recursive walk into an iterative one.
:::
