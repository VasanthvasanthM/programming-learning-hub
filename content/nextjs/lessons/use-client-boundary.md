---
title: The 'use client' boundary
description: Why Next.js rejects useState in a server component, what the 'use client' directive really marks, and how to keep one client wrapper from swallowing your whole app.
kind: lesson
track: nextjs
block: B · Components
order: 10
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "'use client' marks where the client bundle STARTS. That file and everything it imports are sent to the browser. A server component cannot call useState because it never gets there, so the fix is to mark the smallest leaf that needs state — not the page above it."
faq:
  - question: Does 'use client' mean the component only runs in the browser?
    answer: No. A client component is still rendered on the server for the initial HTML. It then runs again in the browser to attach its event handlers. "Client" means it is sent to the browser, not that the server skips it.
  - question: Do I need 'use client' in every file that uses a hook?
    answer: Only in the file that starts the boundary. Every module it imports is already in the client bundle, so adding the directive again changes nothing. It is harmless, and it is noise.
  - question: Why not put 'use client' at the top of app/page.tsx and be done?
    answer: Because the whole page and everything it imports then ship to the browser. You lose server-only data access, and the bundle grows with every import you add later.
  - question: Can a client component render a server component?
    answer: Yes, as children. A server component passed in as children is rendered on the server and arrives as finished output. A client component cannot import one directly.
  - question: Why does my error message differ from the one on this page?
    answer: Next rewords this diagnostic between versions. This page was checked against Next.js 16.5.3. Older guides quote the Next 13 and 14 wording, which mentioned parents marked with 'use client'.
---

`'use client'` marks where the **client bundle starts**. It is a boundary, not
a label on one file.

Everything that file imports goes to the browser with it.

:::syntax
```tsx
'use client';   // the FIRST line of the file, before every import

import { useState } from 'react';
```

One string, at the top. Not in the middle, not after an import.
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

The page is a server component. It awaits data and sends HTML.

The button is a client component. Its markup is in that HTML too, with the
initial `3` already filled in.

On this page you will learn:

- what the directive marks, and what "client" actually means
- the exact error Next gives when a hook is on the wrong side
- why moving the directive upwards is the wrong fix
- which props can cross the boundary and which cannot

:::note
`<!-- -->` is React's separator between two adjacent text nodes. It is really
in the HTML, on every React server render, and hydration needs it.
:::

## What the directive marks

| | Server component (the default) | Client component |
| --- | --- | --- |
| Where it renders | server only | server, then again in the browser |
| Sent to the browser | no | yes, as JavaScript |
| `useState`, `useEffect` | no | yes |
| `onClick` and friends | no | yes |
| `await` a database or a file | yes | no |
| Needs the directive | no | yes, on the file that starts the boundary |

In `app/`, a component is a **server component unless something says
otherwise**. That is the opposite of every React tutorial written before 2023,
and it is the single assumption worth changing.

## The error

Here is the same project with the directive removed.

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

Read the **import trace** from the bottom up. It names the chain, and the file
at the top is the one to mark.

Three things in that message are worth noticing:

- It blames the **import**, on line 1, not the `useState` call below it.
- It says "or its parent", which is where the bad fix comes from.
- It appears at **build** time. Nothing warns you while you type.

:::warning
Most search results quote an older wording: *"You're importing a component
that needs useState. It only works in a Client Component but none of its
parents are marked with 'use client'."* That was Next 13 and 14. The message
above is Next 16.5.3, captured from a real build. Same cause, new words.
:::

## Do not move the directive upwards

The message says "or its parent", so the quick fix is to put `'use client'` at
the top of `app/page.tsx`.

That works, and it costs you the server.

| Directive on | What ships to the browser |
| --- | --- |
| `app/like-button.tsx` | one button |
| `app/page.tsx` | the page, the button, and every future import |

A page marked `'use client'` cannot `await` a database. It cannot read a file.
It cannot keep an API key.

Push the boundary **down** to the smallest thing that needs it. When a
component needs both state and server data, pass the server part in as
`children`.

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

`Panel` holds the state. `Stats` awaited its data on the server. The list is
inside the panel in the HTML, and `Stats` never entered the client bundle.

The rule it follows: a client component may **render** a server component
passed as `children`. It may not **import** one.

## What can cross the boundary

Props going from a server component into a client component are serialised.
So they have to be data, not behaviour.

| Prop | Crosses? |
| --- | --- |
| string, number, boolean, null | yes |
| array, plain object, `Map`, `Set`, `Date` | yes |
| JSX passed as `children` | yes |
| a function | **no** |
| a class instance | **no** |
| a `Symbol` | **no** |

Passing a function gives you a different error — *"Event handlers cannot be
passed to Client Component props"* — and the same cause: it tried to cross.

## Why it works

Next builds **two module graphs** from the same `app/` directory.

```text
server graph   every file, starting at app/layout.tsx
client graph   every file reachable from a 'use client' file
```

The directive is the only door between them. Importing a hook into the server
graph is what the build rejects, so the error is about an **import**, not
about a call.

That explains every behaviour on this page:

- **The directive is at the top of the file.** The bundler reads it before any
  import, because it has to know which graph the file belongs to.
- **Marking an already-marked file does nothing.** It is already in the client
  graph; a second door into the same room is just a door.
- **Marking the page pulls everything in.** The graph follows imports, and the
  page imports the rest of your app.
- **`children` is different.** It is not an import. The server renders the
  child and passes finished output, so the child never joins the client graph.

The boundary is therefore an **import-graph** fact, not a runtime one. That is
why a build catches it and typing does not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A hook in a file with no directive | the build fails with the import error above | mark that file, not its parent |
| `'use client'` on `app/page.tsx` to silence it | builds fine, ships the whole page, loses server data access | move the directive down to the leaf |
| The directive after an import | ignored, and the same error returns | it must be the first line in the file |
| `'use client'` repeated in every file | no effect, and it hides where the real boundary is | mark the entry point only |
| Passing `onSelect={handler}` from a server component | "Event handlers cannot be passed to Client Component props" | pass data; keep the handler inside the client component |
| Importing a server component into a client component | it joins the client graph and its server code breaks | pass it as `children` instead |
| Expecting the editor to flag it | there is no type error; a server component and a client component have the same type | run `next build` |
| Assuming "client" means browser-only | it also renders on the server for the initial HTML | treat `'use client'` as "also sent to the browser" |

## Practice

<details><summary>Put a theme provider around the whole app without making the whole app a client component.</summary>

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
  Generating static pages using <workers> workers (0/3) ...
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
└ ƒ /orders/[id]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

It builds, and both pages are still server components — `/` is prerendered and
`/orders/[id]` is server-rendered on demand.

Two choices make this work:

- **The layout is not marked.** It imports `Theme` and renders it, which is
  allowed; importing is only a problem in the other direction.
- **`children` is passed through, not imported.** `Theme` never learns what is
  inside it, so nothing under it joins the client graph.

Durations and worker counts are masked above: they are this machine's, not the
example's. The route list is not masked, because that is the claim.

</details>

:::keypoints
- `'use client'` marks where the client bundle **starts** — that file and everything it imports.
- In `app/`, a component is a server component unless a directive says otherwise.
- The error names the **import**, on line 1, and appears at build time only.
- "Mark the parent" is the message's advice and usually the wrong fix.
- Push the boundary to the smallest leaf; pass server content in as `children`.
- A client component may render a server component as `children`, never import one.
- Props crossing the boundary are serialised, so functions and class instances cannot cross.
- "Client" means also sent to the browser — it is still rendered on the server first.
:::
