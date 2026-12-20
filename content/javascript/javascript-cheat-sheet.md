---
title: JavaScript cheat sheet
description: The syntax and methods you look up most, with every example run against Node 24 — strings, arrays, objects, async, classes and the modern additions.
kind: reference
track: javascript
slug: javascript-cheat-sheet
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: A single page of the JavaScript you look up rather than memorise. Every block below was executed against Node 24 and shows the output it actually produced, so you can trust what you copy.
faq:
  - question: Is everything here current?
    answer: Yes. It is written for ES2024 and run against Node 24, including toSorted, structuredClone, Object.groupBy and at().
  - question: Does this work in browsers?
    answer: Everything except the Node-specific notes. The language features here are in all current browsers.
  - question: What is deliberately left out?
    answer: The DOM, which belongs with the browser lessons, and anything deprecated such as var and arguments.
---

Everything on this page was executed. The outputs are what Node 24 printed,
not what it ought to print.

## Variables

```javascript
const fixed = 1;          // cannot be reassigned
let changing = 2;         // can be
changing = 3;

const obj = { a: 1 };
obj.a = 2;                // allowed: const fixes the name, not the value

console.log(fixed, changing, obj);
console.log(typeof fixed, typeof obj, typeof undefined, typeof null);
```

```output
1 3 { a: 2 }
number object undefined object
```

## Strings

```javascript
const s = "  Hello, World  ";

console.log(JSON.stringify(s.trim()));
console.log(s.length, s.trim().length);
console.log(s.trim().toUpperCase(), s.trim().toLowerCase());
console.log(s.includes("World"), s.indexOf("World"), s.trim().startsWith("Hello"));
console.log(s.trim().replace("World", "there"));
console.log(s.trim().replaceAll("l", "L"));
console.log("a,b,c".split(","), ["a", "b"].join("-"));
console.log("abc".at(-1), "abc".slice(1), "abc".slice(0, 2), "abc".padStart(5, "."));
console.log("ab".repeat(3));
```

```output
"Hello, World"
16 12
HELLO, WORLD hello, world
true 9 true
Hello, there
HeLLo, WorLd
[ 'a', 'b', 'c' ] a-b
c bc ab ..abc
ababab
```

Strings are immutable: every method returns a new one.

```javascript
const name = "ana";
const age = 30;

console.log(`${name} is ${age}, next year ${age + 1}`);
console.log(`multi
line`);
console.log(`${age > 18 ? "adult" : "minor"}`);
```

```output
ana is 30, next year 31
multi
line
adult
```

## Numbers

```javascript
console.log(7 / 2, Math.floor(7 / 2), 7 % 2, 2 ** 10);
console.log(Number("42"), Number("x"), parseInt("42px", 10), parseFloat("3.5kg"));
console.log((1234.5678).toFixed(2), (0.1 + 0.2).toFixed(2));
console.log(Math.round(2.5), Math.round(-2.5), Math.max(1, 9, 3), Math.min(1, 9));
console.log(Number.isInteger(4), Number.isFinite(1 / 0), Number.isNaN(NaN));
console.log(Number.MAX_SAFE_INTEGER, 10n ** 20n);
```

```output
3.5 3 1 1024
42 NaN 42 3.5
1234.57 0.30
3 -2 9 1
true false true
9007199254740991 100000000000000000000n
```

`Math.round(-2.5)` is `-2`, not `-3`: it rounds half **up** on the number
line, not away from zero.

## Arrays

```javascript
const a = [3, 1, 2];

console.log(a.length, a[0], a.at(-1));
console.log([...a, 4], [0, ...a]);
console.log(a.map((n) => n * 2));
console.log(a.filter((n) => n > 1));
console.log(a.reduce((sum, n) => sum + n, 0));
console.log(a.find((n) => n > 1), a.findIndex((n) => n > 1));
console.log(a.some((n) => n > 2), a.every((n) => n > 0));
console.log(a.includes(2), a.indexOf(2));
console.log(a.slice(1), a.join("-"), [...a].reverse());
console.log([[1, [2]], [3]].flat(2), [1, 2].flatMap((n) => [n, n]));
```

```output
3 3 2
[ 3, 1, 2, 4 ] [ 0, 3, 1, 2 ]
[ 6, 2, 4 ]
[ 3, 2 ]
6
3 0
true true
true 2
[ 1, 2 ] 3-1-2 [ 2, 1, 3 ]
[ 1, 2, 3 ] [ 1, 1, 2, 2 ]
```

### Mutating versus copying

```javascript
const original = [3, 1, 2];

console.log("toSorted: ", original.toSorted((x, y) => x - y), "original:", original);
console.log("toReversed:", original.toReversed(), "original:", original);
console.log("with:     ", original.with(0, 99), "original:", original);
console.log("toSpliced:", original.toSpliced(1, 1), "original:", original);

original.push(4);
console.log("push mutates:", original);
```

```output
toSorted:  [ 1, 2, 3 ] original: [ 3, 1, 2 ]
toReversed: [ 2, 1, 3 ] original: [ 3, 1, 2 ]
with:      [ 99, 1, 2 ] original: [ 3, 1, 2 ]
toSpliced: [ 3, 2 ] original: [ 3, 1, 2 ]
push mutates: [ 3, 1, 2, 4 ]
```

**Mutates:** `push` `pop` `shift` `unshift` `splice` `sort` `reverse` `fill`.
Everything else returns something new.

### Creating

```javascript
console.log(Array.from({ length: 4 }, (_, i) => i * i));
console.log(Array.from("abc"));
console.log(new Array(3).fill(0));
console.log([...Array(3).keys()]);
console.log(Array.of(7));
```

```output
[ 0, 1, 4, 9 ]
[ 'a', 'b', 'c' ]
[ 0, 0, 0 ]
[ 0, 1, 2 ]
[ 7 ]
```

## Objects

```javascript
const user = { name: "ana", age: 30 };

console.log(Object.keys(user), Object.values(user));
console.log(Object.entries(user));
console.log(Object.fromEntries([["a", 1]]));
console.log({ ...user, age: 31 });
console.log(Object.hasOwn(user, "name"), "toString" in user);

const { name, ...rest } = user;
console.log(name, rest);

const key = "age";
console.log(user[key], user?.missing?.deep);
```

```output
[ 'name', 'age' ] [ 'ana', 30 ]
[ [ 'name', 'ana' ], [ 'age', 30 ] ]
{ a: 1 }
{ name: 'ana', age: 31 }
true true
ana { age: 30 }
30 undefined
```

### Grouping and copying

```javascript
const people = [
  { name: "ana", team: "a" },
  { name: "ravi", team: "b" },
  { name: "lin", team: "a" },
];

const byTeam = Object.groupBy(people, (p) => p.team);
console.log(Object.keys(byTeam), byTeam.a.map((p) => p.name));

const nested = { a: { b: 1 }, when: new Date(0) };
const deep = structuredClone(nested);
deep.a.b = 2;
console.log("deep clone:", nested.a.b, deep.a.b, deep.when instanceof Date);
```

```output
[ 'a', 'b' ] [ 'ana', 'lin' ]
deep clone: 1 2 true
```

## Map and Set

```javascript
const m = new Map([["a", 1]]);
m.set("b", 2);
console.log(m.get("a"), m.has("c"), m.size, [...m.keys()]);
console.log([...m.entries()]);

const s = new Set([1, 2, 2, 3]);
s.add(4);
console.log(s.size, [...s], s.has(2));
console.log("dedupe an array:", [...new Set([1, 1, 2])]);
```

```output
1 false 2 [ 'a', 'b' ]
[ [ 'a', 1 ], [ 'b', 2 ] ]
4 [ 1, 2, 3, 4 ] true
dedupe an array: [ 1, 2 ]
```

A `Map` takes any key, including objects, and keeps insertion order. A plain
object takes only strings and symbols.

## Functions

```javascript
function declared(a, b = 10) {
  return a + b;
}
const arrow = (a, b = 10) => a + b;
const sum = (...numbers) => numbers.reduce((t, n) => t + n, 0);

console.log(declared(1), arrow(1, 2), sum(1, 2, 3));

const makeObject = (id) => ({ id });
console.log(makeObject(1));

const { a = 1, b = 2 } = { a: 9 };
console.log(a, b);

const greet = ({ name, greeting = "hi" }) => `${greeting} ${name}`;
console.log(greet({ name: "ana" }));
```

```output
11 3 6
{ id: 1 }
9 2
hi ana
```

## Conditionals and operators

```javascript
const value = 0;

console.log(value || "default");
console.log(value ?? "default");
console.log(value?.toString());

const flag = true;
console.log(flag ? "yes" : "no");

let count;
count ??= 5;
console.log(count);

console.log([0, "", null, undefined, NaN, false].filter(Boolean));
```

```output
default
0
0
yes
5
[]
```

`||` replaces every falsy value; `??` replaces only `null` and `undefined`.

## Loops

```javascript
for (const value of ["a", "b"]) console.log("of:", value);
for (const [i, v] of ["a", "b"].entries()) console.log("entries:", i, v);
for (const [k, v] of Object.entries({ x: 1 })) console.log("object:", k, v);

let n = 0;
while (n < 2) {
  console.log("while:", n);
  n += 1;
}

for (let i = 0; i < 3; i++) {
  if (i === 1) continue;
  if (i === 2) break;
  console.log("classic:", i);
}
```

```output
of: a
of: b
entries: 0 a
entries: 1 b
object: x 1
while: 0
while: 1
classic: 0
```

## Classes

```javascript
class Animal {
  static kingdom = "Animalia";
  #secret = "hidden";

  constructor(name) {
    this.name = name;
  }

  speak() {
    return `${this.name} makes a sound`;
  }

  get label() {
    return this.name.toUpperCase();
  }

  reveal() {
    return this.#secret;
  }

  static create(name) {
    return new this(name);
  }
}

class Dog extends Animal {
  speak() {
    return `${super.speak()}: woof`;
  }
}

const d = Dog.create("Rex");
console.log(d.speak());
console.log(d.label, Animal.kingdom, d.reveal());
console.log(d instanceof Dog, d instanceof Animal);
```

```output
Rex makes a sound: woof
REX Animalia hidden
true true
```

`static create` returns `new this(name)`, so it builds a `Dog` rather than an
`Animal`.

## Errors

```javascript
class ValidationError extends Error {
  constructor(field) {
    super(`${field} is invalid`);
    this.name = "ValidationError";
    this.field = field;
  }
}

try {
  throw new ValidationError("email");
} catch (error) {
  if (error instanceof ValidationError) {
    console.log(error.name, "-", error.message, "-", error.field);
  }
} finally {
  console.log("finally always runs");
}

try {
  null.x;
} catch (error) {
  console.log(error.constructor.name);
}
```

```output
ValidationError - email is invalid - email
finally always runs
TypeError
```

## Async

```javascript
const delay = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

const one = await delay(1, "first");
console.log(one);

const [a, b] = await Promise.all([delay(1, "a"), delay(1, "b")]);
console.log(a, b);

const settled = await Promise.allSettled([Promise.resolve(1), Promise.reject(new Error("no"))]);
console.log(settled.map((r) => r.status));

try {
  await Promise.reject(new Error("handled"));
} catch (error) {
  console.log("caught:", error.message);
}
```

```output
first
a b
[ 'fulfilled', 'rejected' ]
caught: handled
```

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
});
await new Promise((resolve) => server.listen(0, resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const response = await fetch(url);
console.log(response.ok, response.status);
console.log(await response.json());

server.close();
```

```output
true 200
{ ok: true }
```

`fetch` needs two awaits: one for the response, one for the body.

## JSON

```javascript
const data = { a: 1, b: [2, 3], c: undefined, d: new Date(0) };

console.log(JSON.stringify(data));
console.log(JSON.stringify({ a: 1 }, null, 2));
console.log(JSON.parse('{"a":1}'));

try {
  JSON.parse("{bad}");
} catch (error) {
  console.log(error.constructor.name);
}
```

```output
{"a":1,"b":[2,3],"d":"1970-01-01T00:00:00.000Z"}
{
  "a": 1
}
{ a: 1 }
SyntaxError
```

`undefined` keys vanish and a `Date` becomes a string.

## Modules

```text
// named
export const PI = 3.14;
export function area(r) { return PI * r * r; }
import { PI, area } from "./math.js";          // extension required

// default
export default function main() {}
import main from "./main.js";

// everything
import * as math from "./math.js";

// lazy
const mod = await import("./heavy.js");
```

## Sorting

```javascript
const nums = [10, 9, 100, 1];
console.log("default is alphabetical:", [...nums].sort());
console.log("numeric:", nums.toSorted((a, b) => a - b));
console.log("descending:", nums.toSorted((a, b) => b - a));

const words = ["banana", "Apple", "cherry"];
console.log("locale aware:", words.toSorted((a, b) => a.localeCompare(b)));

const people = [{ n: "b", age: 2 }, { n: "a", age: 2 }, { n: "c", age: 1 }];
console.log("two keys:", people.toSorted((x, y) => x.age - y.age || x.n.localeCompare(y.n)).map((p) => p.n));
```

```output
default is alphabetical: [ 1, 10, 100, 9 ]
numeric: [ 1, 9, 10, 100 ]
descending: [ 100, 10, 9, 1 ]
locale aware: [ 'Apple', 'banana', 'cherry' ]
two keys: [ 'c', 'a', 'b' ]
```

## Formatting for a reader

```javascript
const nbsp = String.fromCharCode(160);
const show = (t) => t.split(nbsp).join(" ");

console.log(show(new Intl.NumberFormat("en-US").format(1234567.891)));
console.log(show(new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(42.5)));
console.log(show(new Intl.NumberFormat("en-US", { notation: "compact" }).format(1234567)));
console.log(new Intl.ListFormat("en").format(["a", "b", "c"]));
console.log(new Intl.RelativeTimeFormat("en").format(-1, "day"));
```

```output
1,234,567.891
$42.50
1.2M
a, b, and c
1 day ago
```

## Quick reference

| Task | Code |
| --- | --- |
| Last element | `arr.at(-1)` |
| Copy an array | `[...arr]` |
| Deep copy | `structuredClone(value)` |
| Remove duplicates | `[...new Set(arr)]` |
| Sort numbers | `arr.toSorted((a, b) => a - b)` |
| Sum | `arr.reduce((t, n) => t + n, 0)` |
| Merge objects | `{ ...a, ...b }` |
| Remove a key | `const { key, ...rest } = obj` |
| Default for null only | `value ?? fallback` |
| Safe property read | `obj?.a?.b` |
| Check an array | `Array.isArray(value)` |
| Check null | `value === null` |
| Check null or undefined | `value == null` |
| Group records | `Object.groupBy(items, fn)` |
| Run in parallel | `await Promise.all(items.map(fn))` |
