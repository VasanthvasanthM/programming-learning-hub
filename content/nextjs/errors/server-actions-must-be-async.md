---
title: Server Actions must be async functions
description: Why every export of a 'use server' file has to be async, what the build prints when one is not, and the two mistakes that produce the same message.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "Every export of a file marked 'use server' becomes a network endpoint, so every one of them must be async. The build names the file, the line and the function. Adding async to the declaration is the whole fix."
related:
  - event-handlers-cannot-be-passed
  - node-module-in-a-client-component
faq:
  - question: Why must it be async when my function does nothing slow?
    answer: Because the call always crosses the network. The browser gets a reference, invoking it makes a request, and a request is always a promise.
  - question: Can I export a constant from a 'use server' file?
    answer: No. Every export has to be an async function. Put types and constants in a separate file and import them from there.
  - question: Does this apply to an inline 'use server' in a component?
    answer: Yes. The function the directive is inside must be async, exactly as a file-level one must.
  - question: Is exporting a type a problem?
    answer: No, if it is exported as a type. Use export type, which is erased at compile time and never becomes an endpoint.
---

Every export of a `'use server'` file becomes an endpoint. So every one must be
`async`.

```text
Error: Server Actions must be async functions.
```

## The code that produces it

```next-errors
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/actions.ts
'use server';

export function addTodo(formData: FormData) {
  console.log(formData.get('title'));
}

// file: app/page.tsx
import { addTodo } from './actions';

export default function Page() {
  return (
    <form action={addTodo}>
      <button type="submit">Add</button>
    </form>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/actions.ts:3:17
Error: Server Actions must be async functions.
  1 | 'use server';
  2 |
> 3 | export function addTodo(formData: FormData) {
    |                 ^^^^^^^
  4 |   console.log(formData.get('title'));
  5 | }
  6 |

Ecmascript file had an error

Import trace:
  Server Component:
    ./app/actions.ts
    ./app/page.tsx
```

### How to read it

| Part | What it tells you |
| --- | --- |
| `./app/actions.ts:3:17` | the file, line and column |
| `^^^^^^^` under `addTodo` | the function name, underlined |
| `1 \| 'use server';` | the directive that made the rule apply |
| `Import trace` | which page pulled the file in |

The fix is one word:

```ts
export async function addTodo(formData: FormData) {
```

## The second way to hit it

A non-function export produces the same complaint. Everything in the file has
to be an async function, including the things you did not mean as actions.

```ts
// Broken: a type and a constant in an actions file.
'use server';

export type State = { message: string };
export const MAX_TITLE = 200;

export async function addTodo(previous: State, formData: FormData) {
  // ...
}
```

| Export | Allowed in a `'use server'` file |
| --- | --- |
| `export async function` | yes |
| `export function` | no |
| `export const X = 1` | no |
| `export type X = …` | yes — erased before the rule applies |
| `export interface X {}` | yes |
| `export const fn = async () => {}` | yes |

So `export type` is fine and `export const` is not. That asymmetry catches
people, because the two look alike in a diff.

:::tip
Keep types and constants in `app/types.ts` and import them into both the action
file and the component. The actions file then contains only actions, which is
what the directive claims anyway.
:::

## Inline actions too

The rule is about the function the directive is in, not only about files.

```tsx
// Broken
export default function Page() {
  function save(formData: FormData) {
    'use server';
    // ...
  }
  return <form action={save} />;
}
```

```tsx
// Fixed
export default function Page() {
  async function save(formData: FormData) {
    'use server';
    // ...
  }
  return <form action={save} />;
}
```

:::warning
An inline action in a **client** component is a different error, whatever you
do about `async`. See [server actions](/nextjs/server-actions/) for that one.
:::

## Why it happens

A `'use server'` export is compiled into a registered endpoint, and the browser
receives an id for it rather than the code.

```text
build:    register addTodo        -> an id
browser:  call it                 -> POST the id
server:   look up the id, run it  -> send the result back
```

Calling it therefore always involves a request, and a request is always a
promise. A synchronous function would be claiming it can return a value the
network has not delivered yet, which is why the compiler refuses rather than
wrapping it for you.

The same reasoning explains the other rules:

- **A constant cannot be an endpoint**, so it cannot be exported from the file.
- **A type is erased**, so it never reaches the rule.
- **The return value must be serialisable**, because it travels back the same
  way the arguments came.
