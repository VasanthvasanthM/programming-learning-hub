---
title: Spread and rest
description: What the three dots do in each position, how to copy and merge without mutating, and why the copy is only one level deep.
kind: lesson
track: javascript
block: C · Data structures
order: 20
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The same three dots mean opposite things by position. In a call or a literal they spread one collection into many items; in a parameter list or a destructure they collect many into one. Spreading copies only the top level.
faq:
  - question: What is the difference between spread and rest?
    answer: Position. In a literal or a call, ... spreads a collection out. In a parameter list or on the left of a destructure, it collects the remainder into one array or object.
  - question: Does spreading an object copy it deeply?
    answer: No. It copies the top-level properties, so nested objects are still shared. Use structuredClone for a real deep copy.
  - question: Which wins when I spread two objects with the same key?
    answer: The last one. That is what makes { ...defaults, ...options } the standard way to apply overrides.
  - question: Can I spread any value?
    answer: Into an array, anything iterable — arrays, strings, Map, Set. Into an object, any object. Spreading a plain object into an array throws, because an object is not iterable.
---

**Same three dots, opposite jobs**

| Where | Does | Example |
| --- | --- | --- |
| In a call or a literal | **Spreads** one collection into many | `f(...args)`, `[...a, ...b]` |
| In a parameter list or destructure | **Collects** many into one | `function f(...args)`, `[a, ...rest]` |

:::warning
Spreading copies **one level**. Nested objects and arrays are still shared
between the original and the copy.
:::

## Spreading

```javascript
const a = [1, 2];
const b = [3, 4];

console.log([...a, ...b]);
console.log([0, ...a, 99]);
console.log(Math.max(...[3, 9, 1]));
console.log([..."hi"], [...new Set([1, 1, 2])]);

const defaults = { theme: "light", size: 10 };
const options = { size: 14 };
console.log({ ...defaults, ...options });
```

```output
[ 1, 2, 3, 4 ]
[ 0, 1, 2, 99 ]
9
[ 'h', 'i' ] [ 1, 2 ]
{ theme: 'light', size: 14 }
```

Last wins, which is exactly what you want for defaults and overrides — put the
defaults first.

## Collecting

```javascript
const sum = (...numbers) => numbers.reduce((total, n) => total + n, 0);
console.log(sum(1, 2, 3), sum(), Array.isArray([1].map(() => 0)));

const [first, ...others] = [1, 2, 3];
console.log(first, others);

const { name, ...rest } = { name: "ana", age: 31, city: "Lisbon" };
console.log(name, rest);

const log = (level, ...parts) => `[${level}] ${parts.join(" ")}`;
console.log(log("info", "disk", "full"));
```

```output
6 0 true
1 [ 2, 3 ]
ana { age: 31, city: 'Lisbon' }
[info] disk full
```

A rest parameter must come last, and there can be only one.

## Why it works — one level deep

Spreading copies the **top level**. Anything nested is still the same object:

```javascript
const original = { name: "ana", address: { city: "Lisbon" } };
const copy = { ...original };

copy.name = "ravi";                 // top level: independent
copy.address.city = "Delhi";        // nested: shared

console.log(original.name, original.address.city);
console.log(original.address === copy.address);
```

```output
ana Delhi
true
```

The name is independent and the address is not. That is the single most
important thing to know about spread, because it looks like a copy and is only
half of one.

For a real deep copy:

```javascript
const original = { name: "ana", address: { city: "Lisbon" }, when: new Date(0) };
const deep = structuredClone(original);

deep.address.city = "Delhi";
console.log(original.address.city, deep.address.city);
console.log(original.address === deep.address, deep.when instanceof Date);

const viaJson = JSON.parse(JSON.stringify(original));
console.log(typeof viaJson.when);     // a Date became a string
```

```output
Lisbon Delhi
false true
string
```

`structuredClone` is built in and keeps `Date`, `Map`, `Set` and cycles. The
old `JSON.parse(JSON.stringify(x))` trick is still common and silently damages
dates, undefined values and functions — note the `Date` arriving back as a
string.

## Copying arrays

```javascript
const items = [1, 2, 3];

const shallow = [...items];
shallow.push(4);
console.log(items, shallow);

const rows = [[1], [2]];
const copied = [...rows];
copied[0].push(99);
console.log(rows);                  // inner arrays are shared
```

```output
[ 1, 2, 3 ] [ 1, 2, 3, 4 ]
[ [ 1, 99 ], [ 2 ] ]
```

Same rule: the outer array is new, the inner ones are not.

## Spreading what cannot be spread

```javascript
console.log([...new Map([["a", 1]])]);

try {
  console.log([...{ a: 1 }]);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log({ ...[1, 2] });          // array into an object: index keys
```

```output
[ [ 'a', 1 ] ]
TypeError: {(intermediate value)} is not iterable
{ '0': 1, '1': 2 }
```

Array spread needs something **iterable**; object spread takes any object.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Believing spread is a deep copy | Nested values stay shared | `structuredClone(x)` |
| Stringify-and-parse for cloning | Loses dates, `undefined`, functions and `Map` | `structuredClone(x)` |
| Overrides in the wrong order | Putting defaults last lets them win | Defaults first, overrides second |
| A rest parameter that is not last | Syntax error | It must be the final parameter |

## Practice

```javascript
const base = { a: 1, nested: { b: 2 } };
const copy = { ...base, a: 99 };
copy.nested.b = 42;
console.log(base, copy.a);
```

<details><summary>Answer</summary>

`{ a: 1, nested: { b: 42 } } 99`. The `a` override only affected the copy, but
`nested` is the same object in both — so changing `b` through the copy changed
the original. One level deep, every time.

</details>

:::keypoints
- Position decides the meaning: spread in calls and literals, collect in parameters.
- Spread is a **shallow** copy — one level only.
- Later properties win in an object literal, so defaults go first.
- Only iterables can be spread into an array; any object can be spread into an object.
- `structuredClone` is the built-in deep copy, and handles cycles.
:::
