---
title: Why arrays are objects in JavaScript
description: What length really is, why typeof says object, how a hole differs from undefined, and the array-likes that look like arrays and are not.
kind: concept
track: javascript
slug: why-arrays-are-objects
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: An array is an object whose keys happen to be numeric strings, plus a length that updates itself. That is why typeof says "object", why you can attach named properties, and why Array.isArray exists.
related:
  - for-in-vs-for-of
  - why-typeof-null-is-object
faq:
  - question: How do I check for an array then?
    answer: Array.isArray(value). typeof cannot do it, and instanceof Array fails across iframes and worker boundaries.
  - question: Are array indexes really strings?
    answer: Yes. Every object key is a string or a symbol, so arr[0] and arr["0"] reach the same slot. The engine optimises this heavily, but the semantics are string keys.
  - question: What is a hole?
    answer: A missing index, created by new Array(3) or a gap in a literal. It reads as undefined but is not actually present, and many methods skip it.
  - question: What is an array-like?
    answer: An object with a length and numeric keys but no array methods — arguments, a NodeList, a DOM collection. Convert with Array.from.
---

```javascript arrays.js
const list = [10, 20, 30];

console.log(typeof list);
console.log(Array.isArray(list));
console.log(list instanceof Object, list instanceof Array);
console.log(Object.keys(list));
```

```output
object
true
true true
[ '0', '1', '2' ]
```

`Object.keys` on an array returns **strings**. That is not a quirk of
`Object.keys` — it is what an array's keys actually are.

**At a glance**

| | |
| --- | --- |
| What an array is | An object with numeric **string** keys, plus a self-updating `length` |
| `typeof []` | `"object"` |
| Detecting one | `Array.isArray(x)` |
| Named properties | Allowed, and ignored by `length` and every array method |
| A hole | Not the same as `undefined` — most methods skip it |

## It is an object with numeric keys

```javascript
const list = ["a", "b"];

console.log("bracket access is property access:", list[0], list["0"]);
console.log("same slot:", list[0] === list["0"]);

list.label = "extra";
console.log("named properties work:", list.label);
console.log("length ignores them:   ", list.length);
console.log("all own keys:          ", Object.keys(list));
console.log("JSON ignores them too: ", JSON.stringify(list));
```

```output
bracket access is property access: a a
same slot: true
named properties work: extra
length ignores them:    2
all own keys:           [ '0', '1', 'label' ]
JSON ignores them too:  ["a","b"]
```

Attaching `label` worked because an array is an object. `length` ignored it
because `length` counts only integer-like keys. Both facts follow from the
same definition.

## length is special, and writable

```javascript
const list = [1, 2, 3];

console.log("length:", list.length);

list[9] = 10;
console.log("assigning index 9:", list.length, list);

list.length = 2;
console.log("shrinking by assignment:", list);

list.length = 4;
console.log("growing by assignment:  ", list);
```

```output
length: 3
assigning index 9: 10 [ 1, 2, 3, <6 empty items>, 10 ]
shrinking by assignment: [ 1, 2 ]
growing by assignment:   [ 1, 2, <2 empty items> ]
```

`length` is not a count the engine keeps for you — it is a property you can
write, and writing it **truncates or extends the array**. Setting it to `0` is
an old idiom for emptying an array in place.

The `<6 empty items>` in that output is the next section.

## Holes are not undefined

```javascript
const holes = [1, , 3];
const explicit = [1, undefined, 3];

console.log("both read as undefined:", holes[1], explicit[1]);
console.log("but only one has the key:", 1 in holes, 1 in explicit);
console.log("keys:", Object.keys(holes), Object.keys(explicit));

let visited = 0;
holes.forEach(() => visited++);
console.log("forEach visits:", visited, "of", holes.length);

console.log("map keeps the hole:", holes.map((n) => n * 2));
console.log("spread fills it:   ", [...holes]);
console.log("Array.from fills:  ", Array.from(holes));
```

```output
both read as undefined: undefined undefined
but only one has the key: false true
keys: [ '0', '2' ] [ '0', '1', '2' ]
forEach visits: 2 of 3
map keeps the hole: [ 2, <1 empty item>, 6 ]
spread fills it:    [ 1, undefined, 3 ]
Array.from fills:   [ 1, undefined, 3 ]
```

A hole is a **missing key**. Reading it gives `undefined` because reading any
missing key does. The difference shows up in `in`, in `Object.keys`, and in
every method that skips holes.

This is why `new Array(3)` surprises people:

```javascript
const empty = new Array(3);
console.log("new Array(3):", empty, empty.length);

console.log("map does nothing:  ", empty.map(() => "x"));
console.log("fill works:        ", new Array(3).fill("x"));
console.log("Array.from works:  ", Array.from({ length: 3 }, (_, i) => i));
```

```output
new Array(3): [ <3 empty items> ] 3
map does nothing:   [ <3 empty items> ]
fill works:         [ 'x', 'x', 'x' ]
Array.from works:   [ 0, 1, 2 ]
```

`new Array(3).map(...)` is the classic bug: the callback never runs, because
there are no keys to run it on. `fill` first, or use `Array.from`.

## Array-likes

```javascript
const arrayLike = { 0: "a", 1: "b", length: 2 };

console.log("has length and indexes:", arrayLike.length, arrayLike[0]);
console.log("Array.isArray:", Array.isArray(arrayLike));

try {
  arrayLike.map((x) => x);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log("Array.from converts:", Array.from(arrayLike));
console.log("spread needs an iterator, so it fails:");
try {
  console.log([...arrayLike]);
} catch (error) {
  console.log("  ", error.message);
}
console.log("borrowing a method:", Array.prototype.join.call(arrayLike, "-"));
```

```output
has length and indexes: 2 a
Array.isArray: false
TypeError: arrayLike.map is not a function
Array.from converts: [ 'a', 'b' ]
spread needs an iterator, so it fails:
   arrayLike is not iterable
borrowing a method: a-b
```

`Array.from` works on anything with a `length`; spread needs a real iterator.
That is why `Array.from(document.querySelectorAll(...))` is the safe
conversion and `[...nodeList]` happens to work only because a `NodeList` does
define one.

## Why typeof cannot help

```javascript
const values = [[], {}, "abc", new Map()];

for (const value of values) {
  console.log(
    `${Object.prototype.toString.call(value).padEnd(16)} typeof: ${typeof value}  isArray: ${Array.isArray(value)}`,
  );
}

console.log("instanceof is usually fine:", [] instanceof Array);
console.log("but isArray is the correct check in every case");
```

```output
[object Array]   typeof: object  isArray: true
[object Object]  typeof: object  isArray: false
[object String]  typeof: string  isArray: false
[object Map]     typeof: object  isArray: false
instanceof is usually fine: true
but isArray is the correct check in every case
```

Three of those four are objects as far as `typeof` is concerned, and only one
is an array. `typeof` cannot separate them because an array *is* an object —
there is nothing for it to report.

`Array.isArray` is the only check that is correct in every case, including
across an iframe or a worker, where `instanceof Array` compares against a
different realm's `Array` constructor and returns `false` for a genuine
array.

## What you actually gain

```javascript
const plain = { 0: "a", 1: "b", length: 2 };
const real = ["a", "b"];

console.log("array methods:", Object.getOwnPropertyNames(Array.prototype).length);
console.log("plain object:", Object.getOwnPropertyNames(Object.prototype).length);

console.log("length maintains itself:");
real.push("c");
console.log("  after push:", real.length);
plain[2] = "c";
console.log("  plain object length is still:", plain.length);
```

```output
array methods: 40
plain object: 12
length maintains itself:
  after push: 3
  plain object length is still: 2
```

That is the whole difference between an array and an object with numeric
keys: forty methods, and a `length` that keeps itself correct.

## The practical rules

1. **Check with `Array.isArray`.** Never `typeof`, rarely `instanceof`.
2. **Do not attach named properties to arrays.** They survive, and then
   `length`, `JSON.stringify` and every array method pretend they do not
   exist. Use an object or a `Map`.
3. **Avoid holes.** Prefer `Array.from({ length: n }, fn)` over
   `new Array(n).map(fn)`.
4. **Use `Array.from` for array-likes**, spread for iterables.

:::keypoints
- An array is an object whose keys are numeric strings, with `length` maintained for you.
- `typeof` says `"object"`, so use `Array.isArray` to detect one.
- Assigning a named property works and is invisible to `length` and to array methods.
- Setting `length` shorter truncates; setting it longer creates holes.
- A hole is absent, not `undefined` — `map` and `forEach` skip it.
:::
