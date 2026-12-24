---
title: Unions and narrowing
description: How TypeScript reads your if statements to work out what a value is, the five narrowing tools, and how to make the compiler catch a forgotten case.
kind: lesson
track: typescript
block: B · The type system
order: 6
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: A union says a value is one of several types. Narrowing is the compiler reading your if statements to work out which one, so inside `if (typeof x === 'string')` the value really is a string. A shared tag plus a `never` check turns a forgotten case into a build error.
faq:
  - question: What is narrowing?
    answer: TypeScript reading your if statements and working out which members of a union are still possible in each branch.
  - question: Which checks does TypeScript understand?
    answer: typeof, instanceof, `in`, truthiness, Array.isArray, and comparing a shared tag property against a literal.
  - question: What is a discriminated union?
    answer: A union of object types that all share one tag property, with a different value in each. Checking the tag tells the compiler exactly which one you have.
  - question: How do I make a forgotten case an error?
    answer: Assign the value to `never` in the default branch. Once every case is handled it compiles. Add a new case and it stops compiling.
  - question: Why did my narrowing stop working inside a callback?
    answer: TypeScript only keeps a narrowing while it can prove nothing has undone it. A variable a callback could change counts as unprovable.
---

A union type says a value is one of several things. Narrowing is the compiler
reading your `if` statements and working out which.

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

Each branch has a different type for the same variable, so different methods
are available.

Outside any branch, none of them are:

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

The rule: a union only offers what **every** member has. `string | number` has
no `toUpperCase`, because a number does not.

## The five tools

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

The fifth one, `in`, is for object shapes with no shared property to test:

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

## Tag your unions

`in` works, but it is fragile. Add a property to one member and the test can
start matching the wrong thing.

The sturdy version gives every member a **shared property with a different
value**.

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

This is why literal types matter. If `kind` were `string`, there would be
nothing to tell the members apart and neither branch would narrow.

## Make a forgotten case fail the build

A `switch` that handles every case today will not handle the case someone adds
next year. `never` turns that into a build error.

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

Read the message: it names the member you forgot.

That is the whole trick. Once every case is handled, the default branch is
unreachable, so the value there is `never` and the assignment is legal. Add a
member and every switch that does not know about it stops compiling.

Here it is with the case restored:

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

## Where narrowing stops

TypeScript keeps a narrowing only while it can prove nothing has undone it.
Three cases that look identical behave differently.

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

**A compiles.** The parameter is never reassigned, so the narrowing still holds
when the arrow function runs. People usually expect this one to fail.

**B fails.** `current` is assigned inside `reset`, and TypeScript cannot know
whether `reset` has been called yet. So it throws away what the `if`
established — correctly, because `reset()` really is called on the line before.

**C fails**, and this is the surprising one. `box.value` was checked two lines
earlier and nothing visible changes it. But `box` is a reference someone else
may hold, so anything in between could have replaced the property.

The fix for both is to copy the narrowed value into a `const`:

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

## Why it works

Narrowing is just control-flow reading. TypeScript walks your function and
keeps track of which types are still possible at each point.

A `typeof` test splits that set in two, and each branch carries on with its
half. There is no magic and nothing happens at runtime. It is the same
reasoning you do when you read the code, done mechanically.

Which is also why it gives up when it cannot prove what it knew. A variable a
callback might change, or a property someone else might replace, is not
something the compiler can reason about. Discarding the narrowing is the honest
answer.

## Common mistakes

- **Using `typeof x === 'object'` to find an object.** `typeof null` is
  `'object'`, so that branch includes `null`.
- **Using `in` on members that overlap.** If two members both have the
  property, nothing is gained. Use a tag.
- **A `default` that returns a fallback instead of asserting `never`.** The
  fallback makes a forgotten case compile and misbehave.
- **Tagging with a non-literal type.** `kind: string` cannot narrow.
- **Expecting narrowing to survive a reassignment.** It does not, and it
  should not.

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

The tag is spelled `'rect'`, and the third test asks for `'rectangle'`. Three
errors follow from that one typo, and none of them says "you misspelled it".

Notice what TypeScript does **not** do: it never complains about the comparison
itself. `shape.kind === 'rectangle'` is a perfectly legal comparison. It is just
always false.

What it does instead is narrow honestly. Inside a branch that can never be
taken, no member of the union remains, so `shape` is `never` there. That is why
the first two errors are `Property 'width' does not exist on type 'never'`.

The third error is the exhaustiveness check earning its keep. Because the third
test never matches, `rect` is still unhandled at the bottom, so `shape` is not
`never` and the assignment fails — naming the member that was missed.

Now imagine the same typo with a `default` that returned `0`. The two `never`
errors would still appear, and if you "fixed" them by deleting the unreachable
branch, the function would compile and return zero for every rectangle.

</details>
