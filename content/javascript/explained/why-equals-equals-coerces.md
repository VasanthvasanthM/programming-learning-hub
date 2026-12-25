---
title: Why == coerces in JavaScript
description: The actual algorithm behind loose equality, run step by step, and why it makes an empty array equal to false but not to another empty array.
kind: concept
track: javascript
slug: why-equals-equals-coerces
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: When the two sides have different types, == converts them to a common type and compares the results. The conversions are specified exactly, and the result is an operator that is not transitive.
related:
  - equals-equals-vs-strict-equals
  - why-typeof-null-is-object
faq:
  - question: Is == always wrong?
    answer: No. `value == null` is a deliberate idiom that matches exactly null and undefined. Everywhere else prefer ===.
  - question: Why is [] == false true?
    answer: Both sides are converted to numbers. An empty array becomes the empty string and then 0; false becomes 0. So 0 == 0.
  - question: What does "not transitive" mean here?
    answer: That a == b and b == c does not imply a == c. "0" == 0 and 0 == "" are both true, but "0" == "" is false.
  - question: Does the same coercion happen in a switch?
    answer: No. switch uses strict equality, so a string case never matches a number. That difference catches people who rely on == elsewhere.
---

```javascript loose.js
console.log(0 == "");
console.log(0 == "0");
console.log("" == "0");
```

```output
true
true
false
```

Two things are each equal to a third, and not to each other. That is enough to
show `==` is not an equality relation in the mathematical sense.

**The rules, in order**

| Comparison | What `==` does |
| --- | --- |
| `null == undefined` | `true`, and nothing else equals either |
| number vs string | Converts the **string** to a number |
| boolean vs anything | Converts the **boolean** to a number first |
| object vs primitive | Converts the object to a primitive, then retries |
| Same types | Behaves exactly like `===` |

Four rules — but you have to remember all four, every time you read a `==`.

## The algorithm, in the order it runs

When the types already match, `==` behaves exactly like `===`. When they do
not, the specification applies these rules in order:

```text
1. null == undefined        -> true. No other value matches either of them.
2. number == string         -> convert the string to a number
3. boolean on either side   -> convert the boolean to a number
4. object == primitive      -> convert the object to a primitive
5. anything else            -> false
```

Every surprise below is one of those five lines.

```javascript
const pairs = [
  ["null == undefined", null == undefined],
  ["null == 0", null == 0],
  ["1 == '1'", 1 == "1"],
  ["true == 1", true == 1],
  ["true == '1'", true == "1"],
  ["true == 2", true == 2],
  ["[] == 0", [] == 0],
  ["[1] == 1", [1] == 1],
  ["[1,2] == '1,2'", [1, 2] == "1,2"],
  ["{} == '[object Object]'", {} == "[object Object]"],
];

for (const [label, result] of pairs) {
  console.log(`${label.padEnd(26)} ${result}`);
}
```

```output
null == undefined          true
null == 0                  false
1 == '1'                   true
true == 1                  true
true == '1'                true
true == 2                  false
[] == 0                    true
[1] == 1                   true
[1,2] == '1,2'             true
{} == '[object Object]'    true
```

`true == 2` being `false` is the clearest evidence that `==` is not asking
"is this truthy". `true` becomes the number `1`, and `1 == 2` is false — even
though `2` is truthy.

## Objects become primitives first

```javascript
console.log(JSON.stringify(String([])), JSON.stringify(String([1])), JSON.stringify(String([1, 2])));
console.log(JSON.stringify(String({})));

console.log(Number([]), Number([1]), Number([1, 2]));
console.log(Number(""), Number("0"), Number(" "));
```

```output
"" "1" "1,2"
"[object Object]"
0 1 NaN
0 0 0
```

`[]` turns into the **empty string**, which turns into `0`. That single chain
explains `[] == 0`, `[] == false` and `[] == ""`, all of which are true.

`[1,2]` becomes `"1,2"`, which is `NaN` as a number — so it equals the string
but not any number.

## The famous one

```javascript
console.log("[] == false:", [] == false);
console.log("Boolean([]):", Boolean([]));

if ([]) {
  console.log("  the if branch runs");
}
if ([] == false) {
  console.log("  and so does the == false branch");
}
```

```output
[] == false: true
Boolean([]): true
  the if branch runs
  and so does the == false branch
```

Both branches run, and they are not contradicting each other — they are
answering different questions.

`if ([])` asks "is this truthy", and every object is truthy, including an
empty array. `[] == false` does something else entirely: it converts **both
sides to numbers** and compares `0 == 0`. Neither side was ever asked whether
it was truthy.

## null is a special case on purpose

```javascript
console.log("null == undefined:", null == undefined);
console.log("null == 0:        ", null == 0);
console.log("null == false:    ", null == false);
console.log("null == '':       ", null == "");
console.log("null >= 0:        ", null >= 0);
console.log("null > 0:         ", null > 0);
```

```output
null == undefined: true
null == 0:         false
null == false:     false
null == '':        false
null >= 0:         true
null > 0:          false
```

`null` equals only `undefined` and itself under `==`. Rule 1 fires and stops
before any conversion happens.

But `null >= 0` is `true`, because **relational** operators are not `==`.
They convert to numbers with no special case for null, so `null` becomes `0`.
That is how `null` ends up "greater than or equal to zero" while not being
"equal to zero". There is nothing to learn from it except never to compare
`null` with `<` or `>`.

## NaN equals nothing, including itself

```javascript
console.log(NaN == NaN, NaN === NaN);
console.log(Number.isNaN(NaN), Object.is(NaN, NaN));
console.log([NaN].includes(NaN), [NaN].indexOf(NaN));
```

```output
false false
true true
true -1
```

`includes` finds it and `indexOf` does not, because they use different
equality algorithms — SameValueZero and strict equality respectively.

## The one good use of ==

```javascript
const check = (value) => (value == null ? "nullish" : "has a value");

const samples = [
  ["null", null],
  ["undefined", undefined],
  ["0", 0],
  ['""', ""],
  ["false", false],
  ["NaN", NaN],
  ["[]", []],
];

for (const [label, value] of samples) {
  console.log(label.padEnd(10), check(value));
}
```

```output
null       nullish
undefined  nullish
0          has a value
""         has a value
false      has a value
NaN        has a value
[]         has a value
```

`value == null` matches exactly `null` and `undefined` and nothing else. It is
shorter than `value === null || value === undefined`, every JavaScript reader
recognises it, and it is the only `==` worth writing on purpose.

## What to do instead

```javascript
const input = "42";

console.log(input === 42);
console.log(Number(input) === 42);
console.log(input === String(42));

console.log(Number("42abc"), Number(""), Number(null), Number(undefined));
console.log(Number.parseInt("42abc", 10));
```

```output
false
true
true
NaN 0 0 NaN
42
```

Convert explicitly, then compare strictly. The conversion becomes visible in
the code and you choose which direction it goes — which is the whole
difference between a readable comparison and a surprising one.

Note `Number("42abc")` is `NaN` while `parseInt("42abc", 10)` is `42`.
`Number` demands the whole string be a number; `parseInt` reads as far as it
can and stops. Pick deliberately.

:::keypoints
- `==` converts both sides to a common type using an exactly specified algorithm.
- It is not random, but it is four rules you must hold in your head to read the code.
- `"" == 0`, `"0" == false` and `[] == ""` are all `true` as a consequence.
- `null == undefined` is the only genuinely useful case.
- `===` costs nothing and removes the whole question.
:::
