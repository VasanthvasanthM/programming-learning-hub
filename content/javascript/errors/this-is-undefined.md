---
title: "TypeError: Cannot read properties of undefined (this)"
description: Why a method loses this when it is passed as a callback, what the four binding rules actually are, and the three fixes in order of preference.
kind: error
track: javascript
slug: this-is-undefined
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A method was called without its object, so this was undefined. In JavaScript this is decided by how a function is called, not by where it was written — and passing a method as a callback separates it from its object.
related:
  - cannot-read-properties-of-undefined
  - x-is-not-a-function
faq:
  - question: Why does this work inside the object but not in a callback?
    answer: Because obj.method() sets this to obj, and callback() sets it to undefined. The function is identical; only the call site changed.
  - question: Should I use bind or an arrow function?
    answer: A class field with an arrow function is usually clearest, because the binding happens once at construction and the method cannot be unbound afterwards. bind in the constructor does the same thing with more typing.
  - question: Why does an arrow function not have its own this?
    answer: By design. An arrow takes this from the scope where it was written and nothing can change it, which is what makes it right for callbacks and wrong for object methods.
  - question: Why is this undefined rather than the global object?
    answer: Because class bodies and modules are always in strict mode. In an old non-strict script this would have been the global object, which turned the error into a silent wrong answer.
---

```javascript app.js
class Counter {
  constructor() {
    this.count = 0;
  }
  increment() {
    this.count += 1;
    return this.count;
  }
}

const counter = new Counter();
const increment = counter.increment;
increment();
```

```output
/path/to/example.mjs:6
    this.count += 1;
    ^

TypeError: Cannot read properties of undefined (reading 'count')
    at increment (/path/to/example.mjs:6:5)
    at /path/to/example.mjs:13:1
```

The method is fine. Line 12 is where it broke: taking the method off the object
separated the function from the `this` it needed.

**The rules, shortest version**

| Called as | `this` |
| --- | --- |
| `obj.method()` | `obj` |
| `fn()` | `undefined` in strict mode and modules |
| `new Thing()` | The new object |
| `fn.call(x)` | `x` |
| An arrow | From where it was **written** |

**The three fixes**

| Fix | Jump to |
| --- | --- |
| A class field with an arrow | [Fix 1](#fix-1-a-class-field-with-an-arrow-function) |
| `bind` in the constructor | [Fix 2](#fix-2-bind-in-the-constructor) |
| Wrap the call | [Fix 3](#fix-3-wrap-the-call) |

## The same function, four call sites

```javascript
class Counter {
  constructor() {
    this.count = 0;
  }
  increment() {
    this.count += 1;
    return this.count;
  }
}

const counter = new Counter();
const loose = counter.increment;
const bound = counter.increment.bind(counter);

console.log("as a method:", counter.increment());
console.log("bound:", bound());
console.log("called on another object:", counter.increment.call({ count: 100 }));
try {
  loose();
} catch (error) {
  console.log("detached:", error.message);
}
```

```output
as a method: 1
bound: 2
called on another object: 101
detached: Cannot read properties of undefined (reading 'count')
```

One function, four results. `this` is not a property of the function — it is an
argument supplied by the call.

## The rules, shortest version

```javascript
function show() {
  return this === undefined ? "undefined" : this.label ?? "no label";
}

const object = { label: "the object", show };

console.log("obj.show():", object.show());
console.log("show():", show());
console.log("show.call({label:'explicit'}):", show.call({ label: "explicit" }));
console.log("new:", new (function Thing() { this.label = "new instance"; })().label);

const arrow = () => (this === undefined ? "undefined" : "something");
console.log("arrow at module top level:", arrow());
```

```output
obj.show(): the object
show(): undefined
show.call({label:'explicit'}): explicit
new: new instance
arrow at module top level: undefined
```

In order of priority: `new` wins, then an explicit `call`/`apply`/`bind`, then
the object before the dot, then nothing — which in strict mode means
`undefined`. An arrow function sits outside the whole system and takes `this`
from where it was written, which at the top level of a module is `undefined`.

## Where it actually bites: callbacks

```javascript
class Timer {
  constructor() {
    this.ticks = 0;
  }
  tick() {
    this.ticks += 1;
    return this.ticks;
  }
}

const timer = new Timer();

try {
  [1, 2, 3].forEach(timer.tick);
} catch (error) {
  console.log("passed as a callback:", error.message);
}

[1, 2, 3].forEach(() => timer.tick());
console.log("wrapped in an arrow:", timer.ticks);

[1, 2, 3].forEach(timer.tick.bind(timer));
console.log("bound:", timer.ticks);

[1, 2, 3].forEach(timer.tick, timer);
console.log("forEach thisArg:", timer.ticks);
```

```output
passed as a callback: Cannot read properties of undefined (reading 'ticks')
wrapped in an arrow: 3
bound: 6
forEach thisArg: 9
```

All three fixes work. `forEach`, `map`, `filter` and `some` all take an
optional second argument for `this`, which is the least known of the three and
the one that disappears the moment you switch to `for…of`.

In the browser the same mistake looks like this:

```text
button.addEventListener("click", this.handleClick);          // this is the button
button.addEventListener("click", () => this.handleClick());  // this is your object
```

## Fix 1 · a class field with an arrow function

```javascript
class Counter {
  count = 0;

  increment = () => {
    this.count += 1;
    return this.count;
  };
}

const counter = new Counter();
const detached = counter.increment;

console.log(detached(), detached(), detached());
console.log(counter.count);
console.log(counter.increment.call({ count: 999 }));
```

```output
1 2 3
3
4
```

The last line is the point: even `call` cannot change an arrow function's
`this`. The binding was fixed at construction and is now permanent, which is
exactly what you want for a method that will be used as a callback.

The cost is that the function lives on each instance rather than on the
prototype, so a thousand instances mean a thousand copies. For an event handler
that is irrelevant; for a method on ten thousand objects, bind instead.

## Fix 2 · bind in the constructor

```javascript
class Counter {
  constructor() {
    this.count = 0;
    this.increment = this.increment.bind(this);
  }
  increment() {
    this.count += 1;
    return this.count;
  }
}

const detached = new Counter().increment;
console.log(detached(), detached());
```

```output
1 2
```

The same result. The method stays on the prototype and the instance gets a
bound wrapper — worth knowing because you will read a great deal of code
written this way.

## Fix 3 · wrap the call

```javascript
class Counter {
  count = 0;
  increment() {
    this.count += 1;
    return this.count;
  }
}

const counter = new Counter();
const results = [1, 2, 3].map(() => counter.increment());
console.log(results);
```

```output
[ 1, 2, 3 ]
```

Nothing is bound at all — the arrow calls the method *on the object*, so the
dot does the work. This is the simplest fix and the right default when you are
not storing the function anywhere.

## The one place an arrow is wrong

```javascript
const badCounter = {
  count: 0,
  increment: () => {
    // `this` here is the module scope, not badCounter
    return typeof this;
  },
};

console.log("arrow as an object method:", badCounter.increment());

const goodCounter = {
  count: 0,
  increment() {
    this.count += 1;
    return this.count;
  },
};

console.log("shorthand method:", goodCounter.increment(), goodCounter.increment());
```

```output
arrow as an object method: undefined
shorthand method: 1 2
```

An arrow function in an object literal does **not** get the object as `this` —
object literals create no scope. Use the `method() { }` shorthand for methods
and arrows for callbacks.

## How to fix it, in 20 seconds

1. Find the line in the trace. Is it inside a method that uses `this`?
2. Look at how that method was **called**, not where it was written.
3. No dot before it? That is the bug.
4. Pick a fix: call it on the object inside an arrow, make it a class field
   arrow, or `bind` it.
5. If the method is an arrow inside an object literal, make it a shorthand
   method instead.

:::keypoints
- `this` comes from the **call site**, not from where the function was written.
- Detaching a method — passing `obj.method` as a callback — loses the object.
- Class bodies are always strict, so the lost `this` is `undefined`, not the global.
- A class field arrow binds once per instance and is the cleanest fix.
- The one place an arrow is wrong is a method that needs the object it is on.
:::
