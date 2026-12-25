---
title: Parameters and defaults
description: How arguments are matched, why a default fires only for undefined, and the options-object pattern that replaces four booleans.
kind: lesson
track: javascript
block: D · Functions
order: 24
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Parameters are filled by position, and any you do not pass are undefined. A default fires only for undefined, never for null or zero, and it is evaluated fresh on every call — unlike Python's.
faq:
  - question: What happens if I pass too few arguments?
    answer: Nothing throws. The missing ones are undefined, which usually produces NaN or a confusing error further down. Defaults or an explicit check are how you catch it early.
  - question: Is a mutable default dangerous like in Python?
    answer: No. A JavaScript default is evaluated on every call, so an array default gives each call its own new array. This is one place JavaScript is simply better behaved.
  - question: How do I make an argument required?
    answer: Give it a default that throws — a small helper function called from the default position runs only when the argument is missing.
  - question: Should I use an options object?
    answer: Once you have three or more parameters, or any boolean. Named options at the call site are readable; a row of true and false is not.
---

:::syntax
```javascript
function f(required, optional = "default", ...rest) {}
function g({ retries = 3, timeout = 30 } = {}) {}   // options object
```
:::

:::warning
A default fires **only** for `undefined`. Pass `null` and the default does not
apply — `null` becomes the value.
:::

Unlike Python, a default here is evaluated **fresh on every call**, so
`items = []` as a default is perfectly safe.

## Positional, and missing means undefined

```javascript
const describe = (name, age, city) => ({ name, age, city });

console.log(describe("ana", 31, "Lisbon"));
console.log(describe("ravi"));
console.log(describe("mei", undefined, "Delhi"));
```

```output
{ name: 'ana', age: 31, city: 'Lisbon' }
{ name: 'ravi', age: undefined, city: undefined }
{ name: 'mei', age: undefined, city: 'Delhi' }
```

Nothing complains about the wrong number of arguments — extra ones are ignored
and missing ones are `undefined`.

## Defaults

```javascript
const greet = (name, greeting = "Hello", punctuation = ".") =>
  `${greeting}, ${name}${punctuation}`;

console.log(greet("ana"));
console.log(greet("ravi", "Hi"));
console.log(greet("mei", undefined, "!"));
console.log(greet("sam", null));
```

```output
Hello, ana.
Hi, ravi.
Hello, mei!
null, sam.
```

The last line is the rule: a default fires for `undefined` only. `null` is a
value and is used as-is.

## Why it works — defaults are evaluated per call

In Python a mutable default is created once and shared by every call, which is
a famous trap. JavaScript evaluates the default expression **on each call**:

```javascript
const add = (item, basket = []) => {
  basket.push(item);
  return basket;
};

console.log(add("a"), add("b"), add("c"));

let calls = 0;
const stamp = (at = ++calls) => at;
console.log(stamp(), stamp(), stamp(99), stamp());
```

```output
[ 'a' ] [ 'b' ] [ 'c' ]
1 2 99 3
```

Each call got a fresh array, and the counter only advanced when the default was
actually needed.

Defaults can also refer to earlier parameters:

```javascript
const rect = (width, height = width) => width * height;
console.log(rect(3), rect(3, 4));

const makeId = (prefix, suffix = prefix.toUpperCase()) => `${prefix}-${suffix}`;
console.log(makeId("ana"));
```

```output
9 12
ana-ANA
```

Later parameters can see earlier ones, never the other way round.

## Making an argument required

```javascript
const required = (name) => {
  throw new Error(`${name} is required`);
};

const connect = (host = required("host"), port = 5432) => `${host}:${port}`;

console.log(connect("db.local"));
try {
  connect();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
db.local:5432
Error: host is required
```

The helper runs only when the argument is missing, which is the whole trick.

## Options objects

```javascript
const connectBad = (host, secure, retry, verbose) =>
  `${host} ${secure} ${retry} ${verbose}`;

const connectGood = (host, { secure = false, retry = true, verbose = false } = {}) =>
  `${host} ${secure} ${retry} ${verbose}`;

console.log(connectBad("db", true, false, true));
console.log(connectGood("db", { secure: true, verbose: true }));
console.log(connectGood("db"));
```

```output
db true false true
db true true true
db false true false
```

Nobody reading `connectBad("db", true, false, true)` knows what those booleans
mean. The `= {}` at the end of the destructured parameter is what lets you call
it with no options at all.

## Rest parameters

```javascript
const sum = (...numbers) => numbers.reduce((total, n) => total + n, 0);
const tag = (level, ...parts) => `[${level}] ${parts.join(" ")}`;

console.log(sum(1, 2, 3), sum());
console.log(tag("info", "disk", "full"));
console.log(sum.length, tag.length);      // rest params are not counted
```

```output
6 0
[info] disk full
0 1
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a default to catch `null` | `null` passes through | Add a `??` fallback |
| Four positional booleans | Nobody can read the call site | An options object |
| A destructured options parameter with no `= {}` | Calling with no arguments throws | `function g({...} = {})` |
| Relying on `arguments` | Not available in arrows at all | A rest parameter |

## Practice

```javascript
const f = (a, b = a * 2, ...rest) => [a, b, rest];

console.log(f(1));
console.log(f(1, undefined, 3, 4));
console.log(f(1, null));
```

<details><summary>Answer</summary>

`[ 1, 2, [] ]`, `[ 1, 2, [ 3, 4 ] ]`, `[ 1, null, [] ]`. The default saw
`undefined` twice and fired both times; `null` was passed through untouched.

</details>

:::keypoints
- Parameters fill by position; anything not passed is `undefined`.
- Defaults fire only for `undefined`, never for `null` or `0`.
- Defaults are evaluated per call, so a mutable default is safe here.
- An options object beats a row of positional booleans.
- `...rest` collects the remainder, and must come last.
:::
