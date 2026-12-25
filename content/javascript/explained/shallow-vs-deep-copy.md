---
title: Shallow vs deep copy in JavaScript
description: Why spread only copies one level, what structuredClone handles that JSON cannot, and the four ways to copy ranked by what they lose.
kind: concept
track: javascript
slug: shallow-vs-deep-copy
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: Spread and Object.assign copy one level — nested objects are still shared. structuredClone copies all levels and handles Dates, Maps and cycles. The JSON round-trip is the one most people reach for and the one that loses the most.
related:
  - mutating-vs-returning-new-array
  - why-arrays-are-objects
faq:
  - question: Does the spread operator deep copy?
    answer: No. It copies the top level only. Any nested object or array is shared between the original and the copy.
  - question: Is structuredClone available everywhere?
    answer: Yes, in all current browsers and in Node 17 and later. It is the built-in answer and needs no library.
  - question: What is wrong with JSON.parse(JSON.stringify(x))?
    answer: It turns Dates into strings, drops undefined, functions and symbols, loses Map and Set entirely, and throws on a cycle. Fine for plain data, wrong for anything else.
  - question: How do I copy only part of a structure?
    answer: Spread the top level and explicitly rebuild the branch you will change. That is usually clearer and faster than cloning everything.
---

```javascript copying.js
const original = { name: "ana", address: { city: "Lisbon" } };
const shallow = { ...original };

shallow.name = "ravi";
shallow.address.city = "Porto";

console.log("original:", original);
console.log("copy:    ", shallow);
```

```output
original: { name: 'ana', address: { city: 'Porto' } }
copy:     { name: 'ravi', address: { city: 'Porto' } }
```

Changing `name` affected only the copy. Changing `address.city` affected
**both**, because both objects point at the same `address`.

**The short version**

| | Spread / `Object.assign` | `structuredClone` | JSON round trip |
| --- | --- | --- | --- |
| Depth | One level | **All** levels | All levels |
| `Date` | Shared | A real `Date` | **A string** |
| `Map`, `Set` | Shared | Copied | **Lost** |
| Functions | Shared | **Throws** | Lost |
| Cycles | Shared | Handled | **Throws** |
| Speed | Fastest | Fast | Slowest |

## One level, and no more

```javascript
const original = { a: 1, nested: { b: 2 }, list: [3] };

const spread = { ...original };
const assigned = Object.assign({}, original);

console.log("top level is new:   ", spread !== original);
console.log("nested is shared:   ", spread.nested === original.nested);
console.log("array is shared too:", spread.list === original.list);
console.log("assign behaves the same:", assigned.nested === original.nested);

spread.list.push(99);
console.log("original.list:", original.list);
```

```output
top level is new:    true
nested is shared:    true
array is shared too: true
assign behaves the same: true
original.list: [ 3, 99 ]
```

Spread and `Object.assign` are the same operation written two ways. Both are
shallow, and both are correct and sufficient when the values are primitives.

## The four ways, and what each loses

```javascript
const source = {
  text: "hello",
  when: new Date(0),
  list: [1, 2],
  nested: { deep: true },
  set: new Set([1]),
  map: new Map([["k", "v"]]),
  nothing: undefined,
  fn: () => "x",
};

const viaJson = JSON.parse(JSON.stringify(source));
const viaClone = structuredClone({ ...source, fn: undefined });

console.log("JSON  — date becomes:", typeof viaJson.when);
console.log("JSON  — set becomes: ", JSON.stringify(viaJson.set));
console.log("JSON  — map becomes: ", JSON.stringify(viaJson.map));
console.log("JSON  — undefined:   ", "nothing" in viaJson);
console.log("JSON  — function:    ", "fn" in viaJson);

console.log("clone — date stays:  ", viaClone.when instanceof Date);
console.log("clone — set stays:   ", viaClone.set instanceof Set);
console.log("clone — map stays:   ", viaClone.map instanceof Map);
console.log("clone — nested is new:", viaClone.nested !== source.nested);
```

```output
JSON  — date becomes: string
JSON  — set becomes:  {}
JSON  — map becomes:  {}
JSON  — undefined:    false
JSON  — function:     false
clone — date stays:   true
clone — set stays:    true
clone — map stays:    true
clone — nested is new: true
```

That is the whole comparison. The JSON round-trip quietly destroyed four of
the eight fields; `structuredClone` kept everything it can.

## structuredClone handles cycles

```javascript
const node = { name: "root" };
node.self = node;

const cloned = structuredClone(node);
console.log("cycle survived:", cloned.self === cloned);
console.log("not the original:", cloned !== node);

try {
  JSON.stringify(node);
} catch (error) {
  console.log("JSON cannot:", error.constructor.name);
}

const shared = { value: 1 };
const pair = structuredClone({ a: shared, b: shared });
console.log("sharing preserved:", pair.a === pair.b);
```

```output
cycle survived: true
not the original: true
JSON cannot: TypeError
sharing preserved: true
```

The last line matters more than it looks. Two references to one object stay
**two references to one copy** rather than becoming two separate objects. A
hand-written recursive clone almost never gets that right.

## What structuredClone cannot do

```javascript
try {
  structuredClone({ fn: () => "x" });
} catch (error) {
  console.log(error.constructor.name + ":", error.message.includes("could not be cloned"));
}

class User {
  constructor(name) {
    this.name = name;
  }
  greet() {
    return `hi ${this.name}`;
  }
}

const user = new User("ana");
const clonedUser = structuredClone(user);

console.log("data copied:", clonedUser.name);
console.log("but the class is gone:", clonedUser instanceof User);
console.log("so methods are too:", typeof clonedUser.greet);
```

```output
DOMException: true
data copied: ana
but the class is gone: false
so methods are too: undefined
```

Functions throw. Class instances come back as plain objects with the right
data and no prototype — a trap when you clone something and then try to call
a method on it.

## Arrays

```javascript
const rows = [[1, 2], [3, 4]];

const shallow = [...rows];
shallow[0].push(99);
console.log("spread is shallow:", rows);

const rebuilt = rows.map((row) => [...row]);
rebuilt[1].push(77);
console.log("map + spread:     ", rows);

const deep = structuredClone(rows);
deep[0].push(55);
console.log("structuredClone:  ", rows);

console.log("slice, concat, Array.from are all shallow too:",
  rows.slice()[0] === rows[0], Array.from(rows)[0] === rows[0]);
```

```output
spread is shallow: [ [ 1, 2, 99 ], [ 3, 4 ] ]
map + spread:      [ [ 1, 2, 99 ], [ 3, 4 ] ]
structuredClone:   [ [ 1, 2, 99 ], [ 3, 4 ] ]
slice, concat, Array.from are all shallow too: true true
```

Only the first line changed the original. `map((row) => [...row])` is the
one-level-deep copy, and it is usually all a two-dimensional array needs.

## The practical pattern

```javascript
const state = {
  user: { name: "ana", prefs: { theme: "dark" } },
  items: [1, 2],
};

const next = {
  ...state,
  user: { ...state.user, prefs: { ...state.user.prefs, theme: "light" } },
};

console.log("changed:  ", next.user.prefs.theme);
console.log("original: ", state.user.prefs.theme);
console.log("items reused, not copied:", next.items === state.items);
```

```output
changed:   light
original:  dark
items reused, not copied: true
```

This is how every state library updates nested data: spread down the path you
are changing, and **share** everything else. It is faster than a deep clone
and it makes the change explicit — you can see exactly which branches are new.

## Choosing

| Your data | Use |
| --- | --- |
| Flat object or array of primitives | `{ ...obj }` / `[...arr]` |
| One level of nesting | `arr.map((row) => [...row])` |
| Deep, with Dates, Maps, Sets or cycles | `structuredClone(value)` |
| Deep, plain JSON data only | `structuredClone` still — it is faster and safer |
| Class instances you need back as instances | rebuild them by hand |
| Changing one branch of a state tree | spread down the path |

The JSON round-trip has no row of its own, because there is no case left
where it is the best answer.

:::keypoints
- Spread and `Object.assign` copy one level; everything nested stays shared.
- `structuredClone` is the built-in deep copy and handles dates, maps and cycles.
- The JSON round trip loses five kinds of value silently — do not use it to clone.
- One level deep is often all you need, and is much cheaper.
- `structuredClone` throws on functions, which is a feature: it tells you.
:::
