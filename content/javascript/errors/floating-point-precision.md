---
title: "Why 0.1 + 0.2 is not 0.3"
description: What binary floating point can and cannot represent, why toFixed rounds the wrong way, and how to handle money without losing a cent.
kind: error
track: javascript
slug: floating-point-precision
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: JavaScript numbers are binary fractions, and 0.1 has no exact binary form — just as one third has no exact decimal form. The sum is very slightly off, so compare with a tolerance and store money in whole cents.
related:
  - nan
  - sort-wrong-order
faq:
  - question: Is this a bug in JavaScript?
    answer: No. It is how the IEEE 754 double-precision format works, and Python, Java, C and almost every other language give the same answer. Languages that appear not to are rounding the result before printing it.
  - question: How should I compare two decimals?
    answer: Compare the difference against a small tolerance, or round both to the precision you care about. Never compare the raw values with the triple equals.
  - question: What should I use for money?
    answer: Whole cents in an ordinary number, or BigInt for very large amounts. Format for display with Intl.NumberFormat, and do every calculation in integers.
  - question: Why does toFixed sometimes round down when it should round up?
    answer: Because it rounds the stored binary value, not the decimal you typed. 1.005 is stored slightly below 1.005, so toFixed(2) gives 1.00.
---

```javascript app.js
console.log(0.1 + 0.2);
console.log(0.1 + 0.2 === 0.3);
```

```output
0.30000000000000004
false
```

Nothing is broken. `0.1` cannot be written exactly in binary, so the sum of two
approximations is slightly off the third approximation.

**At a glance**

| | |
| --- | --- |
| Why | Every JavaScript number is a binary float; `0.1` has no exact binary form |
| Is it a bug | No — every IEEE-754 language does this |
| Comparing | [A tolerance, not `===`](#comparing-properly) |
| Money | [Whole cents, as integers](#money-use-whole-cents) |
| Displaying | [`Intl.NumberFormat`](#formatting-for-a-reader) |
| Very large integers | [`BigInt`](#when-a-number-is-too-large-not-too-precise) |

## Why, in one output

```javascript
console.log((0.1).toFixed(20));
console.log((0.2).toFixed(20));
console.log((0.3).toFixed(20));
console.log((0.1 + 0.2).toFixed(20));
console.log(0.1 + 0.2 - 0.3);
```

```output
0.10000000000000000555
0.20000000000000001110
0.29999999999999998890
0.30000000000000004441
5.551115123125783e-17
```

The stored value of `0.1` is a little **above** a tenth and the stored value of
`0.3` is a little **below** three tenths. The gap at the end is about five
hundredths of a quadrillionth — far too small to matter, and far too large to
be zero.

This is the same situation as writing one third as `0.333…` in decimal. Base
ten cannot write a third exactly; base two cannot write a tenth exactly. The
only fractions a binary format can hold exactly are those whose denominator is
a power of two.

```javascript
// Compare what you wrote with the number that was actually stored.
const storedExactly = (literal) => Number(literal).toFixed(20).replace(/0+$/, "") === literal;

for (const literal of ["0.5", "0.25", "0.125", "0.75", "0.1", "0.2", "0.3", "1.5", "2.675"]) {
  console.log(`${literal.padEnd(6)} stored exactly: ${storedExactly(literal)}`);
}
```

```output
0.5    stored exactly: true
0.25   stored exactly: true
0.125  stored exactly: true
0.75   stored exactly: true
0.1    stored exactly: false
0.2    stored exactly: false
0.3    stored exactly: false
1.5    stored exactly: true
2.675  stored exactly: false
```

Halves, quarters and eighths are exact. Tenths are not, which is why money in
decimal is where this bites hardest.

## Comparing properly

```javascript
const close = (a, b, tolerance = Number.EPSILON * 8) => Math.abs(a - b) < tolerance;

console.log("strict equality:", 0.1 + 0.2 === 0.3);
console.log("with a tolerance:", close(0.1 + 0.2, 0.3));
console.log("rounded to 2 places:", Number((0.1 + 0.2).toFixed(2)) === 0.3);
console.log("Number.EPSILON:", Number.EPSILON);
console.log("big numbers need a relative tolerance:", close(1e9 + 0.1 + 0.2, 1e9 + 0.3));
```

```output
strict equality: false
with a tolerance: true
rounded to 2 places: true
Number.EPSILON: 2.220446049250313e-16
big numbers need a relative tolerance: false
```

That last line is the catch with a fixed tolerance. `Number.EPSILON` is the gap
between 1 and the next representable number — the gap near a billion is much
larger, so an absolute tolerance fails there. Scale it:

```javascript
const closeRelative = (a, b, factor = 8) =>
  Math.abs(a - b) <= Number.EPSILON * factor * Math.max(Math.abs(a), Math.abs(b), 1);

console.log(closeRelative(0.1 + 0.2, 0.3));
console.log(closeRelative(1e9 + 0.1 + 0.2, 1e9 + 0.3));
console.log(closeRelative(1, 2));
```

```output
true
true
false
```

## toFixed rounds the stored value

```javascript
for (const n of [1.005, 2.675, 1.015, 8.575, 1.045]) {
  console.log(`${n}.toFixed(2) = ${n.toFixed(2)}   stored as ${n.toFixed(20).slice(0, 10)}`);
}
```

```output
1.005.toFixed(2) = 1.00   stored as 1.00499999
2.675.toFixed(2) = 2.67   stored as 2.67499999
1.015.toFixed(2) = 1.01   stored as 1.01499999
8.575.toFixed(2) = 8.57   stored as 8.57499999
1.045.toFixed(2) = 1.04   stored as 1.04499999
```

Every one of them rounded *down*, and every one of them is stored a hair below
the value you typed. `toFixed` is behaving correctly on the number it actually
has. If you need half-up rounding on the decimal you wrote, you cannot start
from a float.

## Money: use whole cents

```javascript
const cents = (amount) => Math.round(amount * 100);
const money = (c) => (c / 100).toFixed(2);

const prices = [4.35, 1.1, 2.2];

const floatTotal = prices.reduce((a, b) => a + b, 0);
const centTotal = prices.map(cents).reduce((a, b) => a + b, 0);

console.log("adding floats:", floatTotal);
console.log("adding cents: ", centTotal, "->", money(centTotal));
console.log("equal?", floatTotal === centTotal / 100);

const withTax = Math.round(centTotal * 1.2);
console.log("plus 20% tax:", money(withTax));

const perPerson = Math.floor(centTotal / 4);
const remainder = centTotal - perPerson * 4;
console.log(`split four ways: ${money(perPerson)} each, ${remainder} cent(s) left over`);
```

```output
adding floats: 7.6499999999999995
adding cents:  765 -> 7.65
equal? false
plus 20% tax: 9.18
split four ways: 1.91 each, 1 cent(s) left over
```

Integers add exactly, so the total is right the first time. The last two lines
are why this matters beyond tidiness: a split has to account for the leftover
cents explicitly, and a float total hides the fact that there are any.

## Formatting for a reader

```javascript
const amount = 1234567.891;

// Intl puts a non-breaking space between the number and the symbol in some
// locales. Make it visible so the output below is honest about what is there.
const nbsp = String.fromCharCode(160);
const show = (text) => text.split(nbsp).join("[nbsp]");

const formats = [
  ["en-US USD", { style: "currency", currency: "USD" }],
  ["de-DE EUR", { style: "currency", currency: "EUR" }],
  ["ja-JP JPY", { style: "currency", currency: "JPY" }],
  ["en-IN plain", { maximumFractionDigits: 2 }],
  ["en-US compact", { notation: "compact" }],
];

for (const [label, options] of formats) {
  const locale = label.split(" ")[0];
  console.log(`${label.padEnd(14)} ${show(new Intl.NumberFormat(locale, options).format(amount))}`);
}
```

```output
en-US USD      $1,234,567.89
de-DE EUR      1.234.567,89[nbsp]€
ja-JP JPY      ￥1,234,568
en-IN plain    12,34,567.89
en-US compact  1.2M
```

`Intl.NumberFormat` handles the separator, the symbol position, the number of
decimal places a currency actually uses, and grouping conventions that differ
by region — note that Japanese yen has no minor unit, so it rounded to a whole
number, and `en-IN` groups the digits as 12,34,567 rather than 1,234,567.

The `[nbsp]` marker is a real character, U+00A0, that `Intl` inserts so the
amount never wraps away from its symbol. It is worth knowing about because a
test comparing against `"1.234.567,89 €"` typed with an ordinary space will
fail for no visible reason.

## When a number is too large, not too precise

```javascript
console.log(Number.MAX_SAFE_INTEGER);
console.log(9007199254740992 === 9007199254740993);
console.log(9007199254740992 + 1, 9007199254740992 + 2);

console.log(9007199254740993n + 1n);
console.log(BigInt(Number.MAX_SAFE_INTEGER) * 2n);

try {
  console.log(1n + 1);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
9007199254740991
true
9007199254740992 9007199254740994
9007199254740994n
18014398509481982n
TypeError: Cannot mix BigInt and other types, use explicit conversions
```

Above `Number.MAX_SAFE_INTEGER` whole numbers start skipping, and two different
integers can compare as equal. `BigInt` is exact at any size — the price is
that it cannot be mixed with ordinary numbers and has no fractions.

A database id arriving as a 19-digit number in JSON is the usual way this
appears: `JSON.parse` silently rounds it. Ask for ids as strings.

## How to fix it, in 20 seconds

1. Comparing decimals? Use a tolerance, or round both sides first.
2. Handling money? Convert to whole cents at the edge, calculate in integers,
   and format with `Intl.NumberFormat`.
3. Need half-up rounding of a decimal you typed? Multiply, `Math.round`, then
   divide — and accept that the input was already approximate.
4. Working with ids or counts above 9,007,199,254,740,991? Use `BigInt`, or
   keep them as strings.
5. Never use `toFixed` for anything but display.

:::keypoints
- One tenth cannot be written exactly in binary, just as a third cannot in decimal.
- Never compare floats with `===`; compare the difference against a small tolerance.
- `toFixed` rounds the stored value, so it can surprise you at the halfway point.
- For money, store whole cents as integers and divide only when displaying.
- Above `Number.MAX_SAFE_INTEGER` the problem is size, not precision — use `BigInt`.
:::
