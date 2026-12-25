---
title: if, else if and else
description: How JavaScript decides which branch runs, what counts as truthy, and why an empty array passes a test you expected it to fail.
kind: lesson
track: javascript
block: B · Control flow
order: 9
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: An if runs its block when the condition is truthy. Branches are tested in order and only the first match runs. The surprise is that an empty array and an empty object are both truthy, so check length rather than the value.
faq:
  - question: Why is an empty array truthy?
    answer: Because every object is truthy, and an array is an object. Only eight values are falsy, and none of them is an object. Test items.length instead of items.
  - question: Do I need braces for a one-line if?
    answer: They are optional and you should write them anyway. A later edit that adds a second line to a braceless if silently leaves it outside the branch, which is a classic bug.
  - question: Is there a ternary?
    answer: Yes — condition ? whenTrue : whenFalse. Use it for one short expression; nested ternaries are far harder to read than an if block.
  - question: When should I use switch instead?
    answer: When you are comparing one value against several fixed options. For ranges or unrelated conditions, an if chain is clearer.
---

```javascript
const score = 72;

if (score >= 90) {
  console.log("excellent");
} else if (score >= 60) {
  console.log("pass");
} else {
  console.log("fail");
}
```

```output
pass
```

The chain stops at the first branch that matches, so the **narrowest** condition
goes first:

```javascript
const score = 95;

if (score >= 60) console.log("pass");
else if (score >= 90) console.log("excellent");   // never reached

if (score >= 60) console.log("separate: pass");
if (score >= 90) console.log("separate: excellent");
```

```output
pass
separate: pass
separate: excellent
```

A chain picks one; separate `if` statements each ask their own question.

:::syntax
```javascript
if (condition) {
  ...
} else if (other) {
  ...
} else {
  ...
}
```
:::

:::warning
The one that catches everybody: an **empty array and an empty object are both
truthy**. `if (items)` is always true, so check `items.length`.
:::

## Why it works — truthiness

The condition is converted to a boolean. Exactly eight values are falsy:
`false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`. **Everything else is
truthy**, including every object:

```javascript
const checks = [[], {}, "0", "false", 0, "", null, undefined, NaN];
console.log(checks.map(Boolean));
```

```output
[
  true,  true,  true,
  true,  false, false,
  false, false, false
]
```

The first two are the trap. In Python an empty list is falsy; in JavaScript it
is not, because it is an object:

```javascript
const items = [];

if (items) console.log("this runs — an array is always truthy");
if (items.length) console.log("this does not");
if (items.length === 0) console.log("the correct check for empty");
```

```output
this runs — an array is always truthy
the correct check for empty
```

The same applies to `{}`. For an object, `Object.keys(obj).length === 0`.

## Checking for missing values

```javascript
const show = (value) => {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (!value) return "falsy but present";
  return "has a value";
};

console.log([undefined, null, 0, "", "x", []].map(show));
```

```output
[
  'undefined',
  'null',
  'falsy but present',
  'falsy but present',
  'has a value',
  'has a value'
]
```

`if (!value)` cannot tell a real `0` from a missing one. When that matters,
compare explicitly — or use `value == null`, which is true for `null` and
`undefined` and nothing else.

## The ternary

```javascript
const enabled = true;
const status = enabled ? "on" : "off";
console.log(status);

const count = 1;
console.log(`${count} item${count === 1 ? "" : "s"}`);
```

```output
on
1 item
```

Good for one short expression inside a template literal. Bad for anything
nested.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `if (items)` for an empty array | Always true — arrays are objects | `if (items.length)` |
| `=` instead of `===` | Assigns, then tests the assigned value. **Not** a syntax error here | `===` |
| Braceless `if` plus a second line | The second line always runs | Always use braces |
| `if (x == true)` | Converts, and breaks for truthy non-`true` values | `if (x)` |

The second row is worth seeing, because Python refuses this and JavaScript does not:

```javascript
let x = 1;
if (x = 5) console.log("assigned, then truthy:", x);
```

```output
assigned, then truthy: 5
```

## Practice

```javascript
const value = 0;

if (value) console.log("truthy");
else if (value === 0) console.log("exactly zero");
else console.log("something else");

const list = [];
console.log(list ? "truthy" : "falsy", list.length ? "has items" : "empty");
```

<details><summary>Answer</summary>

`exactly zero`, then `truthy empty`. Zero is falsy so the first branch is
skipped; the empty array is truthy while its length is not. Those two lines
contain the whole of JavaScript truthiness that matters day to day.

</details>

:::keypoints
- Only the first matching branch of an `if` / `else if` / `else` chain runs.
- Falsy values are exactly: `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`.
- Everything else is truthy — including `[]`, `{}` and `"0"`.
- `if (x = 5)` is legal JavaScript and always wrong; linters catch it, the parser will not.
- Use `=== null`, `=== undefined` or `??` when you need to tell missing from empty.
:::
