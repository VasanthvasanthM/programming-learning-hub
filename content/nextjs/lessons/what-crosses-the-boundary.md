---
title: What crosses the boundary
description: Which props a server component may pass to a client component, the exact error a function prop produces, and the three ways to pass behaviour instead.
kind: lesson
track: nextjs
block: B · Components
order: 12
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Props from a server component to a client component are serialised, so they must be data. Strings, numbers, arrays, plain objects, Date, Map and Set all cross. Functions and class instances do not, and a function prop fails the build."
faq:
  - question: Why can't I pass a function as a prop?
    answer: The prop has to be serialised and sent to the browser, and a function cannot be. Next stops the build and points at the prop by name.
  - question: Does a Date really cross?
    answer: Yes. React's serialiser handles Date, Map, Set, BigInt and typed arrays, not just JSON. It arrives as a Date, not as a string.
  - question: How do I give a client component an action then?
    answer: Three ways: define the handler inside the client component, pass JSX as children, or pass a server action, which is a function Next knows how to reference.
  - question: Does this apply to children too?
    answer: No. JSX passed as children is rendered on the server and sent as output, so nothing has to be serialised as a function.
---

Props crossing into a client component are **serialised**.

So they have to be data. Behaviour does not travel.

| Prop | Crosses? |
| --- | --- |
| string, number, boolean, `null`, `undefined` | yes |
| array, plain object | yes |
| `Date`, `Map`, `Set`, `BigInt`, typed arrays | yes |
| JSX passed as `children` | yes |
| Promise | yes |
| a function | **no** |
| a class instance | **no** |
| a `Symbol` | **no** |

## Example

Four different data types, all crossing cleanly.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Row } from './row';

export default async function Page() {
  const row = await Promise.resolve({
    id: 7,
    name: 'Socks',
    tags: ['new', 'sale'],
    added: new Date('2026-01-02T00:00:00Z'),
  });

  return <Row {...row} />;
}

// file: app/row.tsx
'use client';

import { useState } from 'react';

export function Row({ id, name, tags, added }: {
  id: number;
  name: string;
  tags: string[];
  added: Date;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button onClick={() => setOpen(!open)}>{name}</button>
      <p>#{id} · {tags.join(', ')} · {added.toISOString().slice(0, 10)}</p>
    </div>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><div><button>Socks</button><p>#<!-- -->7<!-- --> · <!-- -->new, sale<!-- --> · <!-- -->2026-01-02</p></div></body></html>
```

### Example explained

- A number, a string, an array and a `Date` all arrived intact.
- `added.toISOString()` ran, so it really is a `Date` and not a string.
- The `onClick` was defined **inside** the client component, which is why it is
  allowed.

On this page you will learn:

- which props cross and which do not
- the exact error a function prop causes
- three ways to pass behaviour instead
- why `children` is exempt

## The error a function prop causes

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

export default function Page() {
  function handleSelect(id: number) {
    console.log(id);
  }

  return <Row id={1} onSelect={handleSelect} />;
}

// file: app/row.tsx
'use client';

export function Row({ id, onSelect }: { id: number; onSelect: (id: number) => void }) {
  return <button onClick={() => onSelect(id)}>Row {id}</button>;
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
  {id: 1, onSelect: function onSelect}
                    ^^^^^^^^^^^^^^^^^
If you need interactivity, consider converting part of this to a Client Component.
  digest: '2428830763'
}
Export encountered an error on /page: /, exiting the build.
```

### How to read it

| Line | What it tells you |
| --- | --- |
| `Event handlers cannot be passed` | a function prop was found |
| `{id: 1, onSelect: function onSelect}` | the whole props object |
| `^^^^^^^^` | the offending prop, underlined |
| `Error occurred prerendering page "/"` | the route that failed |

:::warning
This one **compiles**. It fails during prerendering, after the TypeScript step,
because the props object only exists when the page renders. So `next dev` can
look fine until you build.
:::

## Three ways to pass behaviour

### 1. Define the handler inside

The simplest fix, and the right one most of the time.

```tsx
'use client';

export function Row({ id }: { id: number }) {
  return <button onClick={() => console.log(id)}>Row {id}</button>;
}
```

### 2. Pass JSX as children

The server renders it and sends the output. Nothing is serialised as code.

```tsx
<Panel>
  <ServerContent />
</Panel>
```

### 3. Pass a server action

A function marked `'use server'` crosses, because Next sends a **reference**
to it rather than the function itself.

```tsx
// app/page.tsx
import { Row } from './row';

export default function Page() {
  async function remove(id: number) {
    'use server';
    console.log('delete', id);
  }

  return <Row id={1} onRemove={remove} />;
}
```

| Approach | Use when |
| --- | --- |
| Handler inside | the behaviour is pure UI |
| `children` | a server component needs to appear inside a client one |
| Server action | the click must do something on the server |

## Why it works

The props of a client component are sent to the browser, so they go through
React's serialiser on the way.

```text
server component  ->  serialise props  ->  client component
```

That single step explains the whole table:

- **Data crosses** because the serialiser knows how to write it down and read
  it back. It handles more than JSON: `Date`, `Map`, `Set` and `BigInt` all
  survive.
- **A function does not** because its behaviour lives in a closure that the
  browser never received.
- **A class instance does not** because its methods and prototype are the same
  problem.
- **`children` is exempt** because it is not serialised as code. The server
  renders it first and sends the finished output.
- **A server action crosses** because it is registered on the server and only
  an id travels. Calling it in the browser makes a request.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `onSelect={fn}` from a server component | the build fails during prerendering | handler inside, or a server action |
| Passing a class instance | the same error, different prop | pass a plain object |
| Passing a whole ORM model | often a class instance | map it to plain fields first |
| Trusting `next dev` | this error appears at build | run `next build` before deploying |
| Passing a function via `children` as a render prop | it is still a function | pass elements, not functions |
| Spreading an object with a method | the method is a function prop | pick the fields you need |

## Practice

<details><summary>A server page gives a client table its rows, and one row can be deleted on the server.</summary>

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Table } from './table';

export default async function Page() {
  const rows = await Promise.resolve([
    { id: 1, name: 'Socks' },
    { id: 2, name: 'Hat' },
  ]);

  async function remove(id: number) {
    'use server';
    console.log('delete', id);
  }

  return <Table rows={rows} onRemove={remove} />;
}

// file: app/table.tsx
'use client';

export function Table({
  rows,
  onRemove,
}: {
  rows: { id: number; name: string }[];
  onRemove: (id: number) => Promise<void>;
}) {
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id}>
          {row.name}
          <button onClick={() => onRemove(row.id)}>Delete</button>
        </li>
      ))}
    </ul>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><ul><li>Socks<button>Delete</button></li><li>Hat<button>Delete</button></li></ul></body></html>
```

`rows` is plain data, so it crosses. `onRemove` is a function and crosses only
because `'use server'` turns it into a reference. Delete that directive and the
build fails with the error above.

</details>

:::keypoints
- Props into a client component are serialised, so they must be data.
- `Date`, `Map`, `Set` and `BigInt` cross; JSON is not the limit.
- A function prop fails the build during **prerendering**, not compilation.
- The error prints the whole props object and underlines the offender.
- Define handlers inside the client component, or pass a server action.
- `children` is exempt: the server renders it and sends output.
:::
