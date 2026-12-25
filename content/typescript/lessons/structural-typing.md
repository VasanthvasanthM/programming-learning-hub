---
title: Structural typing — why shape is the only thing that counts
description: TypeScript compares the shape of your data, never its name. What that lets you do, the one rule that looks like an exception, and where it bites.
kind: lesson
track: typescript
block: A · Why types
order: 3
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript only asks whether a value has the properties you need. It does not care what the type is called or where it came from, so any matching object is accepted. Object literals get one extra check for unexpected keys.
faq:
  - question: What is structural typing?
    answer: Types match by shape. If a value has the properties you asked for, it fits, whatever its type is called.
  - question: Do I need `implements` to satisfy an interface?
    answer: No. `implements` just asks the compiler to check the class as you write it. A class with the right properties fits either way.
  - question: Why was my extra property rejected then?
    answer: Object literals written directly get an extra check for unexpected keys. Put the same object in a variable first and the check does not apply.
  - question: Is this the same as duck typing?
    answer: Same idea, different timing. Duck typing finds out when the code runs. This proves it before the code runs, then deletes the types.
  - question: When is name-based typing better?
    answer: When two types look the same but mean different things, like a UserId and an OrderId that are both strings. Branding brings back the difference.
---

TypeScript does not care what your type is called. It only cares what is in it.

Two types with the same properties are the same type, as far as the checker is
concerned.

```ts shape.ts
interface Point {
  x: number;
  y: number;
}

function distanceFromOrigin(point: Point): number {
  return Math.round(Math.hypot(point.x, point.y) * 100) / 100;
}

// Declared with no reference to Point, in no particular order.
interface Pixel {
  y: number;
  x: number;
}

const pixel: Pixel = { x: 3, y: 4 };
const plain = { x: 6, y: 8 };

class Vector {
  readonly x: number;
  readonly y: number;
  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
}

console.log('interface:', distanceFromOrigin(pixel));
console.log('object:   ', distanceFromOrigin(plain));
console.log('class:    ', distanceFromOrigin(new Vector(5, 12)));
console.log('extra:    ', distanceFromOrigin({ x: 1, y: 1, z: 99, label: 'p' } as Point));
```

```output
interface: 5
object:    10
class:     13
extra:     1.41
```

Four different origins, one accepted shape:

- `Pixel` never mentions `Point`
- `Vector` has no `implements`
- the plain object has no declared type at all
- property order does not matter

| | |
| --- | --- |
| Compared | The shape: property names and their types |
| Ignored | The type's name, its declaration site, `implements` |
| The one exception | A `private` field makes a class effectively name-based |
| The partial exception | Extra properties are rejected — but **only** on an object literal |

## What is actually compared

The rule is simple: **does the value have everything the target needs?**

Extra properties are fine. Missing ones are not.

```ts-errors missing.ts
// file: missing.ts
interface Point {
  x: number;
  y: number;
}

function distanceFromOrigin(point: Point): number {
  return Math.hypot(point.x, point.y);
}

// y is missing entirely.
distanceFromOrigin({ x: 3 });

// y is present and the wrong type.
const wrong = { x: 3, y: '4' };
distanceFromOrigin(wrong);
```

```output
missing.ts(12,20): error TS2741: Property 'y' is missing in type '{ x: number; }' but required in type 'Point'.
missing.ts(16,20): error TS2345: Argument of type '{ x: number; y: string; }' is not assignable to parameter of type 'Point'.
  Types of property 'y' are incompatible.
    Type 'string' is not assignable to type 'number'.
```

Two different complaints. One property missing, one of the wrong type. Neither
mentions where anything was declared.

## The rule that looks like an exception

This is the bit that makes people think structural typing is broken.

```ts-errors excess.ts
// file: excess.ts
interface Options {
  retries: number;
  timeout: number;
}

function connect(options: Options): void {
  console.log(options.retries, options.timeout);
}

// Rejected — `timeOut` is not a member of Options.
connect({ retries: 3, timeOut: 1000 });
```

```output
excess.ts(12,23): error TS2561: Object literal may only specify known properties, but 'timeOut' does not exist in type 'Options'. Did you mean to write 'timeout'?
```

A moment ago extra properties were fine. Here one is an error.

The difference: this is an **object literal written right there in the call**.
Those get one extra check, because an unexpected key is nearly always a typo.

Put the same object in a variable and the check goes away:

```ts variable.ts
interface Options {
  retries: number;
  timeout: number;
}

function connect(options: Options): string {
  return `retries=${options.retries} timeout=${options.timeout}`;
}

// A variable, so only the structural rule applies: it HAS both members.
const settings = { retries: 3, timeout: 1000, timeOut: 9999 };

console.log(connect(settings));
console.log('the typo is still there:', JSON.stringify(settings.timeOut));
```

```output
retries=3 timeout=1000
the typo is still there: 9999
```

Same data, accepted, with the typo still in it and silently ignored.

So that extra check is a **safety net for literals**, not a rule of the type
system. A variable slips straight past it.

## Where it bites

The checker cannot tell apart two types that happen to look the same.

```ts branded.ts
type UserId = string;
type OrderId = string;

function cancelOrder(id: OrderId): string {
  return `cancelling ${id}`;
}

const userId: UserId = 'u-42';

// Both are string. Nothing distinguishes them, so this compiles.
console.log(cancelOrder(userId));
```

```output
cancelling u-42
```

That compiles because `UserId` and `OrderId` are both `string`. A type alias is
a nickname, not a new type.

Passing a user id where an order id belongs is exactly what you wanted caught.
By shape, there is nothing to catch.

The fix is to make the shapes genuinely different:

```ts-errors brand.ts
// file: brand.ts
type UserId = string & { readonly __brand: 'UserId' };
type OrderId = string & { readonly __brand: 'OrderId' };

function cancelOrder(id: OrderId): string {
  return `cancelling ${id}`;
}

const userId = 'u-42' as UserId;

cancelOrder(userId);
```

```output
brand.ts(11,13): error TS2345: Argument of type 'UserId' is not assignable to parameter of type 'OrderId'.
  Type 'UserId' is not assignable to type '{ readonly __brand: "OrderId"; }'.
    Types of property '__brand' are incompatible.
      Type '"UserId"' is not assignable to type '"OrderId"'.
```

Now they differ, so the checker can see it. The `__brand` property does not
exist at runtime, and it never needs to. Only the checker reads it.

## Why it works

Shape is the only thing TypeScript *can* compare, because of the language
underneath.

JavaScript objects are bags of properties. They come from literals, spreads,
`Object.assign`, `JSON.parse`, and functions that return shapes nobody named.
Most values never came from a class at all.

So such a type system cannot demand that every value was declared in advance
and wired up with `implements`. It asks the only question that can be
answered: does this value have what this slot needs.

That is why two libraries can each declare their own `Point` and still pass
values to each other.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `implements` to be required | It changes nothing about what a class fits | It is a check for you, not a requirement |
| Trusting the extra-property check | It fires only on a **literal** — a variable or spread goes straight past | Annotate the variable too |
| A type alias to make two primitives distinct | `type UserId = string` is a nickname, not a type | Brand it |
| Thinking a `private` field is invisible | The opposite — it makes the class name-based | Use it deliberately for that effect |

## Practice

<details><summary>A function takes an object with a <code>name</code>. Which of these four calls fail, and why do the two failures differ?</summary>

```ts-errors quiz.ts
// file: quiz.ts
function greet(who: { name: string }): string {
  return `hello, ${who.name}`;
}

const person = { name: 'Ada', age: 36 };
class Pet {
  constructor(readonly name: string) {}
}

greet(person);                      // 1
greet(new Pet('Rex'));              // 2
greet({ name: 'Ada', age: 36 });    // 3
greet({ nickname: 'Ada' });         // 4
```

```output
quiz.ts(13,22): error TS2353: Object literal may only specify known properties, and 'age' does not exist in type '{ name: string; }'.
quiz.ts(14,9): error TS2353: Object literal may only specify known properties, and 'nickname' does not exist in type '{ name: string; }'.
```

Calls 1 and 2 compile, so they are not in the output. A variable with an extra
property is fine. A class with a matching property needs no declared
relationship.

Call 3 fails **only because it is a literal**. The identical data in `person`
was accepted on line 1.

Call 4 is genuinely wrong: there is no `name` at all. But notice **tsc reports
it with the same error code as call 3.** Both come back as `TS2353`,
complaining about the unexpected key.

So two different problems look identical. One has a surplus key, the other is
missing the only key that mattered.

Remove `nickname` from call 4 and the message changes to `TS2741: Property
'name' is missing`. The surplus key was hiding the real problem.

</details>

:::keypoints
- Compatibility is decided by shape, not by name or declaration.
- So an object literal fits an interface it has never heard of.
- `implements` documents intent; it does not change what fits.
- Excess-property checking only applies to object literals assigned directly.
- A `private` field is the one thing that makes a class behave name-based.
:::
