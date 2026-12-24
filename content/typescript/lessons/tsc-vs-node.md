---
title: tsc vs Node — why running it proves nothing
description: Node runs TypeScript files without checking the types. Here is the proof, why the two tools disagree, and what it means for your build pipeline.
kind: lesson
track: typescript
block: A · Why types
order: 2
runtime: typescript
version: TypeScript 7.1.2
tested: yes
reviewed: 2026-12-23
answer: Node deletes the type annotations and runs what is left. It never checks them, so a file with a type error runs fine and exits 0. Only tsc checks types. A program running is not proof that it compiles, so `tsc --noEmit` must be its own step.
faq:
  - question: Does Node typecheck TypeScript?
    answer: No. Node deletes the annotations and runs the JavaScript underneath. A type error does not stop it and is never mentioned.
  - question: Why did Node run my file with a type error in it?
    answer: Because deleting types is all it does. What is left is valid JavaScript, so it runs and exits 0.
  - question: Do I still need tsc if Node runs .ts files?
    answer: Yes. It is the only thing checking. Run `tsc --noEmit` as its own step, because passing tests say nothing about the types.
  - question: Why can Node not just check the types?
    answer: Checking types needs the whole program. Node loads one file at a time, so it never has the whole program in front of it.
  - question: Does this apply to ts-node and tsx as well?
    answer: tsx and esbuild delete types without checking, just like Node. ts-node does check, unless you pass --swc or --transpileOnly.
---

Take a TypeScript file with an obvious type error in it. Run it with Node.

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

Node ran it. It printed the value. It exited 0. It never mentioned that a
string had been put in a `number`.

Now the same file through the actual checker:

```ts-errors broken.ts
// file: broken.ts
const total: number = "not a number";
console.log("ran anyway, total =", total);
```

```output
broken.ts(2,7): error TS2322: Type 'string' is not assignable to type 'number'.
```

Same file. One tool says nothing, the other rejects it.

Only one of them was looking.

## What Node is really doing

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

The `interface` and the `type` produced nothing at all. They do not exist
after compiling. They are notes for a checker that was never invited.

## The dangerous version

The examples above are broken in ways you would notice. This one is not.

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

This compiles cleanly under `strict`. There is nothing to find, because `as`
does not check anything — it overrules the checker.

At runtime `"12" + 1` is string joining, so the number is wrong by about a
hundred.

Nothing was violated. The type system was just told something false, and by
the time the value arrived it was gone.

## Why it works

The two tools answer different questions.

**tsc needs the whole program.** To know whether `order.total` is a number it
has to resolve `Order`, which may be imported, which may come from a
declaration file. The answer can change when a file you did not touch changes.

**Node loads one file at a time.** It reads a file, runs it, and moves on to
the next import when it gets there. When Node is handed `broken.ts`, it has no
idea what else is in the program.

Deleting annotations is a simple text-level job. You can do it one file at a
time, knowing nothing else. Checking types is not.

So this is not an oversight. A Node that checked types would have to load and
analyse your entire project before running a single line.

The thing to remember: **type safety is something you assert by running a
checker, never something you observe by running a program.**

## Common mistakes

- **Thinking green tests mean the types are fine.** They mean the tests
  passed. `tsx`, `esbuild`, `vitest` and `swc` all delete types without
  checking.
- **Leaving `tsc --noEmit` out of CI.** If the build bundles with esbuild and
  the tests run with tsx, nothing in the pipeline has checked anything.
- **Using `as` to make an error go away.** It moves the failure from compile
  time, where it was free, to runtime, where it is a customer's problem.
- **Thinking types exist at runtime.** They do not. To check a shape while the
  program runs, you need real code.

## Practice

<details><summary>A function takes a <code>number</code>. A caller passes a string from a form. Who catches it?</summary>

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

Nobody catches it.

tsc does not, because `as number` told it not to look. Node does not, because
Node never looks.

And it does not even crash — `'100' * 1.2` is `120`, because `*` converts its
operands. The answer is right by accident.

That accident is the trap. Change `*` to `+` and the same code returns
`'1001.2'`. The bug was always there; the arithmetic was hiding it.

The fix is not a better `as`. It is a real check at the edge:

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

`toAmount` is ordinary JavaScript, so it survives compiling. It is still there
when the bad value turns up.

</details>
