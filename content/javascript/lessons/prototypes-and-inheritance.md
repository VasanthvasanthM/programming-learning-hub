---
title: Prototypes and inheritance
description: What the prototype chain really is, how extends and super work on top of it, and why composition usually beats a deep hierarchy.
kind: lesson
track: javascript
block: F · Objects and classes
order: 39
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Every object has a hidden link to another object, its prototype. A property not found on the object is looked up along that chain. Classes and extends are syntax over exactly that mechanism.
faq:
  - question: What is the prototype chain?
    answer: The series of objects a lookup walks when a property is not found — the instance, then its prototype, then that prototype's prototype, until null. It is why every object has toString without defining one.
  - question: Do I need to call super in a subclass constructor?
    answer: Yes, before touching this. The parent constructor is what creates the bound this, so using it first is a ReferenceError rather than a silent bug.
  - question: Is prototypal inheritance different from class inheritance?
    answer: Only in syntax. extends sets the prototype chain and super calls the parent — the same links you can build by hand with Object.create.
  - question: When should I avoid inheritance?
    answer: When the subclass is not usable everywhere the parent is, and whenever you are inheriting to reuse two methods. Holding the other object is almost always clearer.
---

Every object has a hidden link to another object — its **prototype**. A property
not found on the object is looked up along that chain.

| | |
| --- | --- |
| The chain | `instance` → `Class.prototype` → `Object.prototype` → `null` |
| `class` and `extends` | Syntax over exactly that mechanism |
| `Object.keys` | **Own** properties only — never inherited methods |
| `super()` | Must run before you touch `this` |

## The chain, without classes

```javascript
const animal = {
  speak() { return `${this.name} makes a sound`; },
};

const dog = Object.create(animal);        // dog's prototype is animal
dog.name = "Rex";

console.log(dog.speak());
console.log(Object.hasOwn(dog, "speak"), "speak" in dog);
console.log(Object.getPrototypeOf(dog) === animal);
console.log(Object.getPrototypeOf(animal) === Object.prototype);
console.log(Object.getPrototypeOf(Object.prototype));
```

```output
Rex makes a sound
false true
true
true
null
```

The lookup walked `dog` → `animal` → `Object.prototype` → `null`. That last
step is the end of every chain.

## Classes are the same mechanism

```javascript
class Animal {
  constructor(name) { this.name = name; }
  speak() { return `${this.name} makes a sound`; }
  describe() { return `${this.name}: ${this.speak()}`; }
}

class Dog extends Animal {
  speak() { return `${this.name} says woof`; }
}

class Puppy extends Dog {
  speak() { return `${super.speak()} (squeakily)`; }
}

console.log(new Animal("Thing").describe());
console.log(new Dog("Rex").describe());
console.log(new Puppy("Bella").describe());
```

```output
Thing: Thing makes a sound
Rex: Rex says woof
Bella: Bella says woof (squeakily)
```

`describe` was written once and calls `this.speak()`, which resolves to the
most specific version on the chain. `super.speak()` skips the current level and
takes the one above.

## Why it works — the chain, made visible

```javascript
class Animal {}
class Dog extends Animal {}

const rex = new Dog();

let current = rex;
const chain = [];
while (current !== null) {
  chain.push(current.constructor?.name ?? "null-prototype");
  current = Object.getPrototypeOf(current);
}
console.log(chain);

console.log(rex instanceof Dog, rex instanceof Animal, rex instanceof Object);
console.log(Object.getPrototypeOf(Dog.prototype) === Animal.prototype);
```

```output
[ 'Dog', 'Dog', 'Animal', 'Object' ]
true true true
true
```

`instanceof` is literally "is this constructor's prototype anywhere on the
chain", which is why it is true for every ancestor.

## super, and why it must come first

```javascript
class Animal {
  constructor(name) { this.name = name; }
}

class Dog extends Animal {
  constructor(name, breed) {
    super(name);              // must happen before `this`
    this.breed = breed;
  }
}

class Broken extends Animal {
  constructor(name) {
    try {
      this.name = name;       // before super()
    } catch (error) {
      console.log(error.constructor.name + ":", error.message);
    }
    super(name);
  }
}

console.log(new Dog("Rex", "collie"));
new Broken("x");
```

```output
Dog { name: 'Rex', breed: 'collie' }
ReferenceError: Must call super constructor in derived class before accessing 'this' or returning from derived constructor
```

In a derived class the parent constructor is what produces `this`, so touching
it earlier is a `ReferenceError` rather than a mystery.

## Overriding built-ins

```javascript
class Money {
  constructor(cents) { this.cents = cents; }
  toString() { return `£${(this.cents / 100).toFixed(2)}`; }
  toJSON() { return { cents: this.cents }; }
}

const price = new Money(1250);
console.log(`${price}`, String(price));
console.log(JSON.stringify({ price }));
console.log(price + "");
```

```output
£12.50 £12.50
{"price":{"cents":1250}}
£12.50
```

`toString` and `toJSON` are prototype methods the language itself looks for —
overriding them is how your objects behave well in template literals and in
JSON.

## Composition instead

```javascript
class Engine {
  start() { return "engine running"; }
}

class Car {
  #engine = new Engine();          // has an engine, is not an engine
  start() { return `car: ${this.#engine.start()}`; }
}

console.log(new Car().start());
console.log(new Car() instanceof Engine);
```

```output
car: engine running
false
```

Nothing from `Engine` leaks into `Car`'s public surface, and the engine can be
swapped for a test double. Prefer this unless the subclass genuinely **is** the
parent and can be used wherever it can.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Touching `this` before `super()` | `ReferenceError` | Call `super()` first, always |
| Hierarchies three levels deep | Nobody can tell where a method comes from | Flatten, or compose |
| Adding to a built-in prototype | Affects **every** array in the program, library code included | Never do it |
| Expecting `Object.keys` to list inherited methods | It lists own properties only | Walk the prototype if you really need it |

## Practice

```javascript
class A { who() { return "A"; } }
class B extends A { who() { return `B then ${super.who()}`; } }
class C extends B {}

console.log(new C().who());
console.log(new C() instanceof A, Object.hasOwn(new C(), "who"));
```

<details><summary>Answer</summary>

`B then A`, then `true false`. `C` defines nothing, so the lookup finds
`B.who`, whose `super.who()` continues to `A`. And `who` is not an own
property of the instance — it lives on `B.prototype`, two links up the chain.

</details>

:::keypoints
- A missing property is looked up along the prototype chain until `null`.
- `class` and `extends` are syntax over that one mechanism.
- `super()` must come first in a subclass constructor, before any use of `this`.
- Modifying a built-in prototype changes the whole program — including libraries.
- Prefer composition over a deep chain.
:::
