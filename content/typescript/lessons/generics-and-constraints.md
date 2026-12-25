---
title: Generics and constraints
description: A type parameter is an argument the caller supplies. Why extends limits what a generic accepts, and how to tell when a function needs one at all.
kind: lesson
track: typescript
block: C · Generics
order: 9
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A generic is a type the caller supplies, so a function can connect its input type to its output type instead of throwing both away. `extends` limits what callers may pass, and that is what lets the body use the value at all.
faq:
  - question: When does a function need a generic?
    answer: When the output type depends on the input type. If the type parameter appears only once, it is almost certainly doing nothing.
  - question: What does extends mean on a type parameter?
    answer: It limits what callers may pass, and tells the body what it can rely on. Without it, T could be anything, so almost nothing is allowed.
  - question: Why can I not use a property on a generic value?
    answer: Because T could be any type, including one without that property. Add `extends { prop: string }` and the body can read it.
  - question: Do generics exist at runtime?
    answer: No. Like every other type, they are deleted. A generic function compiles to one ordinary function.
  - question: What is the difference between a generic and any?
    answer: `any` throws the type away. A generic remembers it. Both accept a string, but only the generic gives you back a string.
---

A generic is a parameter whose argument is a *type*, supplied by the caller.

The reason to want one is always the same: **an output type that depends on an
input type.**

Compare three versions of one function.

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

All three run. The difference only shows up when you use the result:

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

One error, on the generic version. The `any` version happily compiled a string
into a `number` variable and a `.toUpperCase()` call that throws.

That is the whole argument for generics over `any`.

A **generic** is a type the caller supplies, so a function can connect its input
type to its output type instead of throwing both away.

| Written | Means |
| --- | --- |
| `<T>` | A type the caller decides |
| `<T extends object>` | A constraint — `T` must fit this |
| `<K extends keyof T>` | `K` must be one of `T`'s property names |
| `T extends any` | Constrains **nothing** |

:::warning
Inside the function body, `T` is only its constraint. The body never sees the
caller's actual type.
:::

## Constraints

An unconstrained `T` could be anything, so the body can do almost nothing with
it.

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

`extends` fixes this. It limits what callers may pass, and at the same time
tells the body what it can rely on.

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

Note what the constraint did **not** do: the return type is still the caller's
own type, not the constraint. Only the body's view is limited.

Pass something without the property and the error names the constraint:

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

The most useful constraint connects two parameters to each other.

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
signature.

And a key that does not exist is rejected before it can return `undefined`:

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

The second error is the valuable one. It knows `id` is a `number`, from nothing
but the object literal and the key string.

## Why it works

A type parameter is a **variable in the type language**, and `extends` is its
annotation.

That comparison is exact. In ordinary code, `n: number` tells the body what it
can do with `n` and tells callers what they may pass — one annotation, two
audiences. `T extends { length: number }` does the same job one level up.

Which explains the bit that confuses people. The body sees `T` as *at most* the
constraint, because it has to work for every possible argument. The caller sees
`T` as *exactly* what they passed, because at the call site the argument is
known.

One type parameter, two views, both correct.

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

The compiler produced **no errors at all**, and the program then died on the
first line that used the result.

That gap is the point. The caller wrote `parse<{ id: number }>` and the
signature dutifully returned it — because the caller asked, not because anything
checked. The JSON contained `wrong`, not `id`.

A type parameter that appears only in the return position is `as` with extra
steps. Return `unknown` and make the caller check.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| A type parameter used once | It connects nothing | Use the constraint directly as the parameter type |
| A type parameter only in the return position | An unchecked assertion in disguise | Infer it from an argument, or return `unknown` |
| Constraining with `any` | `T extends any` constrains nothing | Constrain to the shape you actually need |
| Expecting the body to see the caller's type | Inside, `T` is only its constraint | Narrow inside, or take a callback |
| A generic to avoid a union | Hides that two cases are handled differently | A union and an `if` |

## Practice

<details><summary>This returns a value or a fallback. It compiles and is still wrong. Why?</summary>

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

The error is the small problem: `'three'` is not a `number`.

The real problem is in the `??`, and no type can catch it.

`retries` is `0`, which is present and perfectly valid. And `??` only falls back
on `null` and `undefined`, so the call correctly returns `0`. Had the author
written `||`, it would have returned `3`, because `0` is falsy.

The types are identical either way:

```ts operators.ts
const config = { retries: 0, name: '' };

console.log('?? gives:', config.retries ?? 3, JSON.stringify(config.name ?? 'x'));
console.log('|| gives:', config.retries || 3, JSON.stringify(config.name || 'x'));
```

```output
?? gives: 0 ""
|| gives: 3 "x"
```

Two operators, two different answers, one type. The type system checks the
shape of the fallback. It never checks whether falling back was right.

</details>

:::keypoints
- A generic exists to **relate** types — input to output, key to value.
- A type parameter that appears once is doing no work; delete it.
- Constraints with `keyof` are where generics pay for themselves.
- The body sees only the constraint, never the caller's concrete type.
- If the two cases behave differently, a union is clearer than a generic.
:::
