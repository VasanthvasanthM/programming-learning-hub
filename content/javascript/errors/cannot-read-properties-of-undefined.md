---
title: "TypeError: Cannot read properties of undefined"
description: The most common error in JavaScript — where the undefined came from, the four causes in order, and how to find the real line in 20 seconds.
kind: error
track: javascript
slug: cannot-read-properties-of-undefined
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Something was undefined and you read a property of it. The line that failed is rarely the line to fix — the bug is wherever that undefined came from, which is usually a missing key, an empty array, or data that has not arrived yet.
related:
  - x-is-not-a-function
  - cannot-access-before-initialization
  - cannot-set-properties-of-null
faq:
  - question: Why does the error name the property rather than my variable?
    answer: Because the engine knows what you asked for, not what you expected. "reading 'city'" means the thing before .city was undefined — so look at that expression, not at city.
  - question: What is the quickest fix?
    answer: Optional chaining, user?.address?.city, which returns undefined instead of throwing. Use it where the value is legitimately optional, not to silence a bug you have not understood.
  - question: Is null the same error?
    answer: Nearly. null gives "Cannot read properties of null" with the same cause and the same fixes. undefined usually means missing; null usually means deliberately empty.
  - question: Why does it only happen sometimes?
    answer: Because the data differs. A user with no address, an empty results array, or a response that arrived late all produce it for some inputs and not others.
---

```javascript app.js
const user = { name: "ana" };
console.log(user.address.city);
```

```output
/path/to/example.mjs:2
console.log(user.address.city);
                         ^

TypeError: Cannot read properties of undefined (reading 'city')
    at /path/to/example.mjs:2:26
```

Read the message precisely: **"reading 'city'"** means the thing *before*
`.city` was `undefined`. `user.address` is the problem; `city` is just where it
was noticed.

**Which cause is yours?**

| Where the value came from | Likely cause | Jump to |
| --- | --- | --- |
| An object you expected a field on | The property does not exist | [Cause 1](#cause-1-the-property-does-not-exist) |
| `items[i]` | The index is past the end | [Cause 2](#cause-2-an-array-index-that-is-not-there) |
| Your own function | It returned nothing | [Cause 3](#cause-3-a-function-that-returned-nothing) |
| `const { a } = thing` | `thing` is `undefined` | [Cause 4](#cause-4-destructuring-something-undefined) |
| `querySelector`, or JSON from a request | [Two extra browser sources](#in-the-browser-two-extra-sources) | — |

## Cause 1 · the property does not exist

```javascript
const user = { name: "ana" };

console.log(user.address);                 // undefined — fine
try {
  console.log(user.address.city);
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

Reading a missing key is allowed and gives `undefined`. Reading a property **of**
that `undefined` is what throws.

## Cause 2 · an array index that is not there

```javascript
const users = [{ name: "ana" }];

console.log(users[0].name);
try {
  console.log(users[5].name);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log(users[5]?.name ?? "no such user");
console.log(users.at(-1)?.name);
```

```output
ana
TypeError: Cannot read properties of undefined (reading 'name')
no such user
ana
```

An empty results array is the usual real-world version: `results[0]` is
`undefined` because the search found nothing.

## Cause 3 · a function that returned nothing

```javascript
const findUser = (users, name) => {
  for (const user of users) {
    if (user.name === name) return user;
  }
  // falls off the end: returns undefined
};

try {
  console.log(findUser([{ name: "ana" }], "ravi").name);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const strict = (users, name) => {
  const found = users.find((u) => u.name === name);
  if (!found) throw new Error(`no user named ${name}`);
  return found;
};

try {
  strict([{ name: "ana" }], "ravi");
} catch (error) {
  console.log(error.message);
}
```

```output
TypeError: Cannot read properties of undefined (reading 'name')
no user named ravi
```

The second message names the actual problem. Returning `undefined` for "not
found" is what moves the error away from its cause.

## Cause 4 · destructuring something undefined

```javascript
const getConfig = () => undefined;

try {
  const { timeout } = getConfig();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const { timeout = 30 } = getConfig() ?? {};
console.log(timeout);

const nested = { a: {} };
try {
  const { a: { b: { c } } } = nested;
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
TypeError: Cannot destructure property 'timeout' of 'getConfig(...)' as it is undefined.
30
TypeError: Cannot read properties of undefined (reading 'c')
```

The first message is unusually helpful — it names the expression that was
`undefined`.

## In the browser: two extra sources

```text
// 1. The element does not exist yet
const title = document.querySelector("#title");   // null if the script ran too early
title.textContent = "hi";                          // Cannot read properties of null

// 2. The data has not arrived
let user;
fetch("/api/user").then((r) => r.json()).then((data) => { user = data; });
console.log(user.name);                            // runs before the fetch finishes
```

The first is fixed with `defer` on the script tag; the second by using the
value inside the `then`, or with `await`.

## How to find the real line, in 20 seconds

1. Read the quoted property. The thing **before** it was `undefined`.
2. Print that expression on the line above: `console.log(user.address)`.
3. Work backwards until you find where it should have been set.
4. Fix it **there** — a missing return, an empty array, data not yet loaded.

```javascript
const data = { users: [] };

console.log({ users: data.users, first: data.users[0] });
console.log(data.users[0]?.name ?? "the array is empty — that is the bug");
```

```output
{ users: [], first: undefined }
the array is empty — that is the bug
```

## Guarding properly

```javascript
const city = (user) => user?.address?.city ?? "unknown";

console.log(city({ address: { city: "Lisbon" } }));
console.log(city({}), city(null), city(undefined));
```

```output
Lisbon
unknown unknown unknown
```

Use `?.` where a value is genuinely optional. If you find yourself writing four
in a row, validate the shape once when the data arrives instead.

:::keypoints
- The property named in the message is what you *wanted*; the bug is the `undefined` it was read from.
- Reading a missing property is fine; reading a property **of** `undefined` throws.
- Work backwards one line and log the container, not the property.
- `?.` stops the chain safely, but use it where data is genuinely optional.
- Guard with `=== undefined` or `??`, not with a bare truthiness test.
:::
