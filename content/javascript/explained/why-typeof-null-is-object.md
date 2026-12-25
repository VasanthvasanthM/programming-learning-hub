---
title: 'Why typeof null is "object"'
description: The 1995 implementation detail behind JavaScript''s most famous wart, why it can never be fixed, and the three reliable ways to check a type instead.
kind: concept
track: javascript
slug: why-typeof-null-is-object
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: It is a bug from the first implementation. Values were tagged by their low bits, object was tag zero, and null was the null pointer — all zeros. So null reads as an object, and fixing it now would break the web.
related:
  - null-vs-undefined
  - why-equals-equals-coerces
faq:
  - question: Will this ever be fixed?
    answer: No. A fix was proposed for ECMAScript and rejected, because an unknown amount of existing code branches on typeof x === "object" and would change behaviour overnight.
  - question: How do I check for null then?
    answer: value === null. It is exact, it cannot be fooled, and it is shorter than any alternative.
  - question: What is the most reliable general type check?
    answer: Object.prototype.toString.call(value), which distinguishes arrays, dates, regexes and null from plain objects. For your own classes, instanceof.
  - question: Is typeof unreliable for anything else?
    answer: Yes. It reports "function" for functions but "object" for arrays, dates, regexes and Map. It is a coarse check, useful mainly for primitives.
---

```javascript types.js
console.log(typeof null);
console.log(null instanceof Object);
console.log(Object.prototype.toString.call(null));
```

```output
object
false
[object Null]
```

Three different answers about the same value. Only the first one is wrong,
and it is wrong for a reason that is thirty years old.

**At a glance**

| | |
| --- | --- |
| What it is | A bug from the first JavaScript implementation, 1995 |
| Why | Values were tagged by their low bits; `object` was tag zero, and `null` is all zeros |
| Why not fixed | A proposal to fix it broke too much existing code |
| What to do instead | `value === null`, or `value == null` for both nullish values |

## Where it came from

The first JavaScript engine stored every value as a 32-bit word: a small type
tag in the low bits, and the data in the rest.

```text
tag  meaning
000  object        the data is a pointer to an object
1    integer       (a 31-bit signed number)
010  double        the data is a pointer to a double
100  string        the data is a pointer to a string
110  boolean       the data is a boolean
```

`null` was the **null pointer** — the machine word zero. Its low bits are
`000`, which is the tag for object. `typeof` read the tag, saw `000`, and
answered `"object"`.

Nobody decided null was an object. The tag was simply indistinguishable.

```javascript
console.log(typeof null);
console.log(typeof undefined);
console.log(typeof 0);
console.log(typeof "");
console.log(typeof false);
```

```output
object
undefined
number
string
boolean
```

`undefined` escaped because it was represented by a different sentinel value
rather than by zero.

## Why it cannot be fixed

A proposal to make `typeof null` return `"null"` was put to the committee and
rejected. The reason is concrete rather than philosophical:

```javascript
// Code of this shape exists in an unknown amount of the web
const looksLikeAnObject = (value) => typeof value === "object";

console.log(looksLikeAnObject(null));
console.log(looksLikeAnObject({}));

// A null-safe version people actually write
const isRealObject = (value) => typeof value === "object" && value !== null;

console.log(isRealObject(null), isRealObject({}), isRealObject([]));
```

```output
true
true
false true true
```

The first function returns `true` for `null` today. Changing `typeof` would
flip that, silently, in code nobody can audit. JavaScript's compatibility rule
is that old pages must keep working, so the wart stays.

## What typeof actually gets wrong

```javascript
const values = [
  ["null", null],
  ["array", []],
  ["date", new Date(0)],
  ["regex", /x/],
  ["Map", new Map()],
  ["object", {}],
  ["function", () => {}],
  ["class", class A {}],
  ["NaN", NaN],
];

for (const [label, value] of values) {
  console.log(`${label.padEnd(9)} typeof: ${String(typeof value).padEnd(9)} toString: ${Object.prototype.toString.call(value)}`);
}
```

```output
null      typeof: object    toString: [object Null]
array     typeof: object    toString: [object Array]
date      typeof: object    toString: [object Date]
regex     typeof: object    toString: [object RegExp]
Map       typeof: object    toString: [object Map]
object    typeof: object    toString: [object Object]
function  typeof: function  toString: [object Function]
class     typeof: function  toString: [object Function]
NaN       typeof: number    toString: [object Number]
```

`typeof` collapses six genuinely different things into `"object"`. The null
case is the famous one, but the array case causes more bugs in practice.

Note the last two rows as well: a `class` is a function, and `NaN` is a
number. Neither is a mistake — both are the specification working as designed
— but both surprise people.

## The three checks that work

```javascript
console.log("null:   ", null === null);

console.log("array:  ", Array.isArray([]), Array.isArray({}));

const typeOf = (value) =>
  Object.prototype.toString.call(value).slice(8, -1).toLowerCase();

for (const value of [null, undefined, [], {}, new Date(0), /x/, 1, "s", new Map()]) {
  console.log("  ", typeOf(value));
}
```

```output
null:    true
array:   true false
   null
   undefined
   array
   object
   date
   regexp
   number
   string
   map
```

Three tools, in order of preference:

1. **`value === null`** for null. Exact, unfoolable, shortest.
2. **`Array.isArray(value)`** for arrays. It even works across iframes, where
   `instanceof Array` does not.
3. **`Object.prototype.toString.call(value)`** when you need a general answer.
   The `.slice(8, -1)` trims `[object ` and `]`.

## The guard you will write most often

```javascript
const isPlainObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Values are labelled rather than printed: a Date renders in the machine's
// own timezone, which would make this example's output differ per reader.
const samples = [
  ["null", null],
  ["[]", []],
  ["{}", {}],
  ['"s"', "s"],
  ["1", 1],
  ["undefined", undefined],
  ["new Date(0)", new Date(0)],
];

for (const [label, value] of samples) {
  console.log(`${label.padEnd(12)} ${isPlainObject(value)}`);
}
```

```output
null         false
[]           false
{}           true
"s"          false
1            false
undefined    false
new Date(0)  true
```

Note the last row: a `Date` passes `typeof === "object"`, is not `null`, and
is not an array — so this guard calls it a plain object. So does a `Map`, a
`RegExp` and an instance of any class you wrote.

There is no single correct answer here, only the one that fits what you are
about to do. If you are about to spread the value into a new object, a `Date`
failing that test matters; if you are only checking it is not a primitive, it
does not.

## Optional chaining makes most of this unnecessary

```javascript
const config = null;

console.log(config?.timeout);
console.log(config?.timeout ?? 30);
console.log(config?.nested?.deep?.value ?? "absent");

const maybe = { nested: { deep: { value: 7 } } };
console.log(maybe?.nested?.deep?.value ?? "absent");
```

```output
undefined
30
absent
7
```

In modern code you rarely need to ask *what type is this* — you need to know
whether you can read a property, and `?.` answers that for both `null` and
`undefined` at once. Reach for a type check only when the two cases must be
handled differently.

:::keypoints
- `typeof null === "object"` is a 1995 implementation bug, kept for compatibility.
- The low bits of a value tagged its type, and the null pointer was all zeros.
- A fix was proposed and rejected, because too much code depends on the behaviour.
- Test with `value === null`, never with `typeof`.
- It is why `typeof x === "object"` needs a `x !== null` guard beside it.
:::
