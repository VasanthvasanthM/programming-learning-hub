---
title: "TypeError: Assignment to constant variable"
description: What const actually protects, why a const object can still be changed, and the four places this error shows up — including a classic for loop.
kind: error
track: javascript
slug: assignment-to-constant-variable
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: You reassigned a name declared with const. const protects the binding, not the value — the name cannot be pointed at anything else, but the object it points to can still be changed.
related:
  - cannot-access-before-initialization
  - x-is-not-defined
faq:
  - question: Why can I push to a const array?
    answer: Because push changes the array, not the binding. The name still points at the same array, which is all const guarantees.
  - question: How do I make the value itself unchangeable?
    answer: Object.freeze, which rejects new and changed properties. It is shallow, so nested objects need freezing too.
  - question: Should I use let or const by default?
    answer: const, and switch to let only when you actually reassign. A reader then knows at a glance which names can change, which is most of the value.
  - question: Why does a const in a for loop fail on the second pass?
    answer: Because a classic for loop reassigns its counter. Use let there. for-of and for-in create a fresh binding each iteration, so const works in those.
---

```javascript app.js
const total = 1;
total = 2;
```

```output
/path/to/example.mjs:2
total = 2;
      ^

TypeError: Assignment to constant variable.
    at /path/to/example.mjs:2:7
```

Note the full stop at the end — the message really is that short. It names no
variable, so you have to read the line number.

**Which cause is yours?**

| What you are doing | Likely cause | Jump to |
| --- | --- | --- |
| `for (const i = 0; ...; i++)` | A classic loop needs `let` | [Cause 1](#cause-1-a-classic-for-loop) |
| `total += x` on a `const` | Accumulating into a `const` | [Cause 2](#cause-2-accumulating-into-a-const) |
| `text.trim()` then expecting `text` to change | Strings are immutable; keep the result | [Cause 3](#cause-3-a-string-method-you-expected-to-mutate) |
| A different message about a read-only property | A frozen object | [Cause 4](#cause-4-frozen-objects-a-different-message) |

## What const protects

```javascript
const user = { name: "ana", tags: ["admin"] };

user.name = "ravi";
user.tags.push("editor");
delete user.name;
console.log(user);

try {
  user = { name: "new object" };
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
{ tags: [ 'admin', 'editor' ] }
TypeError: Assignment to constant variable.
```

Every property change succeeded. Only pointing the **name** at a different
object failed. `const` is about the name, not the contents.

## Cause 1 · a classic for loop

```javascript
try {
  for (const i = 0; i < 3; i += 1) {
    console.log("iteration", i);
  }
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

for (let i = 0; i < 3; i += 1) console.log("let:", i);
for (const value of ["a", "b"]) console.log("for-of:", value);
for (const key in { x: 1, y: 2 }) console.log("for-in:", key);
```

```output
iteration 0
TypeError: Assignment to constant variable.
let: 0
let: 1
let: 2
for-of: a
for-of: b
for-in: x
for-in: y
```

The first iteration runs, then `i += 1` throws. `for…of` and `for…in` are
different: each iteration gets a **new** binding, so `const` is correct and
preferred there.

## Cause 2 · accumulating into a const

```javascript
const numbers = [1, 2, 3, 4];

try {
  const sum = 0;
  for (const n of numbers) sum += n;
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

let sum = 0;
for (const n of numbers) sum += n;
console.log("with let:", sum);

const total = numbers.reduce((a, b) => a + b, 0);
console.log("with reduce:", total);
```

```output
TypeError: Assignment to constant variable.
with let: 10
with reduce: 10
```

`reduce` keeps the `const` and removes the reassignment entirely, which is why
it reads better than the loop for a simple total.

## Cause 3 · a string method you expected to mutate

```javascript
const name = "ana";

console.log(name.toUpperCase());
console.log(name);

try {
  name = name.toUpperCase();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const upper = name.toUpperCase();
console.log(upper, name);
```

```output
ANA
ana
TypeError: Assignment to constant variable.
ANA ana
```

Strings are immutable in JavaScript. Every string method returns a **new**
string, so the result has to go somewhere — a new `const` is usually the right
place.

## Cause 4 · frozen objects, a different message

```javascript
const settings = Object.freeze({ theme: "dark", nested: { size: 14 } });

try {
  settings.theme = "light";
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

settings.nested.size = 16;
console.log(settings.nested.size, Object.isFrozen(settings), Object.isFrozen(settings.nested));
```

```output
TypeError: Cannot assign to read only property 'theme' of object '#<Object>'
16 true false
```

Two things worth keeping. `Object.freeze` throws in strict mode — which is
every module and every class body — and it is **shallow**, so a nested object
stays changeable.

A deep freeze, when you want one:

```javascript
const deepFreeze = (value) => {
  for (const nested of Object.values(value)) {
    if (nested && typeof nested === "object") deepFreeze(nested);
  }
  return Object.freeze(value);
};

const config = deepFreeze({ theme: "dark", nested: { size: 14 } });
try {
  config.nested.size = 16;
} catch (error) {
  console.log(error.message);
}
console.log(config.nested.size);
```

```output
Cannot assign to read only property 'size' of object '#<Object>'
14
```

## Updating without reassigning

```javascript
const original = { name: "ana", role: "editor" };

const renamed = { ...original, name: "ravi" };
const withoutRole = Object.fromEntries(
  Object.entries(original).filter(([key]) => key !== "role"),
);

console.log(original);
console.log(renamed);
console.log(withoutRole);

const list = [3, 1, 2];
console.log(list.toSorted(), list);
console.log([...list, 4], list);
```

```output
{ name: 'ana', role: 'editor' }
{ name: 'ravi', role: 'editor' }
{ name: 'ana' }
[ 1, 2, 3 ] [ 3, 1, 2 ]
[ 3, 1, 2, 4 ] [ 3, 1, 2 ]
```

Producing a new value instead of reassigning is what lets everything stay
`const`. It is also what makes a change visible: the original is still there to
compare against.

## How to fix it, in 20 seconds

1. Go to the line number. Which name is on the left of the `=`?
2. Find its declaration. If it genuinely needs to change, make it `let`.
3. If you are only changing a property, you do not need to change anything —
   that already works.
4. If the message says "read only property" instead, the object is frozen:
   build a new object with spread rather than assigning.

:::keypoints
- `const` stops the **name** being pointed somewhere else — nothing more.
- A `const` array or object can still be changed: `push`, `sort`, property assignment all work.
- `for (const x of items)` is fine; a counting `for` loop needs `let`.
- String methods return new strings, so you must assign the result.
- `Object.freeze` is what makes contents unchangeable, and gives a different message.
:::
