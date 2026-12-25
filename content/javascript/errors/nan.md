---
title: "Why my result is NaN"
description: Where NaN comes from, why it is a number, why it is not equal to itself, and how to catch the bad value at the point it enters your program.
kind: error
track: javascript
slug: nan
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: NaN means an arithmetic operation had no numeric answer, almost always because a string that was not a number went into it. It spreads through every calculation it touches, so find where it entered rather than where it printed.
related:
  - floating-point-precision
  - x-is-not-a-function
faq:
  - question: Why is typeof NaN "number"?
    answer: Because NaN is a value of the number type, defined by the floating-point standard to represent a result that is not a real number. It is a number in the type sense and not a number in the value sense.
  - question: Why is NaN not equal to itself?
    answer: Because the standard requires every comparison involving NaN to be false. Use Number.isNaN to test for it, never === NaN.
  - question: What is the difference between isNaN and Number.isNaN?
    answer: isNaN converts its argument to a number first, so isNaN("abc") is true and isNaN("") is false. Number.isNaN asks only whether the value already is NaN. Use Number.isNaN.
  - question: What happens to NaN in JSON?
    answer: JSON has no NaN, so JSON.stringify writes null. A value silently becomes null on its way to the server, which is why validating before sending matters.
---

```javascript app.js
const quantity = "two";
console.log(10 * Number(quantity));
```

```output
NaN
```

No error, no warning, no line number. `NaN` is a value, so it travels until
something notices.

**At a glance**

| | |
| --- | --- |
| What it is | A `number` meaning "not a representable number" |
| `typeof NaN` | `"number"` |
| `NaN === NaN` | `false` — it is not equal to itself |
| How to test | `Number.isNaN(x)`, **never** the global `isNaN` |
| What it does | [Spreads through every later calculation](#it-spreads) |
| In JSON | Becomes `null`, silently |

## Where it comes from

```javascript
const sources = [
  ["Number of a non-number", Number("abc")],
  ["parseInt of a word", parseInt("abc", 10)],
  ["arithmetic on undefined", undefined + 1],
  ["a missing object key", { a: 1 }.b * 2],
  ["zero divided by zero", 0 / 0],
  ["square root of a negative", Math.sqrt(-1)],
  ["infinity minus infinity", Infinity - Infinity],
  ["multiplying a string", "5" * "a"],
];

for (const [label, value] of sources) {
  console.log(`${label}: ${value}`);
}
```

```output
Number of a non-number: NaN
parseInt of a word: NaN
arithmetic on undefined: NaN
a missing object key: NaN
zero divided by zero: NaN
square root of a negative: NaN
infinity minus infinity: NaN
multiplying a string: NaN
```

In real code the first four are almost everything. A form field, a CSV column
or a JSON field arrives as a string, and nobody checked it.

## It is a number, and it is not equal to itself

```javascript
console.log(typeof NaN);
console.log(NaN === NaN, NaN == NaN, NaN !== NaN);
console.log(Number.isNaN(NaN), Object.is(NaN, NaN));
console.log([NaN].includes(NaN), [NaN].indexOf(NaN));
console.log(new Set([NaN, NaN]).size);
```

```output
number
false false true
true true
true -1
1
```

Three different answers to "is this NaN" in one output. `===` says no.
`includes` says yes, because it uses SameValueZero. `indexOf` says no, because
it uses strict equality. And a `Set` treats two `NaN`s as the same value, so it
keeps only one.

This is not trivia — it is why `array.indexOf(NaN)` can never find anything and
`array.includes(NaN)` can.

## isNaN is not Number.isNaN

```javascript
const values = [
  ['"abc"', "abc"],
  ['""', ""],
  ['"  "', "  "],
  ['"12"', "12"],
  ["null", null],
  ["undefined", undefined],
  ["[]", []],
  ["[1]", [1]],
  ["{}", {}],
  ["true", true],
  ["NaN", NaN],
];

console.log("value".padEnd(12), "isNaN".padEnd(7), "Number.isNaN".padEnd(13), "Number()");
for (const [label, value] of values) {
  console.log(
    label.padEnd(12),
    String(isNaN(value)).padEnd(7),
    String(Number.isNaN(value)).padEnd(13),
    String(Number(value)),
  );
}
```

```output
value        isNaN   Number.isNaN  Number()
"abc"        true    false         NaN
""           false   false         0
"  "         false   false         0
"12"         false   false         12
null         false   false         0
undefined    true    false         NaN
[]           false   false         0
[1]          false   false         1
{}           true    false         NaN
true         false   false         1
NaN          true    true          NaN
```

The `isNaN` column is really the `Number()` column: it converts first, so it
answers "would this become NaN", which is a different question.

The rest of that table is a list of silent conversions worth memorising. The
empty string, a whitespace string, `null` and an empty array all become `0`.
`undefined` and `{}` become `NaN`. `[1]` becomes `1`, because a one-element
array stringifies to its only element.

Use `Number.isNaN` to ask about a value, and `Number.isFinite` to ask whether a
value is usable in arithmetic.

## It spreads

```javascript
const readings = [12, 15, Number("n/a"), 18];

const total = readings.reduce((a, b) => a + b, 0);
console.log("total:", total, "average:", total / readings.length);
console.log("max:", Math.max(...readings));
console.log("sorted:", [...readings].sort((a, b) => a - b));
console.log("rounded:", Math.round(NaN), "absolute:", Math.abs(NaN));
console.log("comparisons:", NaN > 1, NaN < 1, NaN === 1);
```

```output
total: NaN average: NaN
max: NaN
sorted: [ 12, 15, NaN, 18 ]
rounded: NaN absolute: NaN
comparisons: false false false
```

One bad reading out of four and every derived number is `NaN`. The sort is
worse than wrong — it silently did nothing useful, because every comparison
with `NaN` returns `false`.

## It disappears into JSON

```javascript
const measurement = { label: "temp", value: NaN, limit: Infinity };

console.log(JSON.stringify(measurement));
console.log(JSON.parse(JSON.stringify(measurement)));
console.log(`template: ${NaN}`);
console.log("concatenated: " + NaN);
```

```output
{"label":"temp","value":null,"limit":null}
{ label: 'temp', value: null, limit: null }
template: NaN
concatenated: NaN
```

JSON has no `NaN` and no `Infinity`, so both become `null` on the way out. The
server receives a null where you sent a broken number, and the two mean quite
different things.

## Catching it where it enters

```javascript
const toNumber = (value, field) => {
  const text = typeof value === "string" ? value.trim() : value;
  if (text === "" || text === null || text === undefined) {
    throw new RangeError(`${field}: ${JSON.stringify(value)} is empty, not a number`);
  }
  const n = Number(text);
  if (!Number.isFinite(n)) {
    throw new RangeError(`${field}: ${JSON.stringify(value)} is not a usable number`);
  }
  return n;
};

const rows = [
  { qty: "3", price: "9.99" },
  { qty: "two", price: "9.99" },
  { qty: "3", price: "" },
];

for (const row of rows) {
  try {
    console.log("line total:", toNumber(row.qty, "qty") * toNumber(row.price, "price"));
  } catch (error) {
    console.log(error.message);
  }
}
```

```output
line total: 29.97
qty: "two" is not a usable number
price: "" is empty, not a number
```

Each message names the field and shows the offending value. Compare that with a
`NaN` appearing in a total three functions later with nothing to identify it.

The empty-string check on the first line is not decoration. `Number("")` is
`0`, which is perfectly finite, so `Number.isFinite` would have **passed** it
and the row would have produced a line total of zero. That is a worse outcome
than `NaN`: a wrong number that looks like a right one. Any validator that
accepts text has to reject empty input explicitly, before converting.

## Guarding a calculation

```javascript
const sum = (values) => values.reduce((a, b) => a + b, 0);

const readings = [12, 15, Number("n/a"), 18];
const clean = readings.filter(Number.isFinite);

console.log("all readings:", sum(readings));
console.log("finite only:", sum(clean), `(${clean.length} of ${readings.length} usable)`);
console.log("with a default:", sum(readings.map((n) => (Number.isFinite(n) ? n : 0))));
```

```output
all readings: NaN
finite only: 45 (3 of 4 usable)
with a default: 45
```

`filter(Number.isFinite)` is the shortest honest fix, and reporting how many
values it dropped is what stops it becoming a silent one. Substituting `0` gives
the same total here but quietly changes the average, so choose between them on
purpose rather than by habit.

## How to fix it, in 20 seconds

1. Print the inputs to the calculation, not the result.
2. The first one that is `NaN`, `undefined` or a string is the culprit.
3. Convert it explicitly with `Number()` where it enters your program, and
   reject it there with `Number.isFinite`.
4. Never test with `=== NaN`. Use `Number.isNaN`, or better `Number.isFinite`,
   which also rejects `Infinity`.

:::keypoints
- `NaN` is a number, and the only value not equal to itself.
- `Number.isNaN` does not convert; the global `isNaN` does and misleads.
- One `NaN` turns every later total into `NaN`, so catch it where it enters.
- `Number("")` is `0` and `Number(" ")` is `0` — empty input often looks valid.
- `JSON.stringify` turns it into `null`, hiding the problem downstream.
:::
