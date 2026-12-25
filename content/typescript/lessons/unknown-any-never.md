---
title: unknown vs any vs never
description: Three types that look like edge cases and are not. One accepts anything safely, one switches the checker off, and one means this cannot happen.
kind: lesson
track: typescript
block: B · The type system
order: 8
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: `unknown` accepts any value and lets you do nothing with it until you check. `any` accepts any value and lets you do anything, switching the checker off wherever it spreads. `never` is the type with no values at all, for code that cannot be reached.
faq:
  - question: What is the difference between unknown and any?
    answer: Both accept any value. `unknown` lets you do nothing until you check it. `any` lets you do anything and checks none of it. Use unknown at every edge.
  - question: When should I use any?
    answer: Almost never. The honest uses are a deliberate escape hatch with a comment, and moving an old codebase over one file at a time.
  - question: What is never actually for?
    answer: Catching a forgotten case, functions that always throw, and impossible types. It is the type of a value that cannot exist.
  - question: Why did my function return never instead of void?
    answer: `void` means it returns nothing. `never` means it does not return at all. A function that always throws is never.
  - question: Why is any assignable to everything?
    answer: By design, so old untyped code can work with new typed code. That is also why it is dangerous: it spreads through everything it touches.
---

These three sit at the edges of the type system. The difference between the
first two is the single most useful habit on this track.

```text
any       accepts everything, allows everything   (the checker stops looking)
unknown   accepts everything, allows nothing      (until you check)
never     accepts nothing                         (no value has this type)
```

**The three, side by side**

| | `unknown` | `any` | `never` |
| --- | --- | --- | --- |
| Accepts any value | Yes | Yes | **No value at all** |
| Lets you use it | **Only after you check** | Anything, unchecked | — |
| Checking stays on | Yes | **No** | Yes |
| Comes from | `catch`, `JSON.parse` you assign it to | Untyped code, `as any` | A function that always throws, an impossible branch |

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

Three errors for three reasonable-looking lines. Nothing is allowed on an
`unknown` value, not even the things that would work.

Check it first and all three become available:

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

The same code with `any` compiles clean. That is the problem.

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

Look at the last two lines. `count` is declared `number`, holds a string, and
nothing was reported — because assigning `any` to anything is allowed.

Worse, `any` **spreads**. Every expression that touches one becomes `any` too:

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

Read that carefully: **only one error**, and it is not on any of the lines that
are wrong. `shouted` is declared `number` and holds a string, silently. The
complaint only arrives where a real type finally meets another real type.

That is what makes `any` expensive. The error turns up far from its cause, and
everything in between looks fine.

## never has no values

`never` is the empty type. No value fits it. That makes it useful in three
places.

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

Because nothing can be assigned to `never`, it is also what you get when the
checker has ruled out every possibility:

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

The three are defined by where they sit in the assignability order, and
everything else follows.

`unknown` is the **top**: everything can go into it, and it can go into nothing
except itself. That is exactly what you want for a value from outside your
program. It can hold anything, and you can do nothing until you have found out
what it is.

`never` is the **bottom**: it can go into everything, and nothing can go into
it. A function returning `never` can be called anywhere. And the forgotten-case
trick works because `never` is the only type that accepts nothing, so the
assignment succeeds only when the compiler agrees nothing is left.

`any` is neither, and that is the trick: it goes **both** ways. Everything goes
into it and it goes into everything. That is not a position in the order at all.
It is an instruction to stop working the order out.

So the rule has a real reason behind it:

- At an **edge**, use `unknown`. You genuinely do not know, and you should be
  made to check.
- Use `any` only as a deliberate, commented escape hatch.
- Use `never` to make impossible states impossible.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Typing a JSON parse result `any` | Bad API data travels across your whole program | Assign it to `unknown` and narrow |
| `any` to silence an error you do not understand | The error was the information | Read it; use `unknown` |
| Thinking `any[]` is safer than `any` | The array is checked, the elements are not | Type the elements |
| Confusing `void` and `never` | `void` loses the fact that later code is unreachable | `never` for a function that always throws |
| Forgetting `catch` gives you `unknown` | A `throw` can throw anything | `instanceof Error` before reading `.message` |

## Practice

<details><summary>This reads a name from untrusted JSON. Where exactly does it stop being safe?</summary>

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

Line 2.

`JSON.parse` returns `any`, so `parsed.name` is `any`, and returning `any` from
a function declared `: string` is allowed. The signature promises something the
body never establishes.

Look at what the four calls produced. `42` came back from a function declared
to return `string`. So did `undefined`. And the fourth did not return at all —
it threw, and the process exited 1.

Four inputs, one correct answer, and nothing in the build said a word.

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

Note the `typeof parsed !== 'object' || parsed === null` test. `typeof null` is
`'object'`, so the null check is not redundant.

</details>

:::keypoints
- `unknown` is the safe top type: it accepts anything and permits nothing until checked.
- `any` turns the checker off for everything it touches, which spreads.
- `never` has no values — it marks impossible branches and functions that never return.
- `JSON.parse` returns `any`, which is how unvalidated data gets everywhere.
- A `catch` parameter is `unknown`, because anything can be thrown.
:::
