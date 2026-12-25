---
title: this
description: The four rules that decide what this is, why a method loses it when you pass it around, and the three ways to pin it down.
kind: lesson
track: javascript
block: D · Functions
order: 29
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: In a normal function this is decided by how the function is called, not where it is written. Called as obj.method() it is obj; called bare it is undefined in strict mode. Arrow functions have no this of their own.
faq:
  - question: Why is this undefined when I pass a method as a callback?
    answer: Because the call no longer has an object before the dot. this is set at call time, so setTimeout(user.greet) calls a bare function. Bind it, or wrap it in an arrow.
  - question: What is the difference between call, apply and bind?
    answer: call and apply invoke immediately — call takes arguments one by one, apply takes an array. bind invokes nothing; it returns a new function with this fixed.
  - question: Do arrow functions fix this?
    answer: They avoid the problem by not having their own. An arrow uses the this of the scope it was written in, which is why it works as a callback inside a method and fails as a method itself.
  - question: What is this at the top level of a module?
    answer: undefined. In an old script it is the global object, and in a Node CommonJS file it is module.exports — three different answers, which is why relying on top-level this is a bad idea.
---

`this` is not the function and not where it was written. In a normal function
it is decided by **how the call is made**.

`this` is decided by **how a function is called**, not where it was written.

| Called as | `this` is |
| --- | --- |
| `obj.method()` | `obj` — the object before the dot |
| `fn()` | `undefined` in strict mode and modules |
| `new Thing()` | The new object |
| `fn.call(x)` / `.apply` / `.bind` | Whatever you passed |
| An arrow function | Inherited from where it was **written** |

## The four rules

```javascript
const user = {
  name: "ana",
  greet() {
    return `hi, ${this?.name}`;
  },
};

console.log(user.greet());                  // 1. method call: this is user

const bare = user.greet;
console.log(bare());                        // 2. plain call: undefined (strict)

console.log(user.greet.call({ name: "ravi" }));   // 3. explicit
console.log(new (function () { this.name = "new"; })().name);  // 4. construction
```

```output
hi, ana
hi, undefined
hi, ravi
new
```

Rule 1 is "whatever is before the dot". Rule 2 is the one that bites.

## Why it works — the object before the dot

`this` is bound at the moment of the call, from the call expression itself:

```javascript
const user = {
  name: "ana",
  greet() {
    return this?.name ?? "no this";
  },
};

const other = { name: "ravi", greet: user.greet };   // same function

console.log(user.greet());
console.log(other.greet());                 // same function, different this
console.log((0, user.greet)());             // no object before the dot
```

```output
ana
ravi
no this
```

One function, three answers. That is the whole model: the function does not
own a `this`, the call supplies one.

So passing a method anywhere loses it:

```javascript
const counter = {
  count: 0,
  increment() {
    this.count += 1;
    return this.count;
  },
};

console.log(counter.increment());

const detached = counter.increment;
try {
  detached();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
1
TypeError: Cannot read properties of undefined (reading 'count')
```

In a module (strict mode) `this` is `undefined`, so the message is about
reading `count` of `undefined` — a confusing report of a simple cause.

## The three fixes

```javascript
const counter = {
  count: 0,
  increment() {
    this.count += 1;
    return this.count;
  },
};

const bound = counter.increment.bind(counter);     // 1. bind
console.log(bound(), bound());

const wrapped = () => counter.increment();         // 2. arrow wrapper
console.log(wrapped());

console.log(counter.increment.call(counter));      // 3. call / apply
```

```output
1 2
3
4
```

`bind` returns a new function with `this` fixed forever. An arrow wrapper keeps
the call site intact. `call` and `apply` set it for one call.

## Arrows have no this of their own

```javascript
const timer = {
  seconds: 0,

  startBroken() {
    const tick = function () {
      this.seconds += 1;              // `this` is not timer here
    };
    try {
      tick();
    } catch (error) {
      return error.constructor.name;
    }
  },

  startWorking() {
    const tick = () => {
      this.seconds += 1;              // arrow: `this` is still timer
    };
    tick();
    tick();
    return this.seconds;
  },
};

console.log(timer.startBroken());
console.log(timer.startWorking());
```

```output
TypeError
2
```

This is why arrows exist. It is also why an arrow is wrong **as** a method:

```javascript
const broken = {
  name: "ana",
  greet: () => `hi, ${this?.name ?? "nothing"}`,
};

console.log(broken.greet());
```

```output
hi, nothing
```

The arrow was written at module level, so its `this` is the module's — which is
`undefined`.

## In classes

```javascript
class Button {
  constructor(label) {
    this.label = label;
    this.handleBound = this.handle.bind(this);
    this.handleArrow = () => `arrow: ${this.label}`;
  }

  handle() {
    return `method: ${this.label}`;
  }
}

const button = new Button("Save");
const loose = button.handle;

console.log(button.handle());
console.log(button.handleBound(), button.handleArrow());
try {
  loose();
} catch (error) {
  console.log(error.constructor.name);
}
```

```output
method: Save
method: Save arrow: Save
TypeError
```

Class bodies are strict mode, so a detached method's `this` is `undefined`.
Binding in the constructor, or a class field holding an arrow, are the two
standard fixes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Passing `obj.method` as a callback | It loses the object; `this` is `undefined` | `obj.method.bind(obj)`, or wrap in an arrow |
| An arrow as an object method | It has no `this` of its own | A normal method |
| Assuming `this` is the function | It is the call's receiver | Read the call, not the definition |
| Relying on top-level `this` | Differs between modules, scripts and Node | Do not use it at the top level |

## Practice

```javascript
const obj = {
  value: 10,
  normal() { return this?.value; },
  arrow: () => undefined,
};

const { normal } = obj;
console.log(obj.normal(), normal(), obj.normal.call({ value: 99 }));
```

<details><summary>Answer</summary>

`10 undefined 99`. Destructuring a method detaches it from the object exactly
as assignment does — the function is the same, but the call no longer has
anything before the dot.

</details>

:::keypoints
- Read the **call site**, not the definition, to know what `this` is.
- `obj.method()` sets it to `obj`; detaching the method loses that.
- Arrows have no `this` — they use the enclosing scope's, which is what makes them good callbacks.
- `bind`, an arrow wrapper, or a class field are the three ways to keep it.
- In strict mode a bare call gives `undefined`, not the global object.
:::
