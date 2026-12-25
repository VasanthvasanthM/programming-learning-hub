---
title: break and continue
description: How to leave a loop early or skip one pass, why neither works inside forEach, and what labels do when loops are nested.
kind: lesson
track: javascript
block: B · Control flow
order: 12
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: break leaves the loop; continue skips the rest of this pass. Both apply only to the innermost loop. Neither works inside forEach, because the body is a function — use for...of, or some and find, which stop on their own.
faq:
  - question: Why can I not break out of forEach?
    answer: Because the body is a callback function, and break is not valid inside a function. Returning from it only ends that one call. Use for...of when you may need to stop.
  - question: What is a labelled break?
    answer: A name put before a loop, so break outer leaves that loop from inside a nested one. JavaScript does have them, unlike Python — but extracting a function and returning is usually clearer.
  - question: Which array methods stop early?
    answer: some, every, find and findIndex all stop as soon as the answer is known. map, filter and forEach always visit every item.
  - question: Does continue skip the increment in a for loop?
    answer: No. In a three-part for loop the increment is part of the loop head and always runs. In a while loop it is part of the body, so continue does skip it — which is an infinite loop.
---

```javascript
const names = ["ana", "ravi", "mei"];

for (const name of names) {
  console.log("checking", name);
  if (name === "ravi") {
    console.log("found");
    break;
  }
}
console.log("done");
```

```output
checking ana
checking ravi
found
done
```

```javascript
for (let n = 0; n < 6; n += 1) {
  if (n % 2 === 0) continue;
  console.log(n);
}
```

```output
1
3
5
```

| Statement | Effect | Works in `forEach`? |
| --- | --- | --- |
| `break` | Leave the loop | **No** — syntax error |
| `continue` | Skip the rest of this pass | **No** |
| `return` | Leave the whole function | Skips one item only |

:::warning
`forEach` cannot be stopped. Its body is a **function**, so `break` is a syntax
error and `return` only ends that one call. Use `for...of`, or `some` / `find`,
which stop on their own.
:::

## Why it works — and why forEach is different

`break` and `continue` are statements that act on the **loop** enclosing them.
A `forEach` body is not a loop body — it is a **function** the array calls:

```javascript
const names = ["ana", "ravi", "mei"];

names.forEach((name) => {
  if (name === "ravi") return;      // returns from THIS call only
  console.log("forEach:", name);
});

for (const name of names) {
  if (name === "ravi") break;       // leaves the loop
  console.log("for...of:", name);
}
```

```output
forEach: ana
forEach: mei
for...of: ana
```

`return` inside `forEach` behaves like `continue`, never like `break` — and
`break` there is a syntax error, because there is no loop to break out of.

When you want to stop early, the array methods that do it are:

```javascript
const numbers = [1, 3, 4, 5, 6];
let visited = 0;

const firstEven = numbers.find((n) => {
  visited += 1;
  return n % 2 === 0;
});

console.log(firstEven, "visited", visited, "of", numbers.length);
console.log(numbers.some((n) => n > 4), numbers.every((n) => n > 0));
```

```output
4 visited 3 of 5
true true
```

`find` stopped after three items. `some` and `every` stop the moment the answer
is settled.

## Nested loops and labels

```javascript
for (let row = 0; row < 3; row += 1) {
  for (let col = 0; col < 3; col += 1) {
    if (col === 1) break;           // inner loop only
    console.log(row, col);
  }
}
```

```output
0 0
1 0
2 0
```

JavaScript, unlike Python, has labels:

```javascript
outer:
for (let row = 0; row < 3; row += 1) {
  for (let col = 0; col < 3; col += 1) {
    if (row * col === 2) {
      console.log("found at", row, col);
      break outer;
    }
  }
}
console.log("after the labelled break");
```

```output
found at 1 2
after the labelled break
```

They work, and they are still usually the wrong choice. A function with a
`return` names what the search was for:

```javascript
const findPair = (rows, cols, target) => {
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (row * col === target) return [row, col];
    }
  }
  return null;
};

console.log(findPair(4, 4, 6), findPair(2, 2, 99));
```

```output
[ 2, 3 ] null
```

## continue in a while loop

```javascript
let n = 0;
const seen = [];
while (n < 5) {
  n += 1;                 // BEFORE the continue, deliberately
  if (n === 3) continue;
  seen.push(n);
}
console.log(seen);
```

```output
[ 1, 2, 4, 5 ]
```

Move `n += 1` below the `continue` and `n` stays at 3 forever. In a three-part
`for` loop this cannot happen, because the increment is part of the loop head
rather than the body.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `break` inside `forEach` | A syntax error | `for...of` |
| `return` inside `forEach` expecting it to stop | It skips one item and carries on | `some`, `find`, or `for...of` |
| Expecting `break` to leave both nested loops | Only the inner one ends | A function plus `return`, or a label |
| `continue` above the increment in a `while` | Infinite loop, frozen tab | Increment first |

## Practice

```javascript
const result = [];
for (let n = 0; n < 5; n += 1) {
  if (n === 2) continue;
  if (n === 4) break;
  result.push(n);
}
console.log(result);
```

<details><summary>Answer</summary>

`[ 0, 1, 3 ]`. 2 is skipped by `continue`, and 4 ends the loop before it can be
pushed. Note that the increment still ran on the skipped pass — in a `for` loop
`continue` jumps to the increment, not past it.

</details>

:::keypoints
- `break` ends the loop, `continue` ends only this pass — both affect the innermost loop.
- Neither works in `forEach`, because the body is a function call.
- `some`, `every` and `find` stop early by design, and read better than a flag.
- To leave nested loops, extract a function and `return`; a label is the last resort.
- In a `while`, put the increment above any `continue`.
:::
