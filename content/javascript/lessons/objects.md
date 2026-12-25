---
title: JavaScript objects
description: Making objects, reading properties safely, why keys are always strings, and the difference between a missing property and one set to undefined.
kind: lesson
track: javascript
block: C · Data structures
order: 18
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: An object maps string keys to values. Reading a missing key gives undefined rather than throwing, which is convenient and hides typos — so use optional chaining for nested reads and the in operator when absence matters.
faq:
  - question: Why does reading a missing property not throw?
    answer: Because the language returns undefined for any key that is not there. It only throws when you read a property OF undefined, which is one level deeper — that is the famous "cannot read properties of undefined" error.
  - question: Dot or bracket notation?
    answer: Dot when you know the name and it is a valid identifier. Brackets when the name is in a variable, has spaces, or is a number.
  - question: Are object keys ordered?
    answer: Integer-like keys come first in ascending order, then string keys in insertion order. Do not rely on it for anything meaningful — use a Map or an array if order matters.
  - question: How do I check whether a property exists?
    answer: "name" in obj, or Object.hasOwn(obj, "name") to ignore inherited ones. Comparing to undefined cannot tell a missing key from one deliberately set to undefined.
---

:::syntax
```javascript
const obj = { key: "value", other: 1 };
obj.key           // read — undefined if absent, never an error
obj["key"]        // the same, with a computed name
obj.a?.b          // safe read through a possibly-missing a
"key" in obj      // does it exist at all?
delete obj.key    // remove it
```
:::

:::warning
Reading a missing key gives `undefined` rather than throwing. Convenient — and
it hides typos until something downstream fails.
:::

## Making and reading

```javascript
const user = {
  name: "ana",
  age: 31,
  "favourite colour": "blue",      // quotes needed for a key with a space
  greet() {
    return `hi, I am ${this.name}`;
  },
};

console.log(user.name, user["age"]);
console.log(user["favourite colour"]);
console.log(user.greet());

const key = "name";
console.log(user[key]);            // brackets when the name is in a variable
```

```output
ana 31
blue
hi, I am ana
ana
```

## Changing and removing

```javascript
const user = { name: "ana" };

user.age = 31;                     // add
user.name = "ravi";                // change
delete user.age;                   // remove

console.log(user, Object.keys(user), Object.values(user));
console.log(Object.entries({ a: 1, b: 2 }));
```

```output
{ name: 'ravi' } [ 'name' ] [ 'ravi' ]
[ [ 'a', 1 ], [ 'b', 2 ] ]
```

Note that `const` did not stop any of that — it protects the binding, not the
contents.

## Why it works — missing keys give undefined

Reading a key that is not there returns `undefined` rather than throwing. That
is convenient and it hides typos:

```javascript
const user = { name: "ana" };

console.log(user.nmae);                    // typo: no error
console.log(user.name === undefined, user.nmae === undefined);
console.log("nmae" in user, Object.hasOwn(user, "name"));
```

```output
undefined
false true
false true
```

The error only arrives one level deeper, when you read a property **of** that
`undefined`:

```javascript
const user = { name: "ana" };

console.log(user.address);                 // undefined, fine
try {
  console.log(user.address.city);          // reading .city OF undefined
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log(user.address?.city);
console.log(user.address?.city ?? "unknown");
```

```output
undefined
TypeError: Cannot read properties of undefined (reading 'city')
undefined
unknown
```

That `TypeError` is the most common runtime error in JavaScript, and `?.` is
the fix.

Distinguishing "missing" from "set to undefined" needs `in` or `hasOwn`:

```javascript
const a = { value: undefined };
const b = {};

console.log(a.value === undefined, b.value === undefined);
console.log("value" in a, "value" in b);
console.log(Object.hasOwn(a, "value"), Object.hasOwn(b, "value"));
```

```output
true true
true false
true false
```

## Keys are strings

```javascript
const scores = {};
scores[1] = "one";
scores["1"] = "overwritten";      // the SAME key as 1
scores[true] = "yes";

console.log(scores);
console.log(Object.keys(scores), Object.keys(scores).map((k) => typeof k));
```

```output
{ '1': 'overwritten', true: 'yes' }
[ '1', 'true' ] [ 'string', 'string' ]
```

Every key is converted to a string. `1` and `"1"` are the same key. When you
need keys that are not strings — objects, or numbers kept as numbers — use a
`Map`.

## Shorthand and computed keys

```javascript
const name = "ana";
const age = 31;
const field = "city";

const user = { name, age, [field]: "Lisbon" };
console.log(user);

const { name: userName, ...rest } = user;
console.log(userName, rest);
```

```output
{ name: 'ana', age: 31, city: 'Lisbon' }
ana { age: 31, city: 'Lisbon' }
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming a typo will throw | You get `undefined`, and it fails later somewhere else | Optional chaining, and types |
| `obj.a.b` where `a` may be missing | `Cannot read properties of undefined` | `obj.a?.b` |
| `value === undefined` to test presence | A key set **to** `undefined` looks absent | `"key" in obj`, or `Object.hasOwn` |
| An object where a `Map` belongs | Non-string keys, order and size all go wrong | Use a `Map` |

## Practice

```javascript
const config = { retries: 0 };
console.log(config.retries || 3, config.retries ?? 3);
console.log(config.timeout?.value, "timeout" in config);
```

<details><summary>Answer</summary>

`3 0` then `undefined false`. `||` replaced a legitimate zero; `??` kept it.
The second line shows `?.` returning `undefined` instead of throwing, and `in`
confirming the key is genuinely absent.

</details>

:::keypoints
- An object maps **string** keys to values; any other key is converted to a string.
- A missing key reads as `undefined` — no error, which is why typos survive.
- `?.` stops a nested read safely; `in` and `Object.hasOwn` test presence properly.
- Shorthand `{ name }` and computed `{ [key]: value }` are everyday syntax.
- Reach for a `Map` when keys are not strings, or when order and size matter.
:::
