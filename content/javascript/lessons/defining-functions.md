---
title: Defining functions
description: The three ways to define a function, which one is hoisted, and why forgetting the brackets is silent rather than an error.
kind: lesson
track: javascript
block: D · Functions
order: 23
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A function declaration is hoisted and callable before its definition; a function expression or arrow assigned to const is not. Calling without brackets gives you the function object, which is truthy and silent.
faq:
  - question: Declaration or expression — which should I use?
    answer: Either, consistently. Declarations read well for top-level helpers and can be called from above. Arrow functions assigned to const are the common modern style and avoid hoisting surprises.
  - question: What happens if I forget the brackets?
    answer: You get the function object itself. It is truthy, so if (isReady) is always true, and assigning it to a variable gives you a function where you expected a value. Nothing throws.
  - question: Are functions objects?
    answer: Yes. They can be passed around, stored in arrays, given properties, and returned from other functions. That is what makes callbacks and closures possible.
  - question: What is an IIFE?
    answer: A function defined and called immediately, wrapped in brackets. It was the way to get a private scope before modules existed; today a module or a block does the same job.
---

**Three ways to write one**

| Written | Hoisted? | Has its own `this`? |
| --- | --- | --- |
| `function f() {}` | **Yes** — callable above its line | Yes |
| `const f = function () {}` | No — `ReferenceError` above its line | Yes |
| `const f = () => {}` | No | **No** — inherits it |

## Three ways

```javascript
function declared(n) {              // declaration
  return n * 2;
}

const expression = function (n) {   // function expression
  return n * 2;
};

const arrow = (n) => n * 2;         // arrow function

console.log(declared(5), expression(5), arrow(5));
console.log(typeof declared, declared.name, arrow.name);
```

```output
10 10 10
function declared arrow
```

Arrow functions get their name from the variable they are assigned to, which is
why they still appear usefully in stack traces.

## Why it works — hoisting

A **declaration** is hoisted completely: the whole function exists before the
file runs, so you can call it from above.

```javascript
console.log(early(2));              // works

function early(n) {
  return n + 1;
}

try {
  console.log(late(2));
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const late = (n) => n + 1;
```

```output
3
ReferenceError: Cannot access 'late' before initialization
```

The arrow is bound by `const`, so it is in the temporal dead zone until its
line runs. The error is clear, which is better than the `var` version:

```javascript
console.log(typeof old);            // no error, no function either

var old = function (n) {
  return n;
};

console.log(typeof old);
```

```output
undefined
function
```

`typeof old` was `undefined` rather than throwing — so calling it would have
given `old is not a function`, which names the symptom rather than the cause.

## Functions are values

```javascript
const twice = (n) => n * 2;

const alsoTwice = twice;            // no brackets: the function itself
console.log(alsoTwice(4));

const operations = [twice, (n) => n + 1];
console.log(operations.map((fn) => fn(10)));

const makeAdder = (step) => (n) => n + step;
console.log(makeAdder(5)(10));

twice.description = "doubles a number";
console.log(twice.description, twice.length);
```

```output
8
[ 20, 11 ]
15
doubles a number 1
```

`fn.length` is how many parameters it declares — occasionally useful, and a
reminder that functions really are objects.

## Forgetting the brackets

```javascript
const isReady = () => false;

if (isReady) console.log("always runs: a function object is truthy");
if (isReady()) console.log("this does not run");

const value = isReady;
console.log(typeof value, String(value).includes("=>"));
```

```output
always runs: a function object is truthy
function true
```

Nothing threw. `if (isReady)` is the bug, and it is silent — the kind that
survives review because it reads almost correctly.

## Immediately invoked

```javascript
const result = (() => {
  const secret = 42;
  return secret + 1;
})();

console.log(result, typeof secret);
```

```output
43 undefined
```

The IIFE was how you got a private scope before modules. Today a module gives
you one for free, and a plain block gives you another:

```javascript
{
  const scoped = "only in here";
  console.log(scoped);
}
console.log(typeof scoped);
```

```output
only in here
undefined
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Calling a `const` function above its line | `ReferenceError` | Move the call down, or use a declaration |
| Forgetting the brackets | You get the function object — truthy, and silent | `f()` runs it |
| Expecting a value from a function that only logs | `undefined` | `return` the value |
| Naming a function after a built-in | Confuses every later reader | Pick a distinct name |

## Practice

```javascript
const double = (n) => n * 2;

const results = [1, 2, 3].map(double);
const wrong = [1, 2, 3].map(double());
console.log(results, wrong);
```

<details><summary>Answer</summary>

It throws — `double()` is called with no argument, giving `NaN`, and `map`
then complains that `NaN` is not a function. The fix is to pass `double`
without brackets, which is exactly the distinction this lesson is about.

</details>

:::keypoints
- A `function` declaration is hoisted and callable before its line; a `const` one is not.
- Functions are ordinary values: store them, pass them, return them.
- `f` is the function, `f()` is its result — the missing brackets are silent and truthy.
- No `return` means the function returns `undefined`.
:::
