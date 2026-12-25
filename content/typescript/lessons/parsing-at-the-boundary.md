---
title: Parsing at the boundary
description: Types are gone at runtime, so data from a network or a file is unchecked. How to validate it once, at the edge, and trust it everywhere after that.
kind: lesson
track: typescript
block: D · The boundary
order: 12
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-25
answer: TypeScript cannot check data that arrives while the program runs, because the types are already deleted. Write a function that checks the shape and returns a real type, call it the moment data enters, and everything after that is genuinely safe.
faq:
  - question: Why does TypeScript not check API responses?
    answer: The types are erased before the program runs. There is nothing left to check against when the response arrives, so the check has to be ordinary code you wrote.
  - question: Is `as` not enough?
    answer: No. `as` tells the checker to stop asking. It verifies nothing, so a wrong shape sails through and fails much later, far from the cause.
  - question: What is a type predicate?
    answer: A return type written `value is User`. It tells the checker that a function returning true has proved the value is a `User`, so the caller gets narrowing.
  - question: Where exactly is the boundary?
    answer: Anywhere data enters — fetch, JSON.parse, a file, environment variables, form input, localStorage, a message from another window.
  - question: Should I use a validation library?
    answer: For anything large, yes. The point of this page is what a library does for you, so that you can tell whether it is doing it.
---

TypeScript checks your code. It cannot check your data.

By the time an API response arrives, the types are gone. Nothing is comparing
the response to your interface — so the interface is a hope, not a guarantee.

On this page you will learn:

- why `as` is a promise and not a check
- how to write a function that really does prove a shape
- what a type predicate buys you
- where the boundary is in a real program

:::syntax
```typescript
function parseUser(value: unknown): User {
  // check every field you rely on
  // throw if anything is wrong
  // return it typed
}
```

Take `unknown`, check it, return the real type. That is the whole pattern.
:::

## The problem

```ts lying.ts
interface User {
  id: number;
  name: string;
}

// The server sent id as a string, and name is missing entirely.
const body: unknown = JSON.parse('{"id": "7"}');

// This is the line that causes the bug, and it is not an error.
const user = body as User;

console.log('id + 1 =', user.id + 1);
console.log('name:', user.name);
console.log('upper:', String(user.name).toUpperCase());
```

```output
id + 1 = 71
name: undefined
upper: UNDEFINED
```

Three wrong results and no diagnostic. `user.id + 1` concatenated strings,
`name` was `undefined`, and `"UNDEFINED"` reached the output.

:::warning
`as` is the problem, not the fix. It means "stop checking this", so every
guarantee after it is void. Any time you write `as` on data from outside, you
have turned a compile error into a production one.
:::

## A real check

Write a function that inspects the value and either returns a real `User` or
refuses.

```ts parse.ts
interface User {
  id: number;
  name: string;
}

function parseUser(value: unknown): User {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError('expected an object');
  }
  // `in` narrows, so after these two checks the properties exist.
  if (!('id' in value) || typeof value.id !== 'number') {
    throw new TypeError('expected id to be a number');
  }
  if (!('name' in value) || typeof value.name !== 'string') {
    throw new TypeError('expected name to be a string');
  }
  return { id: value.id, name: value.name };
}

console.log(JSON.stringify(parseUser(JSON.parse('{"id":7,"name":"Ada"}'))));

for (const bad of ['{"id":"7"}', '{"id":7}', 'null', '[]']) {
  try {
    parseUser(JSON.parse(bad));
  } catch (error) {
    console.log('rejected', bad, '->', error instanceof Error ? error.message : '?');
  }
}
```

```output
{"id":7,"name":"Ada"}
rejected {"id":"7"} -> expected id to be a number
rejected {"id":7} -> expected name to be a string
rejected null -> expected an object
rejected [] -> expected id to be a number
```

Every bad shape was refused, with a message saying which field was wrong. The
good one came back typed.

Note `typeof value !== 'object' || value === null`. `typeof null` is
`'object'`, so the null check is not redundant.

## Type predicates

Sometimes you want to ask rather than insist. A predicate returns a boolean and
tells the checker what a `true` means.

```ts predicate.ts
interface User {
  id: number;
  name: string;
}

// The return type is the interesting part.
function isUser(value: unknown): value is User {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    'name' in value &&
    typeof value.name === 'string'
  );
}

const values: unknown[] = [
  { id: 1, name: 'Ada' },
  { id: '1', name: 'Ada' },
  null,
];

for (const value of values) {
  if (isUser(value)) {
    // Narrowed to User, so .name is available.
    console.log('ok:', value.name.toUpperCase());
  } else {
    console.log('not a user:', JSON.stringify(value));
  }
}
```

```output
ok: ADA
not a user: {"id":"1","name":"Ada"}
not a user: null
```

Inside the `if`, `value` is a `User`. Without the `value is User` return type
it would still be `unknown` and nothing would be allowed.

:::warning
A predicate is only as honest as its body. TypeScript takes your word for it —
write `value is User` and return `true` unconditionally and you have built an
`as` with extra steps.
:::

Here is that failure, which compiles perfectly:

```ts dishonest.ts
interface User {
  id: number;
  name: string;
}

// Claims to check. Checks nothing.
function isUser(value: unknown): value is User {
  return true;
}

const value: unknown = { nothing: 'useful' };

if (isUser(value)) {
  console.log('name:', value.name);
}
```

```output
name: undefined
```

| Approach | Checks anything | Narrows the type | Safe |
| --- | --- | --- | --- |
| `value as User` | No | Yes | No |
| `parseUser(value)` | Yes | Yes | Yes |
| `isUser(value)` with a real body | Yes | Yes | Yes |
| `isUser(value)` returning `true` | No | Yes | No |

## Where the boundary is

Anywhere data enters the program.

| Entry point | Arrives as | Checked by TypeScript |
| --- | --- | --- |
| `fetch(...).then(r => r.json())` | `any` | No |
| `JSON.parse(text)` | `any` | No |
| `process.env.PORT` | `string \| undefined` | Only that it may be missing |
| `localStorage.getItem(k)` | `string \| null` | Only that it may be null |
| A form field's value | `string` | Only that it is a string |
| A message from another window | `any` | No |

```ts env.ts
// A config read from the environment, validated once.
interface Config {
  port: number;
  mode: 'development' | 'production';
}

function parseConfig(env: Record<string, string | undefined>): Config {
  const rawPort = env.PORT;
  if (rawPort === undefined) throw new TypeError('PORT is not set');

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0) {
    throw new TypeError(`PORT is not a positive integer: ${rawPort}`);
  }

  const mode = env.MODE;
  if (mode !== 'development' && mode !== 'production') {
    throw new TypeError(`MODE must be development or production, got ${String(mode)}`);
  }

  return { port, mode };
}

console.log(JSON.stringify(parseConfig({ PORT: '8080', MODE: 'production' })));

for (const bad of [{}, { PORT: 'abc', MODE: 'production' }, { PORT: '80' }]) {
  try {
    parseConfig(bad);
  } catch (error) {
    console.log('rejected:', error instanceof Error ? error.message : '?');
  }
}
```

```output
{"port":8080,"mode":"production"}
rejected: PORT is not set
rejected: PORT is not a positive integer: abc
rejected: MODE must be development or production, got undefined
```

`mode` comes out as the union, not `string`, because the two comparisons
narrowed it. No assertion was needed anywhere.

## Why it works

Erasure is the reason the problem exists and the reason the fix works.

Types are deleted before the program runs, so nothing can compare an incoming
value to an interface. An interface is not a schema; there is no object at
runtime to check against.

What survives compilation is ordinary JavaScript. So a check has to be ordinary
JavaScript — `typeof`, `in`, `Array.isArray`, a comparison. Those run, and
TypeScript understands them well enough to narrow the type as a result.

That is the trade. You write the check once, by hand, and in exchange the
checker trusts the narrowing everywhere downstream. The boundary function is
the single place where you take responsibility; after it, the guarantee is
real.

Which is exactly why `as` is the wrong tool. It makes the same claim without
doing any of the work, so the guarantee downstream is only as good as the
assumption — and the failure appears far from the assertion that caused it.

## Common mistakes

- **`as` on anything from outside.** Network, file, env, storage, form. Every
  one of them needs a real check.
- **Checking only the fields you use today.** The next change uses another one
  and nothing warns you.
- **Forgetting `value === null`.** `typeof null` is `'object'`.
- **A predicate that does not check.** It compiles, narrows, and proves
  nothing.
- **Validating in several places.** Parse once at the edge. Functions further
  in should take the real type and assume it.
- **Trusting your own API.** Your server is still a network, a deployment
  behind, with a nullable column somebody added.

:::keypoints
- The types are gone at runtime. Incoming data is unchecked.
- `as` is a promise; a parse function is a check.
- `value is User` gives narrowing, and is only as true as its body.
- Validate once, where data enters. Trust it after that.
:::

## Practice

<details><summary>This validator passes every test and still lets bad data through. What does it miss?</summary>

```ts holes.ts
interface Order {
  id: number;
  items: string[];
  total: number;
}

function parseOrder(value: unknown): Order {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError('not an object');
  }
  if (!('id' in value) || typeof value.id !== 'number') {
    throw new TypeError('bad id');
  }
  if (!('items' in value) || !Array.isArray(value.items)) {
    throw new TypeError('bad items');
  }
  if (!('total' in value) || typeof value.total !== 'number') {
    throw new TypeError('bad total');
  }
  return { id: value.id, items: value.items, total: value.total };
}

// All of these are accepted.
const sneaky = [
  '{"id":1,"items":[1,2,3],"total":10}',
  '{"id":1,"items":["a"],"total":null}',
  '{"id":1,"items":["a"],"total":10}',
];

for (const text of sneaky) {
  try {
    const order = parseOrder(JSON.parse(text));
    console.log('accepted:', JSON.stringify(order));
    console.log('  items[0] is a', typeof order.items[0]);
  } catch (error) {
    console.log('rejected:', error instanceof Error ? error.message : '?');
  }
}
```

```output
accepted: {"id":1,"items":[1,2,3],"total":10}
  items[0] is a number
rejected: bad total
accepted: {"id":1,"items":["a"],"total":10}
  items[0] is a string
```

One hole, and it is the first order.

`Array.isArray` proves the value is an array. It says nothing about what is
inside it. So `items: [1, 2, 3]` passed, and `items[0]` is a `number` at
runtime while the type says `string`.

The `total: null` order was rejected correctly — `typeof null` is `'object'`,
not `'number'`, so that check caught it.

The lesson: check the contents, not just the container.

Check the elements too:

```ts holes-fixed.ts
interface Order {
  id: number;
  items: string[];
  total: number;
}

function parseOrder(value: unknown): Order {
  if (typeof value !== 'object' || value === null) throw new TypeError('not an object');
  if (!('id' in value) || typeof value.id !== 'number') throw new TypeError('bad id');
  if (!('total' in value) || typeof value.total !== 'number') throw new TypeError('bad total');
  if (!('items' in value) || !Array.isArray(value.items)) throw new TypeError('bad items');
  // The part that was missing.
  if (!value.items.every((item: unknown) => typeof item === 'string')) {
    throw new TypeError('items must all be strings');
  }
  return { id: value.id, items: value.items as string[], total: value.total };
}

for (const text of ['{"id":1,"items":[1,2],"total":10}', '{"id":1,"items":["a"],"total":10}']) {
  try {
    console.log('accepted:', JSON.stringify(parseOrder(JSON.parse(text))));
  } catch (error) {
    console.log('rejected:', error instanceof Error ? error.message : '?');
  }
}
```

```output
rejected: items must all be strings
accepted: {"id":1,"items":["a"],"total":10}
```

Note the `as string[]` on the return. Here it is honest: the line above proved
every element is a string, and TypeScript cannot carry that proof out of
`every`. An assertion backed by a check on the previous line is a different
thing from an assertion instead of one.

This is also the point at which a validation library starts paying for itself.
Everything above is what one does — and now you can tell whether it is doing
it.

</details>
