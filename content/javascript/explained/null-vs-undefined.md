---
title: null vs undefined in JavaScript
description: Who sets each one, why JSON keeps one and drops the other, how defaults treat them differently, and when the distinction is worth enforcing.
kind: concept
track: javascript
slug: null-vs-undefined
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: undefined means nobody set a value — JavaScript produces it. null means someone deliberately set "no value" — only your code produces it. The distinction only pays off if you apply it consistently.
related:
  - why-typeof-null-is-object
  - equals-equals-vs-strict-equals
faq:
  - question: Which should I use for "no value"?
    answer: null, when you are the one deciding. Leave undefined to mean "never set", which is what the language already uses it for.
  - question: Why does JSON.stringify drop undefined but keep null?
    answer: Because JSON has null and has no undefined. A property whose value is undefined is omitted entirely, which can silently change the shape of what you send.
  - question: Do default parameters work for both?
    answer: No. A default applies only for undefined. Passing null means "I am giving you a value", and the default is skipped.
  - question: Should I check both?
    answer: Usually yes, and `value == null` is the idiomatic way — it is true for exactly null and undefined and nothing else. It is the one defensible use of loose equality.
---

```javascript values.js
let neverSet;
const deliberatelyEmpty = null;

console.log(neverSet, deliberatelyEmpty);
console.log(typeof neverSet, typeof deliberatelyEmpty);
console.log(neverSet == deliberatelyEmpty);
console.log(neverSet === deliberatelyEmpty);
```

```output
undefined null
undefined object
true
false
```

Loosely equal to each other and to nothing else. Strictly, two different
values of two different types.

**The short version**

| | `undefined` | `null` |
| --- | --- | --- |
| Means | Nobody set a value | Someone set "no value" **deliberately** |
| Produced by | JavaScript | Only your code |
| `typeof` | `"undefined"` | `"object"` — [a famous bug](/javascript/explained/why-typeof-null-is-object/) |
| Triggers a default parameter | **Yes** | No |
| `JSON.stringify` | The key disappears | `null` |

## Where each one comes from

```javascript
const object = { a: 1 };
const array = [1];

console.log("missing property:  ", object.missing);
console.log("out of range:      ", array[9]);
console.log("no return:         ", (() => {})());
console.log("missing argument:  ", ((x) => x)());
console.log("after a plain let: ", (() => { let x; return x; })());
console.log("void:              ", void 0);

console.log("null is only ever yours:", JSON.parse('{"found": null}').found);
console.log("and from the DOM:        document.querySelector returns null");
```

```output
missing property:   undefined
out of range:       undefined
no return:          undefined
missing argument:   undefined
after a plain let:  undefined
void:               undefined
null is only ever yours: null
and from the DOM:        document.querySelector returns null
```

Six sources of `undefined`, all of them the language saying "there is nothing
here". `null` appears only where a person or an API chose it — a JSON field, a
failed DOM lookup, a database column.

## Defaults treat them differently

```javascript
const greet = (name = "friend") => `hello ${name}`;

console.log(greet());
console.log(greet(undefined));
console.log(greet(null));
console.log(greet(""));

const { a = "default" } = { a: undefined };
const { b = "default" } = { b: null };
console.log(a, b);
```

```output
hello friend
hello friend
hello null
hello 
default null
```

A default parameter fires for `undefined` and **only** for `undefined`.

Passing nothing and passing `undefined` are identical — both mean "I did not
give you this argument". Passing `null` is an argument, so the default is
skipped and the function gets a `null` it probably was not written to handle.

Destructuring defaults follow the same rule: `a` took the default because its
value was `undefined`; `b` kept its `null`.

This is the most practical difference between the two values, and the one that
causes real bugs: an API that returns `null` for an absent field will defeat
every default parameter you wrote.

## JSON keeps one and deletes the other

```javascript
const payload = { kept: null, dropped: undefined, nested: { also: undefined } };

console.log(JSON.stringify(payload));
console.log(JSON.parse(JSON.stringify(payload)));

console.log(JSON.stringify([1, undefined, 3]));
console.log(JSON.stringify({ fn: () => {}, sym: Symbol("x"), n: 1 }));
```

```output
{"kept":null,"nested":{}}
{ kept: null, nested: {} }
[1,null,3]
{"n":1}
```

Three different behaviours for `undefined` in one output. In an **object** the
key disappears. In an **array** it becomes `null`, because an array cannot
have a hole in the middle of its JSON. Functions and symbols vanish like
`undefined`.

This matters when a PATCH request means "update these fields": sending
`{ name: undefined }` sends `{}` and changes nothing, while
`{ name: null }` sends an explicit null and may clear the field.

## Checking for either

```javascript
const values = [null, undefined, 0, "", false, NaN, [], {}];

for (const value of values) {
  const label = JSON.stringify(value) ?? "undefined";
  console.log(
    `${label.padEnd(10)} ==null:${String(value == null).padEnd(6)} ` +
      `??:${String(value ?? "DEFAULT").padEnd(10)} ` +
      `||:${String(value || "DEFAULT")}`,
  );
}
```

```output
null       ==null:true   ??:DEFAULT    ||:DEFAULT
undefined  ==null:true   ??:DEFAULT    ||:DEFAULT
0          ==null:false  ??:0          ||:DEFAULT
""         ==null:false  ??:           ||:DEFAULT
false      ==null:false  ??:false      ||:DEFAULT
null       ==null:false  ??:NaN        ||:DEFAULT
[]         ==null:false  ??:           ||:
{}         ==null:false  ??:[object Object] ||:[object Object]
```

Three things to take from that table.

The sixth row is labelled `null` and is actually `NaN` — `JSON.stringify(NaN)`
returns the string `"null"`, which is its own lesson about JSON. The `??`
column gives it away.

`value == null` is `true` for exactly `null` and `undefined`. This is the one
place loose equality is worth using deliberately — it is shorter and clearer
than `value === null || value === undefined`.

`??` and `||` differ on `0`, `""` and `false`. `||` replaces every falsy
value, so a legitimate zero or empty string becomes the default. `??` only
replaces null and undefined. Prefer `??` unless you genuinely want the falsy
behaviour.

## Where the distinction earns its keep

```javascript
const findUser = (id) => (id === 1 ? { id: 1, name: "ana" } : null);
const cache = new Map([[1, { id: 1, name: "ana" }]]);

const lookup = (id) => cache.get(id);

console.log("found:       ", findUser(1));
console.log("searched, no result:", findUser(2));
console.log("not in cache:", lookup(99));
console.log("tell them apart:", lookup(99) === undefined, findUser(2) === null);
```

```output
found:        { id: 1, name: 'ana' }
searched, no result: null
not in cache: undefined
tell them apart: true true
```

This is the convention worth adopting: **`null` means "I looked and there is
nothing"; `undefined` means "I have not looked"**. A cache that returns
`undefined` for a miss and `null` for a known-absent value can tell those two
apart, which a single sentinel cannot.

## Things that trip people up

```javascript
console.log("arithmetic:", null + 1, undefined + 1);
console.log("comparison:", null > 0, null >= 0, null == 0);
console.log("truthiness:", Boolean(null), Boolean(undefined));
console.log("typeof:    ", typeof null, typeof undefined);

const sparse = [1, , 3];
console.log("sparse hole:", sparse[1], 1 in sparse);
console.log("explicit:   ", [1, undefined, 3][1], 1 in [1, undefined, 3]);
```

```output
arithmetic: 1 NaN
comparison: false true false
truthiness: false false
typeof:     object undefined
sparse hole: undefined false
explicit:    undefined true
```

`null + 1` is `1` because `null` converts to `0` in arithmetic; `undefined`
converts to `NaN`. And `null >= 0` is `true` while `null == 0` is `false`,
because relational operators convert to numbers and `==` has a special rule
for null. These are not worth memorising — they are worth never relying on.

The last two lines show a third kind of absence: a **hole** in a sparse array
reads as `undefined` but is not actually there, which `in` can detect.

## The rule

| | `undefined` | `null` |
| --- | --- | --- |
| Produced by | the language | your code |
| Means | never set | deliberately empty |
| `typeof` | `"undefined"` | `"object"` (a bug) |
| Triggers a default parameter | yes | no |
| In `JSON.stringify` | key dropped | kept as `null` |
| In arithmetic | `NaN` | `0` |

Use `null` when you choose emptiness, never assign `undefined` yourself, and
check for both with `== null` or `?.` and `??`.

:::keypoints
- `undefined` is what JavaScript produces; `null` is what your code chooses.
- Default parameters and destructuring defaults fire for `undefined` only.
- `??` and `?.` treat both the same, which is usually what you want.
- `JSON.stringify` drops `undefined` keys and keeps `null` ones.
- Return `null` for "looked, found nothing" — it says the search happened.
:::
