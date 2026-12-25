---
title: Equality and comparison
description: Why === is the only equality worth using, what == actually does, and how to compare objects and arrays by their contents.
kind: lesson
track: javascript
block: F · Objects and classes
order: 42
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Use === always. It compares without converting, so there are no surprises. Objects and arrays compare by identity, never by contents, which is why two identical-looking arrays are not equal.
faq:
  - question: Is == ever acceptable?
    answer: One case has a following — value == null, which is true for null and undefined and nothing else. Even there, many teams require === and an explicit check for both.
  - question: How do I compare two objects by contents?
    answer: Compare the fields you care about, or use a deep-equal helper. JSON.stringify works only if the key order matches, which makes it a trap rather than a solution.
  - question: Why is NaN not equal to itself?
    answer: Because the floating-point standard says so — NaN means "not a valid number", and two invalid results are not the same value. Use Number.isNaN or Object.is to detect it.
  - question: What is Object.is for?
    answer: Almost the same as === with two differences: it says NaN equals NaN, and it distinguishes 0 from -0. Use it when either of those matters, and === otherwise.
---

**Which comparison**

| Written | Compares | Verdict |
| --- | --- | --- |
| `===` | Value, **no** conversion | Always use this |
| `==` | Value, after converting | Never |
| `Object.is` | Like `===`, but `NaN` equals `NaN` | For `NaN` and `-0` |
| `===` on objects | **Identity**, never contents | Compare fields yourself |

The three odd values: `NaN` is not equal to itself, `0 === -0` is `true`, and
`null == undefined` is `true` while `null === undefined` is `false`.

## === and the three odd values

```javascript
console.log(1 === 1, "a" === "a", true === true);
console.log(NaN === NaN);
console.log(0 === -0, Object.is(0, -0), Object.is(NaN, NaN));
console.log(null === undefined, null == undefined);
```

```output
true true true
false
true false true
false true
```

`NaN` is the only value in the language not equal to itself.

## Why it works — == converts first

```javascript
const pairs = [
  [1, "1"],
  [0, ""],
  [0, "0"],
  ["", "0"],
  [0, false],
  ["0", false],
  [null, 0],
  [null, undefined],
  [[], false],
  [[1], 1],
];

for (const [a, b] of pairs) {
  console.log(`${JSON.stringify(a)} == ${JSON.stringify(b)}:`, a == b, "| === :", a === b);
}
```

```output
1 == "1": true | === : false
0 == "": true | === : false
0 == "0": true | === : false
"" == "0": false | === : false
0 == false: true | === : false
"0" == false: true | === : false
null == 0: false | === : false
null == undefined: true | === : false
[] == false: true | === : false
[1] == 1: true | === : false
```

Look at lines 2, 3 and 4 together: `0 == ""` and `0 == "0"` are both true, and
`"" == "0"` is false. Equality that is not transitive is not something anyone
can reason about, which is the whole argument for `===`.

And `[] == false` is true because the array converts to `""`, then to `0`. That
is four conversion steps to compare an array with a boolean.

The one defensible use:

```javascript
const check = (value) => value == null;
console.log([null, undefined, 0, "", false, NaN].map(check));
```

```output
[ true, true, false, false, false, false ]
```

`value == null` is a compact "is this null or undefined". Many style guides
still ban it; `value === null || value === undefined` says the same thing.

## Objects compare by identity

```javascript
console.log({ a: 1 } === { a: 1 });
console.log([1, 2] === [1, 2]);

const shared = { a: 1 };
const alias = shared;
console.log(shared === alias);

console.log([1, 2].toString() === [1, 2].toString());
```

```output
false
false
true
true
```

Two objects with identical contents are two objects. That last line works by
accident — `toString` on an array produces `"1,2"` — and breaks the moment the
values contain commas.

## Comparing contents properly

```javascript
const a = { name: "ana", tags: ["x"] };
const b = { name: "ana", tags: ["x"] };
const c = { tags: ["x"], name: "ana" };        // same data, different order

console.log(JSON.stringify(a) === JSON.stringify(b));
console.log(JSON.stringify(a) === JSON.stringify(c));

const deepEqual = (x, y) => {
  if (x === y) return true;
  if (typeof x !== "object" || typeof y !== "object" || x === null || y === null) return false;
  const keysX = Object.keys(x);
  const keysY = Object.keys(y);
  if (keysX.length !== keysY.length) return false;
  return keysX.every((key) => deepEqual(x[key], y[key]));
};

console.log(deepEqual(a, b), deepEqual(a, c), deepEqual(a, { name: "ravi", tags: ["x"] }));
```

```output
true
false
true true false
```

The JSON trick said two identical objects were different purely because their
keys were written in a different order. A real comparison does not care.

For anything beyond a small helper, use a library — correct deep equality has
to handle dates, maps, sets, cycles and `NaN`.

## Comparing arrays

```javascript
const same = (x, y) => x.length === y.length && x.every((value, i) => Object.is(value, y[i]));

console.log(same([1, 2], [1, 2]), same([1, 2], [2, 1]), same([NaN], [NaN]));
console.log([1, 2].includes(2), [NaN].includes(NaN), [NaN].indexOf(NaN));
```

```output
true false true
true true -1
```

`Object.is` inside the comparison is what makes `[NaN]` equal to `[NaN]` —
and it is the same reason `includes` finds `NaN` while `indexOf` does not.

## Sorting and relational comparison

```javascript
console.log("10" > 9, "10" > "9");
console.log([10, 9, 1].sort());
console.log([10, 9, 1].sort((a, b) => a - b));
console.log("a" < "B", "a".localeCompare("B"));
```

```output
true false
[ 1, 10, 9 ]
[ 1, 9, 10 ]
false -1
```

Relational operators convert to numbers **unless both sides are strings**, in
which case they compare character codes — which is why `"10" > "9"` is false
and why `sort` needs a comparator.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using `==` | Silent conversion, surprising results | `===` |
| `===` on objects expecting contents | Compares identity | Compare the fields that matter |
| `JSON.stringify` for deep equality | Key order breaks it | A real deep-equal, or compare fields |
| `indexOf` to find `NaN` | Never finds it | `includes`, or `findIndex` with `Object.is` |

## Practice

```javascript
console.log([] == ![]);
console.log([] === []);
console.log(Object.is(NaN, NaN), NaN === NaN);
```

<details><summary>Answer</summary>

`true`, `false`, `true false`. The first is the famous one: `![]` is `false`,
`[]` converts to `""` then `0`, `false` converts to `0`, and `0 == 0`. It is a
puzzle, not code — and `===` makes every line of it uninteresting.

</details>

:::keypoints
- `===` compares without converting — use it everywhere.
- Objects and arrays compare by identity, so equal contents are not equal values.
- `NaN` is not equal to itself; `Object.is` and `includes` handle it, `indexOf` does not.
- `null == undefined` is the one `==` behaviour worth having, and `??` gives it to you safely.
- For deep equality, compare the fields you care about rather than stringifying.
:::
