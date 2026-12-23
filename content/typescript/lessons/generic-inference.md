---
title: How TypeScript infers a generic
description: Why you almost never pass type arguments explicitly, how the expected type at a call site changes what is inferred, and the three ways to steer it.
kind: lesson
track: typescript
block: C · Generics
order: 10
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript fixes a type parameter from the first argument that determines it, then checks the rest against that. A contextual type at the call site can steer it, and fresh literals widen unless a constraint or `as const` stops them.
faq:
  - question: Do I need to pass type arguments explicitly?
    answer: Rarely. Inference covers almost every call, and an explicit argument is usually a sign the signature is wrong or that inference needed steering instead.
  - question: Why did my generic infer string instead of the literal?
    answer: Fresh literals widen when nothing expects a narrower type. Annotate the receiving binding, constrain with `extends string`, or pass the value with `as const`.
  - question: What happens with two arguments of different types?
    answer: The first fixes the type parameter and the second is checked against it, so `pair(1, 'two')` reports that 'two' is not a number. No union is formed.
  - question: Can I infer some type arguments and pass others?
    answer: Not partially — supplying one means supplying all, which is why a defaulted type parameter is often the better design.
  - question: Must a callback come after the data for inference to work?
    answer: Not on TypeScript 7.1. Context-sensitive arguments are checked in a later pass, so either order infers the callback's parameters. Data-first remains the better convention.
---

You almost never write the type argument. Inference reads it off the values
you pass.

```ts inferred.ts
function wrap<T>(value: T): { value: T } {
  return { value };
}

// No type arguments anywhere, and every one of these is different.
const a = wrap(42);
const b = wrap('text');
const c = wrap([1, 2]);
const d = wrap({ id: 1 });

console.log(JSON.stringify([a, b, c, d]));

// The inferred types really are distinct — these fail if they are not.
const n: number = a.value;
const s: string = b.value;
console.log(n.toFixed(1), s.toUpperCase());
```

```output
[{"value":42},{"value":"text"},{"value":[1,2]},{"value":{"id":1}}]
42.0 TEXT
```

Writing them explicitly is legal and almost always noise:

```ts explicit.ts
function wrap<T>(value: T): { value: T } {
  return { value };
}

// Identical to wrap(42), with more to maintain.
const a = wrap<number>(42);
console.log(a.value);
```

```output
42
```

The reason to care about inference is that it has **rules**, and the rules
sometimes give you a wider type than you wanted.

## Widening, again

The widening rule from block B applies to inference too.

```ts-errors widened.ts
// file: widened.ts
function wrap<T>(value: T): { value: T } {
  return { value };
}

type Status = 'on' | 'off';

// T is inferred as string, not 'on'.
const wrapped = wrap('on');

const status: Status = wrapped.value;
```

```output
widened.ts(11,7): error TS2322: Type 'string' is not assignable to type 'Status'.
```

The argument was the literal `'on'`, and `T` came out as `string`. Inference
widens a literal unless something tells it not to.

Three things tell it not to. First, a constraint:

```ts constrained.ts
// `extends string` makes the literal type the better inference.
function wrapNarrow<T extends string>(value: T): { value: T } {
  return { value };
}

type Status = 'on' | 'off';

const wrapped = wrapNarrow('on');
const status: Status = wrapped.value;

console.log('kept the literal:', status);
```

```output
kept the literal: on
```

Second, `as const` at the call site:

```ts asconst.ts
function wrap<T>(value: T): { value: T } {
  return { value };
}

type Status = 'on' | 'off';

const wrapped = wrap('on' as const);
const status: Status = wrapped.value;

console.log('also kept it:', status);
```

```output
also kept it: on
```

Third, an explicit type argument — which works and is the least pleasant,
because it has to be repeated at every call.

## Two arguments, one type parameter

A type parameter in more than one position does **not** collect candidates and
union them, which is what many explanations claim.

```ts-errors candidates.ts
// file: candidates.ts
function pair<T>(a: T, b: T): T[] {
  return [a, b];
}

// Both arguments agree: fine.
pair(1, 2);
pair('a', 'b');

// They disagree.
pair(1, 'two');
```

```output
candidates.ts(11,9): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

One diagnostic, and read which one it is: `'two'` is rejected as *not a
number*. `T` was fixed to `number` by the first argument, and the second was
then checked against it rather than contributing a competing candidate.

So `<T>(a: T, b: T)` already enforces "both arguments the same type" without
any extra machinery. If you have read that it infers a union and needs
`NoInfer<T>` to behave, that is not what 7.1 does.

## Contextual types flow inwards

This is the part worth knowing, and it explains most inference that looks
inconsistent. **The annotation on the thing receiving the result can steer the
inference inside the call.**

```ts contextual.ts
function tag<T>(values: T[]): T[] {
  return values;
}

type Level = 'debug' | 'info';

// The annotation on the BINDING flows into the call, so T becomes Level and
// the literals are kept. No constraint, no `as const`.
const steered: Level[] = tag(['debug', 'info']);

console.log('contextually typed:', steered.join(', '));
```

```output
contextually typed: debug, info
```

Remove the annotation and the identical call infers something different:

```ts-errors uncontextual.ts
// file: uncontextual.ts
function tag<T>(values: T[]): T[] {
  return values;
}

type Level = 'debug' | 'info';

// No contextual type at the call, so the fresh literals widen to string.
const unsteered = tag(['debug', 'info']);

// The widening only becomes visible here.
const later: Level[] = unsteered;
```

```output
uncontextual.ts(12,7): error TS2322: Type 'string[]' is not assignable to type 'Level[]'.
  Type 'string' is not assignable to type 'Level'.
```

Same function, same argument, two different inferred types — decided entirely
by whether a type was expected at the call site. That is why an inference
problem so often disappears when you annotate the variable, and why moving a
call into or out of a `return` statement can change its type.

## Inference order, and a myth about it

You may have been told that TypeScript infers strictly left to right, so a
callback must come after the data it operates on. Both orders work:

```ts order.ts
function mapAfter<T, U>(items: T[], transform: (item: T) => U): U[] {
  return items.map(transform);
}
function mapBefore<T, U>(transform: (item: T) => U, items: T[]): U[] {
  return items.map(transform);
}

// Data first — `item` is inferred as number.
console.log(mapAfter([1, 22, 333], (item) => String(item).length));

// Callback first — `item` is STILL inferred as number.
console.log(mapBefore((item) => String(item).length, [1, 22, 333]));
```

```output
[ 1, 2, 3 ]
[ 1, 2, 3 ]
```

Both compile, and in both the callback's parameter needed no annotation.
TypeScript checks context-sensitive arguments such as function expressions in
a **later pass**, after the other arguments have fixed the type parameters, so
their position in the list does not matter.

Data-first is still the better convention — it reads better and it matches
every array method — but it is a style choice on 7.1, not a requirement of
inference.

## Why it works

Inference runs in passes, and the order of those passes explains everything
above.

**First**, TypeScript fixes each type parameter from the arguments that can
determine it. It takes the first argument that mentions the parameter, infers
from it, and then *checks* later arguments against the result instead of
re-opening the question. That is why `pair(1, 'two')` reports a mismatch on
the second argument rather than quietly widening to a union: by the time it
reaches `'two'`, `T` is already `number`.

**Then**, a contextual type is applied if one exists. The expected type at the
call site — the annotation on the binding, the declared return type of the
enclosing function, the parameter type the call is being passed into — is
pushed *into* the inference, and it can keep literal types that would
otherwise widen. This is why `const steered: Level[] = tag([...])` and
`const unsteered = tag([...])` infer differently from the same argument.

**Last**, context-sensitive arguments are checked. A function expression whose
parameters have no annotations cannot be checked until the type parameters are
known, so it is deferred to a later pass regardless of where it sits in the
argument list. Hence `mapBefore` working as well as `mapAfter`.

Widening is the default in the absence of any of this. A fresh literal such as
`'on'` or `1` carries a literal type that is marked as widening-eligible, and
nothing in `function wrap<T>(value: T)` says the precise type is wanted — so
it widens, for the same reason and by the same mechanism as a `let`. A
constraint of `extends string` is the signal that says otherwise, and `as
const` removes the widening eligibility at the source.

So all three steering tools do one of two things: give the solver an expected
type (contextual typing), or remove the widening eligibility of a literal
(`as const`, a constraint).

## Common mistakes

**Passing type arguments to work around a wrong inference.** It compiles and
hides the problem at every other call site. Fix the signature instead — a
constraint, a default, or `NoInfer`.

**Annotating the variable to "fix" an inference, without knowing why it
worked.** It worked because the annotation became a contextual type and
steered the call. Worth understanding, because the same call in a position
with no expected type will infer differently again.

**Believing a callback must come last for inference to work.** It does not on
7.1 — context-sensitive arguments are checked in a later pass. Data-first is
still the better convention, for readability.

**Annotating a callback parameter that inference would have supplied.**
`(item: number) => ...` on a call to `mapAll([1,2], ...)` is redundant, and it
goes stale when the array's type changes.

**Assuming inference reads the return type.** It infers from arguments. A type
parameter that appears only in the return position has nothing to infer from,
which is why it silently becomes whatever the caller wrote.

## Practice

<details><summary>Same function, same argument, called twice. One line compiles and one does not. What is different?</summary>

```ts-errors quiz.ts
// file: quiz.ts
type Level = 'debug' | 'info';

function tag<T>(values: T[]): T[] {
  return values;
}

// 1. annotated at the point of the call
const direct: Level[] = tag(['debug', 'info']);

// 2. inferred first, annotated afterwards
const stored = tag(['debug', 'info']);
const indirect: Level[] = stored;
```

```output
quiz.ts(13,7): error TS2322: Type 'string[]' is not assignable to type 'Level[]'.
  Type 'string' is not assignable to type 'Level'.
```

One diagnostic, and it is on line 13 — not on the call.

Call 1 has an expected type. `Level[]` is pushed into the inference, `T`
becomes `Level`, and the literal element types survive. Nothing is wrong, so
line 9 does not appear above.

Call 2 is the identical expression with nothing expecting anything. The fresh
literals widen, `T` becomes `string`, and `stored` is `string[]`. The error
then appears one line later, when that `string[]` meets a `Level[]`
annotation — a line that contains no generic call at all.

This is the practical lesson about inference: **the error is often not where
the inference happened.** When a generic infers something surprising, look at
what the call site expected, not only at what you passed.

The fix is any of the three steering tools. The cheapest is to annotate where
the value is created rather than where it is used:

```ts fixed.ts
type Level = 'debug' | 'info';

function tag<T>(values: T[]): T[] {
  return values;
}

const stored: Level[] = tag(['debug', 'info']);
console.log(stored.join(', '));

// Or constrain the parameter, so every call keeps its literals.
function tagNarrow<T extends string>(values: T[]): T[] {
  return values;
}
const narrowed = tagNarrow(['debug', 'info']);
const assigned: Level[] = narrowed;
console.log(assigned.join(', '));
```

```output
debug, info
debug, info
```

</details>
