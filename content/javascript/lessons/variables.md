---
title: "Variables: let, const and var"
description: Which keyword to use and why, what const really protects, and the two reasons var is a mistake in new code — with runnable examples.
kind: lesson
track: javascript
block: A · Getting started
order: 3
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Use const by default and let when the value must change. const stops the name being pointed somewhere else; it does not freeze the object it points at. Never use var in new code.
faq:
  - question: Why is const the default?
    answer: Because most names never need to be repointed, and saying so removes a whole class of question for the reader. When you do need reassignment, let says that deliberately.
  - question: If const is constant, why can I change the array?
    answer: Because const protects the binding, not the value. The name cannot point somewhere else, but the object it points at can still be changed. Use Object.freeze when you need the contents protected.
  - question: What is actually wrong with var?
    answer: Two things. It is function-scoped rather than block-scoped, so it leaks out of if and for blocks. And it is hoisted as undefined, so reading it before the assignment gives undefined instead of an error.
  - question: What does the temporal dead zone mean?
    answer: The space between the top of a block and the line that declares a let or const. The name exists but cannot be read, so touching it throws ReferenceError rather than giving you undefined.
---

Three keywords declare a variable. You need two of them.

**Which keyword?**

| Keyword | Use it | Scope | Reading it too early |
| --- | --- | --- | --- |
| `const` | **By default** | Block | `ReferenceError` |
| `let` | When the value must change | Block | `ReferenceError` |
| `var` | **Never**, in new code | Function | `undefined`, silently |

## The short version

```javascript
const name = "ana";        // cannot be repointed
let count = 0;             // can be
count = count + 1;

console.log(name, count);

try {
  name = "ravi";
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
ana 1
TypeError: Assignment to constant variable.
```

## const protects the name, not the value

This surprises everyone once:

```javascript
const items = ["a"];
items.push("b");           // allowed: the array is changed, not the binding
console.log(items);

try {
  items = ["c"];           // not allowed: repointing the name
} catch (error) {
  console.log(error.message);
}

const frozen = Object.freeze({ x: 1 });
try {
  frozen.x = 99;           // modules are strict, so this throws
} catch (error) {
  console.log(error.message);
}
console.log(frozen.x);
```

```output
[ 'a', 'b' ]
Assignment to constant variable.
Cannot assign to read only property 'x' of object '#<Object>'
1
```

`const` means "this name will always refer to this same thing". If you need the
*thing* to be unchangeable, that is `Object.freeze`.

## Why it works — scope and the dead zone

`let` and `const` are scoped to the **block** they are declared in — any pair of
braces. `var` is scoped to the whole function, which is the first of its two
problems:

```javascript
function test() {
  if (true) {
    var leaked = "var escapes the block";
    let contained = "let does not";
    console.log(contained);
  }
  console.log(leaked);
  try {
    console.log(contained);
  } catch (error) {
    console.log(error.constructor.name + ":", error.message);
  }
}
test();
```

```output
let does not
var escapes the block
ReferenceError: contained is not defined
```

The second problem is what happens when you read the name too early. `var` is
hoisted and initialised to `undefined`; `let` and `const` are hoisted but left
**uninitialised**, so reading them throws:

```javascript
console.log(hoistedVar);        // exists, no value yet

try {
  console.log(hoistedLet);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

var hoistedVar = 1;
let hoistedLet = 2;
```

```output
undefined
ReferenceError: Cannot access 'hoistedLet' before initialization
```

That gap — the name exists, reading it throws — is the **temporal dead zone**,
and it is a feature. `undefined` from `var` travels silently into your
arithmetic and produces `NaN` three functions later. The `ReferenceError`
stops you on the line that is actually wrong.

## Naming

```javascript
const totalItems = 10;          // camelCase for variables and functions
const MAX_RETRIES = 3;          // UPPER_CASE for true constants
class OrderLine {}              // PascalCase for classes

console.log(totalItems, MAX_RETRIES, OrderLine.name);
```

```output
10 3 OrderLine
```

Names may contain letters, digits, `_` and `$`, and may not start with a digit.
JavaScript is case-sensitive: `total` and `Total` are different names.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reaching for `var` from an old tutorial | It leaks out of blocks and reads as `undefined` | `const`, then `let` when you must |
| Expecting `const` to freeze an object | Properties can still be changed | `Object.freeze` for the contents |
| Assigning with no keyword | A global in sloppy mode, `ReferenceError` in a module | Always declare |
| `let` everywhere out of habit | A reader cannot tell which names move | `const` says "this never moves" |

## Practice

```javascript
const config = { retries: 1 };
config.retries = 5;
console.log(config.retries);

let a = [1];
const b = a;
a = [2];
console.log(a, b);
```

<details><summary>Answer</summary>

`5`, then `[ 2 ] [ 1 ]`. The first shows `const` allowing a property change.
The second shows that `b` kept pointing at the original array when `a` was
repointed — assignment moves the name, never the value.

</details>

:::keypoints
- `const` by default, `let` when the value must change, `var` never.
- `const` protects the **binding**, not the value — the object it points at can still change.
- `let` and `const` are block-scoped; `var` is function-scoped and leaks.
- Reading a `let` or `const` before its declaration throws, which is the point.
- `Object.freeze` is what makes contents unchangeable.
:::
