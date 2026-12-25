---
title: var vs let vs const in JavaScript
description: Function scope against block scope, hoisting against the temporal dead zone, and the loop that shows the difference in one line of output.
kind: concept
track: javascript
slug: var-vs-let-vs-const
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: Use const by default and let when you reassign. var is function-scoped, hoisted as undefined, and can be redeclared — three behaviours that cause bugs and that let and const were added to remove.
related:
  - what-a-closure-is
  - mutating-vs-returning-new-array
faq:
  - question: Is there any reason to use var today?
    answer: No, in new code. You will still read it in older codebases, so it is worth recognising what it does.
  - question: Does const make the value immutable?
    answer: No. It fixes the binding. A const object can still have its properties changed; use Object.freeze if you need the value itself protected.
  - question: Why does my loop variable come out wrong with var?
    answer: Because var creates one variable for the whole function, so every callback shares it. let creates a fresh binding per iteration.
  - question: Should I use let just in case I need to reassign later?
    answer: No. const tells a reader this name never changes, which is information. Change it to let on the day you actually reassign.
---

```javascript scopes.js
function demo() {
  if (true) {
    var functionScoped = "var";
    let blockScoped = "let";
  }
  console.log(functionScoped);
  try {
    console.log(blockScoped);
  } catch (error) {
    console.log(error.constructor.name + ":", error.message);
  }
}

demo();
```

```output
var
ReferenceError: blockScoped is not defined
```

`var` leaked out of the `if` block. `let` did not. That is the first of three
differences.

**The short version**

| | `const` | `let` | `var` |
| --- | --- | --- | --- |
| Scope | Block | Block | **Function** |
| Before its line | Throws | Throws | `undefined` |
| Can be redeclared | No | No | **Yes** |
| Can be reassigned | No | Yes | Yes |
| Use it | By default | When reassigning | Never |

## The three differences

| | `var` | `let` | `const` |
| --- | --- | --- | --- |
| Scope | the whole function | the `{ }` block | the `{ }` block |
| Before its line | `undefined` | throws | throws |
| Reassign | yes | yes | no |
| Redeclare in the same scope | yes | no | no |
| On `globalThis` at top level | yes | no | no |

```javascript
var a = 1;
var a = 2;
console.log("var redeclared:", a);

let b = 1;
b = 2;
console.log("let reassigned:", b);

const c = 1;
try {
  eval("c = 2");
} catch (error) {
  console.log("const reassigned:", error.constructor.name);
}

const obj = { x: 1 };
obj.x = 2;
console.log("const object changed:", obj);
```

```output
var redeclared: 2
let reassigned: 2
const reassigned: TypeError
const object changed: { x: 2 }
```

The last line is the one people misread. `const` protects the **name**, not
the contents. The object can be changed all you like; it just cannot be
replaced by a different object.

## Hoisting, and the temporal dead zone

```javascript
console.log("var before its line:", typeof hoisted, hoisted);
var hoisted = "assigned";

try {
  console.log(notYet);
} catch (error) {
  console.log("let before its line:", error.message);
}
let notYet = "assigned";

try {
  console.log(typeof alsoNotYet);
} catch (error) {
  console.log("typeof does not help:", error.message);
}
let alsoNotYet = 1;
```

```output
var before its line: undefined undefined
let before its line: Cannot access 'notYet' before initialization
typeof does not help: Cannot access 'alsoNotYet' before initialization
```

All three names exist from the top of the scope. The difference is what
happens when you touch one early: `var` hands you `undefined` and carries on,
`let` and `const` throw.

The third line is worth remembering on its own. `typeof` is normally the one
safe way to ask about a name that might not exist — and it is **not** safe for
a `let` or `const` in its dead zone.

## The loop

This is the difference that produces real bugs.

```javascript
const withVar = [];
for (var i = 0; i < 3; i++) {
  withVar.push(() => i);
}

const withLet = [];
for (let j = 0; j < 3; j++) {
  withLet.push(() => j);
}

console.log("var: ", withVar.map((f) => f()));
console.log("let: ", withLet.map((f) => f()));
console.log("i after the loop:", i);
```

```output
var:  [ 3, 3, 3 ]
let:  [ 0, 1, 2 ]
i after the loop: 3
```

With `var` there is **one** `i` for the whole function. All three closures
captured the same variable, and by the time they ran the loop had finished and
left it at `3`.

With `let`, each iteration gets a **fresh binding**, copied forward from the
last. Three closures, three variables, three answers.

Before `let` existed, the workaround was an extra function to create a scope:

```javascript
const withIIFE = [];
for (var i = 0; i < 3; i++) {
  withIIFE.push(((captured) => () => captured)(i));
}
console.log(withIIFE.map((f) => f()));
```

```output
[ 0, 1, 2 ]
```

That pattern is everywhere in pre-2015 code. `let` exists so you never have to
write it again.

## const in a for-of loop

```javascript
for (const value of ["a", "b"]) {
  console.log("for-of with const:", value);
}

try {
  eval("for (const i = 0; i < 3; i++) { }");
} catch (error) {
  console.log("classic for with const:", error.constructor.name);
}

for (let i = 0; i < 2; i++) {
  console.log("classic for needs let:", i);
}
```

```output
for-of with const: a
for-of with const: b
classic for with const: TypeError
classic for needs let: 0
classic for needs let: 1
```

`for…of` and `for…in` create a new binding each time round, so `const` is
correct and preferred. A classic `for` reassigns its counter, so it needs
`let`.

## var attaches to the global object

```javascript
const results = [];
results.push(`typeof globalThis: ${typeof globalThis}`);
results.push(`let at module top level is not global: ${!("someLet" in globalThis)}`);
console.log(results.join("\n"));
```

```output
typeof globalThis: object
let at module top level is not global: true
```

In a classic script, a top-level `var` becomes a property of `window` —
colliding silently with anything else that used the name. `let` and `const`
never do, and neither does anything inside a module.

## The rule

1. **`const` by default.** It says this name will not be reassigned, which is
   information for the next reader.
2. **`let` when you reassign.** Counters, accumulators, a value built up
   across branches.
3. **`var` never**, in new code.

And remember what `const` does not promise:

```javascript
const list = [1, 2];
list.push(3);
console.log("still allowed:", list);

const frozen = Object.freeze([1, 2]);
try {
  frozen.push(3);
} catch (error) {
  console.log("frozen:", error.constructor.name + ":", error.message);
}
```

```output
still allowed: [ 1, 2, 3 ]
frozen: TypeError: Cannot add property 2, object is not extensible
```

`const` is about the binding. `Object.freeze` is about the value. They are
separate tools and you often want both.

:::keypoints
- `const` by default, `let` when you reassign, `var` never in new code.
- `const` protects the binding, not the contents of what it points at.
- `var` leaks out of blocks, reads as `undefined` early, and can be silently redeclared.
- `let` in a loop head makes one binding per pass; `var` makes one for the function.
- The dead zone is a feature — it reports the mistake on the line that is wrong.
:::
