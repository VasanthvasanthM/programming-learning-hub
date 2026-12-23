---
title: unknown vs any vs never
description: Three types that look like edge cases and are not. One accepts everything safely, one switches the checker off, and one means this cannot happen.
kind: lesson
track: typescript
block: B · The type system
order: 8
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: `unknown` accepts any value but permits nothing until you narrow it. `any` accepts any value and permits everything, disabling the checker wherever it spreads. `never` is the type with no values at all, used for code that cannot be reached and functions that do not return.
faq:
  - question: What is the difference between unknown and any?
    answer: Both accept any value. `unknown` lets you do nothing with it until you narrow; `any` lets you do anything and checks none of it. Prefer unknown at every boundary.
  - question: When should I use any?
    answer: Almost never in your own code. The honest uses are a deliberate escape hatch with a comment, and migrating an untyped codebase one file at a time.
  - question: What is never actually for?
    answer: Exhaustiveness checks, functions that always throw or never return, and the result of an impossible intersection. It is the type of a value that cannot exist.
  - question: Why did my function return never instead of void?
    answer: `void` means it returns nothing; `never` means it does not return at all. A function that always throws or loops forever is inferred as never.
  - question: Why is any assignable to everything?
    answer: By design, so that untyped code can interoperate with typed code. That is also why it is dangerous: it flows outward through every expression it touches.
---

The three sit at the edges of the type system, and the difference between the
first two is the single most valuable habit on this track.

```text
any       accepts everything, permits everything   (the checker stops looking)
unknown   accepts everything, permits nothing      (until you narrow)
never     accepts nothing                          (no value has this type)
```

## unknown makes you check

```ts-errors unknown.ts
// file: unknown.ts
const value: unknown = JSON.parse('"hello"');

// Nothing is allowed on an unknown value — not even the things that would
// work. That is the point.
console.log(value.length);
console.log(value.toUpperCase());
const text: string = value;
```

```output
unknown.ts(6,13): error TS18046: 'value' is of type 'unknown'.
unknown.ts(7,13): error TS18046: 'value' is of type 'unknown'.
unknown.ts(8,7): error TS2322: Type 'unknown' is not assignable to type 'string'.
```

Three diagnostics for three reasonable-looking lines. Narrow it and all three
become available:

```ts narrowed.ts
const value: unknown = JSON.parse('"hello"');

if (typeof value === 'string') {
  // Inside here it is a string, with everything a string has.
  console.log('length:', value.length);
  console.log('upper: ', value.toUpperCase());
  const text: string = value;
  console.log('assigned:', text);
} else {
  console.log('not a string');
}
```

```output
length: 5
upper:  HELLO
assigned: hello
```

## any stops the checker

The same code with `any` compiles clean — and that is the problem.

```ts any.ts
// The value is a string at runtime, whatever the annotation says.
const value: any = JSON.parse('"hello"');

// All of this compiles. None of it was checked.
console.log('length:', value.length);
console.log('upper:', value.toUpperCase());

// So does this, which is nonsense.
console.log('nonsense compiles:', value.flatMap);
console.log('and so does this:', value.anything?.at?.all);

// The dangerous part: `any` flows OUT.
const count: number = value;
console.log('a string in a number binding:', count, typeof count);
```

```output
length: 5
upper: HELLO
nonsense compiles: undefined
and so does this: undefined
a string in a number binding: hello string
```

The last two lines are the reason `any` is worth avoiding. `count` is declared
`number`, holds a string, and no diagnostic was produced — because assigning
`any` to anything is permitted. Every expression that touches an `any` becomes
`any`, so one of them in a data path silently disables checking along the whole
path.

```ts-errors spread.ts
// file: spread.ts
function parse(json: string): any {
  return JSON.parse(json);
}

// `user` is any, so `user.name` is any, so `name` is any...
const user = parse('{"name": "Ada"}');
const name = user.name;
const shouted: number = name.toUpperCase();

// ...and the error only appears where something finally has a real type.
const definitely: string = shouted;
function needsNumber(n: number): void {
  console.log(n);
}
needsNumber(shouted);
```

```output
spread.ts(12,7): error TS2322: Type 'number' is not assignable to type 'string'.
```

Read that carefully: **only one diagnostic**, and it is not on any of the
lines that are wrong. `shouted` is declared `number` and holds a string, which
is accepted silently. The complaint arrives at the one place a real type meets
another real type.

That is what makes `any` expensive. The error surfaces far from its cause, and
the lines in between look fine.

## never has no values

`never` is the empty type. No value satisfies it, which makes it useful in
three specific places.

```ts never.ts
// 1. A function that never returns normally.
function fail(message: string): never {
  throw new Error(message);
}

// 2. An impossible intersection.
type Impossible = string & number;

// 3. Exhaustiveness, as in the narrowing lesson.
type Status = 'on' | 'off';
function label(status: Status): string {
  switch (status) {
    case 'on':
      return 'ON';
    case 'off':
      return 'OFF';
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

console.log(label('on'), label('off'));

try {
  fail('deliberate');
} catch (error) {
  // `error` is unknown in a catch clause under strict — narrow before use.
  console.log('caught:', error instanceof Error ? error.message : String(error));
}
```

```output
ON OFF
caught: deliberate
```

Because nothing is assignable to `never`, it is also what the checker produces
when it has eliminated every possibility:

```ts-errors empty.ts
// file: empty.ts
type Status = 'on' | 'off';

function check(status: Status): string {
  if (status === 'on') return 'ON';
  if (status === 'off') return 'OFF';
  // Both members eliminated, so `status` is never here.
  return status.toUpperCase();
}

// And nothing can be put into a never.
const nothing: never = 'something';
```

```output
empty.ts(8,17): error TS2339: Property 'toUpperCase' does not exist on type 'never'.
empty.ts(12,7): error TS2322: Type '"something"' is not assignable to type 'never'.
```

## Why it works

The three types are defined by their position in the assignability lattice,
and everything else follows.

`unknown` is the **top type**: every type is assignable *to* it, and it is
assignable *from* nothing except itself. That is exactly the shape you want
for a value arriving from outside the program — it can hold anything, and you
can do nothing with it until you have established what it is. Narrowing is the
only way out, which is why `unknown` turns "I do not know what this is" into a
question the compiler forces you to answer.

`never` is the **bottom type**: it is assignable *to* every type, and nothing
is assignable *to* it. A function returning `never` can be called anywhere,
because the value it does not return would fit any slot. And the exhaustiveness
trick works because `never` is the only type that accepts nothing — so an
assignment to it succeeds only when the compiler agrees nothing is left.

`any` is neither, and that is the trick: it is assignable in **both**
directions. Everything goes into it and it goes into everything. That is not a
position in the lattice at all — it is an instruction to stop computing the
lattice for this value. The reason it exists is interoperability: TypeScript
had to be adoptable in a world of untyped JavaScript, and `any` is the seam.

So the practical rule has a precise justification rather than being taste:

- At a **boundary**, use `unknown`. You genuinely do not know, and you should
  be forced to check.
- Use `any` only as a deliberate, commented escape hatch.
- Use `never` to make impossible states unrepresentable, and to let the
  compiler tell you when you forgot one.

## Common mistakes

**Typing a JSON parse result with `any`.** `JSON.parse` already returns `any`,
which is why bad API data flows so far before failing. Assign it to `unknown`
immediately and narrow.

**Using `any` to silence a diagnostic you do not understand.** The diagnostic
is information. `unknown` plus narrowing solves the same problem and keeps it.

**Thinking `any[]` is safer than `any`.** The array is checked; the elements
are not. Every read from it is `any` again.

**Confusing `void` and `never` as return types.** `void` returns nothing;
`never` does not return. A function that always throws is `never`, and typing
it `void` loses the information that code after a call to it is unreachable.

**Forgetting `catch` gives you `unknown`.** Under `useUnknownInCatchVariables`
— part of `strict` — the caught value is `unknown`, because a `throw` can
throw any value. Narrow with `instanceof Error` before reading `.message`.

## Practice

<details><summary>This function is supposed to safely read a <code>name</code> from untrusted JSON. Where exactly does it stop being safe?</summary>

```ts unsafe.ts
// file: unsafe.ts
function readName(json: string): string {
  const parsed = JSON.parse(json);
  return parsed.name;
}

// Looks fine with good input.
console.log('good:', JSON.stringify(readName('{"name": "Ada"}')));

// And returns a non-string from a `string` function, with no error anywhere.
console.log('number:', JSON.stringify(readName('{"name": 42}')));
console.log('missing:', JSON.stringify(readName('{}')));
console.log('null:', JSON.stringify(readName('null')));
```

```output
good: "Ada"
number: 42
missing: undefined
unsafe.ts:4
  return parsed.name;
                ^

TypeError: Cannot read properties of null (reading 'name')
    at readName (unsafe.ts:4:17)
    at Object.<anonymous> (unsafe.ts:13:37)

[exit status 1]
```

It stops being safe on line 2. `JSON.parse` returns `any`, so `parsed.name` is
`any`, and returning `any` from a function declared `: string` is permitted.
The signature claims a guarantee the body never establishes.

Look at what the four calls actually produced. `42` came back from a function
declared to return `string`. `undefined` came back from the same function. And
the fourth did not return at all — it threw, and the process exited 1.

So of four inputs, the declared type was correct for exactly one, and nothing
in the build said a word about it.

Here is the version that cannot lie:

```ts safe.ts
function readName(json: string): string {
  // unknown, not any: nothing is permitted until it is checked.
  const parsed: unknown = JSON.parse(json);

  if (typeof parsed !== 'object' || parsed === null) {
    throw new TypeError('expected an object');
  }
  if (!('name' in parsed)) {
    throw new TypeError('expected a name property');
  }

  const name = parsed.name;
  if (typeof name !== 'string') {
    throw new TypeError(`expected name to be a string, got ${typeof name}`);
  }

  return name;
}

console.log('good:', readName('{"name": "Ada"}'));

for (const bad of ['{"name": 42}', '{}', 'null']) {
  try {
    readName(bad);
  } catch (error) {
    console.log('rejected:', error instanceof Error ? error.message : 'unknown');
  }
}
```

```output
good: Ada
rejected: expected name to be a string, got number
rejected: expected a name property
rejected: expected an object
```

Note the `typeof parsed !== 'object' || parsed === null` test. `typeof null`
is `'object'`, so the null check is not redundant — it is the mistake from the
narrowing lesson, arriving in real code.

</details>
