---
title: Getters, setters and static members
description: Computed properties that look like data, validation on assignment, and the difference between a class member and an instance one.
kind: lesson
track: javascript
block: F · Objects and classes
order: 40
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A getter is a method read without brackets, so a computed value looks like a property. A setter runs on assignment, which is where validation belongs. Static members live on the class rather than on instances.
faq:
  - question: Why use a getter instead of a method?
    answer: When the value is conceptually a property rather than an action — area, fullName, isEmpty. The caller writes obj.area, and you keep the freedom to compute it rather than store it.
  - question: Should a getter be cheap?
    answer: Yes. Callers assume reading a property is free, so a getter that queries a database or loops over ten thousand items will surprise them. Make expensive work a method with brackets.
  - question: What happens if I define a getter with no setter?
    answer: Assigning to it throws in strict mode, which class bodies and modules always are. That is a useful way to make a read-only property.
  - question: When is a static method right?
    answer: For alternative constructors — fromJSON, fromString — and for helpers that belong with the class conceptually but need no instance.
---

| | Getter | Setter | Static |
| --- | --- | --- | --- |
| Written | `get area() {}` | `set area(v) {}` | `static make() {}` |
| Used as | `obj.area` — no brackets | `obj.area = v` | `Class.make()` |
| Good for | A computed value | Validation on assignment | Factories, constants |
| Not on | — | — | Instances |

:::tip
A getter should be **cheap**. Callers assume property access costs nothing, so
expensive work there is a surprise.
:::

## Getters

```javascript
class Rectangle {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }

  get area() {
    return this.width * this.height;
  }

  get isSquare() {
    return this.width === this.height;
  }
}

const r = new Rectangle(3, 4);
console.log(r.area, r.isSquare);

r.width = 4;
console.log(r.area, r.isSquare);          // recomputed, never stale
```

```output
12 false
16 true
```

No brackets at the call site. The value cannot drift out of step with the
fields it is derived from, which a value computed once in the constructor
would.

## Setters, where validation belongs

```javascript
class Account {
  #balance = 0;

  constructor(initial) {
    this.balance = initial;               // goes through the setter
  }

  get balance() {
    return this.#balance;
  }

  set balance(value) {
    if (typeof value !== "number" || Number.isNaN(value)) {
      throw new TypeError(`balance must be a number, got ${typeof value}`);
    }
    if (value < 0) throw new RangeError(`balance must not be negative, got ${value}`);
    this.#balance = value;
  }
}

const account = new Account(100);
account.balance = 20;
console.log(account.balance);

for (const bad of [-5, "x"]) {
  try {
    account.balance = bad;
  } catch (error) {
    console.log(`${error.name}: ${error.message}`);
  }
}
console.log("unchanged:", account.balance);
```

```output
20
RangeError: balance must not be negative, got -5
TypeError: balance must be a number, got string
unchanged: 20
```

The constructor assigns through the setter, so there is exactly one copy of the
rules.

## Why it works — a getter is a function the lookup calls

```javascript
class Temp {
  constructor(c) { this.c = c; }
  get f() { return this.c * 9 / 5 + 32; }
}

const t = new Temp(100);
const descriptor = Object.getOwnPropertyDescriptor(Temp.prototype, "f");

console.log(t.f);
console.log(typeof descriptor.get, descriptor.set === undefined);
console.log("f" in t, Object.keys(t));

try {
  t.f = 0;                                 // no setter defined
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
212
function true
true [ 'c' ]
TypeError: Cannot set property f of #<Temp> which has only a getter
```

The property is stored as a **descriptor** with a `get` function rather than a
value. Reading it calls that function; assigning with no `set` throws, because
class bodies are strict mode.

Note `Object.keys(t)` shows only `c` — the getter lives on the prototype, which
also means it does not appear in `JSON.stringify` unless you ask:

```javascript
class Temp {
  constructor(c) { this.c = c; }
  get f() { return this.c * 9 / 5 + 32; }
  toJSON() { return { c: this.c, f: this.f }; }
}

console.log(JSON.stringify(new Temp(100)));
```

```output
{"c":100,"f":212}
```

## Static members

```javascript
class User {
  static #created = 0;
  static DEFAULT_ROLE = "viewer";

  constructor(name, role = User.DEFAULT_ROLE) {
    this.name = name;
    this.role = role;
    User.#created += 1;
  }

  static get count() {
    return User.#created;
  }

  static fromString(text) {
    const [name, role] = text.split(":");
    return new User(name, role);
  }
}

const a = new User("ana");
const b = User.fromString("ravi:admin");

console.log(a.role, b.role);
console.log(User.count, User.DEFAULT_ROLE);
console.log(a.count, typeof a.fromString);
```

```output
viewer admin
2 viewer
undefined undefined
```

The last line is the point: statics are not on instances. `User.count` works;
`a.count` is `undefined`.

A static factory is the normal answer to "I want two ways to build this", since
JavaScript has no constructor overloading.

## Getters on plain objects

```javascript
const user = {
  first: "ana",
  last: "silva",
  get fullName() {
    return `${this.first} ${this.last}`;
  },
  set fullName(value) {
    [this.first, this.last] = value.split(" ");
  },
};

console.log(user.fullName);
user.fullName = "ravi kumar";
console.log(user.first, user.last);
console.log(JSON.stringify(user));
```

```output
ana silva
ravi kumar
{"first":"ravi","last":"kumar","fullName":"ravi kumar"}
```

On a plain object the getter **is** an own property, so it does appear in JSON
— the opposite of the class case above.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An expensive getter | Callers assume property access is cheap | A method, or cache the result |
| A getter with no setter, then assigning | Throws in strict mode | Add a setter, or document it as read-only |
| Expecting class getters in `JSON.stringify` | They are not own properties | Add a `toJSON()` |
| Calling a static through an instance | It is not there | `Class.method()` |

## Practice

```javascript
class Cart {
  items = [];
  get total() { return this.items.reduce((sum, i) => sum + i.price, 0); }
  get isEmpty() { return this.items.length === 0; }
}

const cart = new Cart();
console.log(cart.isEmpty, cart.total);
cart.items.push({ price: 10 }, { price: 5 });
console.log(cart.isEmpty, cart.total);
```

<details><summary>Answer</summary>

`true 0` then `false 15`. Both getters recompute on every read, so pushing
into `items` is immediately reflected — no invalidation step and no chance of a
stale total.

</details>

:::keypoints
- A getter is a function the property lookup calls, so the value cannot go stale.
- A setter is where validation belongs, because every assignment goes through it.
- `static` members live on the class — ideal for alternative constructors.
- Getters are not own properties, so they do not appear in `JSON.stringify`.
- Keep getters cheap; anything slow should look like a method.
:::
