---
title: interface vs type — the differences that matter
description: Both describe object shapes and mostly interchange. The real differences are declaration merging, what each can express, and how a conflicting member fails.
kind: lesson
track: typescript
block: B · The type system
order: 7
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: For an object shape they are interchangeable. Three things differ: an interface can be reopened and merged, a type alias can express unions and mapped types an interface cannot, and `extends` rejects a conflicting member where an intersection silently builds `never`.
faq:
  - question: Which should I use by default?
    answer: interface for an object shape you expect others to extend or implement, type for unions, tuples, function signatures and anything computed. Either is fine for a plain shape.
  - question: What is declaration merging?
    answer: Declaring the same interface name twice merges the members. Type aliases cannot do this and error instead. It is how you add properties to a third-party library's types.
  - question: Can a type alias be extended?
    answer: Yes, with an intersection — `type B = A & { extra: string }`. It is not identical to `extends`: intersections combine conflicting members into never rather than rejecting them.
  - question: Do interfaces give shorter error messages?
    answer: Not any more. TypeScript 7 names a type alias in diagnostics just as it names an interface, so the advice you may have read about this is out of date.
  - question: Can an interface describe a union?
    answer: No. That is the clearest dividing line — a union needs a type alias, and so do tuples, mapped types, conditional types and template literal types.
---

For describing an object, they do the same job and the choice rarely matters.

```ts both.ts
interface UserInterface {
  id: number;
  name: string;
}

type UserType = {
  id: number;
  name: string;
};

function greet(user: UserInterface): string {
  return `hello, ${user.name}`;
}

const fromType: UserType = { id: 1, name: 'Ada' };

// Structural typing: the names are irrelevant, the shapes match.
console.log(greet(fromType));
```

```output
hello, Ada
```

The interesting question is where they differ, and there are exactly three
places.

## 1. Only a type alias can express these

A union is the clearest case. There is no interface syntax for it.

```ts aliases-only.ts
// Unions
type Status = 'pending' | 'shipped' | 'cancelled';

// Tuples
type Pair = [number, number];

// Function types
type Formatter = (value: number) => string;

// Mapped types
type Nullable<T> = { [K in keyof T]: T[K] | null };

// Template literal types
type EventName = `on${'Click' | 'Focus'}`;

const status: Status = 'shipped';
const pair: Pair = [3, 4];
const format: Formatter = (v) => v.toFixed(1);
const nullable: Nullable<{ a: number }> = { a: null };
const event: EventName = 'onClick';

console.log(status, pair, format(2.5), JSON.stringify(nullable), event);
```

```output
shipped [ 3, 4 ] 2.5 {"a":null} onClick
```

An interface can describe a function by declaring a call signature, and can
describe a tuple-ish thing by declaring numeric members, but it cannot be a
union at all. If the thing you are naming is "one of several", you need a
type alias.

## 2. Only an interface merges

Declare the same interface name twice and the members combine.

```ts merging.ts
interface Config {
  host: string;
}

// Somewhere else entirely — another file, or a library's types.
interface Config {
  port: number;
}

// One interface with both members.
const config: Config = { host: 'localhost', port: 8080 };
console.log(`${config.host}:${config.port}`);
```

```output
localhost:8080
```

The same thing with a type alias is an error:

```ts-errors no-merging.ts
// file: no-merging.ts
type Config = {
  host: string;
};

type Config = {
  port: number;
};
```

```output
no-merging.ts(2,6): error TS2300: Duplicate identifier 'Config'.
no-merging.ts(6,6): error TS2300: Duplicate identifier 'Config'.
```

Merging is not a curiosity. It is the mechanism for adding to types you do not
own — extending `Window`, adding a property to Express's `Request`, declaring
a global. It is also the reason an interface is the safer choice for a public
API: a consumer can extend it without forking your types.

It cuts both ways. Because any file can reopen an interface, you cannot look
at one declaration and be certain you have seen all of it. A type alias is
closed, and sometimes that is exactly what you want.

## 3. extends and intersection are not the same

`interface B extends A` and `type B = A & {...}` look equivalent and handle
conflicts completely differently.

```ts-errors extends.ts
// file: extends.ts
interface Base {
  id: number;
}

// A conflicting member is REJECTED at the point of declaration.
interface Child extends Base {
  id: string;
}
```

```output
extends.ts(7,11): error TS2430: Interface 'Child' incorrectly extends interface 'Base'.
  Types of property 'id' are incompatible.
    Type 'string' is not assignable to type 'number'.
```

The intersection version does not complain. It produces something stranger:

```ts-errors intersect.ts
// file: intersect.ts
type Base = { id: number };

// No error here — the declaration is accepted.
type Child = Base & { id: string };

// The error arrives when you try to USE it, because `id` is now
// `number & string`, which is `never`, and nothing satisfies it.
const child: Child = { id: 1 };
const other: Child = { id: 'one' };
```

```output
intersect.ts(9,24): error TS2322: Type 'number' is not assignable to type 'never'.
intersect.ts(10,24): error TS2322: Type 'string' is not assignable to type 'never'.
```

`number & string` is a type no value can have. The intersection was happy to
build it; the failure surfaces later, somewhere else, with a message about
`never`. The `extends` version failed immediately and said which member was
wrong.

That is the practical argument for `interface` on object shapes: it fails at
the declaration rather than at the use site.

## Why it works

The difference comes from what each one *is* to the compiler.

An **interface** is a named, open declaration of an object type. The name is
the identity: the compiler records members against it, can add more later, and
can refer back to it by name in error messages and in its own caches. That is
why merging is possible and why error messages stay short — the checker can
say `Child` rather than expanding the whole structure.

A **type alias** is a name for a type *expression*. It is not a declaration of
a thing; it is a substitution. `type Pair = [number, number]` means "wherever
you see `Pair`, read the tuple". Because it is an expression, it can be
anything the type grammar can express — a union, a conditional, a mapped type
— and because it is a substitution, declaring it twice is a contradiction
rather than an addition.

What does **not** follow from it, despite being repeated everywhere, is a
difference in error messages. That advice is out of date:

```ts-errors messages.ts
// file: messages.ts
interface IBase {
  id: number;
}
interface IUser extends IBase {
  name: string;
}

type TBase = { id: number };
type TUser = TBase & { name: string };

const a: IUser = { id: 1, name: 'x', extra: 1 };
const b: TUser = { id: 1, name: 'x', extra: 1 };
```

```output
messages.ts(12,38): error TS2353: Object literal may only specify known properties, and 'extra' does not exist in type 'IUser'.
messages.ts(13,38): error TS2353: Object literal may only specify known properties, and 'extra' does not exist in type 'TUser'.
```

Both diagnostics name their type. `TUser` is an intersection of two aliases
and is still reported as `TUser`, not expanded into
`{ id: number } & { name: string }`. Older versions of TypeScript did expand
aliases in places like this, which is where the advice came from, and it is
worth knowing that it no longer holds on 7.1 — if you are choosing between
the two for the sake of readable errors, you are optimising something that
was fixed.

The compiler-performance argument is in the same category: real for pathological
types, not measurable on ordinary code, and not a reason to pick one for a
twelve-property object.

## Common mistakes

**Arguing about it.** For a plain object shape the choice has no consequence.
Pick one, apply it consistently, and spend the attention on the types
themselves.

**Using an intersection to extend an object shape.** Prefer `extends` when
both sides are object shapes: conflicts become errors where you wrote them
rather than `never` somewhere downstream.

**Exporting a type alias as a library's public shape.** Consumers cannot
augment it. If anyone might need to extend it, an interface is kinder.

**Assuming an interface declaration is complete.** Another file may have
reopened it. If you need a closed type, a type alias is the one that is
closed.

**Reaching for a mapped type and declaring an interface.** `Partial<T>`,
`Record<K, V>` and everything built from `keyof` require a type alias.

## Practice

<details><summary>A library exports <code>interface Request { url: string }</code> and you need to attach a <code>user</code> to it. Why does one of these work and the other not?</summary>

```ts-errors augment.ts
// file: augment.ts
// The library's declaration.
interface Request {
  url: string;
}

// Attempt 1: reopen the interface.
interface Request {
  user: { id: number };
}

// Attempt 2: the same idea with a type alias.
type Response = { status: number };
type Response = { body: string };
```

```output
augment.ts(13,6): error TS2300: Duplicate identifier 'Response'.
augment.ts(14,6): error TS2300: Duplicate identifier 'Response'.
```

Both diagnostics concern the type alias, one for each declaration of
`Response`. Attempt 1 produced nothing at all, because reopening an interface
is not an error — it is the supported way to augment a declaration you do not
own.

The merged `Request` now has both `url` and `user`:

```ts merged.ts
interface Request {
  url: string;
}
interface Request {
  user: { id: number };
}

const request: Request = { url: '/orders', user: { id: 7 } };
console.log(`${request.url} for user ${request.user.id}`);
```

```output
/orders for user 7
```

In a real project the augmentation goes inside `declare module` or
`declare global` so it targets the library's declaration rather than creating
a local one. The merging rule is the same; only the scope changes.

</details>
