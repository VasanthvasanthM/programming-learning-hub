---
title: Structural typing — why shape is the only thing that counts
description: TypeScript compares the shape of a type, never its name. Here is what that allows, the excess-property rule that seems to contradict it, and when it bites.
kind: lesson
track: typescript
block: A · Why types
order: 3
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript asks whether a value has the required members, not where its type was declared. Any object with the right properties is accepted, with no `implements` and no import. The one exception is an object literal assigned directly, which is also checked for extra properties.
faq:
  - question: What is structural typing?
    answer: Compatibility is decided by shape. If a value has the members the target type requires, it is assignable, whatever its type is called or where it came from.
  - question: Do I need `implements` to satisfy an interface?
    answer: No. `implements` only asks the compiler to check a class as you write it. A class with matching members satisfies the interface either way.
  - question: Why was my extra property rejected then?
    answer: Object literals assigned straight into a typed slot get an extra check for properties the target does not declare. Assign through a variable first and the check does not apply.
  - question: Is this the same as duck typing?
    answer: The same idea, checked at a different time. Duck typing discovers the shape at runtime; structural typing proves it at compile time, then erases the types.
  - question: When is name-based typing better?
    answer: When two types have the same shape and different meaning — a UserId and an OrderId that are both strings. Branded types restore the distinction structural typing cannot see.
---

Two types with the same members are the same type, as far as the checker is
concerned. Nothing else is consulted — not the name, not the file, not whether
either one knows the other exists.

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

Four different origins, one accepted shape. `Pixel` never mentions `Point`,
`Vector` has no `implements`, and the plain object has no declared type at
all. Property order is irrelevant.

## What is actually being compared

The rule is "does the source have everything the target requires". Extra
members are fine. Missing ones are not.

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

Two different complaints. The first is a missing member; the second is a
member whose type does not match. Both are shape failures, and neither
mentions where anything was declared.

## The rule that looks like an exception

This is the part that makes people think structural typing is broken.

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

A moment ago extra properties were fine. Here one is an error, and the
message even suggests the typo you probably made.

The difference is that this is an **object literal written directly at the
call site**. Those get an extra check — excess property checking — precisely
because a property the target does not declare is almost always a mistake
rather than a deliberate extra.

Assign the same literal through a variable and the check does not apply:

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

Identical data, accepted, with the typo intact and silently ignored. That is
the honest summary of excess property checking: it is a **safety net for
literals**, not a rule of the type system. Introducing a variable removes it.

## Why it works

Structural typing is the only model that fits the language underneath.

JavaScript objects are bags of properties. They are built by literals, by
spreads, by `Object.assign`, by `JSON.parse`, and by functions that return
shapes nobody named. A type system over that language cannot demand that every
value's type was declared in advance and connected to the target by an
`implements` clause, because most values do not come from a class at all.

So the checker asks the only question that can be answered: **does this value
have the members this position requires.** That is why a `JSON.parse` result
can be narrowed into a `Point`, why a class satisfies an interface it has
never heard of, and why two libraries that each declare their own `Point` can
pass values to one another without an adapter.

The cost is that the checker cannot tell apart two types that happen to share
a shape:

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

That compiles because `UserId` and `OrderId` are both `string`, and a type
alias is a name for a type rather than a new one. Passing a user id where an
order id belongs is exactly the bug a type system should catch, and
structurally there is nothing to catch.

The fix is to make the shapes genuinely different, by adding a member that
exists only in the type:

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

Now they differ structurally, so the checker can see it. The brand is a lie
at runtime — `__brand` does not exist on any string — but it never needs to,
because it is only ever consulted by the checker before being erased.

## Common mistakes

**Expecting `implements` to be required.** It is a checked assertion while you
write the class, not a membership card. Removing it changes nothing about what
the class is assignable to.

**Trusting excess property checking.** It only fires on a literal in a typed
position. A variable, a spread, or a function return slips straight past it,
so an unexpected key in a config object is not something the checker will
reliably tell you about.

**Using a type alias to make two primitives distinct.** `type UserId = string`
creates a second name for `string` and no new type. Brand it, or use a class,
or accept that the checker cannot help.

**Assuming optional members make shapes compatible.** An interface with
`timeout?: number` is satisfied by an object with no `timeout`, but it is also
satisfied by one with `timeout: undefined` — and under
`exactOptionalPropertyTypes` those stop being the same thing.

**Thinking a private member is invisible to the check.** It is the opposite:
a `private` field makes a class nominally typed in practice, because no other
declaration can produce a matching private member.

## Practice

<details><summary>You have a function taking <code>{ name: string }</code>. Which of these four calls compile, and why do the two that fail fail for different reasons?</summary>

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

Calls 1 and 2 compile and produce no diagnostic, so they do not appear above.
A variable with an extra member is structurally fine, and a class with a
matching member needs no declared relationship.

Call 3 fails only because it is a **literal**, and literals get the excess
property check. The identical data in `person` was accepted on line 1.

Call 4 is genuinely wrong — there is no `name` at all — and here is the part
worth noticing: **tsc reports it with the same error code as call 3.** Both
come back as `TS2353`, complaining about the unexpected key. There is no
separate "property 'name' is missing" diagnostic, because the excess-property
check runs on the literal and reports the first thing it finds.

So two different problems arrive looking identical. Call 3 is correct data
with one surplus key; call 4 has nothing the target asked for. Reading only
the error code, you cannot tell which you have — and the fix for one (delete
a key) is the opposite of the fix for the other (supply the required member).

Contrast that with the `missing.ts` example earlier, where the same missing
`y` produced a clear `TS2741: Property 'y' is missing`. The difference is the
excess key: remove `nickname` from call 4 and the diagnostic changes to the
missing-property one. The surplus key masks the real problem.

</details>
