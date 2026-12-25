---
title: How TypeScript infers a generic
description: Why you almost never write a type argument, how the expected type at a call site changes what you get, and the three ways to steer inference.
kind: lesson
track: typescript
block: C · Generics
order: 10
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: TypeScript works out the type from the first argument that settles it, then checks the rest against that. An expected type at the call site can steer the result, and plain literals widen unless a constraint or `as const` stops them.
faq:
  - question: Do I need to pass type arguments explicitly?
    answer: Rarely. Inference handles almost every call. Writing one by hand usually means the signature is wrong.
  - question: Why did my generic infer string instead of the literal?
    answer: Literals widen when nothing expects anything narrower. Annotate the variable, add `extends string`, or pass the value with `as const`.
  - question: What happens with two arguments of different types?
    answer: The first settles the type and the second is checked against it, so `pair(1, 'two')` says 'two' is not a number. No union is made.
  - question: Can I infer some type arguments and pass others?
    answer: Not partly. Supplying one means supplying all, which is why a default type parameter is often the better design.
  - question: Must a callback come after the data for inference to work?
    answer: Not on TypeScript 7.1. Callbacks are checked in a later pass, so either order works. Data-first is still the nicer convention.
---

You almost never write the type argument. TypeScript reads it off the values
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

Writing them out by hand is legal and almost always noise:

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

The reason to care is that inference has **rules**, and sometimes they give you
a wider type than you wanted.

**How inference decides**

| | |
| --- | --- |
| Where it looks | The **arguments**, left to right, for the first that settles the type |
| Then | It checks the remaining arguments against that |
| An expected type at the call site | Flows **inwards** and can change the result |
| The return type | Is **not** read — a type parameter only in the return position infers nothing |
| Callback position | Does **not** have to be last on TypeScript 7.1 |

## Widening, again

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

The argument was the literal `'on'`, and `T` came out as `string`.

Three things stop that. First, a constraint:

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

Second, `as const` at the call:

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

Third, writing the type argument yourself — which works and is the least
pleasant, because you repeat it at every call.

## Two arguments, one type parameter

A type parameter in more than one place does **not** collect candidates and
union them, whatever you may have read.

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

One error, and read which one it is: `'two'` is rejected as *not a number*. `T`
was settled as `number` by the first argument, and the second was checked
against it.

So `<T>(a: T, b: T)` already enforces "both the same type". If you have read
that it needs `NoInfer<T>` to behave, that is not what 7.1 does.

## The expected type flows inwards

This is the part worth knowing, and it explains most inference that looks
inconsistent. **The annotation on the thing receiving the result can change
what happens inside the call.**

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

Remove the annotation and the identical call gives something different:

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

Same function, same argument, two different types — decided entirely by whether
anything was expected at the call site.

That is why an inference problem so often disappears when you annotate the
variable, and why moving a call into a `return` can change its type.

## A myth about ordering

You may have been told TypeScript infers strictly left to right, so a callback
must come after the data. Both orders work:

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
Callbacks are checked in a **later pass**, after the other arguments have
settled the type parameters, so their position does not matter.

Data-first is still the better convention. It reads better and it matches every
array method. But on 7.1 it is a style choice, not a requirement.

## Why it works

Inference runs in passes, and the order explains everything above.

**First**, TypeScript settles each type parameter from the arguments that can
determine it. It takes the first one that mentions the parameter, infers from
it, then *checks* later arguments against the result instead of reopening the
question. That is why `pair(1, 'two')` complains about the second argument.

**Then**, an expected type is applied if there is one. The type wanted at the
call site is pushed *into* the inference, and it can keep literal types that
would otherwise widen.

**Last**, callbacks are checked. A function whose parameters have no
annotations cannot be checked until the type parameters are known, so it waits
regardless of where it sits.

Widening is the default when none of that applies. A plain `'on'` carries a
literal type marked as "may widen", and nothing in `function wrap<T>(value: T)`
says the precise type is wanted. A constraint of `extends string` is the signal
that says otherwise; `as const` removes the marking at the source.

So all three steering tools do one of two things: give the solver an expected
type, or stop a literal from widening.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Writing type arguments to work around a bad inference | Hides the problem at every other call site | Fix the signature |
| Annotating a variable to "fix" it without knowing why | It worked as an expected type; elsewhere it will infer differently | Understand which argument settled it |
| Believing a callback must come last | Out of date | Not on 7.1 |
| Assuming inference reads the return type | It infers from arguments only | Give it something to infer from |

## Practice

<details><summary>Same function, same argument, called twice. One line fails. What is different?</summary>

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

One error, and it is on line 13 — not on the call.

Call 1 has an expected type. `Level[]` is pushed into the inference, `T` becomes
`Level`, and the literal element types survive. Nothing is wrong, so line 9 is
not in the output.

Call 2 is the identical expression with nothing expecting anything. The
literals widen, `T` becomes `string`, and `stored` is `string[]`. The error then
appears a line later, on a line with no generic call in it at all.

That is the practical lesson: **the error is often not where the inference
happened.** When a generic infers something surprising, look at what the call
site expected, not just at what you passed.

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

:::keypoints
- Inference reads the arguments, not the return type.
- The first argument that settles a type parameter wins; the rest are checked against it.
- An expected type at the call site flows inwards and can change what is inferred.
- A type parameter appearing only in the return position has nothing to infer from.
- Explicit type arguments are a workaround; a better signature is the fix.
:::
