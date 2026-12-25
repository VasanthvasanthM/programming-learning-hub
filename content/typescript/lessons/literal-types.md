---
title: Primitives and literal types
description: Why const and let get different types from the same value, what a literal type is, and the one rule behind most confusing inference results.
kind: lesson
track: typescript
block: B · The type system
order: 5
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A literal type is a type with exactly one value, like `'shipped'` or `42`. A `const` keeps the literal type, because it can never change. A `let` widens to `string` or `number`, because it can. That one rule explains most surprising inference.
faq:
  - question: What is a literal type?
    answer: A type with exactly one value in it. Only the string "shipped" fits the type `'shipped'`.
  - question: Why does const give a narrower type than let?
    answer: A const can never be reassigned, so the literal type stays true. A let can, so TypeScript widens it to keep the type honest.
  - question: Why did my object property widen to string?
    answer: Properties can be changed, so they widen just like a `let`. Use `as const` to keep the literal types and make them readonly.
  - question: What does `as const` actually do?
    answer: It stops widening and makes everything readonly, all the way down. The difference between `string[]` and a fixed list of exact values.
  - question: When should I use a union of literals instead of an enum?
    answer: Almost always. A union of strings needs no import, narrows with `===`, and disappears at compile time. An enum generates real code.
---

The same value written twice can get two different types. Which one depends on
whether the variable can change.

```ts widening.ts
const exact = 'shipped';
let loose = 'shipped';

const exactNumber = 42;
let looseNumber = 42;

// typeof at runtime cannot show a literal type, so the types are shown by
// asking the checker for them: a value is only assignable if the type fits.
const status: 'shipped' = exact;
console.log('const kept the literal type:', status);

// `loose` is string, so it accepts anything stringy.
loose = 'cancelled';
looseNumber = 99;
console.log('let widened, so this is fine:', loose, looseNumber, exactNumber);
```

```output
const kept the literal type: shipped
let widened, so this is fine: cancelled 99 42
```

Now the same thing in the other direction, which is where most people meet
this:

```ts-errors widened.ts
// file: widened.ts
let status = 'shipped';

function ship(state: 'shipped' | 'cancelled'): void {
  console.log(state);
}

// `status` is string, not 'shipped'. string is wider than the parameter.
ship(status);
```

```output
widened.ts(9,6): error TS2345: Argument of type 'string' is not assignable to parameter of type '"cancelled" | "shipped"'.
```

The value is literally `'shipped'`. The error is not about the value. It is
about the variable's type, which is `string` — because a `let` might hold any
string tomorrow.

A **literal type** is a type with exactly one value — `'shipped'`, `42`, `true`.

| Declared | Inferred type | Why |
| --- | --- | --- |
| `const s = 'shipped'` | `'shipped'` | It can never change |
| `let s = 'shipped'` | `string` | It could be reassigned |
| `{ status: 'shipped' }` | `{ status: string }` | The property is mutable |
| `{ status: 'shipped' } as const` | `{ readonly status: 'shipped' }` | Frozen, deeply |

## The rule

**A `const` holding a literal gets the literal type. Everything else widens.**

```ts-errors properties.ts
// file: properties.ts
// A const binding — but the PROPERTY inside it is still mutable.
const config = { mode: 'production' };

function run(mode: 'production' | 'development'): void {
  console.log(mode);
}

run(config.mode);
```

```output
properties.ts(9,5): error TS2345: Argument of type 'string' is not assignable to parameter of type '"development" | "production"'.
```

`config` is `const`, so the variable cannot be reassigned. But
`config.mode = 'anything'` is still legal, so the property's type is `string`.

`const` protects the variable, not what is inside it.

## as const

`as const` tells TypeScript to stop widening.

```ts asconst.ts
const config = { mode: 'production', retries: 3 } as const;

function run(mode: 'production' | 'development'): string {
  return `running in ${mode}`;
}

console.log(run(config.mode));

// It applies recursively, and makes everything readonly.
const routes = ['/', '/about', '/contact'] as const;
console.log('length is part of the type now:', routes.length);
console.log('first route:', routes[0]);
```

```output
running in production
length is part of the type now: 3
first route: /
```

Without `as const` that array would be `string[]`. With it, `routes[0]` has the
type `'/'` and `routes.length` is `3`.

The readonly part is not a side effect. It is the point: the literal types are
only trustworthy because nothing can change them.

```ts-errors readonly.ts
// file: readonly.ts
const routes = ['/', '/about'] as const;

routes.push('/new');
routes[0] = '/home';

const config = { mode: 'production' } as const;
config.mode = 'development';
```

```output
readonly.ts(4,8): error TS2339: Property 'push' does not exist on type 'readonly ["/", "/about"]'.
readonly.ts(5,8): error TS2540: Cannot assign to '0' because it is a read-only property.
readonly.ts(8,8): error TS2540: Cannot assign to 'mode' because it is a read-only property.
```

## Why it works

Widening exists so that inference gives you types you can actually use.

Think about the alternative. If `let count = 0` got the type `0`, then
`count = 1` would be an error, and the counter you just declared would be
useless.

For a mutable variable, the only safe guess is the general type: you declared
something that holds numbers.

For a `const` there is no guessing. It can never hold anything else, so the
literal type is not an assumption. It is the whole truth about that variable
for the rest of the program.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `const` to make an object immutable | It freezes the **variable**, not the contents | `as const` |
| Passing a `let` where a literal union is wanted | It widened to `string` | `const`, annotate the `let`, or `as const` |
| `let status: string = 'shipped'` to "fix" it | Silences nothing useful | Annotate with the union instead |
| An enum just for named constants | Extra runtime output | A union of string literals |
| Forgetting `as const` is deep | A big nested object becomes entirely readonly | Usually what you want — occasionally a surprise |

## Practice

<details><summary>Both calls pass the same string. Why does only one compile?</summary>

```ts-errors quiz.ts
// file: quiz.ts
type Level = 'debug' | 'info' | 'error';

function log(level: Level, message: string): void {
  console.log(`[${level}] ${message}`);
}

const fixed = 'info';
let chosen = 'info';

log(fixed, 'works');
log(chosen, 'does not');

const levels = ['debug', 'info'];
log(levels[0], 'also does not');
```

```output
quiz.ts(12,5): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Level'.
quiz.ts(15,5): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Level'.
```

`fixed` is a `const` holding a string literal, so its type is `'info'`, which
is one of the `Level` values. No error, which is why that line is not in the
output.

`chosen` is a `let`, so its type is `string`. Every `Level` is a `string`, but
not every `string` is a `Level` — and assignability runs in that direction.

`levels[0]` is the same rule again: the array has no `as const`, so its element
type widened to `string`.

Three fixes, best first:

```ts fixes.ts
type Level = 'debug' | 'info' | 'error';

function log(level: Level, message: string): string {
  return `[${level}] ${message}`;
}

// 1. annotate the binding with the union
let chosen: Level = 'info';
console.log(log(chosen, 'annotated'));

// 2. as const on the array
const levels = ['debug', 'info'] as const;
console.log(log(levels[0], 'as const'));

// 3. a const binding, where that is possible at all
const fixed = 'error';
console.log(log(fixed, 'const'));
```

```output
[info] annotated
[debug] as const
[error] const
```

Note what is not on that list: `log(chosen as Level, ...)`. It compiles and
checks nothing, because `chosen` really can hold any string.

</details>

:::keypoints
- A literal type has one value; a union of them is how you model a fixed set.
- `const` keeps the literal type, `let` widens to `string`.
- Object properties widen too, because they are mutable — `as const` stops that.
- `as const` is deep, and makes everything `readonly`.
- A string-literal union does an enum's job and disappears at compile time.
:::
