---
title: JSON
description: Converting objects to text and back, the five things stringify silently drops, and why a parsed date is a string.
kind: lesson
track: javascript
block: F · Objects and classes
order: 41
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: JSON.stringify turns a value into text and JSON.parse turns it back. The round trip is lossy — undefined, functions, Map, Set and Symbol disappear, and dates come back as strings.
faq:
  - question: Why is my date a string after parsing?
    answer: Because JSON has no date type. stringify calls toJSON, which produces an ISO string, and parse has no way to know it was a date. Convert it back yourself, usually in a reviver.
  - question: Why did my undefined property vanish?
    answer: Because JSON has no undefined. In an object the key is dropped entirely; in an array it becomes null, which is a different kind of surprise.
  - question: How do I pretty-print JSON?
    answer: Pass a third argument — JSON.stringify(value, null, 2) indents with two spaces. The second argument is a replacer, which is why null sits in the middle.
  - question: What throws when stringifying?
    answer: A circular reference and a BigInt. Everything else either converts or is quietly dropped, which is why the silent cases are the dangerous ones.
---

**What the round trip loses**

| Goes in | Comes back |
| --- | --- |
| `Date` | A **string** |
| `undefined` | The key disappears |
| A function | The key disappears |
| `Map`, `Set` | `{}` |
| `Symbol` | The key disappears |
| `NaN`, `Infinity` | `null` |
| `BigInt` | **Throws** |
| A cycle | **Throws** |

## The round trip

```javascript
const user = { name: "ana", age: 31, tags: ["a", "b"] };

const text = JSON.stringify(user);
console.log(text, typeof text);

const back = JSON.parse(text);
console.log(back, back.name, back === user);

console.log(JSON.stringify(user, null, 2));
```

```output
{"name":"ana","age":31,"tags":["a","b"]} string
{ name: 'ana', age: 31, tags: [ 'a', 'b' ] } ana false
{
  "name": "ana",
  "age": 31,
  "tags": [
    "a",
    "b"
  ]
}
```

## Why it works — what JSON cannot represent

JSON has six types: object, array, string, number, boolean and null. Anything
else has to go somewhere, and mostly it goes nowhere:

```javascript
const value = {
  text: "kept",
  number: 1,
  nothing: undefined,
  fn() {},
  symbol: Symbol("s"),
  when: new Date(0),
  map: new Map([["a", 1]]),
  set: new Set([1, 2]),
  nested: { deep: true },
  infinite: Infinity,
  notANumber: NaN,
};

const round = JSON.parse(JSON.stringify(value));
console.log(round);
console.log(Object.keys(value).length, Object.keys(round).length);
```

```output
{
  text: 'kept',
  number: 1,
  when: '1970-01-01T00:00:00.000Z',
  map: {},
  set: {},
  nested: { deep: true },
  infinite: null,
  notANumber: null
}
11 8
```

Five separate kinds of loss in one object. `undefined`, the function and the
symbol are **gone**. The `Date` became a string. `Map` and `Set` became empty
objects — the worst case, because they look like they survived. And `Infinity`
and `NaN` became `null`.

In an array the `undefined` rule differs again:

```javascript
console.log(JSON.stringify({ a: undefined }));
console.log(JSON.stringify([1, undefined, 3]));
console.log(JSON.stringify([1, () => {}, 3]));
```

```output
{}
[1,null,3]
[1,null,3]
```

Dropped from an object, turned into `null` in an array — because an array's
positions must be preserved.

## The two cases that throw

```javascript
const node = { name: "root" };
node.self = node;

try {
  JSON.stringify(node);
} catch (error) {
  console.log(error.constructor.name + ":", error.message.split("\n")[0]);
}

try {
  JSON.stringify({ big: 1n });
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
TypeError: Converting circular structure to JSON
TypeError: Do not know how to serialize a BigInt
```

Everything else is silent, which is why these two are almost a relief.

## Controlling the output

```javascript
class Money {
  constructor(cents) { this.cents = cents; }
  toJSON() { return `${(this.cents / 100).toFixed(2)} GBP`; }
}

console.log(JSON.stringify({ price: new Money(1250) }));

const user = { name: "ana", password: "secret", id: 1 };
console.log(JSON.stringify(user, ["name", "id"]));
console.log(JSON.stringify(user, (key, value) => (key === "password" ? undefined : value)));
```

```output
{"price":"12.50 GBP"}
{"name":"ana","id":1}
{"name":"ana","id":1}
```

`toJSON` lets a class decide its own serialised form. The replacer — an array
of keys, or a function — is how you strip fields such as passwords.

## Reviving dates on the way back

```javascript
const text = JSON.stringify({ name: "ana", created: new Date(0) });
console.log(text);

const naive = JSON.parse(text);
console.log(typeof naive.created, naive.created instanceof Date);

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const revived = JSON.parse(text, (key, value) =>
  typeof value === "string" && ISO.test(value) ? new Date(value) : value,
);
console.log(revived.created instanceof Date, revived.created.getUTCFullYear());
```

```output
{"name":"ana","created":"1970-01-01T00:00:00.000Z"}
string false
true 1970
```

## Parsing safely

```javascript
const safeParse = (text, fallback = null) => {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
};

console.log(safeParse('{"a":1}'));
console.log(safeParse("<html>not json</html>", { error: true }));

try {
  JSON.parse("<html>");
} catch (error) {
  console.log(error.constructor.name + ":", error.message.split("\n")[0]);
}
```

```output
{ a: 1 }
{ error: true }
SyntaxError: Unexpected token '<', "<html>" is not valid JSON
```

`Unexpected token '<'` nearly always means a server returned an HTML error page
where the code expected JSON.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| JSON for a deep copy | Five kinds of silent loss | `structuredClone(x)` |
| Expecting a `Date` back | You get a string | Pass a reviver to `JSON.parse` |
| Assuming a `Map` survives | It becomes `{}` | Convert to an array first |
| Parsing without a `try` | One bad response crashes the page | Wrap it, and report the failure |

## Practice

```javascript
const data = { id: 1, when: new Date(0), tags: new Set(["a"]), note: undefined };
const copy = JSON.parse(JSON.stringify(data));
console.log(copy, Object.keys(data).length, Object.keys(copy).length);
```

<details><summary>Answer</summary>

`{ id: 1, when: '1970-01-01T00:00:00.000Z', tags: {} }`, then `4 3`. Three
different failures at once: the date became a string, the `Set` became an empty
object, and `note` disappeared entirely.

</details>

:::keypoints
- `JSON.stringify` makes text; `JSON.parse` reads it back.
- The round trip is **lossy** — dates become strings and several types vanish.
- `BigInt` and circular references throw rather than losing data quietly.
- Use `structuredClone` for copying, never JSON.
- Always parse inside a `try`: the input came from somewhere you do not control.
:::
