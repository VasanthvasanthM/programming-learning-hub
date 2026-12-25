---
title: for...in vs for...of in JavaScript
description: One walks keys and one walks values, but the real difference is that for...in climbs the prototype chain and gives you strings.
kind: concept
track: javascript
slug: for-in-vs-for-of
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: for...in iterates the enumerable string keys of an object, including inherited ones. for...of iterates the values of anything iterable. On an array, for...in gives you "0", "1", "2" as strings.
related:
  - map-vs-foreach
  - why-arrays-are-objects
faq:
  - question: Which should I use on an array?
    answer: for...of, or entries() when you need the index. for...in gives string indexes and can pick up extra properties.
  - question: Which should I use on an object?
    answer: Object.keys, Object.values or Object.entries with for...of. They ignore inherited properties, which is almost always what you want.
  - question: Why does for...of fail on a plain object?
    answer: Because a plain object is not iterable — it has no Symbol.iterator. Convert it with Object.entries first.
  - question: Does for...in have a guaranteed order?
    answer: Mostly. Integer-like keys come first in ascending order, then string keys in insertion order. Do not rely on it for anything that matters.
---

```javascript loops.js
const letters = ["a", "b", "c"];

for (const index of Object.keys(letters)) console.log("key:", index, typeof index);
for (const value of letters) console.log("value:", value);
```

```output
key: 0 string
key: 1 string
key: 2 string
value: a
value: b
value: c
```

The indexes are **strings**, not numbers. That alone rules `for…in` out of
most array code.

**The short version**

| | `for...in` | `for...of` |
| --- | --- | --- |
| Walks | Enumerable **string keys** | **Values** of an iterable |
| On an array | `"0"`, `"1"`, `"2"` — strings | The elements |
| Inherited properties | **Included** | — |
| Works on a plain object | Yes | No |
| Works on `Map`, `Set`, a string | No | Yes |
| Use for | Almost nothing | Everything |

## The two loops on an array

```javascript
const letters = ["a", "b", "c"];

for (const i in letters) {
  console.log("for-in: ", i, typeof i, letters[i]);
}

for (const value of letters) {
  console.log("for-of: ", value);
}

for (const [i, value] of letters.entries()) {
  console.log("entries:", i, typeof i, value);
}
```

```output
for-in:  0 string a
for-in:  1 string b
for-in:  2 string c
for-of:  a
for-of:  b
for-of:  c
entries: 0 number a
entries: 1 number b
entries: 2 number c
```

`entries()` is the right answer when you need both. It gives a real number,
which matters the moment you do arithmetic:

```javascript
const letters = ["a", "b"];

for (const i in letters) {
  console.log(`"${i}" + 1 =`, i + 1);
}
for (const [i] of letters.entries()) {
  console.log(`${i} + 1 =`, i + 1);
}
```

```output
"0" + 1 = 01
"1" + 1 = 11
0 + 1 = 1
1 + 1 = 2
```

String concatenation instead of addition, with no error. This is the bug
`for…in` on an array actually causes.

## for...in climbs the prototype chain

```javascript
const base = { inherited: "from the prototype" };
const own = Object.create(base);
own.mine = "own property";

console.log("for-in sees both:");
for (const key in own) console.log("  ", key);

console.log("with a guard:");
for (const key in own) {
  if (Object.hasOwn(own, key)) console.log("  ", key);
}

console.log("Object.keys is already own-only:", Object.keys(own));
```

```output
for-in sees both:
   mine
   inherited
with a guard:
   mine
Object.keys is already own-only: [ 'mine' ]
```

Every `for…in` over an object you did not create needs that
`Object.hasOwn` guard. `Object.keys` does not, which is the main reason to
prefer it.

## for...of needs an iterable

```javascript
const object = { a: 1, b: 2 };

try {
  for (const value of object) console.log(value);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

for (const key of Object.keys(object)) console.log("key:", key);
for (const value of Object.values(object)) console.log("value:", value);
for (const [key, value] of Object.entries(object)) console.log(`${key} = ${value}`);
```

```output
TypeError: object is not iterable
key: a
key: b
value: 1
value: 2
a = 1
b = 2
```

`Object.entries` with destructuring in the loop head is the idiomatic way to
walk an object, and the one to reach for by default.

## What each one works on

```javascript
const samples = [
  ["array", ["a"]],
  ["string", "ab"],
  ["Map", new Map([["k", 1]])],
  ["Set", new Set([1])],
  ["plain object", { a: 1 }],
];

for (const [label, value] of samples) {
  let iterable = true;
  try {
    [...value];
  } catch {
    iterable = false;
  }
  const keys = [];
  for (const k in value) keys.push(k);
  console.log(`${label.padEnd(13)} for-of: ${String(iterable).padEnd(6)} for-in keys: ${JSON.stringify(keys)}`);
}
```

```output
array         for-of: true   for-in keys: ["0"]
string        for-of: true   for-in keys: ["0","1"]
Map           for-of: true   for-in keys: []
Set           for-of: true   for-in keys: []
plain object  for-of: false  for-in keys: ["a"]
```

Read the `Map` and `Set` rows. `for…in` finds **no keys at all** on either,
because their contents are not properties — they live in internal storage
that the property machinery cannot see. A `for…in` over a `Map` silently
iterates nothing, which is a quiet way to lose data.

The bottom row is the mirror image: a plain object has properties and no
iterator, so `for…in` works and `for…of` throws. Only arrays and strings
appear in both columns, which is why those two are the only types where the
choice is a matter of taste rather than necessity.

## Extra properties on an array

```javascript
const scores = [10, 20];
scores.label = "weekly";

console.log("length ignores it:", scores.length);
console.log("for-of ignores it too:");
for (const value of scores) console.log("  ", value);

console.log("for-in does not:");
for (const key in scores) console.log("  ", key);

console.log("JSON ignores it:", JSON.stringify(scores));
```

```output
length ignores it: 2
for-of ignores it too:
   10
   20
for-in does not:
   0
   1
   label
JSON ignores it: [10,20]
```

Arrays are objects, so they can carry named properties. `for…in` walks every
one of them; everything else pretends they are not there.

## Choosing

| You have | Use |
| --- | --- |
| An array, values only | `for…of` |
| An array, index and value | `for (const [i, v] of arr.entries())` |
| An object's keys | `for (const k of Object.keys(obj))` |
| An object's key-value pairs | `for (const [k, v] of Object.entries(obj))` |
| A `Map` or `Set` | `for…of` — never `for…in` |
| A string's characters | `for…of` |
| To stop early | either, both support `break` |

A simple policy that is right almost always: **never write `for…in`**. Every
case it handles has a clearer alternative, and the ones it handles badly fail
silently.

:::keypoints
- `for...in` gives **string** keys, including inherited ones — wrong for arrays.
- `for...of` gives values, and works on arrays, strings, `Map` and `Set`.
- A plain object is not iterable; use `Object.keys`, `values` or `entries`.
- `items.entries()` is how you get index and value together.
- If you reach for `for...in`, you almost always wanted `Object.keys`.
:::
