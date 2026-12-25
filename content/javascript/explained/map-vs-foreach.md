---
title: map vs forEach in JavaScript
description: One returns a new array and one returns nothing — plus why neither can be stopped early, and which method you actually wanted instead.
kind: concept
track: javascript
slug: map-vs-foreach
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: map builds a new array from what the callback returns. forEach returns undefined and exists only for side effects. If you are not using the result, you did not want map.
related:
  - for-in-vs-for-of
  - mutating-vs-returning-new-array
faq:
  - question: Can I break out of either?
    answer: No. break and continue are not allowed, and return only exits the callback. Use for-of if you need to stop, or some/every/find if you are searching.
  - question: Is forEach slower than a for loop?
    answer: Slightly, because it calls a function per element. It is almost never the bottleneck; readability matters more.
  - question: Why does my async forEach not wait?
    answer: Because forEach ignores what the callback returns, including a promise. Use a for-of loop with await, or Promise.all over a map.
  - question: What about skipped holes in sparse arrays?
    answer: Both skip holes, which surprises people. map keeps the hole in the output rather than filling it with undefined.
---

```javascript arrays.js
const numbers = [1, 2, 3];

const doubled = numbers.map((n) => n * 2);
const nothing = numbers.forEach((n) => n * 2);

console.log("map:    ", doubled);
console.log("forEach:", nothing);
console.log("original unchanged:", numbers);
```

```output
map:     [ 2, 4, 6 ]
forEach: undefined
original unchanged: [ 1, 2, 3 ]
```

Same callback, same iteration. One collects the results; the other throws
them away.

**The short version**

| | `map` | `forEach` |
| --- | --- | --- |
| Returns | A **new array** | `undefined` |
| Callback's return value | Becomes the new element | Ignored |
| Chainable | Yes | No |
| Use for | Transforming | Side effects |

:::tip
If you are not using the result, you did not want `map`.
:::

## Side by side

| | `map` | `forEach` |
| --- | --- | --- |
| Returns | a new array, same length | `undefined` |
| Callback return value | used | ignored |
| Chainable | yes | no |
| Changes the original | no | no (unless you do) |
| Purpose | transform | side effects |

## The giveaway: an unused result

```javascript
const users = [{ name: "ana" }, { name: "ravi" }];

users.map((u) => console.log("logging", u.name));

console.log("---");

users.forEach((u) => console.log("logging", u.name));
```

```output
logging ana
logging ravi
---
logging ana
logging ravi
```

Identical output, and the first is wrong. It built an array of two
`undefined`s and discarded it. If the callback's return value is not used,
`forEach` says so to the reader; `map` tells them a lie.

## Chaining is what map is for

```javascript
const orders = [
  { id: 1, total: 30, paid: true },
  { id: 2, total: 50, paid: false },
  { id: 3, total: 20, paid: true },
];

const paidTotals = orders
  .filter((o) => o.paid)
  .map((o) => o.total)
  .map((total) => total * 1.2);

console.log(paidTotals);
console.log("sum:", paidTotals.reduce((a, b) => a + b, 0));

console.log("one pass instead:", orders.reduce((sum, o) => (o.paid ? sum + o.total * 1.2 : sum), 0));
```

```output
[ 36, 24 ]
sum: 60
one pass instead: 60
```

Each `map` returns an array, so the next method can be called on it.
`forEach` returns `undefined`, so a chain ends there with
`Cannot read properties of undefined`.

## Neither can be stopped

```javascript
const numbers = [1, 2, 3, 4, 5];
const seen = [];

numbers.forEach((n) => {
  if (n > 3) return;      // skips this one only — not a break
  seen.push(n);
});
console.log("forEach with return:", seen);

const stopped = [];
for (const n of numbers) {
  if (n > 3) break;
  stopped.push(n);
}
console.log("for-of with break:  ", stopped);

console.log("some stops at the first true:", numbers.some((n) => n > 3));
console.log("find returns the element:     ", numbers.find((n) => n > 3));
console.log("findIndex returns where:      ", numbers.findIndex((n) => n > 3));
```

```output
forEach with return: [ 1, 2, 3 ]
for-of with break:   [ 1, 2, 3 ]
some stops at the first true: true
find returns the element:      4
findIndex returns where:       3
```

The first two results match, but only the second actually stopped. `return`
inside a `forEach` callback skips one element and carries on to the end — on
a million-element array that difference is the whole runtime.

## Async: the one that silently does nothing

```javascript
const save = async (n) => {
  await new Promise((r) => setTimeout(r, 1));
  return n * 2;
};

const collected = [];
[1, 2, 3].forEach(async (n) => {
  collected.push(await save(n));
});
console.log("immediately after forEach:", collected);

const viaMap = await Promise.all([1, 2, 3].map(save));
console.log("map + Promise.all:        ", viaMap);

const sequential = [];
for (const n of [1, 2, 3]) sequential.push(await save(n));
console.log("for-of with await:        ", sequential);
```

```output
immediately after forEach: []
map + Promise.all:         [ 2, 4, 6 ]
for-of with await:         [ 2, 4, 6 ]
```

`forEach` called the async callback three times, got three promises, and
discarded all of them. Nothing waited. The array is empty on the next line and
will fill in later, by which time the code that needed it has run.

`map` has the opposite property: it keeps the promises, so `Promise.all` can
await them.

## The index and the array

```javascript
const letters = ["a", "b", "c"];

console.log(letters.map((value, index) => `${index}:${value}`));
letters.forEach((value, index, array) => {
  if (index === 0) console.log("third argument is the array itself:", array === letters);
});

console.log("entries() gives both:", [...letters.entries()]);
for (const [index, value] of letters.entries()) {
  console.log(" ", index, value);
}
```

```output
[ '0:a', '1:b', '2:c' ]
third argument is the array itself: true
entries() gives both: [ [ 0, 'a' ], [ 1, 'b' ], [ 2, 'c' ] ]
  0 a
  1 b
  2 c
```

Both take `(value, index, array)`. The third argument is rarely useful and is
a common source of bugs when a callback is passed by reference:

```javascript
console.log(["1", "2", "3"].map(Number));
console.log(["1", "2", "3"].map(parseInt));
```

```output
[ 1, 2, 3 ]
[ 1, NaN, NaN ]
```

`parseInt` takes a radix as its second parameter, so `map` hands it the index:
`parseInt("2", 1)` is `NaN`. `Number` takes one argument and is unaffected.
This is the classic reason to prefer `map((s) => parseInt(s, 10))`.

## Holes

```javascript
const sparse = [1, , 3];

console.log("length:", sparse.length);
console.log("map:   ", sparse.map((n) => n * 2));

let visits = 0;
sparse.forEach(() => visits++);
console.log("forEach visited:", visits, "of", sparse.length);

console.log("for-of sees it:", [...sparse]);
```

```output
length: 3
map:    [ 2, <1 empty item>, 6 ]
forEach visited: 2 of 3
for-of sees it: [ 1, undefined, 3 ]
```

`map` and `forEach` skip holes; `for…of` and spread do not. Sparse arrays are
rare, but a `new Array(3)` creates one and this is where it shows up.

## Choosing

| You want | Use |
| --- | --- |
| A new array of transformed values | `map` |
| To do something per element, keep nothing | `forEach`, or `for…of` |
| To stop early | `for…of` with `break` |
| The first match | `find` / `findIndex` |
| Whether any or all match | `some` / `every` |
| One value from many | `reduce` |
| To await each one | `for…of` with `await` |
| To await all of them | `Promise.all(array.map(fn))` |

A reasonable default: `map`, `filter` and `reduce` when producing a value,
`for…of` for everything else. `forEach` is rarely the best of the three —
`for…of` does the same job, supports `break` and `await`, and reads no worse.

:::keypoints
- `map` builds a new array from what the callback returns; `forEach` returns `undefined`.
- A `map` whose result you discard is a wasted allocation and a misleading signal.
- Neither can be stopped early — `for...of`, `some` or `find` can.
- A callback with a block body must `return`, or `map` gives you `undefined`s.
- `forEach` ignores returned promises, so it cannot await anything.
:::
