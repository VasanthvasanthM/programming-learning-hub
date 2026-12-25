---
title: Arrow functions
description: The short syntax, the implicit return and its brace trap, and the one real difference from a normal function — this.
kind: lesson
track: javascript
block: D · Functions
order: 27
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: An arrow function is shorter and has no this of its own — it uses the this of where it was written. That makes it right for callbacks and wrong for object methods that need the object.
faq:
  - question: When should I not use an arrow function?
    answer: As an object method that needs this, as a class method defined on the prototype, and anywhere a function needs its own this or the arguments object. Everywhere else they are fine.
  - question: Why does my arrow return undefined?
    answer: Because you gave it a block body with braces and no return. Braces make a body; no braces makes an expression that is returned for you.
  - question: How do I return an object from an arrow?
    answer: Wrap it in brackets — () => ({ a: 1 }). Without them the braces are read as a block, and the function returns undefined.
  - question: Do arrows have arguments?
    answer: No. Use a rest parameter instead, which is clearer anyway and gives you a real array rather than an array-like object.
---

:::syntax
```javascript
x => x * 2                 // one parameter, implicit return
(a, b) => a + b            // several parameters
() => { return 1; }        // a block body needs an explicit return
() => ({ a: 1 })           // returning an object needs brackets
```
:::

| | Arrow | `function` |
| --- | --- | --- |
| Own `this` | **No** — inherits where it was written | Yes — set by the call |
| `arguments` | No | Yes |
| Hoisted | No | Yes (declarations) |
| Right for | Callbacks | Object methods, constructors |

## The syntax

```javascript
const double = (n) => n * 2;             // implicit return
const add = (a, b) => a + b;
const greet = () => "hi";                // no parameters: brackets required
const single = n => n * 3;               // one parameter: brackets optional

const long = (n) => {                    // block body: explicit return
  const result = n * 2;
  return result;
};

console.log(double(5), add(2, 3), greet(), single(2), long(5));
```

```output
10 5 hi 6 10
```

## The brace trap

```javascript
const good = (n) => n * 2;
const bad = (n) => { n * 2; };           // block, no return

console.log([1, 2].map(good), [1, 2].map(bad));

const objectBad = () => { a: 1 };        // braces read as a block
const objectGood = () => ({ a: 1 });     // brackets make it an expression

console.log(objectBad(), objectGood());
```

```output
[ 2, 4 ] [ undefined, undefined ]
undefined { a: 1 }
```

An array of `undefined` from `map` is nearly always the first one. A function
that should return an object and gives `undefined` is the second.

## Why it works — arrows have no `this`

A normal function gets a `this` decided by **how it is called**. An arrow has
none of its own, so `this` inside it means whatever it meant where the arrow
was written.

```javascript
const counter = {
  count: 0,
  items: [1, 2, 3],

  withNormal() {
    const self = this;
    this.items.forEach(function () {
      self.count += 1;                   // `this` here is NOT the counter
    });
    return this.count;
  },

  withArrow() {
    this.items.forEach(() => {
      this.count += 1;                   // the arrow kept the method's `this`
    });
    return this.count;
  },
};

console.log(counter.withNormal());
counter.count = 0;
console.log(counter.withArrow());
```

```output
3
3
```

Both reached 3, but look at the cost: the normal-function version needed a
`self` variable to carry `this` into the callback. That `const self = this`
line is everywhere in pre-2015 code, and arrows are what removed it.

Where that same behaviour is wrong:

```javascript
const brokenCounter = {
  count: 0,
  increment: () => {
    // `this` is NOT brokenCounter — the arrow was written at module level
    return typeof this;
  },
};

const workingCounter = {
  count: 0,
  increment() {
    this.count += 1;
    return this.count;
  },
};

console.log(brokenCounter.increment());
console.log(workingCounter.increment(), workingCounter.increment());
```

```output
undefined
1 2
```

`this` inside the arrow is not the object. **Never write an object method as an
arrow** when it needs the object.

## No arguments object

```javascript
function normal() {
  return arguments.length;
}

const withRest = (...args) => args.length;

console.log(normal(1, 2, 3), withRest(1, 2, 3));

const arrow = () => {
  try {
    return arguments.length;
  } catch (error) {
    return error.constructor.name;
  }
};
console.log(arrow(1, 2));
```

```output
3 3
ReferenceError
```

Rest parameters are better anyway: a real array, and the signature says what it
takes.

## Where arrows shine

```javascript
const people = [{ name: "ana", age: 31 }, { name: "ravi", age: 24 }];

console.log(people.map((p) => p.name));
console.log(people.filter((p) => p.age > 25).map((p) => p.name));
console.log(people.sort((a, b) => a.age - b.age).map((p) => p.age));

const makeMultiplier = (factor) => (n) => n * factor;
console.log(makeMultiplier(3)(4));
```

```output
[ 'ana', 'ravi' ]
[ 'ana' ]
[ 24, 31 ]
12
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Braces with no `return` | `undefined` | `return`, or drop the braces |
| Returning an object without brackets | `undefined` — the braces read as a block | Wrap it: `() => ({ a: 1 })` |
| An arrow as an object method | `this` is not the object | A normal method |
| An arrow as an event handler needing `this` | `this` is the enclosing scope | `event.currentTarget`, which is clearer anyway |

## Practice

```javascript
const makeTag = (name) => ({ name, children: [] });
const broken = (name) => { name, children: [] };

console.log(makeTag("p"));
console.log(broken("p"));
```

<details><summary>Answer</summary>

`{ name: 'p', children: [] }` then `undefined`. The second is a block
containing a label and an array expression — valid JavaScript that returns
nothing. The brackets in the first are what make the braces an object literal.

</details>

:::keypoints
- An arrow has **no `this` of its own** — it uses the one from where it was written.
- That makes it right for callbacks and wrong for object methods.
- A block body needs an explicit `return`; a bare expression returns itself.
- Returning an object literal needs brackets around it.
- Arrows have no `arguments` object; use a rest parameter.
:::
