---
title: "== vs === in JavaScript"
description: The practical rule, the one exception worth making, and what Object.is does that neither of them does — with the comparison table run as code.
kind: concept
track: javascript
slug: equals-equals-vs-strict-equals
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: Use === everywhere. It compares type and value with no conversion, so the result never depends on a rule you have to remember. The single exception is value == null, which matches null and undefined together.
related:
  - why-equals-equals-coerces
  - null-vs-undefined
faq:
  - question: Is === slower?
    answer: No, it is marginally faster, because it can stop as soon as the types differ. The difference is irrelevant either way.
  - question: Does === compare objects by content?
    answer: No. Two objects are strictly equal only if they are the same object. Compare contents with a helper or by comparing specific fields.
  - question: What about Object.is?
    answer: It is === with two fixes: NaN equals itself, and +0 does not equal -0. Use it when either of those matters, which is rare.
  - question: Should I use !== as well?
    answer: Yes, the same rule applies. != has exactly the same coercion problems as ==.
---

```javascript equality.js
console.log("1" == 1, "1" === 1);
console.log(null == undefined, null === undefined);
console.log([] == "", [] === "");
```

```output
true false
true false
true false
```

Every `==` on the left is a conversion you did not write. Every `===` on the
right is the answer to the question as asked.

**The short version**

| | `===` | `==` |
| --- | --- | --- |
| Converts first | No | Yes |
| Predictable | Always | Only if you memorise the rules |
| Use it | **Everywhere** | One exception, below |

:::tip
The single defensible `==` is `value == null`, which is `true` for both `null`
and `undefined` and nothing else.
:::

## The whole comparison

```javascript
const pairs = [
  ["1", 1],
  [1, 1],
  [null, undefined],
  [true, 1],
  [[], ""],
  [[], false],
  ["", 0],
  [NaN, NaN],
  [{}, {}],
  [0, -0],
];

const show = (v) => (typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? "[]" : v && typeof v === "object" ? "{}" : String(v));

console.log("left".padEnd(11), "right".padEnd(11), "==".padEnd(7), "===".padEnd(7), "Object.is");
for (const [a, b] of pairs) {
  console.log(
    show(a).padEnd(11),
    show(b).padEnd(11),
    String(a == b).padEnd(7),
    String(a === b).padEnd(7),
    String(Object.is(a, b)),
  );
}
```

```output
left        right       ==      ===     Object.is
"1"         1           true    false   false
1           1           true    true    true
null        undefined   true    false   false
true        1           true    false   false
[]          ""          true    false   false
[]          false       true    false   false
""          0           true    false   false
NaN         NaN         false   false   true
{}          {}          false   false   false
0           0           true    true    false
```

Read the last three rows.

`NaN` is the only value where `Object.is` says yes and `===` says no. The
final row is `0` and `-0`: the only pair where `===` says yes and `Object.is`
says no. Everywhere else the two agree.

That last row also prints as `0  0` rather than `0  -0`, because
`String(-0)` is `"0"` — negative zero hides itself from almost every way of
displaying it. `Object.is` and `1 / value` are the two ways to see it.

And `{} === {}` is `false` because they are two different objects — which is
the next section.

## === does not compare contents

```javascript
const a = { id: 1 };
const b = { id: 1 };
const c = a;

console.log("a === b:", a === b);
console.log("a === c:", a === c);

console.log("same fields:", a.id === b.id);
console.log("by JSON:    ", JSON.stringify(a) === JSON.stringify(b));

console.log("arrays too: ", [1, 2] === [1, 2], [1, 2].join() === [1, 2].join());
```

```output
a === b: false
a === c: true
same fields: true
by JSON:     true
arrays too:  false true
```

For objects, both `==` and `===` ask **"is this the same object"**, not "does
it hold the same data". Neither operator will ever compare contents, so this
is not a reason to prefer one.

The `JSON.stringify` trick works only when the keys are in the same order and
the values are JSON-safe. For anything real, compare the fields you care
about.

## The decision, as a rule

```javascript
const value = "";

console.log("strict, explicit:", value === "" || value === null);
console.log("nullish only:    ", value == null);
console.log("falsy check:     ", !value);
console.log("defined check:   ", value !== undefined);
```

```output
strict, explicit: true
nullish only:     false
falsy check:      true
defined check:    true
```

Four different questions about one value, three different answers. The point
is not that one is right — it is that `===` forces you to state which question
you are asking.

| You want | Write |
| --- | --- |
| Exactly this value | `a === b` |
| Null or undefined, either one | `a == null` |
| Any falsy value | `!a` |
| Not undefined, but null is fine | `a !== undefined` |
| NaN | `Number.isNaN(a)` |
| Same object | `a === b` |
| Same contents | compare fields, or a deep-equal helper |

## switch is always strict

```javascript
const code = "1";

switch (code) {
  case 1:
    console.log("matched the number");
    break;
  case "1":
    console.log("matched the string");
    break;
  default:
    console.log("no match");
}

console.log("even though:", code == 1);
```

```output
matched the string
even though: true
```

`switch` uses strict equality with no option to change it. Code that relies on
`==` elsewhere and then switches on the same value will behave differently in
the two places, for no visible reason.

## Where `==` reads better

```javascript
const settings = { timeout: 0, retries: null };

const strict = (v) => v === null || v === undefined;
const loose = (v) => v == null;

for (const key of ["timeout", "retries", "missing"]) {
  const value = settings[key];
  console.log(`${key.padEnd(8)} strict:${strict(value)} loose:${loose(value)}`);
}
```

```output
timeout  strict:false loose:false
retries  strict:true loose:true
missing  strict:true loose:true
```

Identical results, and the second is half the length. This is the one place
the style guides agree an exception is worth making — and note it correctly
leaves `timeout: 0` alone, which a truthiness check would not.

## The summary

Use `===` and `!==`. Use `== null` when you mean "null or undefined". Use
`Object.is` only for `NaN` or signed zero. Never use `==` with a number and a
string and hope.

If you find yourself needing `==` to make a comparison work, the real problem
is that a value arrived with the wrong type — fix it where it entered, not at
the comparison.

:::keypoints
- `===` compares type and value with no conversion — the result never depends on a rule.
- `==` converts first, which is why `"" == 0` and `"0" == false` are both `true`.
- `value == null` is the one idiom worth keeping: it catches `null` and `undefined`.
- Modern code prefers `??` and `?.`, which make even that case explicit.
- Linters flag `==` by default, and that default is right.
:::
