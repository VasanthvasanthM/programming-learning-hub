---
title: What TypeScript is, and what it is not
description: TypeScript is a checker plus a syntax for describing shapes, deleted before your code runs. What that buys, what it cannot buy, and one bug caught in full.
kind: lesson
track: typescript
block: A · Why types
order: 1
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript is JavaScript plus a syntax for describing shapes, and a checker that reads those descriptions before the code runs. It adds no runtime, no new data structures and no speed. Everything it knows is gone by the time the program executes.
faq:
  - question: Is TypeScript a different language from JavaScript?
    answer: It is JavaScript with extra syntax for types. Every valid JavaScript file is valid TypeScript, and after compilation only the JavaScript remains.
  - question: Does TypeScript make code faster?
    answer: No. The types are deleted, so the engine runs exactly the JavaScript it would have run anyway. Any speed difference comes from your changes, not from the types.
  - question: What does TypeScript actually catch?
    answer: Shape mistakes it can prove from the code — a misspelled property, a missing argument, a value that might be undefined, a branch that forgot a case.
  - question: What can TypeScript not catch?
    answer: Anything only true at runtime. Bad input, a server returning the wrong shape, a race, a wrong calculation, or a type assertion where you told it something false.
  - question: Do I need TypeScript for a small script?
    answer: Rarely worth it for twenty lines. It earns its cost when code is read more than written — several files, several people, or anything you will return to in six months.
---

TypeScript is two things: **a syntax for describing the shape of data**, and
**a program that reads those descriptions and checks your code against them.**

It is not a runtime, a framework, or a faster JavaScript. It adds no data
structures and no operations. After it has run, the descriptions are deleted
and what executes is the JavaScript you would have written anyway.

Here is the entire value proposition in one example — a bug that is invisible
in JavaScript and impossible to commit in TypeScript.

```ts caught.ts
interface Order {
  id: string;
  quantity: number;
  unitPrice: number;
}

function totalFor(order: Order): number {
  return order.quantity * order.unitPrice;
}

const order: Order = { id: 'A-1', quantity: 3, unitPrice: 4.5 };
console.log('total:', totalFor(order));
```

```output
total: 13.5
```

Now the same code with one character changed — a property renamed the way a
hurried refactor renames it.

```ts-errors typo.ts
// file: typo.ts
interface Order {
  id: string;
  quantity: number;
  unitPrice: number;
}

function totalFor(order: Order): number {
  // `unit_price` instead of `unitPrice`.
  return order.quantity * order.unit_price;
}

const order: Order = { id: 'A-1', quantity: 3, unitPrice: 4.5 };
totalFor(order);
```

```output
typo.ts(10,33): error TS2551: Property 'unit_price' does not exist on type 'Order'. Did you mean 'unitPrice'?
```

The checker names the property, the line, the column, and offers the spelling
you meant.

In JavaScript that same mistake is not an error at all. Reading a property
that does not exist gives `undefined`, and `3 * undefined` is `NaN`, so the
program runs to completion and reports a total of `NaN` — or writes it to a
database.

```ts nan.ts
// Exactly the same mistake, with no types to stop it.
const order = { id: 'A-1', quantity: 3, unitPrice: 4.5 };

// Two assertions, because tsc refuses the direct one: the shapes do not
// overlap enough. Going through `unknown` is how you tell it to stop asking —
// which is exactly the escape hatch this lesson is warning about.
const loose = order as unknown as Record<string, number>;

const total = order.quantity * loose.unit_price;

console.log('total:', total);
console.log('is it a number?', typeof total);
console.log('does it compare?', total > 0, total < 0, total === total);
```

```output
total: NaN
is it a number? number
does it compare? false false false
```

That is the shape of the bug TypeScript exists to prevent: not a crash, but a
value that is wrong, propagates silently, and compares false against
everything including itself.

## What it checks, concretely

The checker proves things it can see in the code. Four of the commonest:

```ts-errors four.ts
// file: four.ts
interface User {
  name: string;
  email?: string;
}

function send(to: string, subject: string): void {
  console.log(to, subject);
}

const user: User = { name: 'Ada' };

// 1. a property that does not exist
console.log(user.emial);

// 2. an argument missing
send('ada@example.com');

// 3. a value that might not be there
send(user.email, 'hello');

// 4. a case the code forgot
type Status = 'pending' | 'shipped' | 'cancelled';
function label(status: Status): string {
  if (status === 'pending') return 'Pending';
  if (status === 'shipped') return 'Shipped';
  // no branch for 'cancelled', and the function claims to return a string
}
```

```output
four.ts(14,18): error TS2551: Property 'emial' does not exist on type 'User'. Did you mean 'email'?
four.ts(17,1): error TS2554: Expected 2 arguments, but got 1.
four.ts(20,6): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
  Type 'undefined' is not assignable to type 'string'.
four.ts(24,33): error TS2366: Function lacks ending return statement and return type does not include 'undefined'.
```

Four diagnostics, four genuine bugs, none of which would stop a JavaScript
program from running.

Number 3 is the one worth dwelling on. `email` is optional, so it is
`string | undefined`, and `send` wants a `string`. The checker is not
guessing that the email might be missing — it can see the `?` and knows it
may be. That is the difference between a linter's heuristic and a type
system's proof.

## What it cannot check

Everything whose truth is only known when the program runs.

```ts limits.ts
interface Config {
  port: number;
}

// The file on disk says port is "8080", a string. Nothing here reads the file,
// and nothing here can know what it contains.
const raw = '{"port": "8080"}';
const config = JSON.parse(raw) as Config;

console.log('declared type says number, actual value is:', typeof config.port);
console.log('port + 1 =', config.port + 1);
```

```output
declared type says number, actual value is: string
port + 1 = 80801
```

`JSON.parse` returns `any`, the assertion promised a `Config`, and the checker
believed it because an assertion is a promise rather than a question. There
was never a moment at which it could have checked: the value did not exist
until the program ran, and by then the types were gone.

This is why every TypeScript codebase needs **runtime validation at its
boundaries** — the network, the filesystem, the environment, user input. Inside
those boundaries the checker is reliable. At them, it is only as true as the
assertion you wrote.

## Why it works

The design decision behind all of this is **erasure**: types describe the
program but never participate in it.

That is what makes TypeScript adoptable. Because the types are deleted, output
is ordinary JavaScript that needs no special runtime, runs in any engine, and
interoperates with every library ever published. A file can be renamed from
`.js` to `.ts` and still compile, because every valid JavaScript program is a
valid TypeScript program. Types can be added to one function at a time.

The same decision is what limits it. A type system that is gone at runtime
cannot defend you at runtime, so it cannot validate input, cannot enforce an
invariant against a value from the network, and cannot stop an assertion from
lying. It is a proof about the code, checked once, before anything happens.

Holding both halves of that is the whole skill:

- **Inside your own code**, the checker is close to a guarantee. If it says
  `order.quantity` is a number, it is, because it followed every assignment.
- **At the edges**, it knows only what you told it, and `as` is you telling it
  something it cannot verify.

## Common mistakes

**Expecting runtime safety.** The checker will not stop a malformed API
response. Parse and validate at the boundary; that code is ordinary
JavaScript and survives compilation.

**Treating `any` as "I will fix the type later".** `any` disables checking for
everything it touches and spreads through every expression it is part of. Use
`unknown` when you genuinely do not know: it forces a narrowing before use.

**Reaching for `as` to silence a diagnostic.** The diagnostic is the product.
Silencing it keeps the bug and loses the warning.

**Believing types make code faster.** They are deleted. A program is neither
faster nor slower for having been typechecked.

**Writing types that restate the obvious.** `const n: number = 5` adds
nothing; inference already knows. Annotate the boundaries — parameters,
return types, exported values — and let inference do the interior.

## Practice

<details><summary>Which of these three mistakes does the checker catch, and which reaches production?</summary>

```ts-errors three.ts
// file: three.ts
interface Product {
  sku: string;
  price: number;
}

const products: Product[] = [
  { sku: 'A', price: 10 },
  { sku: 'B', price: 20 },
];

// 1. a misspelled method
console.log(products.lenght);

// 2. an index that is out of range
console.log(products[99].price);

// 3. a total computed with the wrong operator
const total = products.reduce((sum, p) => sum + p.price, 0);
console.log(total);
```

```output
three.ts(13,22): error TS2551: Property 'lenght' does not exist on type 'Product[]'. Did you mean 'length'?
```

Only mistake 1 is caught. `lenght` is not a member of an array, and the
checker says so.

Mistake 2 compiles cleanly, and that surprises people. Under the default
configuration `products[99]` has type `Product`, not `Product | undefined` —
TypeScript assumes an index access succeeds. At runtime it is `undefined`, and
reading `.price` from it throws. The flag that fixes this is
`noUncheckedIndexedAccess`, which is **not** part of `strict`, and block E
covers what it costs.

Mistake 3 is not a mistake at all — but note that the checker could not have
told you either way. `sum + p.price` and `sum * p.price` are both perfectly
typed; only one of them is the total you wanted. The type system checks
shapes, not intentions.

So of three plausible bugs: one caught, one preventable by a flag most people
have switched off, and one that no type system can reach.

</details>
