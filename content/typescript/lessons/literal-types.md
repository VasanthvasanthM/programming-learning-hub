---
title: Primitives and literal types
description: Why const and let infer different types from the same value, what a literal type is, and the widening rule that explains most confusing inference results.
kind: lesson
track: typescript
block: B · The type system
order: 5
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A literal type is a type with exactly one value, such as `'shipped'` or `42`. `const` infers the literal type because the binding cannot change; `let` widens it to the primitive because it can. That one rule explains most surprising inference.
faq:
  - question: What is a literal type?
    answer: A type inhabited by a single value. `'shipped'` is a type that only the string "shipped" satisfies, and it is a subtype of string.
  - question: Why does const give a narrower type than let?
    answer: A const binding can never be reassigned, so the literal type stays true forever. A let can be reassigned, so TypeScript widens it to the primitive to keep the type honest.
  - question: Why did my object property widen to string?
    answer: Object properties are mutable, so a literal in an object literal widens just like a `let`. Use `as const` to keep the literal types and make the properties readonly.
  - question: What does `as const` actually do?
    answer: It stops widening and makes every property and element readonly, recursively. It is the difference between `string[]` and a readonly tuple of exact literals.
  - question: When should I use a union of literals instead of an enum?
    answer: Almost always. A union of string literals is erasable, needs no import, and narrows with plain equality, while an enum generates runtime code.
---

The same value written twice can produce two different types, and which one
you get depends on whether the binding can change.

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

Now the same assignment the other way round, which is where people meet this
for the first time:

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

The value is literally `'shipped'`. The error is not about the value — it is
about the type of the binding, which is `string`, because a `let` may hold
any string by tomorrow.

## The rule

**A `const` binding to a primitive literal gets the literal type. Everything
else widens to the primitive.**

That covers `let`, `var`, object properties, and array elements, because all
four are mutable.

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

`config` is `const`, so the binding cannot be reassigned — but
`config.mode = 'anything'` is still legal, so the property's type is `string`.
Const-ness of the variable says nothing about the mutability of what is
inside it.

## as const

`as const` is the instruction to stop widening.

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

Without `as const` that array would be `string[]`. With it, it is a readonly
tuple of three exact literals, so `routes[0]` is the type `'/'` rather than
`string`, and `routes.length` is `3` rather than `number`.

The readonly part is not a side effect, it is the point: the literal types are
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

Widening exists so that inference produces types you can actually use.

Consider what the alternative would mean. If `let count = 0` inferred the type
`0`, then `count = 1` would be an error, and the loop counter you just declared
would be useless. Inference has to guess what you *meant*, and for a mutable
binding the only safe guess is the primitive: you declared something that
holds numbers.

For a `const`, there is no guess to make. The binding can never hold anything
else, so the literal type is not a narrowing assumption — it is the complete
truth about that binding for the rest of the program. TypeScript keeps it
because keeping it costs nothing and enables everything that follows: the
discriminated unions in the next lesson all depend on a literal type surviving
inference.

The object-property case follows from the same logic rather than being an
exception. `const config = { mode: 'production' }` freezes the *binding*, and
JavaScript has no way to freeze the property, so the property might hold a
different string later and the inferred type has to allow for it. `as const` is
you promising it will not.

## Common mistakes

**Expecting `const` to make an object immutable.** It makes the binding
immutable. The contents are as mutable as they ever were, which is why
`config.mode` widens.

**Passing a `let` where a literal union is wanted.** The commonest form of
this error. Either make it `const`, annotate the `let` with the union type, or
use `as const` at the assignment.

**Annotating to fix widening, then losing exhaustiveness.** Writing
`let status: string = 'shipped'` silences nothing useful — annotate with the
union (`let status: 'shipped' | 'cancelled'`) so the checker still knows the
possibilities.

**Reaching for an enum to get named constants.** A union of string literals
does the same job, is erasable syntax, needs no import at the use site, and
narrows with `===`. An enum generates a runtime object and cannot be stripped.

**Forgetting that `as const` is deep.** On a large nested object it makes
every property readonly all the way down, which is usually what you want and
occasionally a surprise when something downstream wants to mutate a copy.

## Practice

<details><summary>Why does the first function compile and the second not, when both are passed the same string?</summary>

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

`fixed` is a `const` bound to a string literal, so its type is `'info'`, which
is a member of `Level`. No diagnostic — which is why line 11 does not appear
above.

`chosen` is a `let`, so its type is `string`. Every `Level` is a `string`, but
not every `string` is a `Level`, and assignability runs in that direction.

`levels[0]` is the third form of the same rule: the array literal has no
`as const`, so its element type widened to `string` and reading from it gives
`string`.

Three fixes, in order of preference:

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

Note what is not on the list: `log(chosen as Level, ...)`. That compiles and
checks nothing, because `chosen` really can hold any string and the assertion
only hides it.

</details>
