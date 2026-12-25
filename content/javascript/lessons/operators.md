---
title: JavaScript operators
description: Arithmetic, comparison and logic in JavaScript, why === is the only equality worth using, and what the ?? and ?. operators replace.
kind: lesson
track: javascript
block: A · Getting started
order: 6
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Use === and !== always, never == . Use && and || for logic, ?? when only null and undefined should trigger the fallback, and ?. to read a property that may not be there.
faq:
  - question: Why is == bad?
    answer: Because it converts the operands first, with rules nobody remembers — "" == 0 and "0" == false are both true, while "" == "0" is false. === compares without converting and has no surprises.
  - question: What is the difference between || and ??
    answer: || falls back on any falsy value, so 0 and "" trigger it. ?? falls back only on null and undefined, which is what you usually mean for a setting that may legitimately be zero.
  - question: What does ?. actually do?
    answer: It stops the chain and returns undefined if the value before it is null or undefined, instead of throwing. user?.address?.city is the whole of what an if-chain used to do.
  - question: Is ** the same as Math.pow?
    answer: Yes for ordinary use — 2 ** 10 and Math.pow(2, 10) both give 1024. The operator is newer and reads better in expressions.
---

**The ones that matter**

| Operator | Means | Note |
| --- | --- | --- |
| `===` / `!==` | Equal, no conversion | **Always use these** |
| `==` / `!=` | Equal, with conversion | Never use these |
| `&&` / `\|\|` | And / or | Return an **operand**, not a boolean |
| `??` | Fallback for `null`/`undefined` **only** | Use for numeric defaults |
| `?.` | Read a property that may not be there | `user?.address?.city` |
| `%` | Remainder | Keeps the sign of the left side |

## Arithmetic

```javascript
console.log(7 + 2, 7 - 2, 7 * 2);
console.log(7 / 2);                 // always a float: no integer division
console.log(Math.trunc(7 / 2), Math.floor(-7 / 2));
console.log(7 % 2, -7 % 2);         // remainder keeps the sign of the left side
console.log(2 ** 10);

let n = 5;
n += 3; n -= 1; n *= 2; n++;
console.log(n);
```

```output
9 5 14
3.5
3 -4
1 -1
1024
15
```

Two differences from Python worth noting now: there is no `//`, so use
`Math.trunc` or `Math.floor`; and `%` keeps the sign of the left operand, so
`-7 % 2` is `-1` rather than `1`.

## Comparison — and why === only

```javascript
console.log(3 < 5, 3 === 3, 3 !== 4);
console.log("apple" < "banana");

console.log(1 == "1");              // converts, then compares
console.log(1 === "1");             // no conversion
console.log("" == 0, "0" == false, "" == "0");
console.log(null == undefined, null === undefined);
```

```output
true true true
true
true
false
true true false
true false
```

Look at that third group: `"" == 0` is true, `"0" == false` is true, and
`"" == "0"` is false. The rules are consistent but nobody holds them in their
head, which is why every style guide says `===`.

The one accepted exception is `value == null`, which is true for both `null`
and `undefined` and is occasionally written deliberately.

## Logic

```javascript
console.log(true && false, true || false, !true);

// && and || return an operand, not a boolean
console.log(0 || "fallback");
console.log("given" || "fallback");
console.log("a" && "b");
console.log(null && "never evaluated");
```

```output
false true false
fallback
given
b
null
```

`||` returns the first truthy operand, `&&` the first falsy one — otherwise the
last one looked at. Both **short-circuit**, which is what makes this safe:

```javascript
const items = [];
if (items.length > 0 && items[0].name === "x") {
  console.log("never");
}
console.log("no error: the right side was never evaluated");
```

```output
no error: the right side was never evaluated
```

## Why it works — truthiness, and the two modern operators

Exactly eight values are falsy: `false`, `0`, `-0`, `0n`, `""`, `null`,
`undefined`, `NaN`. Everything else is truthy — including `"0"`, `"false"`,
`[]` and `{}`.

```javascript
console.log(Boolean(""), Boolean("0"), Boolean([]), Boolean({}), Boolean(0));
```

```output
false true true true false
```

`[]` being truthy is the one that catches people: `if (items)` is true for an
empty array. Test `items.length` instead.

That truthiness rule is also why `||` is the wrong default for numbers, and why
`??` exists:

```javascript
const settings = { timeout: 0, retries: null };

console.log(settings.timeout || 30);    // 0 is falsy, so the default wins
console.log(settings.timeout ?? 30);    // 0 is a real value, so it stays
console.log(settings.retries ?? 3);     // null does trigger the fallback
console.log(settings.missing ?? 3);
```

```output
30
0
3
3
```

A deliberate `0` became `30` with `||`. `??` falls back only for `null` and
`undefined`, which is almost always what a default means.

The partner operator is `?.`, which stops a chain instead of throwing:

```javascript
const user = { name: "ana" };

console.log(user.address?.city);
console.log(user.address?.city ?? "unknown");
console.log(user.greet?.());             // calling a method that may not exist

try {
  console.log(user.address.city);        // without ?.
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
undefined
unknown
undefined
TypeError: Cannot read properties of undefined (reading 'city')
```

That last message is the most common runtime error in all of JavaScript, and
`?.` is the one-character fix.

## Precedence

```javascript
console.log(2 + 3 * 4);
console.log((2 + 3) * 4);
console.log(true || false && false);     // && binds tighter than ||
console.log(!0 === true);
```

```output
14
20
true
true
```

The order: `**`, then `* / %`, then `+ -`, then comparisons, then `&&`, then
`||` and `??`. Mixing `??` with `||` or `&&` without brackets is a syntax error
on purpose — the language refuses to guess.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using `==` | Silent conversion, surprising results | `===`, always |
| `\|\|` for a numeric default | A real `0` is replaced | `??` |
| `if (items)` for an empty array | Arrays are **always** truthy | `if (items.length)` |
| Expecting `%` to be positive | `-7 % 2` is `-1` | `((n % m) + m) % m` |

## Practice

```javascript
const config = { volume: 0, name: "" };
console.log(config.volume || 50, config.volume ?? 50);
console.log(config.name || "anon", config.name ?? "anon");
```

<details><summary>Answer</summary>

`50 0` then `anon ""` — printed as `anon` and an empty string. `||` replaced
both the zero and the empty string; `??` kept both, because neither is `null`
or `undefined`. Which you want depends on whether an empty value is legitimate.

</details>

:::keypoints
- `===` compares without converting; `==` converts first and is never worth it.
- `&&` and `||` return one of their operands and short-circuit.
- `||` falls back on any falsy value; `??` falls back only on `null` and `undefined`.
- Every array and object is truthy, including `[]` and `{}` — check `.length`.
- `?.` stops a lookup safely instead of throwing on `undefined`.
:::
