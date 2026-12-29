---
title: The tsconfig options that actually matter
description: Most of tsconfig is noise. These are the options that decide which errors exist at all, what strict really turns on, and the useful one it leaves off.
kind: lesson
track: typescript
block: A · Why types
order: 4
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: Four options decide almost everything: `strict`, `target`, `module` and `moduleResolution`. `strict` is a bundle of eight flags, and turning it off removes about half the errors TypeScript can report. Several useful checks sit outside it and must be named.
faq:
  - question: What does strict actually turn on?
    answer: Eight flags, including noImplicitAny and strictNullChecks. strictNullChecks changes the most, because without it null and undefined belong to every type.
  - question: Should I enable strict on an existing project?
    answer: Yes, but one flag at a time. Turning on the whole bundle at once can produce thousands of errors. Start with noImplicitAny, fix, then strictNullChecks.
  - question: Is strict enough?
    answer: No. noUncheckedIndexedAccess, exactOptionalPropertyTypes and noPropertyAccessFromIndexSignature are all useful and all outside strict. You have to name them.
  - question: Why does the same code give different errors on my machine?
    answer: Almost always a different tsconfig. The flags decide which errors exist at all, so code without its options is not reproducible.
  - question: Does target affect typechecking or only output?
    answer: Both. It picks the built-in type definitions too, so an old target hides types for methods your runtime actually has.
---

A generated `tsconfig.json` has over a hundred options. Four of them decide
almost everything.

| Option | Decides |
| --- | --- |
| `strict` | Whether this is a type system or decorative annotations |
| `target` | The output syntax **and** which built-in types exist |
| `module` | How `import` is emitted |
| `moduleResolution` | How a specifier is looked up |

The rest are adjustments. `strict` is the one that decides whether your code
compiles.

## What strict is

`strict: true` is not a check. It is a bundle that turns on eight others.

Here is a file that compiles perfectly with `strict: false`:

```ts loose.ts
// tsconfig: loose
function greet(name) {
  return 'hello, ' + name.toUpperCase();
}

function firstWord(sentence: string) {
  const words = sentence.split(' ');
  return words[0].toLowerCase();
}

let user = null;
user = { name: 'Ada' };

console.log(greet('ada'));
console.log(firstWord('Hello world'));
console.log(user.name);
```

```output
hello, ADA
hello
Ada
```

Three functions, no errors, correct output. Now the identical file under
`strict: true`:

```ts-errors strict.ts
// file: strict.ts
function greet(name) {
  return 'hello, ' + name.toUpperCase();
}

function firstWord(sentence: string) {
  const words = sentence.split(' ');
  return words[0].toLowerCase();
}

let user = null;
user = { name: 'Ada' };

console.log(greet('ada'));
console.log(firstWord('Hello world'));
console.log(user.name);
```

```output
strict.ts(2,16): error TS7006: Parameter 'name' implicitly has an 'any' type.
```

Same bytes, different verdict. This is why every page here names its compiler
options. Without them, "this is an error in TypeScript" is not a complete
sentence.

Now look at how little was flagged. **One** error from six suspicious lines.
The two that passed are more interesting than the one that failed.

`words[0]` could be `undefined` if the string were empty. `strict` says nothing
about it. That needs a flag of its own, below.

`let user = null` then `user = { name: 'Ada' }` is the stranger one. Assigning
an object to something that was `null` looks exactly like what
`strictNullChecks` should stop. It compiles.

The reason: a `let` started as `null` or `undefined` **with no annotation** gets
an *evolving* `any`. TypeScript tracks what it becomes instead of fixing its
type at the declaration.

Add the annotation and the same two lines are rejected:

```ts-errors evolving.ts
// file: evolving.ts
// Annotated, so the type is fixed at `null` and cannot evolve.
let user: null = null;
user = { name: 'Ada' };
```

```output
evolving.ts(4,1): error TS2322: Type '{ name: string; }' is not assignable to type 'null'.
```

So an error's absence is not proof the code is sound. Sometimes it just means
the type was wider than you thought.

## The flags inside strict

**`noImplicitAny`** — a parameter with no annotation and nothing to infer from
is an error instead of a silent `any`.

**`strictNullChecks`** — the big one. Without it, `null` and `undefined` belong
to *every* type, so `string` already includes `null` and nothing can warn you.

```ts-errors nullchecks.ts
// file: nullchecks.ts
interface User {
  name: string;
  manager?: User;
}

function managerName(user: User): string {
  // manager is User | undefined, so .name may not be there.
  return user.manager.name;
}

const found: User | undefined = undefined;

// A value that might not exist, used as though it does.
console.log(found.name);
```

```output
nullchecks.ts(9,10): error TS18048: 'user.manager' is possibly 'undefined'.
nullchecks.ts(15,13): error TS18048: 'found' is possibly 'undefined'.
```

Both errors are the same mistake: a value that might be missing, used as
though it is there.

Under `strict: false` neither error exists. That is why `strictNullChecks`
finds real bugs in old code. It is also why it produces the most errors on the
day you switch it on.

## The useful one strict leaves off

`noUncheckedIndexedAccess` is not in the bundle, and most people have never
turned it on.

```ts-errors indexed.ts
// file: indexed.ts
// tsconfig: pedantic
const products: Array<{ sku: string }> = [{ sku: 'A' }];

// products[99] is typed Product under `strict`, and Product | undefined here.
console.log(products[99].sku);

const lookup: Record<string, number> = { a: 1 };
const value: number = lookup.missing;
```

```output
indexed.ts(6,13): error TS2532: Object is possibly 'undefined'.
indexed.ts(9,7): error TS2322: Type 'number | undefined' is not assignable to type 'number'.
  Type 'undefined' is not assignable to type 'number'.
indexed.ts(9,30): error TS4111: Property 'missing' comes from an index signature, so it must be accessed with ['missing'].
```

Three errors, from **two** different flags. Worth separating.

The first two are `noUncheckedIndexedAccess`. It makes every index access
return `T | undefined`, which is simply the truth. TypeScript cannot know that
index 99 exists, or that `lookup` has a `missing` key. Under plain `strict`,
both lines compile and both misbehave at runtime.

The third is `noPropertyAccessFromIndexSignature`, a different flag. It is not
about missing values at all. It insists that `lookup.missing` be written
`lookup['missing']`, because dot notation should mean a property somebody
declared. That stops a typo quietly resolving through an index signature.

## Why it works

The flags are not severity levels. Each one changes **what types mean**.

Take `strictNullChecks`. With it off, the type `string` really means "string,
or null, or undefined", because those two values live in every type. So
calling `.toUpperCase()` on a `string` raises nothing. As far as the checker
is concerned, nothing is wrong.

Turning the flag on does not make the checker fussier about the same types. It
makes `string` mean `string`.

Same with `noUncheckedIndexedAccess`. It does not add a warning to
`products[99]`. It changes that expression's type from `Product` to
`Product | undefined`. The error follows from the type.

That is also why you enable flags one at a time. Each one re-types a whole
category of expression. The errors land wherever your code does that most.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Shipping without `strict` | Annotations that check almost nothing | Turn it on |
| Assuming `strict` is everything | Three of the most useful checks sit outside it | Add them explicitly |
| Setting `target` low out of caution | It also picks the built-in types, so `Array.prototype.at` stops typechecking | Match your actual runtime |
| Copying a tsconfig between projects | `module` and `moduleResolution` must match how code is loaded | Set those two deliberately |

## Practice

<details><summary>A colleague says "it compiles on my machine". What are the three things that could explain it?</summary>

```ts-errors mine.ts
// file: mine.ts
// tsconfig: pedantic
const env: Record<string, string> = { MODE: 'production' };

const mode = env.MODE;
console.log(mode.toUpperCase());
```

```output
mine.ts(5,18): error TS4111: Property 'MODE' comes from an index signature, so it must be accessed with ['MODE'].
mine.ts(6,13): error TS18048: 'mode' is possibly 'undefined'.
```

Two errors from five lines, each pointing at a different setting.

The first is `noPropertyAccessFromIndexSignature`: with an index signature,
`env.MODE` must be written `env['MODE']`.

The second is `noUncheckedIndexedAccess`: the lookup might miss, so `mode` is
`string | undefined` and `.toUpperCase()` is not safe.

Under plain `strict` both lines compile. Under `strict: false` so does a great
deal more. So the three candidates are:

1. **`strict` itself** — on for one of you and off for the other.
2. **The flags outside `strict`** — set in one project and not the other.
3. **A different tsconfig entirely** — the editor reading a root config while
   the build uses one in a subfolder. This is the version that wastes an
   afternoon.

Do not argue about it. Run `tsc --showConfig` in both places and compare.

</details>

:::keypoints
- `strict` is the difference between a type system and decoration — always on.
- It is eight flags, and useful checks such as unchecked index access are not among them.
- `target` controls the emitted syntax **and** the built-in type definitions.
- `module` and `moduleResolution` must match how the code is really loaded.
- Do not copy a tsconfig between projects without reading those two.
:::
