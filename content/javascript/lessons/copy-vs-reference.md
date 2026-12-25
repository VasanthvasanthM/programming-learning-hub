---
title: Copy vs reference
description: Why changing one object changed another, the three ways to copy, and why a function can change your array but not replace it.
kind: lesson
track: javascript
block: C · Data structures
order: 22
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Assignment never copies an object — it points a second name at the same one. Primitives are copied because they are the value itself. Every surprise in this lesson follows from that one difference.
faq:
  - question: Why did changing b also change a?
    answer: Because b = a made a second name for one object, not a second object. Use spread or structuredClone when you want an independent copy.
  - question: Which copy should I use?
    answer: Spread or Object.assign for one level, structuredClone for a real deep copy. Avoid JSON round-tripping — it loses dates, undefined, functions, Map and Set.
  - question: Can a function change the array I passed in?
    answer: It can change the contents, because it has a reference to the same array. It cannot make your variable point at a different array — assigning to the parameter only moves the local name.
  - question: Does const stop this?
    answer: No. const protects the binding, not the contents. A const object can be modified freely; only repointing the name is blocked.
---

**What gets copied**

| | Primitives | Objects, arrays, functions |
| --- | --- | --- |
| `b = a` | A copy of the value | A second **name** for one object |
| Changing `b` affects `a` | No | Yes |
| To get a real copy | Nothing to do | Spread, or `structuredClone(a)` |
| Compared by | Value | **Identity** |

## Two names, one object

```javascript
const a = { count: 1 };
const b = a;
b.count = 2;

console.log(a.count, a === b);

let x = 1;
let y = x;
y = 2;
console.log(x, y);
```

```output
2 true
1 2
```

Objects are shared; primitives are copied. That is the whole rule.

## Making a real copy

```javascript
const original = { name: "ana", tags: ["a"] };

const spread = { ...original };
const assigned = Object.assign({}, original);
const deep = structuredClone(original);

spread.name = "ravi";                   // top level: independent
spread.tags.push("b");                  // nested: shared

console.log(original.name, original.tags);
console.log(deep.tags === original.tags);
```

```output
ana [ 'a', 'b' ]
false
```

Spread and `Object.assign` copy one level. `structuredClone` copies everything.

## Why it works — and what each copy really does

```javascript
const source = {
  text: "hello",
  when: new Date(0),
  nested: { n: 1 },
  list: [1, 2],
  nothing: undefined,
  fn() { return 1; },
};

const shallow = { ...source };
const cloned = structuredClone({ ...source, fn: undefined });
const json = JSON.parse(JSON.stringify(source));

console.log(shallow.nested === source.nested, cloned.nested === source.nested);
console.log(cloned.when instanceof Date, typeof json.when);
console.log("nothing" in json, "fn" in json);
```

```output
true false
true string
false false
```

Three facts in that output. The spread shares `nested` and the clone does not.
`structuredClone` keeps the `Date`, while JSON turns it into a string. And JSON
silently drops `undefined` values and functions — three different kinds of
quiet data loss in one line.

`structuredClone` also handles cycles, which JSON cannot:

```javascript
const node = { name: "root" };
node.self = node;

const copy = structuredClone(node);
console.log(copy.self === copy, copy !== node);

try {
  JSON.stringify(node);
} catch (error) {
  console.log(error.constructor.name + ":", error.message.split("\n")[0]);
}
```

```output
true true
TypeError: Converting circular structure to JSON
```

## Passing to a function

```javascript
const mutate = (items) => {
  items.push("added");                  // changes the caller's array
};

const replace = (items) => {
  items = ["new"];                      // only moves the local name
  return items;
};

const data = ["original"];
mutate(data);
console.log(data);

const returned = replace(data);
console.log(data, returned);
```

```output
[ 'original', 'added' ]
[ 'original', 'added' ] [ 'new' ]
```

The function can change the object it was handed. It cannot change which object
your variable points at.

The safe habit is to return a new value instead of mutating:

```javascript
const withAdded = (items, item) => [...items, item];

const before = ["a"];
const after = withAdded(before, "b");
console.log(before, after);
```

```output
[ 'a' ] [ 'a', 'b' ]
```

## Comparing

```javascript
console.log({ a: 1 } === { a: 1 });
console.log([1, 2] === [1, 2]);
console.log(JSON.stringify({ a: 1 }) === JSON.stringify({ a: 1 }));
console.log(JSON.stringify({ a: 1, b: 2 }) === JSON.stringify({ b: 2, a: 1 }));
```

```output
false
false
true
false
```

`===` compares identity. The JSON trick works only when the key order matches,
which is why real codebases use a deep-equal helper rather than string
comparison.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `const` expecting immutability | It protects the name, not the contents | `Object.freeze`, or do not mutate |
| Spread expecting a deep copy | One level only | `structuredClone(x)` |
| Stringify-and-parse as a clone | Loses dates, functions, `Map` and `Set`; throws on cycles | `structuredClone(x)` |
| Mutating a parameter | The caller sees the change | Return a new value |

## Practice

```javascript
const settings = { theme: "dark", layout: { cols: 2 } };
const copy = { ...settings };
copy.theme = "light";
copy.layout.cols = 4;
console.log(settings);
```

<details><summary>Answer</summary>

`{ theme: 'dark', layout: { cols: 4 } }`. The theme change stayed in the copy;
the layout change did not, because both objects point at the same `layout`.
`structuredClone(settings)` would have kept them fully apart.

</details>

:::keypoints
- Assignment copies the **reference** for objects, and the value for primitives.
- `const` stops the name moving; it does nothing about the contents.
- Spread and `Object.assign` are shallow; `structuredClone` is deep.
- Inside a function, mutating the argument affects the caller; reassigning it does not.
- Objects compare by identity, so two identical-looking objects are never equal.
:::
