---
title: Nested loops
description: How a loop inside a loop runs, why the work multiplies rather than adds, and the Set lookup that replaces the inner loop entirely.
kind: lesson
track: javascript
block: B · Control flow
order: 13
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A nested loop runs the whole inner loop once per pass of the outer one, so the passes multiply. Ten by ten is a hundred, not twenty — which is why nesting is where slow JavaScript usually comes from.
faq:
  - question: How slow is a nested loop really?
    answer: Two loops over n items do n squared passes. A thousand items is a million passes, which is fine. A hundred thousand is ten billion, which freezes the tab. Replace the inner loop with a Set or Map lookup.
  - question: Why does a Set make it faster?
    answer: Because a Set answers "is this in here" in roughly constant time, while scanning an array takes time proportional to its length. One lookup replaces a whole inner loop.
  - question: Is flatMap a replacement for nesting?
    answer: For building a flat result from pairs, yes, and it reads better. The number of passes is identical — it is a readability change, not a performance one.
  - question: How do I loop over a grid?
    answer: Outer loop over rows, inner over columns. Use entries() on both when you need the coordinates.
---

```javascript
for (let row = 0; row < 2; row += 1) {
  for (let col = 0; col < 3; col += 1) {
    console.log(row, col);
  }
}
```

```output
0 0
0 1
0 2
1 0
1 1
1 2
```

Two outer passes, three inner each — six lines, not five.

**The cost**

| Items | Passes (two nested loops) | Feels like |
| --- | --- | --- |
| 100 | 10,000 | Instant |
| 1,000 | 1,000,000 | Fine |
| 100,000 | 10,000,000,000 | A frozen tab |

:::tip
`includes` or `indexOf` inside a loop **is** a nested loop. Build a `Set` once,
before the loop, and the inner scan becomes a single lookup.
:::

## Walking a grid

```javascript
const grid = [
  ["a", "b"],
  ["c", "d"],
];

for (const row of grid) {
  console.log(row.join(" "));
}

for (const [r, row] of grid.entries()) {
  for (const [c, cell] of row.entries()) {
    console.log(`(${r},${c}) = ${cell}`);
  }
}
```

```output
a b
c d
(0,0) = a
(0,1) = b
(1,0) = c
(1,1) = d
```

## Why it works — the passes multiply

Nothing special happens: the inner loop is a statement in the outer loop's
body, and a loop statement runs to completion every time it is reached.

```javascript
let outer = 0;
let inner = 0;

for (let i = 0; i < 4; i += 1) {
  outer += 1;
  for (let j = 0; j < 5; j += 1) {
    inner += 1;
  }
}
console.log(outer, inner);
```

```output
4 20
```

Four and twenty, not four and five. For lists of length n and m the body runs
n × m times — and when both are the same list, n².

Here is the case that matters, with its fix:

```javascript
const names = ["ana", "ravi", "mei"];
const blocked = ["ravi"];

let scans = 0;
for (const name of names) {
  for (const bad of blocked) {        // n x m
    scans += 1;
    if (name === bad) console.log("blocked:", name);
  }
}

const blockedSet = new Set(blocked);
let lookups = 0;
for (const name of names) {
  lookups += 1;                       // n
  if (blockedSet.has(name)) console.log("blocked (fast):", name);
}

console.log({ scans, lookups });
```

```output
blocked: ravi
blocked (fast): ravi
{ scans: 3, lookups: 3 }
```

At three names the counts are the same. With 10,000 names and 10,000 blocked
entries the first does 100 million comparisons and the second does 10,000
lookups — the difference between a frozen tab and an instant answer.

The same applies to `includes` inside a loop, which is a hidden inner loop:

```javascript
const items = ["a", "b", "c", "b"];
const seen = new Set();
const duplicates = [];

for (const item of items) {
  if (seen.has(item)) duplicates.push(item);
  seen.add(item);
}
console.log(duplicates);
```

```output
[ 'b' ]
```

`items.filter((x, i) => items.indexOf(x) !== i)` gives the same answer and is
quadratic, because `indexOf` scans from the start every time.

## Flattening the nesting

```javascript
const sizes = ["S", "M"];
const colours = ["red", "blue"];

const combos = sizes.flatMap((size) => colours.map((colour) => `${size}-${colour}`));
console.log(combos);
```

```output
[ 'S-red', 'S-blue', 'M-red', 'M-blue' ]
```

Same passes, one level of indentation, and it reads as what it is — a product
of two lists.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Resetting a counter in the wrong place | A per-row total accumulates across rows | Assign it inside the outer loop |
| Expecting `break` to leave both loops | Only the inner one ends | A function plus `return` |
| The same variable name in both loops | With `var` the inner overwrites the outer | `let`, scoped per loop |
| `includes` or `indexOf` inside a loop | A nested loop in disguise | Build a `Set` first |

## Practice

```javascript
let count = 0;
for (let i = 0; i < 3; i += 1) {
  for (let j = 0; j < 3; j += 1) {
    if (i === j) continue;
    count += 1;
  }
}
console.log(count);
```

<details><summary>Answer</summary>

`6`. Nine passes in total, minus the three where `i === j`, which `continue`
skips before the increment.

</details>

:::keypoints
- The inner loop runs in full for every single pass of the outer one.
- Passes multiply: n × m, and n² when both walk the same array.
- A scan inside a loop should become a `Set` or `Map` lookup.
- `break` leaves one loop; use a function and `return` for both.
- Three levels deep usually means the data wants a different shape.
:::
