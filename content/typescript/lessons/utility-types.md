---
title: Utility types
description: Partial, Pick, Omit, Record and the rest. What each one does, when to reach for it, and the two that quietly stop checking anything at all.
kind: lesson
track: typescript
block: C · Generics
order: 11
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-25
answer: Utility types build a new type from one you already have. `Partial` makes every property optional, `Pick` and `Omit` select properties, `Record` builds a map. Use them instead of writing a second type by hand, because a hand-written copy goes stale.
faq:
  - question: Why not just write the second type by hand?
    answer: Because it drifts. Add a property to the original and a hand-written copy silently stays behind, while `Omit<User, 'id'>` updates itself.
  - question: What is the difference between Pick and Omit?
    answer: `Pick` lists what to keep, `Omit` lists what to remove. Pick is checked against the real keys; Omit is not, which is why a typo in Omit does nothing.
  - question: Does Partial make a type safe to build up piece by piece?
    answer: It makes every property optional, which means an empty object satisfies it. That is useful for an update payload and dangerous as a return type.
  - question: What does Record do?
    answer: It builds an object type from a key type and a value type. `Record<string, number>` is any string key to a number.
  - question: Which utility types should I avoid?
    answer: None outright, but watch `Omit` with a misspelled key and `Partial` on a return type. Both compile and both stop checking the thing you wanted checked.
---

A utility type takes a type you already have and builds a new one from it.

You could write the new type by hand. The problem is that a hand-written copy
goes stale the moment someone edits the original.

On this page you will learn:

- what each of the common utility types does
- why `Omit` accepts a key that does not exist
- why `Partial` is right for an update and wrong for a result
- how to build your own from `keyof` and a mapped type

:::syntax
```typescript
Partial<T>          every property optional
Required<T>         every property required
Readonly<T>         every property readonly
Pick<T, 'a' | 'b'>  keep only these properties
Omit<T, 'a'>        keep everything except these
Record<K, V>         an object with keys K and values V
```

Each one returns a **new** type. The original is untouched.
:::

## The common five

```ts tour.ts
interface User {
  id: number;
  name: string;
  email: string;
}

// Every property optional.
const patch: Partial<User> = { name: 'Ada' };

// Only the properties named.
const summary: Pick<User, 'id' | 'name'> = { id: 1, name: 'Ada' };

// Everything except the properties named.
const withoutId: Omit<User, 'id'> = { name: 'Ada', email: 'a@example.com' };

// Nothing can be reassigned.
const frozen: Readonly<User> = { id: 1, name: 'Ada', email: 'a@example.com' };

// Keys and values, built from scratch.
const counts: Record<string, number> = { widgets: 2, gadgets: 0 };

console.log(JSON.stringify({ patch, summary, withoutId, frozen, counts }));
```

```output
{"patch":{"name":"Ada"},"summary":{"id":1,"name":"Ada"},"withoutId":{"name":"Ada","email":"a@example.com"},"frozen":{"id":1,"name":"Ada","email":"a@example.com"},"counts":{"widgets":2,"gadgets":0}}
```

| Utility | Starts from | Gives you |
| --- | --- | --- |
| `Partial<User>` | `User` | Every property optional |
| `Required<User>` | `User` | Every property required |
| `Readonly<User>` | `User` | Every property readonly |
| `Pick<User, 'id'>` | `User` | Just `id` |
| `Omit<User, 'id'>` | `User` | `name` and `email` |
| `Record<string, number>` | nothing | Any string key, number values |

## Why this beats copying

Add a property to the original and watch what happens.

```ts-errors drift.ts
// file: drift.ts
interface User {
  id: number;
  name: string;
  // Added last week.
  role: 'admin' | 'viewer';
}

// Hand-written copy, written before `role` existed. Still compiles, still
// missing a property, and nothing points at it.
interface UserInputByHand {
  name: string;
}

// Derived. It picked up `role` on its own, so this object is now incomplete.
type UserInput = Omit<User, 'id'>;

const byHand: UserInputByHand = { name: 'Ada' };
const derived: UserInput = { name: 'Ada' };
```

```output
drift.ts(19,7): error TS2741: Property 'role' is missing in type '{ name: string; }' but required in type 'UserInput'.
```

One diagnostic, and it is on the derived type. That is the whole argument: the
derived type noticed, and the hand-written one did not.

## Omit does not check its keys

This one surprises people, and it costs real time.

```ts omit-typo.ts
interface User {
  id: number;
  name: string;
  email: string;
}

// `emial` is not a property of User. No error.
type Contact = Omit<User, 'emial'>;

// So `email` is still here, and the type is not what the name claims.
const contact: Contact = { id: 1, name: 'Ada', email: 'a@example.com' };

console.log(JSON.stringify(contact));
console.log('keys:', Object.keys(contact).join(', '));
```

```output
{"id":1,"name":"Ada","email":"a@example.com"}
keys: id, name, email
```

The typo compiled. `Contact` kept all three properties, including the one it
was meant to remove.

`Pick` behaves the other way round:

```ts-errors pick-typo.ts
// file: pick-typo.ts
interface User {
  id: number;
  name: string;
  email: string;
}

// The same typo, in Pick.
type Contact = Pick<User, 'emial'>;
```

```output
pick-typo.ts(9,27): error TS2344: Type '"emial"' does not satisfy the constraint 'keyof User'.
```

`Pick` is constrained to `keyof T`, so a bad key is rejected. `Omit` takes any
string at all, by design, so that it can be used on types whose keys are not
known in advance.

:::warning
A misspelled key in `Omit` is silent. If you rely on `Omit` to remove
something sensitive — a password hash, an internal id — spell it right, because
nothing will tell you.
:::

## Partial, and where it goes wrong

`Partial` is right for an update payload: the caller sends only what changed.

```ts update.ts
interface User {
  id: number;
  name: string;
  email: string;
}

function applyUpdate(user: User, patch: Partial<User>): User {
  return { ...user, ...patch };
}

const ada: User = { id: 1, name: 'Ada', email: 'ada@example.com' };

console.log(JSON.stringify(applyUpdate(ada, { name: 'Ada L' })));
console.log(JSON.stringify(applyUpdate(ada, {})));
```

```output
{"id":1,"name":"Ada L","email":"ada@example.com"}
{"id":1,"name":"Ada","email":"ada@example.com"}
```

It is wrong as a return type, because every property becoming optional means
the caller must check all of them — and usually will not.

```ts partial-return.ts
interface User {
  id: number;
  name: string;
  email: string;
}

// The signature promises almost nothing.
function findUser(id: number): Partial<User> {
  return id === 1 ? { id: 1, name: 'Ada', email: 'ada@example.com' } : {};
}

const user = findUser(99);

// `name` is `string | undefined`, so this is allowed and prints undefined.
console.log('name:', user.name);
console.log('upper:', String(user.name).toUpperCase());
```

```output
name: undefined
upper: UNDEFINED
```

Nothing was caught, and `undefined` reached the output as the string
`"UNDEFINED"`. A union says what you mean:

```ts-errors union-return.ts
// file: union-return.ts
interface User {
  id: number;
  name: string;
  email: string;
}

// Either a whole user, or nothing. No half-users.
function findUser(id: number): User | undefined {
  return id === 1 ? { id: 1, name: 'Ada', email: 'ada@example.com' } : undefined;
}

const user = findUser(99);
console.log(user.name);
```

```output
union-return.ts(14,13): error TS18048: 'user' is possibly 'undefined'.
```

Now the checker makes you handle the missing case.

:::tip
`Partial` for input, a union for output. An optional property says "this might
not be sent"; a union says "there might be nothing at all", and those are
different claims.
:::

## Building your own

They are not magic. `Partial` is four tokens of mapped type.

```ts own.ts
interface User {
  id: number;
  name: string;
}

// This is very close to the real definition in TypeScript's own lib.
type MyPartial<T> = { [K in keyof T]?: T[K] };

// And one that is not built in: make some keys optional, not all.
type Loose<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

const a: MyPartial<User> = { name: 'Ada' };
const b: Loose<User, 'name'> = { id: 1 };

console.log(JSON.stringify({ a, b }));
```

```output
{"a":{"name":"Ada"},"b":{"id":1}}
```

`Loose<User, 'name'>` requires `id` and makes `name` optional — something none
of the built-in utilities does on its own.

## Why it works

Every utility type here is built from two features and nothing else.

`keyof T` gives you a union of a type's property names. For `User` that is
`'id' | 'name' | 'email'`.

A **mapped type** loops over that union and builds a new object type:
`{ [K in keyof T]: T[K] }` is a copy of `T`. Add `?` and every property is
optional, which is `Partial`. Add `readonly` and you have `Readonly`.

So `Pick` is a mapped type over a narrower union, and `Omit` is a mapped type
over `keyof T` with some names excluded. That is also why `Omit` cannot check
its keys: it is defined with `Exclude`, which works on any union of strings and
simply removes nothing when the name is absent.

None of this exists at runtime. These are instructions to the checker, and they
are gone before your code runs.

## Common mistakes

- **Writing the second type by hand.** It drifts. Derive it.
- **Trusting `Omit` with a misspelled key.** It compiles and removes nothing.
- **Returning `Partial<T>`.** Use `T | undefined`, or a result union.
- **Reaching for `Partial` to avoid filling in a test fixture.** The fixture is
  then not a valid value, and the test proves less than it looks.
- **Nesting them deeply.** `Partial<Omit<Pick<T, 'a' | 'b'>, 'a'>>` is correct
  and unreadable. Name the intermediate type.

:::keypoints
- Utility types derive a new type, so it updates when the original does.
- `Pick` checks its keys. `Omit` does not.
- `Partial` is for input. A union is for output.
- They are all mapped types over `keyof`, and all erased at runtime.
:::

## Practice

<details><summary>An API client exposes a user without the password hash. Does this do it?</summary>

```ts leak.ts
interface User {
  id: number;
  name: string;
  passwordHash: string;
}

// The intent: strip the hash before returning.
type PublicUser = Omit<User, 'passwordHash '>;

const stored: User = { id: 1, name: 'Ada', passwordHash: 'abc123' };

const published: PublicUser = stored;

console.log(JSON.stringify(published));
console.log('hash still present:', 'passwordHash' in published);
```

```output
{"id":1,"name":"Ada","passwordHash":"abc123"}
hash still present: true
```

No. There is a trailing space in `'passwordHash '`, so it matches no property
and removes nothing. `PublicUser` is `User`, the assignment is allowed, and the
hash is in the output.

`Omit` accepts any string, so neither the space nor a plain misspelling is an
error.

Make the keys checkable instead:

```ts-errors checked.ts
// file: checked.ts
interface User {
  id: number;
  name: string;
  passwordHash: string;
}

// A tiny helper that constrains the key to a real property.
type StrictOmit<T, K extends keyof T> = Omit<T, K>;

type Typo = StrictOmit<User, 'passwordHash '>;
```

```output
checked.ts(11,30): error TS2344: Type '"passwordHash "' does not satisfy the constraint 'keyof User'.
```

Now the same typo is a compile error: the key does not satisfy `keyof User`. A
one-line helper turns a silent leak into a build failure.

</details>
