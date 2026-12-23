---
title: tsc vs Node — why running it proves nothing
description: Node 24 executes TypeScript files without typechecking them. Here is the proof, why the two tools disagree, and what it means for your CI pipeline.
kind: lesson
track: typescript
block: A · Why types
order: 2
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: Node strips type annotations and runs what is left; it never checks them. A file with a type error runs fine and exits 0. Only tsc checks types, so a successful run is not evidence that code compiles, and `tsc --noEmit` has to be its own step in CI.
faq:
  - question: Does Node typecheck TypeScript?
    answer: No. Node removes the type annotations and executes the remaining JavaScript. A type error does not stop it and does not appear anywhere.
  - question: Why did Node run my file with a type error in it?
    answer: Because stripping types is all it does. Annotations are erased, the code underneath is valid JavaScript, so it runs and exits 0.
  - question: Do I still need tsc if Node runs .ts files?
    answer: Yes, and it is the only thing doing the checking. Run `tsc --noEmit` as a separate CI step, because nothing about a passing test run implies the types are sound.
  - question: Why can Node not just check the types?
    answer: Typechecking needs the whole program — every import, every declaration file — while Node compiles one module at a time as it loads it. The two models are incompatible by design.
  - question: Does this apply to ts-node and tsx as well?
    answer: tsx and esbuild strip types without checking, exactly like Node. ts-node checks by default but can be told not to with --swc or --transpileOnly.
---

Run a TypeScript file with an obvious type error in it through Node, and watch
what happens.

```ts proof.ts
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// A file that cannot possibly typecheck: a string assigned to a number.
writeFileSync(
  'broken.ts',
  'const total: number = "not a number";\nconsole.log("ran anyway, total =", total);\n',
);

const result = spawnSync(process.execPath, ['broken.ts'], { encoding: 'utf8' });

console.log('exit status:', result.status);
console.log('stdout:', JSON.stringify(result.stdout.trim()));
console.log('stderr:', JSON.stringify(result.stderr.trim()));
```

```output
exit status: 0
stdout: "ran anyway, total = not a number"
stderr: ""
```

Node ran it. It printed the value, it exited 0, and nowhere did it mention
that a `string` had been assigned to a `number`.

Now the same file through the actual checker:

```ts-errors broken.ts
// file: broken.ts
const total: number = "not a number";
console.log("ran anyway, total =", total);
```

```output
broken.ts(2,7): error TS2322: Type 'string' is not assignable to type 'number'.
```

Same file. One tool says nothing, the other rejects it. Only one of them was
ever looking.

## What Node is actually doing

Node does not understand TypeScript. It understands that `.ts` files contain
annotations it should **delete**.

```ts erasure.ts
// Everything after the colon is erased before this runs.
const count: number = 3;
const label: string = 'items';

interface Order {
  id: number;
  total: number;
}

type Status = 'pending' | 'shipped';

function describe(order: Order, status: Status): string {
  return `order ${order.id} is ${status}`;
}

console.log(describe({ id: 7, total: 20 }, 'shipped'));
console.log(`${count} ${label}`);
```

```output
order 7 is shipped
3 items
```

The `interface` and the `type` produced no output and no runtime object,
because they do not exist after compilation. They are instructions to a
checker that has not been invited.

## The dangerous version

The previous examples were broken in a way you would notice. This one is not,
and it is the shape that reaches production.

```ts lying.ts
// A real API response, parsed at runtime. The server sent count as a STRING.
const body: unknown = JSON.parse('{"count": "12"}');

// The assertion tells the checker what we believe. It checks nothing.
const data = body as { count: number };

// The checker now believes data.count is a number, so this is "addition".
console.log('count + 1 =', data.count + 1);
console.log('typeof count:', typeof data.count);
```

```output
count + 1 = 121
typeof count: string
```

This compiles cleanly under `strict`. There is no diagnostic to find, because
`as` does not verify anything — it overrides the checker. At runtime
`"12" + 1` is string concatenation, and the number you wanted is wrong by
roughly a hundred.

Nothing in the type system was violated. The type system was simply told
something false, and it has no way to check at runtime because by then it is
gone.

## Why it works

The two tools answer different questions, and neither can answer the other's.

**tsc needs the whole program.** To know whether `order.total` is a number it
must resolve `Order`, which may be imported, which may come from a declaration
file, which may be generic over something declared elsewhere. Typechecking is
a whole-program analysis, and its answer can change when a file you did not
touch changes.

**Node loads one module at a time.** It reads a file, compiles it, executes
it, and moves to the next import as it is reached. At the moment Node is
handed `broken.ts`, it has no idea what else is in the program and no reason
to wait and find out. Stripping is a *syntactic* transform — delete the
annotations, keep the rest — and that is a job you can do one file at a time
with no knowledge of anything else.

So the behaviour is not an oversight. A Node that typechecked would have to
load and analyse the entire module graph before running a line, which is
exactly the cost that makes `tsc` a build step rather than a runtime.

The consequence is the part worth remembering: **type safety is something you
assert by running a checker, never something you observe by running a
program.** Tests passing tells you the code does what the tests say. It tells
you nothing whatsoever about the types.

## Common mistakes

**Assuming a green test suite means the types are sound.** It means the tests
passed. If the test runner strips types — and `tsx`, `esbuild`, `vitest` and
`swc` all do — then every type error in the codebase is still there, and the
suite was never going to mention one.

**Leaving `tsc --noEmit` out of CI.** This is the practical form of the
mistake. If the build step bundles with esbuild and the test step runs with
tsx, nothing in the pipeline has typechecked anything. The pipeline is green
and the types are unchecked. It needs to be its own step.

**Reaching for `as` to make an error go away.** It does make the error go
away. It does not make the problem go away, and it moves the failure from
compile time, where it was free, to runtime, where it is a customer's
problem. `as` is a claim that you know better than the checker, and the
`lying.ts` example above is what it costs when you do not.

**Believing `any` and `unknown` are interchangeable.** `unknown` forces you to
narrow before use; `any` switches the checker off for everything it touches.
The next lesson is about exactly that difference.

**Thinking the types are available at runtime.** There is no reflection to
reach for. If you need to validate a shape when the program runs — and at
every boundary you do — you need actual runtime code, because the compiler
deleted everything else.

## Practice

<details><summary>You have a function that takes a <code>number</code>. A caller passes a string from an HTML input. Does tsc catch it, does Node catch it, and what does the program print?</summary>

```ts input.ts
function addTax(amount: number): number {
  return amount * 1.2;
}

// This is what document.querySelector('input').value gives you: a string.
const fromForm: unknown = '100';

console.log('as number:', addTax(fromForm as number));
console.log('typeof:', typeof (fromForm as number));
```

```output
as number: 120
typeof: string
```

tsc catches nothing, because `as number` told it not to look. Node catches
nothing, because Node never looks. And the program does not crash either —
`'100' * 1.2` is `120`, since `*` coerces its operands, so the answer is even
correct by accident.

That accident is the trap. Change the operator to `+` and the same code
returns `'1001.2'`. The bug was always there; only the arithmetic hid it.

The fix is not a better assertion. It is a runtime check at the boundary:

```ts parse.ts
function addTax(amount: number): number {
  return amount * 1.2;
}

function toAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new TypeError(`not an amount: ${JSON.stringify(value)}`);
}

console.log('parsed:', addTax(toAmount('100')));

try {
  addTax(toAmount('one hundred'));
} catch (error) {
  console.log('rejected:', (error as Error).message);
}
```

```output
parsed: 120
rejected: not an amount: "one hundred"
```

`toAmount` is ordinary JavaScript that survives compilation, so it is still
there when the bad value arrives.

</details>
