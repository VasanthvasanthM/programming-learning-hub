---
title: The tsconfig options that actually matter
description: Most of tsconfig is noise. These are the options that change which errors exist at all, what strict really switches on, and the one it leaves off.
kind: lesson
track: typescript
block: A · Why types
order: 4
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: Four options decide almost everything — `strict`, `target`, `module` and `moduleResolution`. `strict` is a bundle of eight flags, and turning it off removes roughly half the diagnostics TypeScript can produce. Several useful checks sit outside it and must be named.
faq:
  - question: What does strict actually turn on?
    answer: Eight flags, including noImplicitAny, strictNullChecks and strictFunctionTypes. strictNullChecks is the one that changes the most code, because without it null and undefined belong to every type.
  - question: Should I enable strict on an existing project?
    answer: Yes, but one flag at a time. Enabling the bundle on a large untyped codebase produces thousands of errors at once; enabling noImplicitAny first, then strictNullChecks, is tractable.
  - question: Is strict enough?
    answer: No. noUncheckedIndexedAccess, exactOptionalPropertyTypes and noPropertyAccessFromIndexSignature are all useful and all outside strict, because each one rejects code that was previously idiomatic.
  - question: Why does the same code give different errors on my machine?
    answer: Almost always a different tsconfig. The flags change which diagnostics exist at all, so an example without its compiler options is not reproducible.
  - question: Does target affect typechecking or only output?
    answer: Both. It selects the default library definitions, so a lower target removes types for newer built-ins even when the runtime has them.
---

A generated `tsconfig.json` has over a hundred options. Four of them decide
almost everything:

```text
strict              which checks exist at all
target              which JavaScript to emit, and which built-ins are typed
module              how import and export are compiled
moduleResolution    how a bare import specifier is found on disk
```

The rest are adjustments. `strict` is the one that changes whether your code
compiles.

## What strict is

`strict: true` is not a check. It is a bundle that switches on eight others,
and the same file can be accepted under one setting and rejected under the
other.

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

Three functions, no diagnostics, correct output. Now the identical source
under `strict: true`:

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

Same bytes, different verdict. That is why every page on this track names its
compiler options: without them an example is not reproducible, and "this is an
error in TypeScript" is not a complete sentence.

Now look at how little was flagged — **one** diagnostic from six suspicious
lines. The other two deserve attention precisely because they passed.

`words[0]` could be `undefined` if the string were empty. `strict` says
nothing about it, because index access is outside the bundle; that is the flag
in the next section.

`let user = null` then `user = { name: 'Ada' }` is the stranger one. Assigning
an object to something that was `null` looks like exactly what
`strictNullChecks` exists to stop, and it compiles. The reason is that a `let`
initialised to `null` or `undefined` **with no annotation** gets an *evolving*
`any`: TypeScript tracks what it becomes rather than fixing its type at the
declaration. So the assignment is allowed and `user.name` is read from the
object it evolved into.

Write the annotation and the same two lines are rejected:

```ts-errors evolving.ts
// file: evolving.ts
// Annotated, so the type is fixed at `null` and cannot evolve.
let user: null = null;
user = { name: 'Ada' };
```

```output
evolving.ts(4,1): error TS2322: Type '{ name: string; }' is not assignable to type 'null'.
```

The lesson generalises past this one flag: a diagnostic's absence is not
evidence that the code is sound. It can also mean the type was wider than you
assumed.

## The flags inside strict

The two that matter most, with what each one actually rejects.

**`noImplicitAny`** — a parameter with no annotation and no inferable type is
an error rather than silently `any`.

**`strictNullChecks`** — the big one. Without it, `null` and `undefined` are
members of *every* type, so `string` includes `null` and nothing can warn you.
With it they are separate types you must handle.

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

Both diagnostics are the same mistake in two costumes: a value that may be
absent, used as though it is present. Under `strict: false` neither exists,
which is why `strictNullChecks` is the flag that finds real bugs in an
existing codebase and also the one that produces the most errors on the day
you enable it.

## The useful one strict leaves off

`noUncheckedIndexedAccess` is not in the bundle, and it is the flag most
people have never switched on.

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

Three diagnostics, from **two** different flags, and it is worth separating
them.

The first two are `noUncheckedIndexedAccess`. It makes every index access
return `T | undefined`, which is simply the truth: TypeScript cannot know that
index 99 exists, or that `lookup` has a `missing` key. Under plain `strict`
both lines compile, and both misbehave at runtime.

The third is `noPropertyAccessFromIndexSignature`, a different flag in the
same `pedantic` config. It is not about absence at all — it insists that
`lookup.missing` be written `lookup['missing']`, on the grounds that dot
notation should mean a property somebody declared. That is a style rule with a
real benefit: it keeps typo'd dot access from silently resolving through an
index signature.

The reason it is not in `strict` is that it is noisy. Every array read now
needs a guard, and in a loop where you have just checked `i < length` the
check is provably unnecessary and the compiler still demands it. That is a
real cost, and it is why the flag is a decision rather than a default.

## Why it works

The flags are not severity levels. Each one changes **what types mean**, which
is why the same code can be clean under one and wrong under another.

`strictNullChecks` is the clearest case. With it off, the type `string` is
really "string, or null, or undefined", because those two values inhabit every
type. There is no diagnostic to produce when you call `.toUpperCase()` on a
`string`, because as far as the checker is concerned nothing is wrong — the
type genuinely includes `null` and always did. Turning the flag on does not
make the checker stricter about the same types; it makes `string` mean
`string`, and `string | null` the only way to say otherwise.

The same is true of `noUncheckedIndexedAccess`: it does not add a warning to
`products[99]`, it changes that expression's type from `Product` to
`Product | undefined`. The diagnostic follows from the type, not from a rule.

This is also why enabling flags on a large codebase is best done one at a
time. Each one re-types a whole category of expression, and the errors it
produces are concentrated in whatever your code does most.

## Common mistakes

**Shipping without `strict`.** It is the difference between a type system and
a syntax for annotations. If the codebase is too large to enable it at once,
enable `noImplicitAny`, fix, then `strictNullChecks`, fix.

**Assuming `strict` is everything.** Three of the most useful checks are
outside it. Read the list once and decide deliberately.

**Setting `target` to something ancient out of caution.** `target` selects the
default library definitions, so an old target removes the *types* for methods
your runtime has. `Array.prototype.at` exists in Node 24 and does not
typecheck under `target: es2015`.

**Copying a tsconfig between projects.** `module` and `moduleResolution` have
to match how the code is actually loaded. A bundler project and a Node project
need different answers, and the symptom of getting it wrong is an import that
resolves in the editor and fails at runtime.

**Leaving `skipLibCheck` off and then turning it on to fix an error.** It
silences errors inside `.d.ts` files, which is usually right — but if it is
hiding an error in *your* declaration file, you will not find out.

## Practice

<details><summary>A colleague says "this compiles on my machine". The file reads a config value from an object and uppercases it. What are the three settings that could explain the difference?</summary>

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

Two diagnostics from five lines, and each points at a different setting.

The first is `noPropertyAccessFromIndexSignature`: with an index signature,
`env.MODE` must be written `env['MODE']`, because dot access implies a
declared property and there is none. The second is
`noUncheckedIndexedAccess`: the lookup might miss, so `mode` is
`string | undefined` and `.toUpperCase()` is not safe.

Under plain `strict` both lines compile. Under `strict: false` they compile
and so does a great deal more. So the three candidates are:

1. **`strict` itself** — off on their machine, on yours, or the reverse.
2. **The flags outside `strict`** — the two above, set in one project and not
   the other.
3. **A different tsconfig entirely** — an editor resolving a root config while
   the build uses one in a subdirectory, which is the version of this that
   wastes an afternoon.

The fix is not to argue about it. Run `tsc --showConfig` in both places and
compare what the compiler thinks it was told.

</details>
