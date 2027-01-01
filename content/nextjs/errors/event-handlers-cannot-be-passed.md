---
title: Event handlers cannot be passed to Client Component props
description: Why a function prop from a server component fails during prerendering, how to read the props object Next prints, and the three ways to pass behaviour instead.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A server component passed a function as a prop to a client component. Props crossing that boundary are serialised and a function cannot be, so the build fails while prerendering. Define the handler inside the client component, or pass a server action."
related:
  - node-module-in-a-client-component
  - server-actions-must-be-async
faq:
  - question: Why does this compile and then fail?
    answer: TypeScript is happy because the types match. The props object only exists when the page renders, so the failure happens during prerendering, after the TypeScript step.
  - question: Why does next dev not show it?
    answer: Dev renders on demand and tolerates more. The prerender during next build is what catches it, which is why it often appears first in CI.
  - question: Can I pass any function at all?
    answer: Only a server action, which is a function marked 'use server'. Next sends a reference to it rather than the function, so there is nothing to serialise.
  - question: What does the digest number mean?
    answer: It is a hash of the error, stable for the same message. It is how a production error in your logs matches a report from a user.
---

A server component passed a **function** to a client component.

```text
Error: Event handlers cannot be passed to Client Component props.
  {row: ..., onSelect: function onSelect}
                       ^^^^^^^^^^^^^^^^^
```

Props crossing into a client component are serialised. A function cannot be.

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

// file: app/page.tsx
import { Row } from './row';

export default async function Page() {
  const rows = await Promise.resolve([{ id: 1, name: 'Socks' }]);

  return (
    <ul>
      {rows.map((row) => (
        <Row key={row.id} row={row} onSelect={() => console.log(row.id)} />
      ))}
    </ul>
  );
}

// file: app/row.tsx
'use client';

export function Row({
  row,
  onSelect,
}: {
  row: { id: number; name: string };
  onSelect: () => void;
}) {
  return <li onClick={onSelect}>{row.name}</li>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
Error occurred prerendering page "/". Read more: https://nextjs.org/docs/messages/prerender-error
Error: Event handlers cannot be passed to Client Component props.
  {row: ..., onSelect: function onSelect}
                       ^^^^^^^^^^^^^^^^^
If you need interactivity, consider converting part of this to a Client Component.
  digest: '3140887744'
}
Export encountered an error on /page: /, exiting the build.
```

### How to read it

| Part | What it tells you |
| --- | --- |
| `{row: ..., onSelect: function onSelect}` | the whole props object |
| `^^^^^^^^` | which prop is the problem |
| `row: ...` | an elided value, so it is **not** the problem |
| `Error occurred prerendering page "/"` | the route, not the component file |
| `digest: '3140887744'` | a stable hash of this error |

The underline is the useful part. On a component with ten props it names the
one to change.

:::warning
It **compiled**. The types were fine, because a function prop is a legitimate
React type. The failure is in prerendering, so `next dev` can look healthy for
weeks and the first `next build` stops.
:::

## Fix 1 — define the handler inside

The right answer most of the time. The behaviour was always client behaviour.

```tsx
'use client';

export function Row({ row }: { row: { id: number; name: string } }) {
  return <li onClick={() => console.log(row.id)}>{row.name}</li>;
}
```

The server now passes only `row`, which is plain data and crosses fine.

## Fix 2 — pass a server action

When the click must do something on the server, mark the function and it
crosses as a reference.

```tsx
// app/page.tsx
import { Row } from './row';

export default async function Page() {
  const rows = await Promise.resolve([{ id: 1, name: 'Socks' }]);

  async function remove(id: number) {
    'use server';
    await db.rows.delete(id);
  }

  return (
    <ul>
      {rows.map((row) => (
        <Row key={row.id} row={row} onRemove={remove} />
      ))}
    </ul>
  );
}
```

Only an id travels, so there is nothing to serialise.

## Fix 3 — pass children instead

If the prop was JSX rather than a handler, pass it as `children`. That is
rendered on the server and sent as finished output.

| What you were passing | Fix |
| --- | --- |
| A click handler | define it inside the client component |
| A server mutation | a server action |
| A render function | pass elements, not a function |
| A formatter | call it on the server, pass the string |

## Why it happens

The props of a client component are sent to the browser, so they pass through
React's serialiser.

```text
server component  ->  serialise props  ->  client component
```

A function's behaviour lives in a closure the browser never received, so there
is nothing to write down. The same is true of a class instance and a `Symbol`.

What does cross: strings, numbers, booleans, `null`, arrays, plain objects,
`Date`, `Map`, `Set`, `BigInt`, JSX as `children`, and promises.

A server action is the one exception, because Next registers it and sends an
id. See [what crosses the
boundary](/nextjs/what-crosses-the-boundary/) for the full table.

## Why a map makes it likely

Notice that the broken example builds the handler inside `rows.map`. That is
the usual shape: a list where each row needs to know its own id.

The instinct is to close over `row` in the parent. The fix is to pass `row`
down and close over it in the child, which already has it.

:::note
A class instance produces the same error with a different prop name. An ORM
model is often a class, so mapping a database row to a plain object before
passing it is worth doing by habit.
:::
