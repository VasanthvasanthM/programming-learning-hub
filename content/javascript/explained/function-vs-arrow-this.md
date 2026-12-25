---
title: function vs arrow function in JavaScript
description: What an arrow does not have — its own this, arguments, prototype — and why that makes it right for callbacks and wrong for object methods.
kind: concept
track: javascript
slug: function-vs-arrow-this
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: An arrow function has no `this` of its own; it uses the one from where it was written, permanently. A regular function gets `this` from how it is called. That single difference decides which to use.
related:
  - what-a-closure-is
  - var-vs-let-vs-const
faq:
  - question: Which should I use by default?
    answer: An arrow for callbacks and short expressions, a regular function for object methods and anything that needs its own this. Class methods stay regular unless you want them pre-bound.
  - question: Can I bind an arrow function?
    answer: No. call, apply and bind cannot change an arrow's this. That is a feature — it is what makes an arrow safe to pass around.
  - question: Why does my object method return undefined for this?
    answer: Because you wrote it as an arrow. Object literals create no scope, so the arrow took this from the surrounding module, not from the object.
  - question: Do arrows hoist?
    answer: No. A function declaration is callable from the top of its scope; an arrow assigned to const is not available until that line runs.
---

```javascript shapes.js
const object = {
  name: "widget",
  regular() {
    return this?.name;
  },
  arrow: () => this?.name,
};

console.log("regular method:", object.regular());
console.log("arrow method:  ", object.arrow());
```

```output
regular method: widget
arrow method:   undefined
```

The arrow did not get the object. Object literals do not create a scope, so
it took `this` from the module around it — which in a module is `undefined`.

**The short version**

| | Arrow | Regular `function` |
| --- | --- | --- |
| `this` | From **where it was written**, fixed forever | From **how it is called** |
| `bind`/`call`/`apply` can change it | No | Yes |
| Has `arguments` | No | Yes |
| Usable with `new` | No | Yes |
| Right for | Callbacks | Object methods, constructors |

## What an arrow does not have

| | regular `function` | arrow `=>` |
| --- | --- | --- |
| Own `this` | yes, from the call | no, from where it was written |
| `arguments` | yes | no |
| Can be `new`ed | yes | no |
| Has `prototype` | yes | no |
| Hoisted | declarations are | no |
| Can be a generator | yes | no |

```javascript
function regular() {
  return { args: arguments.length, hasPrototype: "prototype" in regular };
}
const arrow = (...args) => ({ args: args.length, hasPrototype: "prototype" in arrow });

console.log(regular(1, 2, 3));
console.log(arrow(1, 2, 3));

try {
  new arrow();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
{ args: 3, hasPrototype: true }
{ args: 3, hasPrototype: false }
TypeError: arrow is not a constructor
```

Rest parameters give an arrow everything `arguments` did, and with a real
array rather than an array-like. There is no reason to miss it.

## this is decided by the call, for regular functions

```javascript
function show() {
  return this === undefined ? "undefined" : this.label;
}

const a = { label: "object a", show };
const b = { label: "object b", show };

console.log(a.show());
console.log(b.show());
console.log(show());
console.log(show.call({ label: "explicit" }));

const detached = a.show;
console.log(detached());
```

```output
object a
object b
undefined
explicit
undefined
```

One function, five calls, four different values of `this`. Taking the method
off the object — the last line — is how it breaks in real code.

## An arrow fixes this at birth

```javascript
const outer = {
  label: "outer",
  makeRegular() {
    return function () {
      return this === undefined ? "lost it" : this.label;
    };
  },
  makeArrow() {
    return () => this.label;
  },
};

console.log("regular inner:", outer.makeRegular()());
console.log("arrow inner:  ", outer.makeArrow()());

const stolen = outer.makeArrow();
console.log("still works detached:", stolen());
console.log("call cannot change it:", stolen.call({ label: "other" }));
```

```output
regular inner: lost it
arrow inner:   outer
still works detached: outer
call cannot change it: outer
```

The last line is the point. `call` changed nothing. An arrow's `this` is
settled when the arrow is created and no caller can alter it — which is
exactly what you want from a callback and exactly what you do not want from
a method.

## Where each one belongs

```javascript
class Timer {
  ticks = 0;

  // regular: needs its own this, lives on the prototype
  tick() {
    this.ticks += 1;
    return this.ticks;
  }

  // arrow field: pre-bound, safe to pass anywhere
  boundTick = () => {
    this.ticks += 1;
    return this.ticks;
  };
}

const timer = new Timer();
const loose = timer.tick;
const bound = timer.boundTick;

try {
  loose();
} catch (error) {
  console.log("detached method:", error.message);
}

console.log("detached arrow field:", bound(), bound());
console.log("on the prototype:", "tick" in Timer.prototype, "boundTick" in Timer.prototype);
```

```output
detached method: Cannot read properties of undefined (reading 'ticks')
detached arrow field: 1 2
on the prototype: true false
```

The last line is the cost. A regular method lives once on the prototype; an
arrow field is created per instance. For an event handler that is irrelevant;
for ten thousand objects it is ten thousand functions.

## Callbacks: the arrow's home ground

```javascript
class Cart {
  items = [10, 20, 30];
  discount = 0.1;

  totalWithArrow() {
    return this.items.reduce((sum, price) => sum + price * (1 - this.discount), 0);
  }

  totalWithRegular() {
    return this.items.reduce(function (sum, price) {
      return sum + price * (1 - (this?.discount ?? 0));
    }, 0);
  }
}

const cart = new Cart();
console.log("arrow callback:  ", cart.totalWithArrow());
console.log("regular callback:", cart.totalWithRegular());
```

```output
arrow callback:   54
regular callback: 60
```

The regular callback lost `this` and silently applied no discount. No error,
no warning — a wrong total. Before arrows existed this was fixed with
`const self = this`, which is why you still see that line in older code.

## Implicit return, and the object-literal trap

```javascript
const double = (n) => n * 2;
const doubleLong = (n) => { return n * 2; };

console.log(double(3), doubleLong(3));

const makeBad = (id) => { id };
const makeGood = (id) => ({ id });

console.log("braces are a block:", makeBad(1));
console.log("parentheses make an object:", makeGood(1));
```

```output
6 6
braces are a block: undefined
parentheses make an object: { id: 1 }
```

`{` after the arrow starts a **function body**, not an object. Wrap the
object in parentheses. This catches everyone once.

## Hoisting

```javascript
console.log(declared());
function declared() {
  return "callable before its line";
}

try {
  arrowFn();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
const arrowFn = () => "only after this line";
console.log(arrowFn());
```

```output
callable before its line
ReferenceError: Cannot access 'arrowFn' before initialization
only after this line
```

A function declaration is available from the top of its scope. An arrow
assigned to `const` is not.

## The rule

**Use an arrow when** the function is a callback, a short expression, or
anything that should inherit `this` — `map`, `filter`, `setTimeout`,
`addEventListener`, promise chains.

**Use a regular function when** the function is an object method, a
constructor, a generator, or needs its own `this` — including anything a
library will call with a `this` it chooses, such as a Mocha test or a jQuery
handler.

**Never use an arrow as a method in an object literal.** It is the one case
that looks right and silently is not.

:::keypoints
- An arrow has no `this` of its own, so it keeps the one from its surroundings.
- That makes it immune to the detached-callback problem — and useless as a method.
- `bind`, `call` and `apply` cannot change an arrow's `this`.
- A regular function's `this` is decided entirely at the call site.
- Methods: regular. Callbacks: arrow. That covers nearly every case.
:::
