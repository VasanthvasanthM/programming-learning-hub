---
title: Comments, semicolons and style
description: What to comment and what not to, whether semicolons are optional, and the one place automatic semicolon insertion really bites.
kind: lesson
track: javascript
block: A · Getting started
order: 7
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Comments start with // or wrap in a block. Semicolons are technically optional because the parser inserts them, but there are cases where it inserts one you did not want — so write them, or let a formatter write them for you.
faq:
  - question: Are semicolons required?
    answer: No, the parser inserts them. But automatic insertion follows rules, not intent, and a line starting with a bracket can join itself to the line above. Writing them, or running Prettier, removes the question.
  - question: What is a JSDoc comment?
    answer: A block comment starting with two stars, holding tags such as param and returns. Editors read it for autocomplete and inline help even without TypeScript, which makes it worth writing for anything shared.
  - question: Should I use a formatter?
    answer: Yes. Prettier settles every spacing argument automatically and removes an entire category of review comment. Run it on save.
  - question: Tabs or spaces, and how many?
    answer: Two spaces is the overwhelming convention in JavaScript, unlike Python's four. Whichever you pick, let the formatter enforce it rather than doing it by hand.
---

**At a glance**

| | |
| --- | --- |
| Line comment | `// like this` |
| Block comment | `/* like this */` |
| Documented function | A `/** JSDoc */` block, which editors read |
| Semicolons | Technically optional — the parser inserts them, [sometimes wrongly](#semicolons-and-where-they-bite) |
| The habit worth having | Let a formatter (Prettier) decide every style question |

## Comments

```javascript
// a line comment

/* a block comment,
   over several lines */

const total = 42;        // a trailing comment

// Retry three times: the upstream service drops the first connection
// after an idle period. Two was not enough.
const attempts = 3;

console.log(total, attempts);
```

```output
42 3
```

The last comment is the only one worth keeping. The others repeat what the code
already says, and a comment that repeats the code goes stale and then lies.

Comment the **why**: the reason for an unobvious number, the bug a line works
around, the unit a value is in.

## JSDoc

```javascript
/**
 * Area of a rectangle, in square metres.
 * @param {number} width
 * @param {number} height
 * @returns {number}
 */
function area(width, height) {
  return width * height;
}

console.log(area(3, 4));
```

```output
12
```

Editors read those tags and give you autocomplete and inline types without
TypeScript. Worth writing on anything another file will call.

## Semicolons, and where they bite

JavaScript inserts semicolons for you. Usually that is fine:

```javascript
const a = 1
const b = 2
console.log(a + b)
```

```output
3
```

The problem is that insertion follows rules rather than intent. A line starting
with `(`, `[`, `` ` ``, `+`, `-` or `/` can be joined to the line above:

```javascript
const value = 5
const items = [1, 2]

// No semicolon after 5 — the next line starts with [, so these join
const broken = value
[0]

console.log(broken);
```

```output
undefined
```

The parser read `value[0]` — indexing a number — which gives `undefined`
instead of the `5` you wrote. No error, just a wrong value.

The famous one is `return`:

```javascript
function withNewline() {
  return
  { ok: true };
}

function correct() {
  return {
    ok: true,
  };
}

console.log(withNewline(), correct());
```

```output
undefined { ok: true }
```

A semicolon is inserted **immediately after `return`**, because `return` cannot
have a line break before its value. The object below becomes unreachable code.
Keep the brace on the same line as `return`.

## Why it works

The grammar says a statement ends at a newline **only if continuing would be a
syntax error**. `value` followed by `[0]` is perfectly valid as an index, so no
semicolon is inserted. `return` is one of a handful of keywords with a
restricted production — a line break after it always ends the statement.

That is the whole of it: insertion is not "add a semicolon where a human would".
Writing them yourself, or letting Prettier write them, means never needing to
know the list.

## Style

```javascript
const totalItems = 10;          // camelCase
const MAX_RETRIES = 3;          // UPPER_CASE for real constants
class OrderLine {}              // PascalCase
const _internal = "by convention only";

console.log(totalItems, MAX_RETRIES, OrderLine.name, _internal);
```

```output
10 3 OrderLine by convention only
```

The conventions nearly every codebase follows: two-space indentation, camelCase
for variables and functions, PascalCase for classes, `const` by default,
strict equality, and no unused variables.

Rather than remembering them: **Prettier** formats, **ESLint** catches the
mistakes. Both run on save and end every style argument.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Commenting what the code says | `// add one to total` helps nobody, and rots | Comment **why**, not what |
| Relying on automatic semicolons with no formatter | Two silent failure cases | Write them, or run Prettier |
| A line break after `return` | Returns `undefined` | Keep the value on the `return` line |
| Leaving commented-out code | The file gets harder to read | Delete it; version control remembers |

## Practice

```javascript
function makeList() {
  return
    ["a", "b"];
}
console.log(makeList());
```

<details><summary>Answer</summary>

`undefined`. A semicolon is inserted straight after `return`, so the array is
never reached. Move `[` to the same line as `return`, and note that no error is
raised — this is a wrong answer, not a crash.

</details>

:::keypoints
- `//` for a line, `/* */` for a block, `/** */` for JSDoc your editor can read.
- Comment the reason, the unit, or the bug being worked around — never the syntax.
- Semicolons are inserted automatically, and twice that is not what you wanted.
- A newline after `return` silently returns `undefined`.
- Let a formatter settle style, so reviews are about behaviour.
:::
