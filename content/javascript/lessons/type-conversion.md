---
title: Type conversion and coercion
description: How to convert deliberately, what JavaScript converts behind your back, and the four coercion results worth memorising.
kind: lesson
track: javascript
block: A · Getting started
order: 8
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Convert with Number(), String() and Boolean(). JavaScript also converts on its own when you mix types — that is coercion, and it is behind most of the language's strange reputation. Knowing the four rules removes the strangeness.
faq:
  - question: What is the difference between conversion and coercion?
    answer: Conversion is you asking — Number("5"). Coercion is the engine doing it because you mixed types, as in "5" * 2. The rules are the same; only who started it differs.
  - question: Number or parseInt?
    answer: Number() rejects anything that is not entirely a number, which is usually what you want for a form field. parseInt reads from the start and stops, so parseInt("12px") is 12 — useful for CSS values, dangerous for validation.
  - question: Why is Number("") zero?
    answer: Because the specification says an empty string converts to 0. It means a blank field passes a naive isNaN check, so test for emptiness before converting.
  - question: Why does [] + {} give a string?
    answer: Because + with an object converts both sides to primitives, and an empty array becomes an empty string. It is a curiosity rather than something you will write, but it explains the puzzle screenshots.
---

## Converting deliberately

```javascript
console.log(Number("42"), Number("3.5"), Number(""), Number("  7  "));
console.log(Number("abc"), Number(null), Number(undefined), Number(true));
console.log(String(42), String(null), String([1, 2]), String({}));
console.log(Boolean(""), Boolean("0"), Boolean(0), Boolean([]));
```

```output
42 3.5 0 7
NaN 0 NaN 1
42 null 1,2 [object Object]
false true false true
```

Four of those are worth keeping in your head: `Number("")` is `0`,
`Number(null)` is `0`, `Number(undefined)` is `NaN`, and `Boolean([])` is
`true`.

## Number versus parseInt

```javascript
console.log(Number("12px"), parseInt("12px"), parseFloat("3.5rem"));
console.log(Number("12.9"), parseInt("12.9"));
console.log(parseInt(""), Number(""));
console.log(parseInt("0.00000006"));     // reads "0" then stops at e-notation
```

```output
NaN 12 3.5
12.9 12
NaN 0
0
```

`parseInt` reads from the left and stops at the first character it cannot use.
That is right for `"12px"` from a stylesheet and wrong for validating a form,
where `"12abc"` should be rejected rather than quietly accepted as `12`.

## Why it works — coercion has four rules

When you mix types, the engine converts for you. Almost everything surprising
follows from four rules.

**1. `+` prefers strings.** If either side is a string, the other becomes one:

```javascript
console.log(1 + "2", "2" + 1, 1 + 2 + "3", "1" + 2 + 3);
```

```output
12 21 33 123
```

`1 + 2 + "3"` is `33` because the numbers add first, left to right, and then
meet the string. `"1" + 2 + 3` is `123` because the string is first.

**2. Every other arithmetic operator prefers numbers:**

```javascript
console.log("6" * "2", "6" - 2, "6" / "2", "a" * 2);
```

```output
12 4 3 NaN
```

This is why `"7" * 2` works and `"7" + 2` does not do what you want.

**3. Comparisons convert, except `===`:**

```javascript
console.log("10" > 9, "10" > "9");
console.log(null >= 0, null > 0, null == 0);
```

```output
true false
true false false
```

Line one: the first compares numbers, the second compares **strings**, where
`"9"` sorts after `"1"`. Line two is the inconsistency people quote: `>=`
converts `null` to `0`, while `==` has a special rule saying `null` equals only
`undefined`.

**4. Objects become primitives first:**

```javascript
console.log([] + []);                 // "" + "" 
console.log([1, 2] + [3]);            // "1,2" + "3"
console.log(typeof ([] + {}));
console.log([] == false);             // [] -> "" -> 0, false -> 0
```

```output

1,23
string
true
```

The first line prints nothing because the result is an empty string. These are
puzzles rather than code you would write, but the rule behind them is the same
one behind the useful cases.

## The conversion you should write

```javascript
const toNumber = (raw) => {
  const text = String(raw).trim();
  if (text === "") return null;
  const value = Number(text);
  return Number.isNaN(value) ? null : value;
};

console.log(toNumber("42"), toNumber("3.5"), toNumber(""), toNumber("abc"), toNumber("12px"));
```

```output
42 3.5 null null null
```

Explicit, rejects partial numbers, and separates "blank" from "not a number" if
you want to treat them differently.

## Common mistakes

**`isNaN` instead of `Number.isNaN`.** The global one converts first, so
`isNaN("")` is `false`.

**`parseInt` for validation.** It accepts `"12abc"`.

**Forgetting `parseInt`'s radix in old code.** Modern engines default to 10,
but `parseInt(value, 10)` is still what you will see in older style guides.

**Relying on `+` with mixed types.** Convert, or use a template literal.

## Practice

```javascript
console.log("5" - - "2");
console.log(true + true, "b" + "a" + +"a" + "a");
```

<details><summary>Answer</summary>

`7`, then `2 baNaNa`. The first is a double negative: `-"2"` is `-2`, and
subtracting a negative adds. The second is the famous one — `+"a"` is `NaN`,
which becomes the string `"NaN"` when joined. Both follow directly from the
four rules; neither is code you should write.

</details>
