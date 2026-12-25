---
title: Classes
description: Defining a class, what new actually does, private fields with the hash prefix, and why a detached method loses its object.
kind: lesson
track: javascript
block: F · Objects and classes
order: 38
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A class is a template for objects. new creates an instance and runs the constructor on it. Methods live on the prototype and are shared; fields declared in the body belong to each instance.
faq:
  - question: Are classes just syntax over prototypes?
    answer: Largely, yes — methods go on the prototype exactly as before. But classes add real private fields, enforce calling with new, and run in strict mode, so they are not purely cosmetic.
  - question: What does the hash prefix do?
    answer: It makes a field genuinely private. Unlike a leading underscore, which is only a convention, a hash field cannot be read from outside the class at all — attempting it is a syntax error.
  - question: Why does my method lose this when I pass it somewhere?
    answer: Because this is set by the call, and a detached method is called with no object. Bind it in the constructor, or declare it as a class field holding an arrow function.
  - question: Should I use classes or plain objects and functions?
    answer: Either. Classes earn their place when you have several instances with shared behaviour and private state. For a bag of data with no behaviour, a plain object or a factory function is lighter.
---

**Where things live**

| Written in the class body | Lives on | Shared between instances |
| --- | --- | --- |
| `method() {}` | The prototype | **Yes** |
| `field = 1` | Each instance | No |
| `#secret = 1` | Each instance, truly private | No |
| `static x = 1` | The class | — |

## Defining and using

```javascript
class Dog {
  species = "Canis familiaris";          // instance field

  constructor(name) {
    this.name = name;
  }

  speak() {
    return `${this.name} says woof`;
  }
}

const rex = new Dog("Rex");
const bella = new Dog("Bella");

console.log(rex.speak(), bella.speak());
console.log(rex.name, rex.species, rex instanceof Dog);
```

```output
Rex says woof Bella says woof
Rex Canis familiaris true
```

## Why it works — where things live

Methods go on the **prototype** and are shared by every instance; fields are
created per instance:

```javascript
class Dog {
  species = "Canis familiaris";
  constructor(name) { this.name = name; }
  speak() { return "woof"; }
}

const a = new Dog("a");
const b = new Dog("b");

console.log(Object.keys(a));                        // own properties only
console.log(a.speak === b.speak);                   // one shared function
console.log(Object.hasOwn(a, "speak"), "speak" in a);
console.log(Object.getPrototypeOf(a) === Dog.prototype);
```

```output
[ 'species', 'name' ]
true
false true
true
```

`speak` is the same function object for both instances — that is what the
prototype buys you. If `speak` were a field holding an arrow, each instance
would get its own copy.

`new` does four things: it creates an empty object, points its prototype at
`Dog.prototype`, runs the constructor with `this` set to it, and returns it.
Forgetting `new` is an error rather than a silent bug:

```javascript
class Dog {
  constructor(name) { this.name = name; }
}

try {
  Dog("Rex");
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
TypeError: Class constructor Dog cannot be invoked without 'new'
```

## Private fields

```javascript
class Account {
  #balance = 0;                          // genuinely private
  _hint = "only a convention";

  constructor(initial) {
    this.#balance = initial;
  }

  deposit(amount) {
    if (amount <= 0) throw new RangeError("amount must be positive");
    this.#balance += amount;
    return this.#balance;
  }

  get balance() {
    return this.#balance;
  }
}

const account = new Account(100);
console.log(account.deposit(50), account.balance);
console.log(Object.keys(account), account._hint);
console.log(JSON.stringify(account));
```

```output
150 150
[ '_hint' ] only a convention
{"_hint":"only a convention"}
```

`#balance` does not appear in `Object.keys`, in `JSON.stringify`, or anywhere
else outside the class. Reading `account.#balance` from outside is a **syntax
error**, so it cannot even be attempted dynamically.

## Static members

```javascript
class Temperature {
  static ABSOLUTE_ZERO = -273.15;

  constructor(celsius) { this.celsius = celsius; }

  static fromFahrenheit(f) {
    return new Temperature((f - 32) * 5 / 9);
  }

  static #count = 0;
  static register() { return ++Temperature.#count; }
}

console.log(Temperature.ABSOLUTE_ZERO);
console.log(Temperature.fromFahrenheit(212).celsius);
console.log(Temperature.register(), Temperature.register());
console.log(new Temperature(0).fromFahrenheit === undefined);
```

```output
-273.15
100
1 2
true
```

Static members belong to the class, not to instances — which is why the last
line is `true`.

## The detached-method problem

```javascript
class Counter {
  count = 0;

  increment() {
    this.count += 1;
    return this.count;
  }

  incrementBound = () => {               // field holding an arrow
    this.count += 1;
    return this.count;
  };
}

const counter = new Counter();
console.log(counter.increment());

const loose = counter.increment;
try {
  loose();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const looseArrow = counter.incrementBound;
console.log(looseArrow(), looseArrow());
```

```output
1
TypeError: Cannot read properties of undefined (reading 'count')
2 3
```

Class bodies are strict mode, so a detached method's `this` is `undefined`. The
arrow field captures `this` at construction and survives being passed around —
at the cost of one function object per instance.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Calling a class without `new` | `TypeError: Class constructor cannot be invoked without 'new'` | `new Thing()` |
| Passing a method as a callback unbound | `this` is `undefined` | Bind it, or use a class field arrow |
| Expecting `#private` fields in JSON | They never appear | Write a `toJSON()` |
| A class for a plain data bag | More machinery than needed | A plain object, which serialises for free |

## Practice

```javascript
class Box {
  items = [];
  add(item) { this.items.push(item); return this; }
}

const a = new Box();
const b = new Box();
a.add("x").add("y");
console.log(a.items, b.items);
```

<details><summary>Answer</summary>

`[ 'x', 'y' ] []`. The field is created fresh per instance, so the two boxes
have separate arrays — unlike a value put on the prototype, which would be
shared. Returning `this` from `add` is what allows the chaining.

</details>

:::keypoints
- `new` creates the object and runs the constructor on it.
- Methods live on the prototype and are shared; fields are per instance.
- `#name` is genuinely private — not a convention, and unreachable from outside.
- `static` members belong to the class, not to instances.
- A detached method loses `this`; bind it or use a class field.
:::
