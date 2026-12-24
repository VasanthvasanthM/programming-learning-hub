---
title: What TypeScript is, and what it is not
description: TypeScript is a way to describe your data, plus a checker that reads it. What it catches, what it cannot catch, and why the types vanish before you run.
kind: lesson
track: typescript
block: A · Why types
order: 1
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript is JavaScript plus a way to describe your data, and a checker that reads those descriptions before the code runs. It adds no new features and no speed. Everything it knows is deleted before the program starts.
faq:
  - question: Is TypeScript a different language from JavaScript?
    answer: It is JavaScript with extra syntax for types. Every JavaScript file is already valid TypeScript, and after compiling, only the JavaScript is left.
  - question: Does TypeScript make code faster?
    answer: No. The types are deleted, so the engine runs the same JavaScript either way.
  - question: What does TypeScript actually catch?
    answer: Mistakes it can prove from the code: a misspelled property, a missing argument, a value that might be undefined, a case you forgot.
  - question: What can TypeScript not catch?
    answer: Anything that is only true when the code runs. Bad input, a server sending the wrong shape, a wrong sum, or an `as` where you told it something false.
  - question: Do I need TypeScript for a small script?
    answer: Rarely, for twenty lines. It pays off when code is read more than written: several files, several people, or anything you come back to in six months.
---

TypeScript is two things:

1. A way to **describe** the shape of your data.
2. A **checker** that reads those descriptions and compares them with your code.

That is all. It is not a framework, and it does not make anything faster. Once
it has run, the descriptions are deleted and plain JavaScript is what executes.

Here is the whole point of it, in one bug.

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

Now change one character — the kind of thing a rushed rename does.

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

The checker names the property, the line, the column, and the spelling you
meant.

In plain JavaScript that same typo is not an error at all. Reading a property
that is not there gives `undefined`, and `3 * undefined` is `NaN`:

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

So the program finishes and reports a total of `NaN`. Nothing crashed. The
number is just wrong, and it compares false against everything — including
itself.

That is the bug TypeScript exists to stop.

## What it catches

Four of the commonest:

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

Four real bugs. None of them would stop a JavaScript program from running.

Number 3 is worth a second look. `email` is optional, so its type is
`string | undefined`, and `send` wants a `string`. The checker is not guessing
— it can see the `?`.

## What it cannot catch

Anything that is only true once the code is running.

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

`JSON.parse` returns `any`. The `as Config` promised a shape, and the checker
believed it, because `as` is a promise and not a question.

It never had a chance to check. The value did not exist until the program ran,
and by then the types were gone.

This is why every TypeScript project needs **real checks at its edges** — the
network, files, user input. Inside your own code the checker is reliable. At
the edges it only knows what you told it.

## Why it works

The key idea is **erasure**: types describe your program but never take part
in it.

That is what makes TypeScript easy to adopt. The output is ordinary
JavaScript. It needs no special runtime, works with every library, and you can
rename a `.js` file to `.ts` and it still compiles.

It is also what limits it. A checker that is gone at runtime cannot defend you
at runtime. So:

- **Inside your own code**, the checker is close to a guarantee.
- **At the edges**, it knows only what you claimed — and `as` is a claim.

## Common mistakes

- **Expecting runtime safety.** The checker will not stop a bad API response.
  Validate at the edge, in real code.
- **Using `any` to mean "I will fix this later".** It switches checking off for
  everything it touches. Use `unknown` and narrow.
- **Using `as` to silence an error.** The error was the useful part.
- **Expecting types to make code faster.** They are deleted.
- **Annotating the obvious.** `const n: number = 5` adds nothing. Annotate
  parameters and return types; let the rest be inferred.

## Practice

<details><summary>Three plausible bugs. Which does the checker catch?</summary>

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

Only the first one.

**Mistake 2 compiles**, and that surprises people. By default `products[99]`
has type `Product`, not `Product | undefined` — TypeScript assumes an index
access works. At runtime it is `undefined` and reading `.price` throws. The
flag that fixes this is `noUncheckedIndexedAccess`, and it is **not** part of
`strict`.

**Mistake 3 is not a bug at all** — but notice the checker could not have told
you either way. `sum + p.price` and `sum * p.price` are both perfectly typed.
Only one is the total you wanted.

So: one caught, one needing a flag most people leave off, and one no type
system can reach.

</details>
