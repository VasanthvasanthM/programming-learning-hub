---
title: Generics and constraints
description: A type parameter is an argument the caller supplies. Why extends narrows what a generic accepts, and the rule for when a function needs one at all.
kind: lesson
track: typescript
block: C · Generics
order: 9
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A generic parameter is a type the caller supplies, so the function can relate its input and output types instead of discarding them. `extends` constrains what may be supplied, which is what lets the body use the value at all.
faq:
  - question: When does a function need a generic?
    answer: When an output type depends on an input type. If the type parameter appears only once in the signature, it is almost certainly doing nothing.
  - question: What does extends mean on a type parameter?
    answer: It constrains what callers may supply, and simultaneously tells the body what it may assume. Without it a type parameter could be anything, so almost nothing is allowed on it.
  - question: Why can I not use a property on a generic value?
    answer: Because T could be any type, including one without that property. Constrain it with `extends { prop: string }` and the body can read it.
  - question: Do generics exist at runtime?
    answer: No. Like every other type, they are erased. A generic function compiles to one ordinary function, with no per-type specialisation.
  - question: What is the difference between a generic and any?
    answer: `any` discards the type; a generic remembers it. Both accept a string, but only the generic returns a string rather than something unchecked.
---

A generic is a parameter whose argument is a *type*, supplied by the caller
rather than fixed by the author.

The reason to want one is always the same: an output type that depends on an
input type. Compare three versions of the same function.

```ts three.ts
// 1. Fixed type — only works for strings.
function firstString(items: string[]): string | undefined {
  return items[0];
}

// 2. any — works for everything, and tells you nothing.
function firstAny(items: any[]): any {
  return items[0];
}

// 3. Generic — works for everything, and remembers which.
function first<T>(items: T[]): T | undefined {
  return items[0];
}

const names = ['Ada', 'Grace'];
const counts = [1, 2, 3];

console.log(firstString(names));
console.log(firstAny(counts));
console.log(first(names), first(counts));
```

```output
Ada
1
Ada 1
```

All three run. The difference only appears when you use the result:

```ts-errors results.ts
// file: results.ts
function firstAny(items: any[]): any {
  return items[0];
}
function first<T>(items: T[]): T | undefined {
  return items[0];
}

const counts = [1, 2, 3];

// `any` lost the type, so this nonsense is permitted.
const bad: string = firstAny(counts);
console.log(bad.toUpperCase());

// The generic kept it, so the same mistake is caught.
const good: string = first(counts);
```

```output
results.ts(16,7): error TS2322: Type 'number | undefined' is not assignable to type 'string'.
  Type 'undefined' is not assignable to type 'string'.
```

One diagnostic, on the generic version. The `any` version compiled a string
binding holding a number and a `.toUpperCase()` call that throws at runtime.
That is the whole argument for generics over `any`.

## Constraints

An unconstrained `T` could be anything, so the body can do almost nothing
with it.

```ts-errors unconstrained.ts
// file: unconstrained.ts
function longest<T>(a: T, b: T): T {
  // T might be a number, a boolean, or null. None of those have .length.
  return a.length > b.length ? a : b;
}
```

```output
unconstrained.ts(4,12): error TS2339: Property 'length' does not exist on type 'T'.
unconstrained.ts(4,23): error TS2339: Property 'length' does not exist on type 'T'.
```

`extends` fixes this by narrowing what callers may supply, which simultaneously
tells the body what it may assume.

```ts constrained.ts
// T must have a numeric length. Arrays and strings both do.
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}

console.log(longest('hello', 'hi'));
console.log(longest([1, 2, 3], [1]));

// The return type is still the caller's type, not the constraint.
const winner = longest(['a', 'b'], ['c']);
console.log('still an array of strings:', winner.join('+'));
```

```output
hello
[ 1, 2, 3 ]
still an array of strings: a+b
```

Note what the constraint did **not** do: it did not change the return type to
`{ length: number }`. The caller still gets their own type back, which is the
point of the generic. Only the body's view is constrained.

Supplying something without the property is now an error, and the message
names the constraint:

```ts-errors violates.ts
// file: violates.ts
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}

longest(10, 20);
longest({ size: 3 }, { size: 4 });
```

```output
violates.ts(6,9): error TS2345: Argument of type 'number' is not assignable to parameter of type '{ length: number; }'.
violates.ts(7,11): error TS2353: Object literal may only specify known properties, and 'size' does not exist in type '{ length: number; }'.
```

## keyof, the constraint that pays for itself

The commonest useful constraint relates two parameters to each other.

```ts keyof.ts
// K must be a key of T, and the return type is the type of that property.
function pluck<T, K extends keyof T>(item: T, key: K): T[K] {
  return item[key];
}

const user = { id: 7, name: 'Ada', active: true };

const id = pluck(user, 'id');
const name = pluck(user, 'name');
const active = pluck(user, 'active');

console.log(id, name, active);
console.log('types are preserved:', typeof id, typeof name, typeof active);
```

```output
7 Ada true
types are preserved: number string boolean
```

Each call returns a different type — `number`, `string`, `boolean` — from one
signature. And a key that does not exist is rejected before it can return
`undefined`:

```ts-errors badkey.ts
// file: badkey.ts
function pluck<T, K extends keyof T>(item: T, key: K): T[K] {
  return item[key];
}

const user = { id: 7, name: 'Ada' };

pluck(user, 'email');
const wrong: string = pluck(user, 'id');
```

```output
badkey.ts(8,13): error TS2345: Argument of type '"email"' is not assignable to parameter of type '"id" | "name"'.
badkey.ts(9,7): error TS2322: Type 'number' is not assignable to type 'string'.
```

The second diagnostic is the valuable one: it knows `id` is a `number`, from
nothing but the object literal and the key string.

## Why it works

A type parameter is a **variable in the type language**, and `extends` is its
type annotation.

That comparison is exact and worth taking seriously. In ordinary code, a
parameter `n: number` tells the body what it may do with `n` and tells callers
what they may pass — one annotation, two audiences. A type parameter
`T extends { length: number }` does the same job one level up: the body may
read `.length`, and callers must supply something that has one.

Which explains the behaviour that confuses people. The body sees `T` as *at
most* the constraint, because it must work for every possible argument — so
inside `longest`, `a` is only known to have `length`, even when the caller
passed a string with fifty methods. The caller sees `T` as *exactly* what they
supplied, because at the call site the argument is known. One type parameter,
two different views, both sound.

It also explains why a lone type parameter is a mistake:

```ts pointless.ts
// file: pointless.ts
// T appears once. It is doing nothing a plain parameter would not do, and
// the caller can supply anything.
function log<T>(value: T): void {
  console.log(value);
}

// Worse: a type parameter used only in the RETURN position is an assertion
// wearing a disguise. The caller picks the type and nothing checks it.
function parse<T>(json: string): T {
  return JSON.parse(json);
}

const result = parse<{ id: number }>('{"wrong": true}');
console.log(result.id.toFixed(2));
```

```output
pointless.ts:15
console.log(result.id.toFixed(2));
                      ^

TypeError: Cannot read properties of undefined (reading 'toFixed')
    at Object.<anonymous> (pointless.ts:15:23)

[exit status 1]
```

The compiler produced **no diagnostics at all**, and the program then died on
the first line that used the result.

That gap is the finding. The caller wrote `parse<{ id: number }>` and the
signature dutifully returned `{ id: number }` — because the caller asked for
it, not because anything checked. The JSON contained `wrong`, not `id`, so
`result.id` was `undefined` and `.toFixed` threw.

A type parameter that appears only in the return position is `as` with extra
steps. It looks like a generic, reads like a guarantee, and verifies nothing.
Return `unknown` and make the caller narrow — the page on parsing at the
boundary builds exactly that.

## Common mistakes

**A type parameter used once.** If `T` appears in exactly one place, delete it.
The usual fix is a constraint used directly as the parameter type.

**A type parameter only in the return position.** This is an unchecked
assertion. `function parse<T>(json: string): T` is the canonical example and
it is why so much API code is wrong at the boundary.

**Constraining with `any`.** `T extends any` constrains nothing. If you need
"anything at all", you need no constraint.

**Expecting the body to see the caller's type.** Inside the function, `T` is
only its constraint. If the body needs more, the constraint needs more.

**Reaching for a generic to avoid a union.** If the function genuinely handles
two cases differently, a union parameter and narrowing is clearer than a
generic and an assertion.

## Practice

<details><summary>This function is meant to return the value at a key, or a fallback. It compiles and is still wrong — why?</summary>

```ts-errors fallback.ts
// file: fallback.ts
function getOr<T, K extends keyof T>(item: T, key: K, fallback: T[K]): T[K] {
  return item[key] ?? fallback;
}

const config = { retries: 0, name: '' };

// The intent: fall back when the key is absent.
console.log(getOr(config, 'retries', 3));

// But the fallback type must match the property type.
getOr(config, 'retries', 'three');
```

```output
fallback.ts(12,26): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

The diagnostic is the small problem: `'three'` is not a `number`. The real
problem is one no type can catch, and it is in the `??`.

`retries` is `0`, which is present and perfectly valid — and `??` only falls
back on `null` and `undefined`, so `getOr(config, 'retries', 3)` correctly
returns `0`. Had the author written `||`, it would have returned `3`, because
`0` is falsy. The types are identical either way.

```ts operators.ts
const config = { retries: 0, name: '' };

console.log('?? gives:', config.retries ?? 3, JSON.stringify(config.name ?? 'x'));
console.log('|| gives:', config.retries || 3, JSON.stringify(config.name || 'x'));
```

```output
?? gives: 0 ""
|| gives: 3 "x"
```

Two operators, two different answers, one type. This is the limit from the
first lesson arriving inside a generic: the type system checks the shape of
the fallback, never whether falling back was the right thing to do.

</details>
