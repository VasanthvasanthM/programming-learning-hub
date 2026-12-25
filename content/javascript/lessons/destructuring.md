---
title: Destructuring
description: Pulling values out of objects and arrays in one line, renaming and defaulting as you go, and why a default only fires for undefined.
kind: lesson
track: javascript
block: C · Data structures
order: 19
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Destructuring takes an object or array apart and binds the pieces to names in one statement. Defaults apply only when the value is undefined — null passes straight through, which is the one rule that surprises people.
faq:
  - question: Why does my default not apply to null?
    answer: Because a destructuring default fires only for undefined. null is a value, so it is assigned as-is. Use ?? after destructuring when null should also fall back.
  - question: Can I rename while destructuring?
    answer: Yes — const { name: userName } = user. The left side is the key in the object and the right side is the local name, which reads backwards until you have done it a few times.
  - question: How do I destructure a nested object safely?
    answer: Give the intermediate level a default — const { address: { city } = {} } = user — or destructure in two steps. Otherwise a missing address throws.
  - question: Does destructuring copy the values?
    answer: It copies what assignment copies: primitives are copied, objects and arrays are shared. Destructuring an object out of another gives you a reference to the same object.
---

:::syntax
```javascript
const { name, age = 0 } = person;       // object, with a default
const { name: who } = person;           // renamed
const [first, ...rest] = items;         // array
function f({ retries = 3 } = {}) {}     // in parameters
```
:::

:::warning
A default fires **only** for `undefined`. A `null` passes straight through and
becomes the value — the one rule that surprises everybody.
:::

## Objects

```javascript
const user = { name: "ana", age: 31, city: "Lisbon" };

const { name, age } = user;
console.log(name, age);

const { name: userName } = user;              // rename
console.log(userName);

const { country = "unknown" } = user;         // default
console.log(country);

const { city, ...rest } = user;               // rest
console.log(city, rest);
```

```output
ana 31
ana
unknown
Lisbon { name: 'ana', age: 31 }
```

## Arrays

```javascript
const point = [3, 4, 5];

const [x, y] = point;
console.log(x, y);

const [first, ...others] = point;
console.log(first, others);

const [, , third] = point;                    // skip positions
console.log(third);

let a = 1;
let b = 2;
[a, b] = [b, a];                              // swap
console.log(a, b);
```

```output
3 4
3 [ 4, 5 ]
5
2 1
```

## In parameters

```javascript
const describe = ({ name, age = 0, city = "somewhere" }) =>
  `${name}, ${age}, ${city}`;

console.log(describe({ name: "ana", age: 31 }));
console.log(describe({ name: "ravi" }));

const distance = ([x1, y1], [x2, y2]) => Math.hypot(x2 - x1, y2 - y1);
console.log(distance([0, 0], [3, 4]));
```

```output
ana, 31, somewhere
ravi, 0, somewhere
5
```

Destructured parameters are the normal way to accept an options object — the
signature then lists what the function actually uses.

## Why it works — defaults fire only for undefined

```javascript
const check = ({ value = "default" }) => value;

console.log(check({}));                 // missing   -> default
console.log(check({ value: undefined }));
console.log(check({ value: null }));    // null is a value
console.log(check({ value: 0 }));
console.log(check({ value: "" }));
```

```output
default
default
null
0
```

The fourth and fifth lines print `0` and an empty string — both kept, because a
default is not a truthiness fallback. Only `undefined` triggers it.

That is usually what you want, and when it is not, `??` finishes the job:

```javascript
const { timeout = 30 } = { timeout: null };
console.log(timeout, timeout ?? 30);
```

```output
null 30
```

## Nested destructuring, and where it throws

```javascript
const user = { name: "ana", address: { city: "Lisbon" } };
const { address: { city } } = user;
console.log(city);

const noAddress = { name: "ravi" };
try {
  const { address: { city: missing } } = noAddress;
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const { address: { city: safe } = {} } = noAddress;
console.log(safe);
```

```output
Lisbon
TypeError: Cannot read properties of undefined (reading 'city')
undefined
```

That middle message is the same `TypeError` you get from any missing nested
read — destructuring is doing the same work, so it fails the same way. The fix
is a default on the **intermediate** level, not on `city`.

## Destructuring in a loop

```javascript
const people = [{ name: "ana", age: 31 }, { name: "ravi", age: 24 }];

for (const { name, age } of people) {
  console.log(`${name} is ${age}`);
}

for (const [i, { name }] of people.entries()) {
  console.log(i, name);
}

const totals = { a: 1, b: 2 };
for (const [key, value] of Object.entries(totals)) {
  console.log(key, value);
}
```

```output
ana is 31
ravi is 24
0 ana
1 ravi
a 1
b 2
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a default to catch `null` | `null` passes through as the value | Add a `??` fallback |
| Nested destructuring with no middle default | Throws when the middle level is missing | Give the middle level `= {}` |
| Destructuring a call that may return nothing | It throws | Give the call a `?? {}` |
| A standalone array swap after a line with no semicolon | The parser joins the two lines | Semicolon on the line before |

## Practice

```javascript
const settings = { volume: 0, theme: null };
const { volume = 50, theme = "light", missing = "fallback" } = settings;
console.log(volume, theme, missing);
```

<details><summary>Answer</summary>

`0 null fallback`. The zero is kept because it is not `undefined`; `null` is
kept for the same reason; only the genuinely absent key gets its default. If
you wanted `"light"` for the null theme, you need `theme ?? "light"`
afterwards.

</details>

:::keypoints
- Destructuring binds pieces of an object or array to names in one statement.
- Defaults apply only when the value is `undefined`, never for `null`.
- `{ name: who }` renames; `[a, ...rest]` collects the remainder.
- Destructured parameters with `= {}` make the whole argument optional.
- Destructuring `undefined` throws — give the source a `?? {}`.
:::
