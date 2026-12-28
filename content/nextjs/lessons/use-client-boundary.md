---
title: The 'use client' boundary
description: Why Next.js rejects useState in a server component, what the 'use client' directive really marks, and how to keep one client wrapper from swallowing your whole app.
kind: lesson
track: nextjs
block: B · Components
order: 20
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "'use client' marks where the client bundle STARTS. That file and everything it imports are sent to the browser. A server component cannot call useState because it never gets there, so the fix is to mark the smallest leaf that needs state — not the page above it."
faq:
  - question: Does 'use client' mean the component only runs in the browser?
    answer: No. A client component is still rendered on the server for the initial HTML. It then runs again in the browser to attach its event handlers. "Client" means it is sent to the browser.
  - question: Do I need 'use client' in every file that uses a hook?
    answer: Only in the file that starts the boundary. Every module it imports is already in the client bundle. Adding the directive again changes nothing.
  - question: Why not put 'use client' at the top of app/page.tsx and be done?
    answer: The whole page then ships to the browser. You lose server-only data access, and the bundle grows with every import you add later.
  - question: Can a client component render a server component?
    answer: Yes, as children. A server component passed in as children is rendered on the server and arrives as finished output. A client component cannot import one directly.
  - question: Why does my error message differ from the one on this page?
    answer: Next rewords this diagnostic between versions. This page used Next.js 16.5.3. Older guides quote the Next 13 and 14 wording, which mentioned parents marked with 'use client'.
---

`'use client'` marks where the **client bundle starts**.

That file goes to the browser. So does everything it imports.

:::syntax
```tsx
'use client';   // the FIRST line, before every import

import { useState } from 'react';
```

One string, at the top of the file.
:::

## Example

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
import { LikeButton } from './like-button';

export default async function Page() {
  const post = await Promise.resolve({ title: 'Server components', likes: 3 });

  return (
    <main>
      <h1>{post.title}</h1>
      <LikeButton initial={post.likes} />
    </main>
  );
}

// file: app/like-button.tsx
'use client';

import { useState } from 'react';

export function LikeButton({ initial }: { initial: number }) {
  const [likes, setLikes] = useState(initial);
  return <button onClick={() => setLikes(likes + 1)}>{likes} likes</button>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Server components</h1><button>3<!-- --> likes</button></main></body></html>
```

### Example explained

- `app/page.tsx` has no directive. It is a server component.
- It can `await` data. The title is already in the HTML.
- `app/like-button.tsx` has the directive. It can use `useState`.
- The button is in the HTML too, showing `3`.
- `<!-- -->` is React's separator between two text nodes. It is always there.

On this page you will learn:

- what the directive marks
- the exact error when a hook sits on the wrong side
- why moving the directive upwards is the wrong fix
- which props can cross the boundary

## Server or client

In `app/`, every component is a **server component by default**.

| | Server component | Client component |
| --- | --- | --- |
| Needs `'use client'` | no | yes |
| Runs on the server | yes | yes |
| Sent to the browser | no | yes |
| `useState`, `useEffect` | no | yes |
| `onClick` | no | yes |
| `await` a database | yes | no |

That default is the opposite of every React tutorial written before 2023.

## The error

Here is the same project with the directive deleted.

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
import { LikeButton } from './like-button';

export default function Page() {
  return (
    <main>
      <h1>Server components</h1>
      <LikeButton initial={3} />
    </main>
  );
}

// file: app/like-button.tsx
import { useState } from 'react';

export function LikeButton({ initial }: { initial: number }) {
  const [likes, setLikes] = useState(initial);
  return <button onClick={() => setLikes(likes + 1)}>{likes} likes</button>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/like-button.tsx:1:10
Error: You're importing a module that depends on `useState` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the `"use client"` directive.
    Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
> 1 | import { useState } from 'react';
    |          ^^^^^^^^
  2 |
  3 | export function LikeButton({ initial }: { initial: number }) {
  4 |   const [likes, setLikes] = useState(initial);

Ecmascript file had an error

Import trace:
  Server Component:
    ./app/like-button.tsx
    ./app/page.tsx
```

### How to read it

| Line | What it tells you |
| --- | --- |
| `./app/like-button.tsx:1:10` | the file to fix |
| `depends on useState` | the API that forced it |
| `> 1 \| import { useState }` | the **import** is blamed, not the call |
| `Import trace` | the chain, nearest file first |

The top file in the import trace is the one to mark.

:::warning
Most search results quote an older wording: *"You're importing a component
that needs useState. It only works in a Client Component but none of its
parents are marked with 'use client'."*

That was Next 13 and 14. The message above is Next 16.5.3. Same cause, new
words.
:::

## Do not move the directive up

The message says "or its parent". So the quick fix is to mark `app/page.tsx`.

That works, and it costs you the server.

| Directive on | What ships to the browser |
| --- | --- |
| `app/like-button.tsx` | one button |
| `app/page.tsx` | the page, the button, and every future import |

A page marked `'use client'` cannot `await` a database. It cannot read a file.
It cannot hold an API key.

Push the boundary **down** to the smallest thing that needs it.

## Pass server content as children

When a component needs state *and* server data, split it in two.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
import { Panel } from './panel';
import { Stats } from './stats';

export default function Page() {
  return (
    <main>
      <Panel title="Today">
        <Stats />
      </Panel>
    </main>
  );
}

// file: app/panel.tsx
'use client';

import { useState } from 'react';

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);

  return (
    <section>
      <button onClick={() => setOpen(!open)}>{title}</button>
      {open ? <div>{children}</div> : null}
    </section>
  );
}

// file: app/stats.tsx
export async function Stats() {
  const rows = await Promise.resolve(['9 signups', '4 refunds']);

  return (
    <ul>
      {rows.map((row) => (
        <li key={row}>{row}</li>
      ))}
    </ul>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><section><button>Today</button><div><ul><li>9 signups</li><li>4 refunds</li></ul></div></section></main></body></html>
```

### Example explained

- `Panel` is the client component. It holds the state.
- `Stats` is a server component. It awaited its data.
- The list is inside the panel in the HTML.
- `Stats` never entered the client bundle.

**The rule:** a client component may *render* a server component passed as
`children`. It may not *import* one.

## What can cross the boundary

Props are serialised on the way in. So they must be data, not behaviour.

| Prop | Crosses? |
| --- | --- |
| string, number, boolean, null | yes |
| array, plain object, `Map`, `Set`, `Date` | yes |
| JSX passed as `children` | yes |
| a function | **no** |
| a class instance | **no** |
| a `Symbol` | **no** |

Pass a function and you get a different error: *"Event handlers cannot be
passed to Client Component props"*.

## Why it works

Next builds **two module graphs** from one `app/` directory.

```text
server graph   starts at app/layout.tsx, follows every import
client graph   starts at each 'use client' file, follows every import
```

The directive is the only door between them.

That one fact explains the whole page:

- The error names an **import**, because graphs are built from imports.
- The directive is the first line, because the bundler needs it before the imports.
- Marking a page pulls in everything the page imports.
- `children` is not an import, so the child stays in the server graph.
- No type error exists, because both kinds of component have the same type.

A build is the only thing that can see an import graph. That is why your editor
stays quiet.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A hook in a file with no directive | the build fails with the error above | mark that file |
| `'use client'` on `app/page.tsx` to silence it | the whole page ships, server access is lost | mark the leaf instead |
| The directive placed after an import | ignored, same error | it must be line 1 |
| `'use client'` in every file | no effect, and the real boundary is hidden | mark the entry point only |
| `onSelect={handler}` passed from a server component | "Event handlers cannot be passed to Client Component props" | pass data, keep the handler inside |
| Importing a server component into a client component | it joins the client graph and breaks | pass it as `children` |
| Waiting for the editor to flag it | there is no type error | run `next build` |
| Reading "client" as browser-only | it renders on the server first | read it as "also sent to the browser" |

## Practice

<details><summary>Add a theme provider around the whole app, without making the whole app a client component.</summary>

A provider needs `useState`, so it must be a client component. The pages under
it must stay on the server.

```next-build
// file: app/layout.tsx
import { Theme } from './theme';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Theme>{children}</Theme>
      </body>
    </html>
  );
}

// file: app/theme.tsx
'use client';

import { createContext, useState } from 'react';

export const ThemeContext = createContext('light');

export function Theme({ children }: { children: React.ReactNode }) {
  const [theme] = useState('light');
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

// file: app/page.tsx
export default async function Page() {
  const orders = await Promise.resolve(4);
  return <p>{orders} orders today</p>;
}

// file: app/orders/[id]/page.tsx
export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <p>Order {id}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
└ ƒ /orders/[id]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Both pages are still server components. `/` is prerendered, and `/orders/[id]`
is server-rendered on demand.

Two choices make this work:

- **The layout is not marked.** Importing a client component is allowed. Only
  the other direction is a problem.
- **`children` is passed through.** `Theme` never imports what is inside it.

Times and worker counts show as `<time>` and `<workers>`. Those change on every
machine. The route list does not.

</details>

:::keypoints
- `'use client'` marks where the client bundle **starts**: that file plus everything it imports.
- In `app/`, a component is a server component unless a directive says otherwise.
- The error names the **import**, on line 1, and only a build reports it.
- "Mark the parent" is the message's advice and usually the wrong fix.
- Mark the smallest leaf. Pass server content in as `children`.
- A client component may render a server component as `children`, never import one.
- Props are serialised, so functions and class instances cannot cross.
- "Client" means also sent to the browser. It still renders on the server first.
:::
