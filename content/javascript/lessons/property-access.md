---
title: Reading properties safely
description: Optional chaining, nullish coalescing, and the difference between a missing property, an inherited one and one set to undefined.
kind: lesson
track: javascript
block: F · Objects and classes
order: 37
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Reading a missing property gives undefined; reading a property OF undefined throws. Optional chaining stops the chain instead of throwing, and nullish coalescing supplies a default only when the value is null or undefined.
faq:
  - question: Does optional chaining hide bugs?
    answer: It can. Use it where a value is legitimately optional, not to silence an error you do not understand — a chain of four ?. usually means the data shape is not what you think.
  - question: What is the difference between ?? and ||?
    answer: || falls back on any falsy value, so 0 and "" trigger it. ?? falls back only on null and undefined, which is what a default usually means.
  - question: How do I check for a property that may be inherited?
    answer: in sees inherited properties, Object.hasOwn sees only the object's own. For plain data objects they agree; for instances of a class they do not.
  - question: What does ??= do?
    answer: Assigns only if the current value is null or undefined. obj.count ??= 0 is the short form of the if-check you would otherwise write.
---

**The three operators**

| Operator | Means | Example |
| --- | --- | --- |
| `?.` | Stop the chain if this is `null`/`undefined` | `user?.address?.city` |
| `??` | Default, but only for `null`/`undefined` | `count ?? 0` |
| `??=` | Assign only if currently `null`/`undefined` | `opts.retries ??= 3` |

:::warning
Reading a **missing property** gives `undefined`. Reading a property **of**
`undefined` throws. The error is always one level deeper than it looks.
:::

## The three operators

```javascript
const user = { name: "ana", settings: { theme: null } };

console.log(user.address?.city);
console.log(user.address?.city ?? "unknown");
console.log(user.settings.theme ?? "light");
console.log(user.greet?.());
console.log(user.tags?.[0]);
```

```output
undefined
unknown
light
undefined
undefined
```

`?.` works for properties, calls and index access. It returns `undefined` and
stops, rather than throwing.

## Why it works — the error is one level deeper

```javascript
const user = { name: "ana" };

console.log(user.missing);                 // fine: undefined

try {
  console.log(user.missing.deeper);        // reading .deeper OF undefined
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log(user.missing?.deeper);
```

```output
undefined
TypeError: Cannot read properties of undefined (reading 'deeper')
undefined
```

That distinction is the whole lesson. The language is happy to give you
`undefined` for a key that is not there; it only objects when you then treat
that `undefined` as an object.

`?.` short-circuits the **entire rest of the chain**:

```javascript
let calls = 0;
const sideEffect = () => { calls += 1; return "called"; };

const empty = null;
console.log(empty?.a.b.c.d);               // stops at the first ?.
console.log(empty?.method(sideEffect()));  // the argument never evaluates
console.log("side effects:", calls);
```

```output
undefined
undefined
side effects: 0
```

Everything after the short circuit is skipped, including arguments — which is
occasionally surprising and usually what you want.

## Missing, undefined, inherited

```javascript
class User {
  constructor(name) { this.name = name; }
  greet() { return "hi"; }
}

const instance = new User("ana");
const plain = { name: "ana", nothing: undefined };

console.log(plain.nothing === undefined, plain.missing === undefined);
console.log("nothing" in plain, "missing" in plain);
console.log(Object.hasOwn(plain, "nothing"));

console.log("greet" in instance, Object.hasOwn(instance, "greet"));
console.log(Object.keys(instance));
```

```output
true true
true false
true
true false
[ 'name' ]
```

`greet` is `in` the instance but not its **own** property — it lives on the
class. That is why `Object.keys` shows only `name`, and why `hasOwn` is the
right check when you mean "does this object itself carry this".

## Nullish assignment

```javascript
const settings = { retries: 0, name: null };

settings.retries ??= 3;            // 0 is a value: unchanged
settings.name ??= "anon";          // null: assigned
settings.timeout ??= 5000;         // missing: assigned

console.log(settings);

const counts = {};
counts.a ??= 0;
counts.a += 1;
console.log(counts);
```

```output
{ retries: 0, name: 'anon', timeout: 5000 }
{ a: 1 }
```

Compare with `||=`, which would have replaced the legitimate `0`.

## Reading deep data without a crash

```javascript
const response = { data: { users: [{ profile: { city: "Lisbon" } }] } };

console.log(response.data?.users?.[0]?.profile?.city);
console.log(response.data?.users?.[5]?.profile?.city ?? "no such user");

const { data: { users = [] } = {} } = response;
console.log(users.length);

const city = response?.data?.users?.at(-1)?.profile?.city ?? "unknown";
console.log(city);
```

```output
Lisbon
no such user
1
Lisbon
```

A chain that long is a smell, though. If you are writing five `?.` in a row,
validate the shape once at the boundary instead and work with known-good data
afterwards.

## Dynamic keys

```javascript
const user = { name: "ana", age: 31 };
const field = "name";

console.log(user[field], user["age"]);
console.log(Object.entries(user).map(([k, v]) => `${k}=${v}`).join(", "));

const safeGet = (obj, path) =>
  path.split(".").reduce((current, key) => current?.[key], obj);

console.log(safeGet({ a: { b: { c: 42 } } }, "a.b.c"));
console.log(safeGet({ a: {} }, "a.b.c"));
```

```output
ana 31
name=ana, age=31
42
undefined
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `?.` everywhere | Hides a wrong data shape instead of revealing it | Use it where the value is genuinely optional |
| `\|\|` for a default on a number | A real `0` is replaced | `??` |
| `obj.x === undefined` to test presence | Cannot tell missing from deliberately `undefined` | `in`, or `Object.hasOwn` |
| `Object.keys` on a class instance expecting methods | Methods live on the prototype | Look on the prototype instead |

## Practice

```javascript
const config = { timeout: 0, retries: null };
console.log(config.timeout || 30, config.timeout ?? 30);
console.log(config.retries?.toString(), config.retries ?? 3);
```

<details><summary>Answer</summary>

`30 0` then `undefined 3`. `||` replaced the deliberate zero; `?.` on `null`
returned `undefined` instead of throwing; and `??` supplied the default for
the `null` because `null` is one of the two values it responds to.

</details>

:::keypoints
- A missing property reads as `undefined`; a property **of** `undefined` throws.
- `?.` short-circuits the whole rest of the chain, returning `undefined`.
- `??` falls back only for `null` and `undefined`, unlike the or-operator.
- `in` and `Object.hasOwn` are how you test whether a key exists at all.
- Reach for `?.` for genuinely optional data, not to silence errors.
:::
