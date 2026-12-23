---
title: Unions and narrowing
description: How TypeScript follows your if statements to work out what a value is, the four narrowing tools, and how to make the compiler catch a forgotten case.
kind: lesson
track: typescript
block: B · The type system
order: 6
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A union says a value is one of several types. Narrowing is the compiler following your control flow to work out which, so inside `if (typeof x === 'string')` the value really is a string. Discriminated unions plus a `never` check make a forgotten case a compile error.
faq:
  - question: What is narrowing?
    answer: TypeScript reading your conditionals and reducing a union to the members still possible on each branch. It is ordinary control-flow analysis, done at compile time.
  - question: Which checks does TypeScript understand?
    answer: typeof, instanceof, the `in` operator, truthiness, equality against a literal, and Array.isArray. Equality on a shared literal property is the discriminated-union case.
  - question: What is a discriminated union?
    answer: A union of object types sharing one property whose literal type differs in each member. Checking that property tells the compiler exactly which member you have.
  - question: How do I make a forgotten case an error?
    answer: Assign the narrowed value to `never` in the default branch. Once every case is handled the value is `never` and it compiles; add a case and it stops compiling.
  - question: Why did my narrowing stop working inside a callback?
    answer: Narrowing applies to the flow it can see. A mutable binding captured by a closure may change before the callback runs, so TypeScript discards what it knew.
---

A union type says a value is one of several things. Narrowing is the compiler
reading your `if` statements and working out which one.

```ts narrow.ts
function describe(value: string | number | boolean): string {
  if (typeof value === 'string') {
    // Here, `value` is string — .toUpperCase() is available.
    return `string of ${value.length} chars: ${value.toUpperCase()}`;
  }
  if (typeof value === 'number') {
    // Here it is number — .toFixed() is available.
    return `number: ${value.toFixed(2)}`;
  }
  // Only boolean is left, and TypeScript knows it.
  return `boolean: ${value ? 'yes' : 'no'}`;
}

console.log(describe('hello'));
console.log(describe(3.14159));
console.log(describe(true));
```

```output
string of 5 chars: HELLO
number: 3.14
boolean: yes
```

Each branch has a different type for the same binding, and the methods
available change with it. Outside any branch, none of them are:

```ts-errors unnarrowed.ts
// file: unnarrowed.ts
function describe(value: string | number): string {
  // No check, so the value is still string | number.
  return value.toUpperCase();
}

function area(shape: { width: number } | { radius: number }): number {
  // Neither member has both properties.
  return shape.width * shape.radius;
}
```

```output
unnarrowed.ts(4,16): error TS2339: Property 'toUpperCase' does not exist on type 'string | number'.
  Property 'toUpperCase' does not exist on type 'number'.
unnarrowed.ts(9,16): error TS2339: Property 'width' does not exist on type '{ width: number; } | { radius: number; }'.
  Property 'width' does not exist on type '{ radius: number; }'.
unnarrowed.ts(9,30): error TS2339: Property 'radius' does not exist on type '{ width: number; } | { radius: number; }'.
  Property 'radius' does not exist on type '{ width: number; }'.
```

The rule is that a union only offers what **every** member has. `string |
number` has no `toUpperCase`, because a number does not.

## The four tools

```ts tools.ts
class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

function report(thing: string | string[] | HttpError | null): string {
  // 1. truthiness — removes null and undefined
  if (!thing) return 'nothing at all';

  // 2. Array.isArray — the built-in TypeScript understands specially
  if (Array.isArray(thing)) return `${thing.length} items: ${thing.join(', ')}`;

  // 3. instanceof — for classes
  if (thing instanceof HttpError) return `failed with status ${thing.status}`;

  // 4. whatever is left
  return `plain string: ${thing}`;
}

console.log(report(null));
console.log(report(['a', 'b']));
console.log(report(new HttpError(404)));
console.log(report('fine'));
```

```output
nothing at all
2 items: a, b
failed with status 404
plain string: fine
```

The fifth tool, `in`, is for object shapes with no shared property to test:

```ts in-operator.ts
type Circle = { radius: number };
type Rect = { width: number; height: number };

function area(shape: Circle | Rect): number {
  if ('radius' in shape) {
    return Math.round(Math.PI * shape.radius ** 2);
  }
  return shape.width * shape.height;
}

console.log('circle:', area({ radius: 10 }));
console.log('rect:  ', area({ width: 3, height: 4 }));
```

```output
circle: 314
rect:   12
```

## Discriminated unions

`in` works, but it is fragile: add a property to one member and the test can
start matching the wrong thing. The robust version gives every member a
**shared property with a different literal type**.

```ts discriminated.ts
type Result =
  | { kind: 'ok'; value: number }
  | { kind: 'error'; message: string }
  | { kind: 'loading' };

function render(result: Result): string {
  switch (result.kind) {
    case 'ok':
      return `value is ${result.value}`;
    case 'error':
      return `failed: ${result.message}`;
    case 'loading':
      return 'still working';
  }
}

console.log(render({ kind: 'ok', value: 42 }));
console.log(render({ kind: 'error', message: 'timeout' }));
console.log(render({ kind: 'loading' }));
```

```output
value is 42
failed: timeout
still working
```

Checking `result.kind` tells the compiler exactly which member it has, so
`result.value` is available in the `'ok'` branch and nowhere else:

```ts-errors wrong-branch.ts
// file: wrong-branch.ts
type Result =
  | { kind: 'ok'; value: number }
  | { kind: 'error'; message: string };

function render(result: Result): string {
  if (result.kind === 'ok') {
    // `message` belongs to the other member.
    return result.message;
  }
  // and `value` belongs to this one
  return String(result.value);
}
```

```output
wrong-branch.ts(9,19): error TS2339: Property 'message' does not exist on type '{ kind: "ok"; value: number; }'.
wrong-branch.ts(12,24): error TS2339: Property 'value' does not exist on type '{ kind: "error"; message: string; }'.
```

This is why the literal types from the previous lesson matter. If `kind` were
`string` rather than `'ok' | 'error'`, there would be nothing to discriminate
on and neither branch would narrow.

## Making a forgotten case fail the build

A `switch` that handles every case today will not handle the case somebody
adds next year. `never` turns that into a compile error.

```ts-errors exhaustive.ts
// file: exhaustive.ts
type Result =
  | { kind: 'ok'; value: number }
  | { kind: 'error'; message: string }
  | { kind: 'loading' };

function render(result: Result): string {
  switch (result.kind) {
    case 'ok':
      return `value is ${result.value}`;
    case 'error':
      return `failed: ${result.message}`;
    // 'loading' deliberately not handled
    default: {
      // If every case were handled, `result` would be `never` here and this
      // would compile. It is not, so it does not.
      const unhandled: never = result;
      return unhandled;
    }
  }
}
```

```output
exhaustive.ts(17,13): error TS2322: Type '{ kind: "loading"; }' is not assignable to type 'never'.
```

Read the message carefully: it names the member you forgot. That is the whole
technique — once the union is fully handled, the default branch is
unreachable, the value there is `never`, and the assignment is legal. Add a
member to the union and the build breaks at every switch that does not know
about it.

Here is the same function with the case restored, compiling and running:

```ts complete.ts
type Result =
  | { kind: 'ok'; value: number }
  | { kind: 'error'; message: string }
  | { kind: 'loading' };

function render(result: Result): string {
  switch (result.kind) {
    case 'ok':
      return `value is ${result.value}`;
    case 'error':
      return `failed: ${result.message}`;
    case 'loading':
      return 'still working';
    default: {
      const unhandled: never = result;
      return unhandled;
    }
  }
}

const cases: Result[] = [
  { kind: 'ok', value: 7 },
  { kind: 'error', message: 'nope' },
  { kind: 'loading' },
];
for (const c of cases) console.log(render(c));
```

```output
value is 7
failed: nope
still working
```

## Why it works

Narrowing is control-flow analysis, and it only knows what it can prove from
the flow in front of it.

TypeScript walks the function and maintains, for each binding, the set of
types still possible at that point. A `typeof` test splits that set in two and
each branch continues with its half. There is no magic and no runtime
component: it is the same reasoning you do reading the code, done
mechanically.

Which is also why it sometimes gives up. The rule is narrow: TypeScript keeps
a narrowing only while it can prove nothing has invalidated it. Three cases
that look identical behave differently, and the differences are worth knowing
rather than guessing at.

```ts-errors closures.ts
// file: closures.ts
// A: a narrowed PARAMETER, captured by a callback.
function a(input: string | null): () => number {
  if (input === null) return () => 0;
  return () => input.length;
}

// B: a local `let` that another closure can assign.
function b(input: string | null): () => number {
  let current = input;
  const reset = () => {
    current = null;
  };
  if (current === null) return () => 0;
  reset();
  return () => current.length;
}

// C: a narrowed object PROPERTY, read inside a callback.
function c(box: { value: string | null }): () => number {
  if (box.value === null) return () => 0;
  return () => box.value.length;
}
```

```output
closures.ts(16,16): error TS18047: 'current' is possibly 'null'.
closures.ts(22,16): error TS18047: 'box.value' is possibly 'null'.
```

**A compiles.** The parameter is never reassigned, so the narrowing is still
provable when the arrow function eventually runs. People often assume this
case fails; it does not.

**B fails.** `current` is assigned inside `reset`, and TypeScript cannot know
whether `reset` has been called by the time the returned function runs. So it
discards what the `if` established — correctly, because `reset()` really is
called on the line before.

**C fails**, and this is the one that surprises people. `box.value` was
checked two lines earlier and nothing visible reassigns it. But `box` is a
reference someone else may hold, so any code between the check and the call
could have replaced the property. Narrowing on a property does not survive
into a deferred callback.

The fix for both is to capture the narrowed value in a `const`, which cannot
be reassigned by anyone:

```ts captured.ts
function c(box: { value: string | null }): () => number {
  const value = box.value;
  if (value === null) return () => 0;
  // `value` is a const holding a string. Nothing can change it.
  return () => value.length;
}

console.log('with a value:', c({ value: 'hello' })());
console.log('with null:   ', c({ value: null })());
```

```output
with a value: 5
with null:    0
```

## Common mistakes

**Testing with `typeof x === 'object'` to find an object.** `typeof null` is
`'object'`, so that branch includes `null`. Check for `null` first, or use a
discriminant.

**Using `in` on a union whose members overlap.** If two members both have the
property, the test narrows to both and nothing is gained. Prefer a
discriminant property.

**Writing a `default` that returns a fallback instead of asserting `never`.**
A fallback makes a forgotten case compile and misbehave; the `never`
assignment makes it fail the build. The fallback is the version that costs you
an incident.

**Discriminating on a non-literal property.** `kind: string` cannot narrow.
This is the widening rule from the previous lesson arriving with consequences.

**Expecting narrowing to survive a reassignment.** It does not, and that is
correct — the value really might have changed.

## Practice

<details><summary>This function handles all three cases and still does not compile. Why?</summary>

```ts-errors puzzle.ts
// file: puzzle.ts
type Shape =
  | { kind: 'circle'; radius: number }
  | { kind: 'square'; side: number }
  | { kind: 'rect'; width: number; height: number };

function area(shape: Shape): number {
  if (shape.kind === 'circle') return Math.PI * shape.radius ** 2;
  if (shape.kind === 'square') return shape.side ** 2;
  if (shape.kind === 'rectangle') return shape.width * shape.height;

  const unhandled: never = shape;
  return unhandled;
}
```

```output
puzzle.ts(10,7): error TS2367: This comparison appears to be unintentional because the types '"rect"' and '"rectangle"' have no overlap.
puzzle.ts(10,48): error TS2339: Property 'width' does not exist on type 'never'.
puzzle.ts(10,62): error TS2339: Property 'height' does not exist on type 'never'.
puzzle.ts(12,9): error TS2322: Type '{ kind: "rect"; width: number; height: number; }' is not assignable to type 'never'.
```

The discriminant is spelled `'rect'`, and the third test asks for
`'rectangle'`. Three diagnostics follow from that one typo, and none of them
says "you misspelled it".

Notice what TypeScript does **not** do: it never complains about the
comparison itself. `shape.kind === 'rectangle'` is a perfectly legal
comparison between a union of literals and a string, and it is simply always
false.

What it does instead is narrow honestly. Inside a branch that can never be
taken, no member of the union remains, so `shape` is `never` there — which is
why the first two errors are `Property 'width' does not exist on type
'never'`. The type is not wrong; the branch is unreachable, and `never` is the
correct type for a value in an unreachable place.

The third diagnostic is the exhaustiveness check earning its keep. Because the
third test never matches, `rect` is still unhandled when control reaches the
bottom, so `shape` is not `never` and the assignment fails — naming the exact
member that was missed.

Now consider the same typo in a function whose `default` returned `0` instead
of asserting `never`. The two `'never'` errors would still appear, because
they come from the unreachable branch — but the function would be reported as
broken in a way that reads like a type puzzle, and if you "fixed" it by
deleting the unreachable branch, it would compile and return zero for every
rectangle. The `never` line is what turns that into a message naming `rect`.

</details>
