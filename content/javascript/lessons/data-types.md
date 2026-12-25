---
title: JavaScript data types
description: The seven primitives and the one object type, how typeof behaves, and why null reports as object — with the checks that actually work.
kind: lesson
track: javascript
block: A · Getting started
order: 4
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: JavaScript has seven primitive types and one object type. Primitives are copied when assigned; objects, arrays and functions are shared. typeof tells you which, except for null and arrays, where it misleads.
faq:
  - question: Why does typeof null say object?
    answer: A bug from 1995 kept for compatibility — fixing it would break code that relies on it. Use value === null to test for null, never typeof.
  - question: How do I tell an array from an object?
    answer: Array.isArray(value). typeof gives "object" for both, and that check has been the correct one since ES5.
  - question: What is the difference between null and undefined?
    answer: undefined means nothing was assigned; null means you deliberately assigned nothing. A missing property or argument is undefined; an emptied field is usually null.
  - question: Do I need to care about BigInt and Symbol?
    answer: Rarely at first. BigInt handles integers beyond 2^53; Symbol makes unique keys for library code. Know they exist and move on.
---

Eight types: seven primitives and `object`.

**The types**

| Type | Example | Copied or shared |
| --- | --- | --- |
| `string` | `"ana"` | Copied |
| `number` | `19.99` — all numbers are floats | Copied |
| `boolean` | `true` | Copied |
| `undefined` | A declared name with no value | Copied |
| `null` | A deliberate "nothing" | Copied |
| `bigint`, `symbol` | `10n`, `Symbol()` | Copied |
| `object` — incl. arrays and functions | `{}`, `[]`, `() => {}` | **Shared** |

## The ones you will use

```javascript
const count = 7;                    // number — integers and decimals alike
const price = 19.99;                // also number
const name = "ana";                 // string
const ready = true;                 // boolean
const nothing = null;               // deliberately empty
let notSet;                         // undefined — never assigned

console.log(typeof count, typeof price, typeof name);
console.log(typeof ready, typeof nothing, typeof notSet);
```

```output
number number string
boolean object undefined
```

`typeof null` says `object`. That is a bug from the first version of the
language, kept because fixing it would break the web.

## Objects, arrays and functions

```javascript
const user = { name: "ana", age: 31 };
const items = [1, 2, 3];
const greet = () => "hi";

console.log(typeof user, typeof items, typeof greet);
console.log(Array.isArray(items), Array.isArray(user));
```

```output
object object function
true false
```

An array **is** an object. `Array.isArray` is the check that works.

## The two rarer primitives

```javascript
const big = 9007199254740993n;          // BigInt: beyond safe integers
const id = Symbol("unique");            // Symbol: a guaranteed-unique key

console.log(typeof big, typeof id);
console.log(Number.MAX_SAFE_INTEGER);
console.log(9007199254740993 === 9007199254740992);   // precision lost
console.log(big === 9007199254740993n);
```

```output
bigint symbol
9007199254740991
true
true
```

That third line is the reason `BigInt` exists: above 2^53 a plain number can no
longer tell two neighbouring integers apart.

## Why it works — primitives are copied, objects are shared

This single difference explains most "why did that change?" bugs:

```javascript
let a = 5;
let b = a;
b = 6;
console.log(a, b);                  // primitive: independent

const first = { n: 5 };
const second = first;
second.n = 6;
console.log(first.n, second.n);     // object: one thing, two names
console.log(first === second);
```

```output
5 6
6 6
true
```

A primitive is the value itself. An object is a reference to a value that lives
elsewhere, so assigning copies the reference, not the thing.

It also explains equality:

```javascript
console.log("a" === "a");           // same value
console.log([1] === [1]);           // two different arrays
console.log({} === {});
const shared = [1];
console.log(shared === shared);     // same reference
```

```output
true
false
false
true
```

Two arrays with identical contents are not equal, because `===` on objects asks
"the same object?" rather than "the same contents?".

## Numbers are all floats

```javascript
console.log(0.1 + 0.2);
console.log(0.1 + 0.2 === 0.3);
console.log(Math.abs(0.1 + 0.2 - 0.3) < Number.EPSILON);
console.log(7 / 2, Math.trunc(7 / 2), 7 % 2);
console.log(1 / 0, -1 / 0, 0 / 0);
```

```output
0.30000000000000004
false
true
3.5 3 1
Infinity -Infinity NaN
```

There is no separate integer type: every number is a 64-bit float. For money,
work in whole cents, or use a decimal library.

## Checking types properly

```javascript
const check = (value) => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
};

console.log([1, "a", true, null, undefined, {}, [], () => {}].map(check));
```

```output
[
  'number',    'string',
  'boolean',   'null',
  'undefined', 'object',
  'array',     'function'
]
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `typeof value === "object"` to detect an object | Also true for `null` | Check `value !== null` first |
| `typeof` for arrays | Reports `"object"` | `Array.isArray(value)` |
| Comparing floats with `===` | `0.1 + 0.2 === 0.3` is `false` | Compare the difference against a small tolerance |
| Treating `null` and `undefined` as the same | They differ for default parameters and `??` | The distinction is useful information — keep it |

## Practice

```javascript
console.log(typeof NaN);
console.log(NaN === NaN);
console.log(Number.isNaN(NaN), Object.is(NaN, NaN));
```

<details><summary>Answer</summary>

`number`, `false`, then `true true`. `NaN` is a number that is not equal to
itself — the only value in the language with that property — which is why you
need `Number.isNaN` or `Object.is` to detect it.

</details>

:::keypoints
- Seven primitive types and one object type; arrays and functions are objects.
- Primitives are **copied** on assignment; objects are **shared**.
- Every `number` is a float, so `0.1 + 0.2` is not exactly `0.3`.
- `typeof` misleads for `null` (`"object"`) and for arrays (`"object"`).
- Use `Array.isArray` for arrays, and `=== null` for null.
:::
