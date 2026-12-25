---
title: "TypeError: undefined is not iterable"
description: What makes a value iterable in JavaScript, why objects are not, and the five places this error appears — for-of, destructuring, spread and Promise.all.
kind: error
track: javascript
slug: undefined-is-not-iterable
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: You used a value in a position that requires an iterable — for-of, array destructuring, spread, or Promise.all — and the value was undefined, null, or a plain object. Plain objects are not iterable in JavaScript.
related:
  - cannot-read-properties-of-undefined
  - promise-pending
faq:
  - question: Why is a plain object not iterable?
    answer: Because it has no defined order for its entries at the language level. Use Object.keys, Object.values or Object.entries, each of which gives you an array you can iterate.
  - question: What values are iterable?
    answer: Arrays, strings, Map, Set, TypedArray, arguments, NodeList, generators, and anything with a Symbol.iterator method. Numbers, booleans, plain objects, null and undefined are not.
  - question: Why does for-in work where for-of fails?
    answer: They are different statements. for-in walks the keys of an object and needs no iterator; for-of walks the values of an iterable. for-in on an array gives you string indexes, which is usually not what you want.
  - question: How do I make my own class iterable?
    answer: Give it a [Symbol.iterator]() method that returns an iterator. The simplest version is a generator function, which for-of and spread then both accept.
---

```javascript app.js
const config = undefined;
const [first] = config;
```

```output
/path/to/example.mjs:2
const [first] = config;
                ^

TypeError: config is not iterable
    at /path/to/example.mjs:2:17
```

Array destructuring, `for…of`, spread and `Promise.all` all ask the value for
an iterator. `undefined` has none.

**Which cause is yours?**

| What you are iterating | Likely cause | Jump to |
| --- | --- | --- |
| A plain object | Objects are not iterable | [Cause 1](#cause-1-iterating-a-plain-object) |
| A field from a response | It was missing | [Cause 2](#cause-2-a-response-field-that-is-missing) |
| `const [a] = f()` | The function returned nothing | [Cause 3](#cause-3-destructuring-a-function-that-returned-nothing) |
| `Promise.all(p)` | One promise instead of an array | [Cause 4](#cause-4-promise-all-given-one-promise-instead-of-an-array) |

## Where it comes from

```javascript
const cases = [
  ["for-of over undefined", () => { for (const x of undefined) console.log(x); }],
  ["for-of over an object", () => { for (const x of { a: 1 }) console.log(x); }],
  ["array destructuring", () => { const [a] = undefined; }],
  ["spread of undefined", () => [...undefined]],
  ["spread of a number", () => [...5]],
  ["Array.from of undefined", () => Array.from(undefined)],
];

for (const [label, run] of cases) {
  try {
    run();
    console.log(`${label}: no error`);
  } catch (error) {
    console.log(`${label}: ${error.message}`);
  }
}
```

```output
for-of over undefined: undefined is not iterable
for-of over an object: {(intermediate value)} is not iterable
array destructuring: undefined is not iterable
spread of undefined: undefined is not iterable
spread of a number: 5 is not iterable
Array.from of undefined: undefined is not iterable (cannot read property Symbol(Symbol.iterator))
```

Two wordings for one cause, and the longer one tells you what the engine
actually asked for: a `Symbol.iterator` method. `{(intermediate value)}` means
an object literal or an expression with no name — look at the expression right
after `of`.

`Promise.all` is deliberately missing from that list. It does not throw at all:
it returns a **rejected promise**, so a `try`/`catch` around the call catches
nothing. There is a section on it further down.

## Cause 1 · iterating a plain object

```javascript
const scores = { ana: 90, ravi: 85 };

try {
  for (const score of scores) console.log(score);
} catch (error) {
  console.log(error.message);
}

for (const name of Object.keys(scores)) console.log("key:", name);
for (const score of Object.values(scores)) console.log("value:", score);
for (const [name, score] of Object.entries(scores)) console.log(`${name} scored ${score}`);
```

```output
scores is not iterable
key: ana
key: ravi
value: 90
value: 85
ana scored 90
ravi scored 85
```

`Object.entries` with destructuring in the loop head is the idiomatic form, and
the one to reach for by default.

## Cause 2 · a response field that is missing

```javascript
const response = JSON.parse('{"status": "ok"}');

try {
  for (const item of response.items) console.log(item);
} catch (error) {
  console.log(error.message);
}

for (const item of response.items ?? []) console.log(item);
console.log("empty list handled, nothing printed above this line");

const { items = [] } = response;
console.log(items.length);
```

```output
response.items is not iterable
empty list handled, nothing printed above this line
0
```

`?? []` is the one-character-per-keystroke fix. Note that `|| []` also works
here but would replace a legitimate empty string or `0`, so prefer `??`.

## Cause 3 · destructuring a function that returned nothing

```javascript
const splitName = (full) => {
  if (typeof full !== "string") return;
  return full.split(" ");
};

const [firstName, lastName] = splitName("Ana Silva");
console.log(firstName, lastName);

try {
  const [a, b] = splitName(42);
} catch (error) {
  console.log(error.message);
}

const [x = "", y = ""] = splitName(42) ?? [];
console.log(JSON.stringify([x, y]));
```

```output
Ana Silva
splitName is not a function or its return value is not iterable
["",""]
```

That message is unusually explicit: it lists both possibilities because the
engine cannot tell them apart from where it stands. Here it was the second one
— `splitName` exists and returned `undefined`.

## Cause 4 · Promise.all given one promise instead of an array

```javascript
const one = Promise.resolve(1);

try {
  Promise.all(one);
  console.log("the call itself did not throw");
} catch (error) {
  console.log("caught synchronously:", error.message);
}

try {
  await Promise.all(one);
} catch (error) {
  console.log("caught on await:", error.message);
}

console.log(await Promise.all([one]));
console.log(await Promise.all([Promise.resolve(1), 2, Promise.resolve(3)]));
```

```output
the call itself did not throw
caught on await: object is not iterable (cannot read property Symbol(Symbol.iterator))
[ 1 ]
[ 1, 2, 3 ]
/path/to/example.mjs:4
  Promise.all(one);
          ^

TypeError: object is not iterable (cannot read property Symbol(Symbol.iterator))
    at Promise.all (<anonymous>)
    at /path/to/example.mjs:4:11
```

Read the order of that output carefully, because it is the whole lesson.

The first `Promise.all(one)` printed `the call itself did not throw`. It did not
throw — it **rejected**, which a `try`/`catch` cannot see. The program carried
on, printed all three remaining lines, and only *then* died, with a trace
pointing back at line 4. An unhandled rejection kills the process in Node, but
it kills it later, which is why the traceback appears at the bottom under
output that looked like success.

So: `await` inside the `try`, or attach a `.catch`. And `Promise.all` takes an
iterable **of** promises; plain values in the array pass through unchanged,
which is often convenient.

## What is iterable, and what is not

```javascript
const canIterate = (value) => {
  try {
    [...value];
    return true;
  } catch {
    return false;
  }
};

const samples = [
  ["array", [1, 2]],
  ["string", "ab"],
  ["Map", new Map([["a", 1]])],
  ["Set", new Set([1])],
  ["object", { a: 1 }],
  ["number", 5],
  ["null", null],
  ["undefined", undefined],
];

for (const [label, value] of samples) {
  console.log(`${label}: ${canIterate(value)}`);
}
```

```output
array: true
string: true
Map: true
Set: true
object: false
number: false
null: false
undefined: false
```

A string iterates by character — which is occasionally a surprise in its own
right:

```javascript
console.log([..."hello"]);
console.log([...new Map([["a", 1], ["b", 2]])]);
```

```output
[ 'h', 'e', 'l', 'l', 'o' ]
[ [ 'a', 1 ], [ 'b', 2 ] ]
```

## Making your own type iterable

```javascript
class Playlist {
  #tracks = [];

  add(title) {
    this.#tracks.push(title);
    return this;
  }

  *[Symbol.iterator]() {
    yield* this.#tracks;
  }
}

const playlist = new Playlist().add("one").add("two").add("three");

for (const title of playlist) console.log(title);
console.log([...playlist]);
const [firstTrack, ...rest] = playlist;
console.log(firstTrack, rest);
```

```output
one
two
three
[ 'one', 'two', 'three' ]
one [ 'two', 'three' ]
```

One generator method and the class works with `for…of`, spread and
destructuring at once. That is the whole iteration protocol.

## How to fix it, in 20 seconds

1. Find the expression the message names — after `of`, after `=`, or after the
   three dots.
2. Print it. `undefined` means it was never set; `{ … }` means it is an object.
3. For a missing value, use `?? []` or a destructuring default.
4. For an object, pick `Object.keys`, `Object.values` or `Object.entries`.
5. For `Promise.all`, wrap the argument in an array — and remember it rejects
   rather than throws, so the `await` has to be inside the `try`.

:::keypoints
- `for...of`, spread and array destructuring all need an **iterable**.
- A plain object is not iterable — use `Object.keys`, `values` or `entries`.
- Arrays, strings, `Map`, `Set` and `arguments` are iterable; objects and numbers are not.
- `undefined` here almost always came from a missing field or a missing `return`.
- Default to an empty array at the boundary: `const items = data.items ?? []`.
:::
