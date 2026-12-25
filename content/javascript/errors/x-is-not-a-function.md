---
title: "TypeError: x is not a function"
description: Why JavaScript says something is not a function, the six causes in frequency order, and how to see what the value actually is.
kind: error
track: javascript
slug: x-is-not-a-function
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The value you called is not a function. Read the name in the message literally — it names the exact expression that was wrong — then print that value and its type on the line above the call.
related:
  - cannot-read-properties-of-undefined
  - this-is-undefined
faq:
  - question: Why does the message repeat my whole expression?
    answer: Because that is the part the engine evaluated and found was not callable. "user.getName is not a function" means user exists and user.getName is not a function, so the object is fine and the property is the problem.
  - question: What does "greet(...) is not a function" mean?
    answer: The three dots mean the result of calling greet. You called it twice, as greet()(), or the function returned something that is not callable.
  - question: How do I check before calling?
    answer: Use typeof value === "function". For an optional callback, value?.() calls it only when it is not null or undefined.
  - question: Why does my class throw a different message?
    answer: Calling a class without new gives "Class constructor X cannot be invoked without 'new'". It is a neighbouring mistake with a much clearer message.
---

```javascript app.js
const user = { name: "ana" };
user.getName();
```

```output
/path/to/example.mjs:2
user.getName();
     ^

TypeError: user.getName is not a function
    at /path/to/example.mjs:2:6
```

The message is precise. `user` was fine. `user.getName` was `undefined`, and
`undefined` cannot be called.

**Which cause is yours?**

| What you know | Likely cause | Jump to |
| --- | --- | --- |
| The name looks nearly right | Misspelled, or wrong case | [Cause 1](#cause-1-the-name-is-misspelled-or-the-case-is-wrong) |
| The method exists on another type | The value is not what you think | [Cause 2](#cause-2-the-value-is-not-the-type-you-think) |
| `.map` or `.forEach` on a DOM result | It looks like an array but is not | [Cause 3](#cause-3-it-looks-like-an-array-but-is-not-one) |
| `undefined is not a function` | The property does not exist at all | [Cause 4](#cause-4-the-property-does-not-exist-at-all) |
| You wrote `f()()` | The result was called too | [Cause 5](#cause-5-you-called-the-result-as-well) |
| A class | Called without `new` | [Cause 6](#cause-6-a-class-called-without-new) |

## Cause 1 · the name is misspelled, or the case is wrong

```javascript
const text = "hello";

console.log(text.toUpperCase());
try {
  text.toUppercase();
} catch (error) {
  console.log(error.message);
}
```

```output
HELLO
text.toUppercase is not a function
```

JavaScript method names are camelCase and the engine will not guess.
`toUppercase`, `parsefloat`, `addEventlistener` — all the same bug.

## Cause 2 · the value is not the type you think

```javascript
const fromJson = JSON.parse('{"items": [1, 2, 3]}');
console.log(fromJson.items.map((n) => n * 2));

const single = JSON.parse('{"items": 5}');
console.log(typeof single.items, Array.isArray(single.items));
try {
  single.items.map((n) => n * 2);
} catch (error) {
  console.log(error.message);
}
```

```output
[ 2, 4, 6 ]
number false
single.items.map is not a function
```

An API that returns an array for two results and a bare value for one is the
classic source. Print the value before you use it.

## Cause 3 · it looks like an array but is not one

```javascript
const arrayLike = { 0: "a", 1: "b", length: 2 };

try {
  arrayLike.map((s) => s.toUpperCase());
} catch (error) {
  console.log(error.message);
}

console.log(Array.from(arrayLike).map((s) => s.toUpperCase()));
console.log(Array.from(arrayLike).join("-"));
```

```output
arrayLike.map is not a function
[ 'A', 'B' ]
a-b
```

`document.querySelectorAll` and `arguments` are both array-like. They have
`length` and numeric indexes but not the array methods, so convert with
`Array.from` first.

## Cause 4 · the property does not exist at all

```javascript
const handlers = { onSave: () => "saved" };

console.log(handlers.onSave());
try {
  handlers.onCancel();
} catch (error) {
  console.log(error.message);
}

console.log(typeof handlers.onCancel);
console.log(handlers.onCancel?.() ?? "no handler registered");
```

```output
saved
handlers.onCancel is not a function
undefined
no handler registered
```

`?.()` is the right tool for an optional callback: it calls the function when
it is there and evaluates to `undefined` when it is not.

## Cause 5 · you called the result as well

```javascript
const greet = () => "hi";

console.log(greet());
try {
  greet()();
} catch (error) {
  console.log(error.message);
}

const makeGreeter = () => () => "hi from the inner one";
console.log(makeGreeter()());
```

```output
hi
greet(...) is not a function
hi from the inner one
```

`greet(...)` in the message means *the result of calling greet*. A second pair
of parentheses is only valid when the function returns a function.

## Cause 6 · a class called without new

```javascript
class User {
  constructor(name) {
    this.name = name;
  }
}

try {
  User("ana");
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

console.log(new User("ana").name);
```

```output
TypeError: Class constructor User cannot be invoked without 'new'
ana
```

## How to fix it, in 20 seconds

1. Copy the name from the message. That exact expression is not a function.
2. Print it on the line above, with its type:

```javascript
const data = { items: 5 };

console.log({ value: data.items, type: typeof data.items, isArray: Array.isArray(data.items) });
```

```output
{ value: 5, type: 'number', isArray: false }
```

3. If it is `undefined`, the property is misspelled or missing. If it is a
   number, string or plain object, the data is not the shape you assumed — fix
   it where it was produced, not at the call.

## Guarding properly

```javascript
const callIfPossible = (value, label) =>
  typeof value === "function" ? value() : `${label} is a ${typeof value}, not a function`;

console.log(callIfPossible(() => "ran", "callback"));
console.log(callIfPossible(42, "callback"));
console.log(callIfPossible(undefined, "callback"));
```

```output
ran
callback is a number, not a function
callback is a undefined, not a function
```

Use `typeof x === "function"` when you must branch, and `x?.()` when a missing
callback simply means "do nothing".

:::keypoints
- The message names what the value actually is — read that half carefully.
- `undefined is not a function` means the property was never there, not that it failed.
- `querySelectorAll` and `arguments` are array-**like**: spread them, or use `Array.from`.
- A class must be called with `new`.
- `typeof x === "function"` is the check, when you genuinely do not know.
:::
