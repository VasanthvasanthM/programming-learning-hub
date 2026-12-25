---
title: Map and Set
description: When a Map beats a plain object, why a Set makes membership instant, and the trap of using objects as keys without meaning to.
kind: lesson
track: javascript
block: C · Data structures
order: 21
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A Map holds key-value pairs with keys of any type, keeps insertion order and has a real size. A Set holds unique values and answers membership questions in roughly constant time, which replaces scanning an array.
faq:
  - question: When should I use a Map instead of an object?
    answer: When keys are not strings, when you add and remove often, when you need a reliable size, or when the keys come from user data and could collide with built-in names.
  - question: Does a Set compare objects by contents?
    answer: No, by identity. Two separate objects with the same fields are two different members. Use a key you build yourself, such as JSON of the fields, when contents are what matter.
  - question: How do I turn a Set back into an array?
    answer: Spread it — [...mySet] — or Array.from(mySet). Both keep insertion order.
  - question: What are WeakMap and WeakSet for?
    answer: Attaching data to objects without stopping them being garbage collected. They are not iterable and have no size. You will mostly meet them in library code.
---

**Object, Map or Set?**

| | `Object` | `Map` | `Set` |
| --- | --- | --- | --- |
| Keys | Strings only | **Any type** | — (holds values) |
| Size | `Object.keys(o).length` | `.size` | `.size` |
| Order | Mostly insertion, integers first | Insertion | Insertion |
| Frequent add and delete | Slower | Built for it | Built for it |
| `JSON.stringify` | Works | Gives `{}` | Gives `{}` |
| Use for | A fixed record | A real dictionary | Unique values, fast membership |

## Set — unique values, fast membership

```javascript
const seen = new Set(["a", "b", "a"]);

seen.add("c");
seen.delete("zzz");                       // no error if missing

console.log(seen.size, seen.has("a"), [...seen]);
console.log([...new Set([3, 1, 3, 2])]);  // deduplicate, order kept
```

```output
3 true [ 'a', 'b', 'c' ]
[ 3, 1, 2 ]
```

Unlike a plain object or array, a `Set` keeps insertion order **and** gives you
`size` directly.

## Why a Set — the measurable reason

```javascript
const size = 20000;
const values = Array.from({ length: size }, (_, i) => `id-${i}`);
const asSet = new Set(values);
const needle = `id-${size - 1}`;          // worst case: the last one

let arrayHits = 0;
const arrayStart = process.hrtime.bigint();
for (let i = 0; i < 200; i += 1) if (values.includes(needle)) arrayHits += 1;
const arrayTime = process.hrtime.bigint() - arrayStart;

let setHits = 0;
const setStart = process.hrtime.bigint();
for (let i = 0; i < 200; i += 1) if (asSet.has(needle)) setHits += 1;
const setTime = process.hrtime.bigint() - setStart;

console.log(arrayHits === setHits, "same answers");
console.log("set is faster:", setTime < arrayTime);
```

```output
true same answers
set is faster: true
```

Same answer, and `includes` had to walk 20,000 items each time while `has` did
one lookup. Inside another loop that difference is the gap between instant and
frozen.

## Set operations

```javascript
const monday = new Set(["ana", "ravi", "mei"]);
const tuesday = new Set(["ravi", "mei", "sam"]);

console.log([...monday.intersection(tuesday)].sort());
console.log([...monday.union(tuesday)].sort());
console.log([...monday.difference(tuesday)].sort());
console.log(monday.isSupersetOf(new Set(["ana"])));
```

```output
[ 'mei', 'ravi' ]
[ 'ana', 'mei', 'ravi', 'sam' ]
[ 'ana' ]
true
```

These methods are recent (ES2025 / Node 22+). On older runtimes you write them
with `filter` and spread.

## Map — keys of any type

```javascript
const scores = new Map();

scores.set("ana", 31);
scores.set(1, "number one");
scores.set("1", "string one");            // a DIFFERENT key

console.log(scores.get("ana"), scores.size);
console.log(scores.get(1), scores.get("1"));
console.log(scores.has("ravi"), scores.get("ravi"));

for (const [key, value] of scores) console.log(key, "->", value);
```

```output
31 3
number one string one
false undefined
ana -> 31
1 -> number one
1 -> string one
```

In a plain object, `1` and `"1"` are the same key. In a `Map` they are not.

## Why it works — identity, not contents

Both `Map` and `Set` compare keys by identity for objects:

```javascript
const a = { id: 1 };
const b = { id: 1 };

const set = new Set([a, b]);
console.log(set.size);                    // two different objects

set.add(a);
console.log(set.size);                    // already there

const byContents = new Set([a, b].map((o) => JSON.stringify(o)));
console.log(byContents.size);
```

```output
2
2
1
```

Two objects with identical fields are two members, because they are two
objects. When contents are what matter, build a string key yourself.

That identity rule is also what makes object keys useful:

```javascript
const meta = new Map();
const user = { name: "ana" };

meta.set(user, { lastSeen: "today" });
console.log(meta.get(user));
console.log(meta.get({ name: "ana" }));   // a different object
```

```output
{ lastSeen: 'today' } 
undefined
```

Attaching data to an object without touching the object itself — which a plain
object cannot do, because its keys would be stringified to
`"[object Object]"`.

## Object or Map?

| Use an object when | Use a Map when |
|---|---|
| keys are fixed, known strings | keys are dynamic or not strings |
| you want JSON directly | you add and remove often |
| it is a record or config | you need `size` and ordering |

```javascript
const map = new Map([["a", 1], ["b", 2]]);
console.log(Object.fromEntries(map));
console.log(new Map(Object.entries({ a: 1 })));
console.log(JSON.stringify(map), JSON.stringify(Object.fromEntries(map)));
```

```output
{ a: 1, b: 2 }
Map(1) { 'a' => 1 }
{} {"a":1,"b":2}
```

That last line is the one gotcha: `JSON.stringify` of a `Map` is `{}`. Convert
with `Object.fromEntries` before serialising.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An object with user-supplied keys | `constructor` and `__proto__` behave strangely | A `Map` does not care |
| Expecting a `Set` to deduplicate objects by value | It compares **identity** | Key by a string you derive |
| `JSON.stringify` on a `Map` | Produces `{}` | Spread it to an array first |
| `map.length` | `undefined` | `map.size` |

## Practice

```javascript
const ids = [1, 2, 2, 3];
console.log(new Set(ids).size, [...new Set(ids)]);

const m = new Map([["a", 1]]);
console.log(m.size, m.get("a"), m.get("b"), [...m.keys()]);
```

<details><summary>Answer</summary>

`3 [ 1, 2, 3 ]` then `1 1 undefined [ 'a' ]`. A missing key gives `undefined`
from `get`, exactly as a plain object would — use `has` when you need to tell
"absent" from "present but undefined".

</details>

:::keypoints
- A `Set` answers "is this in here?" in roughly one step, whatever its size.
- A `Map` takes keys of any type, keeps insertion order and has a real `.size`.
- Both compare by **identity**, so two equal-looking objects are two members.
- Neither survives `JSON.stringify` — spread it to an array first.
- Use an object for a fixed record, a `Map` for a dictionary that changes.
:::
