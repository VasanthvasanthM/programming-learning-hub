---
title: interface vs type — the differences that matter
description: Both describe object shapes and mostly swap freely. The real differences are merging, what each one can express, and how a clashing property fails.
kind: lesson
track: typescript
block: B · The type system
order: 7
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: For a plain object shape they are interchangeable. Three things differ: an interface can be reopened and merged, a type alias can describe unions and mapped types that an interface cannot, and `extends` rejects a clashing property where an intersection quietly builds `never`.
faq:
  - question: Which should I use by default?
    answer: interface for object shapes others may extend. type for unions, tuples, function types and anything computed. Either is fine for a plain shape.
  - question: What is declaration merging?
    answer: Declaring the same interface name twice combines the properties. Type aliases cannot, and error instead. It is how you add to a library's types.
  - question: Can a type alias be extended?
    answer: Yes, with `type B = A & { extra: string }`. It is not the same as `extends`: a clashing property becomes `never` instead of being rejected.
  - question: Do interfaces give shorter error messages?
    answer: Not any more. TypeScript 7 names a type alias in errors just as it names an interface, so the advice you may have read is out of date.
  - question: Can an interface describe a union?
    answer: No. That is the clearest dividing line. Unions, tuples, mapped types and template literal types all need a type alias.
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

The interesting question is where they differ. There are three places.

**The short version**

| | `interface` | `type` |
| --- | --- | --- |
| A plain object shape | Yes | Yes — interchangeable |
| Unions, tuples, mapped, conditional | **No** | **Yes** |
| Declaration merging (reopening) | **Yes** | No |
| Clash when combining | An **error**, where you wrote it | Silently `never`, downstream |
| A library's extensible public shape | Prefer this | — |

## 1. Only a type alias can express these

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

An interface can describe a function, and can fake a tuple with numeric
properties. It cannot be a union at all.

If the thing you are naming is "one of several", you need a type alias.

## 2. Only an interface merges

Declare the same interface name twice and the properties combine.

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

Merging is not a curiosity. It is how you add to types you do not own —
extending `Window`, adding a property to Express's `Request`, declaring a
global.

It also cuts both ways. Any file can reopen an interface, so you cannot look at
one declaration and be sure you have seen all of it. A type alias is closed.

## 3. extends and & handle clashes differently

These look equivalent and are not.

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

The intersection version does not complain. It builds something stranger:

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

`number & string` is a type no value can have. The intersection happily built
it, and the failure turns up later, somewhere else, talking about `never`.

The `extends` version failed immediately and said which property was wrong.

That is the practical argument for `interface` on object shapes.

## The myth about error messages

You may have read that interfaces give shorter errors. That advice is out of
date:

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

Both errors name their type. `TUser` is an intersection of two aliases and is
still reported as `TUser`, not expanded into its parts.

Older TypeScript did expand aliases here, which is where the advice came from.
It does not on 7.1. If you are choosing between the two for readable errors,
you are solving a problem that was already fixed.

## Why it works

The difference comes from what each one *is* to the compiler.

An **interface** is a named, open declaration. The name is the identity. The
compiler records properties against it and can add more later, which is what
makes merging possible.

A **type alias** is a nickname for a type *expression*. `type Pair = [number,
number]` means "wherever you see `Pair`, read the tuple". Because it is an
expression, it can be anything the type grammar allows — a union, a conditional,
a mapped type. And because it is a substitution, declaring it twice is a
contradiction rather than an addition.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Arguing about it | For a plain object shape there is no consequence | Pick one, be consistent |
| `&` to extend an object shape | A clash becomes `never` somewhere downstream | `extends`, which errors where you wrote it |
| Exporting a type alias as a library's public shape | Consumers cannot extend it | An interface |
| Assuming an interface declaration is complete | Another file may have reopened it | Search before you trust it |
| Reaching for a mapped type with an interface | Interfaces cannot express it | A type alias |

## Practice

<details><summary>A library exports an interface and you need to add a property to it. Why does one approach work?</summary>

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

Both errors concern the type alias, one for each declaration of `Response`.

Attempt 1 produced nothing at all, because reopening an interface is not an
error. It is the supported way to add to a declaration you do not own.

The merged `Request` now has both properties:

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

In a real project the addition goes inside `declare module` or `declare
global`, so it targets the library's declaration instead of creating a local
one. The merging rule is the same; only the scope changes.

</details>

:::keypoints
- For a plain object shape they are interchangeable — the argument is not worth having.
- Only a type alias expresses unions, tuples, mapped and conditional types.
- Only an interface merges, which libraries rely on and which can surprise you.
- `extends` reports a clash where you wrote it; `&` quietly produces `never`.
- Error messages are effectively the same now; that difference is out of date.
:::
