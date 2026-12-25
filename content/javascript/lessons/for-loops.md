---
title: for loops
description: The four for loops JavaScript has, which one to reach for, and why for...in over an array is nearly always a mistake.
kind: lesson
track: javascript
block: B · Control flow
order: 11
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Use for...of to walk values, entries() when you also need the index, and the classic three-part for only when you need unusual stepping. Never use for...in on an array — it gives string keys and includes inherited ones.
faq:
  - question: What is the difference between for...of and for...in?
    answer: for...of gives values and works on anything iterable. for...in gives property names as strings, including inherited ones, and is meant for plain objects rather than arrays.
  - question: Why are the indexes from for...in strings?
    answer: Because object property keys are strings, and an array is an object. So index + 1 gives "01" instead of 1, which is a genuinely confusing bug.
  - question: Is forEach better than a for loop?
    answer: Neither is better. forEach reads well for a simple pass, but you cannot break out of it. Use for...of when you may need to stop early.
  - question: How do I loop over an object?
    answer: Object.entries(obj) with for...of destructuring, which gives you key and value pairs. Object.keys and Object.values give one or the other.
---

**Which loop?**

| You want | Use |
| --- | --- |
| Each value | `for (const item of items)` |
| Value **and** index | `for (const [i, item] of items.entries())` |
| Unusual stepping, or counting | `for (let i = 0; i < n; i += 2)` |
| Each key of an **object** | `for (const key of Object.keys(obj))` |
| A transformed array | `items.map(...)` |

:::warning
Never use `for...in` on an array. It gives **string** keys and includes
inherited properties.
:::

## for...of — the default

```javascript
for (const colour of ["red", "green"]) {
  console.log(colour);
}

for (const letter of "hi") {
  console.log(letter);
}
```

```output
red
green
h
i
```

No index arithmetic, works on arrays, strings, `Map`, `Set` and anything else
iterable.

## With the index

```javascript
const items = ["a", "b", "c"];

for (const [i, item] of items.entries()) {
  console.log(i, item);
}

items.forEach((item, i) => console.log(`${i + 1}. ${item}`));
```

```output
0 a
1 b
2 c
1. a
2. b
3. c
```

## The classic three-part loop

```javascript
for (let i = 0; i < 3; i += 1) {
  console.log(i);
}

for (let i = 10; i > 0; i -= 3) {
  console.log(i);
}
```

```output
0
1
2
10
7
4
1
```

Worth keeping for unusual steps or counting backwards. For a straight pass over
a collection, `for...of` says more with less.

## Why for...in is a trap on arrays

```javascript
const items = ["a", "b"];
items.extra = "not an index";

for (const key of Object.keys(items)) console.log("keys():", key);
for (const key in items) console.log("for...in:", key, typeof key);
for (const value of items) console.log("for...of:", value);
```

```output
keys(): 0
keys(): 1
keys(): extra
for...in: 0 string
for...in: 1 string
for...in: extra string
for...of: a
for...of: b
```

Three problems in one output. `for...in` yields **property names**, so it
picked up `extra`. Those names are **strings**, so arithmetic on them joins
instead of adding. And `for...of` ignored the extra property, which is what you
wanted all along.

The string-index bug in the wild:

```javascript
const scores = [10, 20];
for (const i in scores) {
  console.log(i + 1, Number(i) + 1);
}
```

```output
01 1
11 2
```

`i + 1` gave `"01"`. Nothing threw; the totals are simply wrong.

Use `for...in` only for a plain object, and even then `Object.entries` is
clearer:

```javascript
const user = { name: "ana", age: 31 };

for (const [key, value] of Object.entries(user)) {
  console.log(key, "=", value);
}
```

```output
name = ana
age = 31
```

## Why it works

`for...of` asks the value for an **iterator** and keeps calling it until it
says there is nothing left. That is why one loop form works on arrays, strings,
`Map`, `Set`, generators and the result of `entries()`.

Plain objects are **not** iterable, which is the one thing that catches people:

```javascript
const user = { name: "ana" };

try {
  for (const value of user) console.log(value);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log(Object.values(user), Object.keys(user), Object.entries(user));
```

```output
TypeError: user is not iterable
[ 'ana' ] [ 'name' ] [ [ 'name', 'ana' ] ]
```

`Object.entries` is the bridge: it turns an object into an array of pairs,
which *is* iterable.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `for...in` on an array | String keys, inherited properties, wrong results | `for...of`, or `.entries()` |
| `var` in the loop head | Every callback made in the loop shares **one** variable | `let`, which makes a fresh binding per pass |
| `break` inside `forEach` | A syntax error — the body is a function | `for...of`, or `some` / `find` |
| Modifying the array while looping | Items get skipped | Build a new array |

The `var` row is the one that costs an afternoon:

```javascript
const withVar = [];
for (var i = 0; i < 3; i += 1) withVar.push(() => i);

const withLet = [];
for (let j = 0; j < 3; j += 1) withLet.push(() => j);

console.log(withVar.map((f) => f()), withLet.map((f) => f()));
```

```output
[ 3, 3, 3 ] [ 0, 1, 2 ]
```

## Practice

```javascript
const items = ["a", "b", "c"];
let output = "";
for (const i in items) output += i;
console.log(output, typeof output);
```

<details><summary>Answer</summary>

`012 string`. `for...in` yielded the string keys `"0"`, `"1"`, `"2"`, which
joined rather than summed. With `for (const item of items)` you would get the
values instead.

</details>

:::keypoints
- `for...of` is the default: it walks values, and `break` works inside it.
- `items.entries()` gives index and value together.
- `for...in` walks **keys**, including inherited ones — wrong for arrays.
- `let` in a loop head creates one binding per pass; `var` creates one for the whole function.
- `forEach` cannot be stopped; `some`, `every` and `find` stop on their own.
:::
