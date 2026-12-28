---
title: Composition patterns
description: The three arrangements that keep a client wrapper from pulling your whole app into the browser, including providers, interactive shells and third-party components.
kind: lesson
track: nextjs
block: B · Components
order: 23
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Pass server components into client components as children. The server renders the child and sends finished output, so a provider or an interactive shell can wrap your whole app without any of it joining the client bundle."
faq:
  - question: Why can a client component render a server component as children?
    answer: Because children arrive as already-rendered output, not as code. The client component only places it. Importing one directly would pull its code into the browser bundle.
  - question: Where do I put a context provider?
    answer: In its own client file, then wrap children with it in the root layout. The layout stays a server component and everything inside it does too.
  - question: How do I use a library that has no 'use client' directive?
    answer: Wrap it. Make a small client file that imports the component and re-exports it, then import your wrapper instead.
  - question: Does this make the provider pattern free?
    answer: The provider itself still ships, and it is usually tiny. What stays on the server is everything it wraps, which is the part that would have been expensive.
---

One rule produces every pattern on this page:

> A client component may **render** a server component passed as `children`.
> It may not **import** one.

## Example

A client `Tabs` shell, a client provider, and a server component inside both.

```next
// file: app/layout.tsx
import { Providers } from './providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

// file: app/providers.tsx
'use client';

import { createContext, useState } from 'react';

export const ThemeContext = createContext('light');

export function Providers({ children }: { children: React.ReactNode }) {
  const [theme] = useState('light');
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

// file: app/page.tsx
import { Tabs } from './tabs';
import { Invoice } from './invoice';

export default function Page() {
  return (
    <Tabs labels={['Latest', 'Archive']}>
      <Invoice id={12} />
    </Tabs>
  );
}

// file: app/tabs.tsx
'use client';

import { useState } from 'react';

export function Tabs({ labels, children }: { labels: string[]; children: React.ReactNode }) {
  const [active, setActive] = useState(0);

  return (
    <section>
      {labels.map((label, i) => (
        <button key={label} onClick={() => setActive(i)}>
          {label}
        </button>
      ))}
      <div>{active === 0 ? children : <p>Nothing archived</p>}</div>
    </section>
  );
}

// file: app/invoice.tsx
export async function Invoice({ id }: { id: number }) {
  const total = await Promise.resolve('42.00');
  return <p>Invoice {id}: {total}</p>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><section><button>Latest</button><button>Archive</button><div><p>Invoice <!-- -->12<!-- -->: <!-- -->42.00</p></div></section></body></html>
```

### Example explained

- `Providers` and `Tabs` are client components. Both hold state.
- `Invoice` is a server component. It awaited its total.
- The invoice is nested inside the tab panel in the HTML.
- `page.tsx` is still a server component, and it is the one that imports both.

The page is the **composer**. That is the trick.

On this page you will learn:

- the children pattern and why it works
- where a context provider belongs
- how to wrap a third-party component
- which part of the tree each choice ships

## Pattern 1 — the interactive shell

A client component owns the interaction. The content stays on the server.

```text
page.tsx (server)
  └── Tabs (client)        state, buttons
        └── Invoice (server)   data, no JavaScript
```

The server component is passed in, never imported by `Tabs`.

| Written in `page.tsx` | Result |
| --- | --- |
| `<Tabs><Invoice /></Tabs>` | works; `Invoice` stays on the server |
| `import { Invoice }` inside `tabs.tsx` | `Invoice` joins the client bundle |

## Pattern 2 — the provider

Providers need state, so they are client components. Keep them in their own
file and wrap `children` in the layout.

```tsx
// app/providers.tsx
'use client';

export function Providers({ children }: { children: React.ReactNode }) {
  return <ThemeContext value="light">{children}</ThemeContext>;
}
```

```tsx
// app/layout.tsx  — still a server component
import { Providers } from './providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

:::note
The layout **imports** `Providers`. That is allowed: a server component may
import a client component. The rule only forbids the opposite direction.
:::

## Pattern 3 — the third-party wrapper

Many libraries use hooks and ship no `'use client'` directive. Importing one
into a server component fails the build.

Wrap it once:

```tsx
// app/carousel.tsx
'use client';

export { Carousel } from 'some-carousel-library';
```

Then import your wrapper instead of the library. One file carries the
directive, and the rest of your app does not need to know.

| Situation | Fix |
| --- | --- |
| Library has `'use client'` | import it directly |
| Library uses hooks, no directive | re-export it from a client file |
| Library is server-safe | no wrapper needed |

## Why it works

`children` is a **prop that has already been rendered**.

```text
import  ->  the module joins the importer's graph
children ->  the server renders it, and output is passed
```

So the direction of the import decides everything:

- **Server importing client** is fine. The server renders a placeholder and
  Next sends the client module's reference.
- **Client importing server** is not. The server module would have to run in
  the browser.
- **Children sidestep both.** The server renders the child first, so there is
  no module to move.

The page is always the composer, because the page is a server component and
can import either kind.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Importing a server component into a client file | it joins the client bundle | pass it as `children` |
| `'use client'` on the root layout to add a provider | the whole app ships | put the provider in its own file |
| A provider defined inline in the layout | the layout becomes a client component | separate file |
| Importing a hook-based library in a page | the boundary error | re-export it from a client file |
| Passing a server component via a prop other than `children` | works, and is easy to miss | any JSX prop is fine; a function prop is not |
| Wrapping every library "just in case" | needless client files | wrap only what the build rejects |

## Practice

<details><summary>Put a collapsible panel around server-rendered rows, inside a provider.</summary>

```next
// file: app/layout.tsx
import { Providers } from './providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

// file: app/providers.tsx
'use client';

import { createContext, useState } from 'react';

export const LocaleContext = createContext('en');

export function Providers({ children }: { children: React.ReactNode }) {
  const [locale] = useState('en');
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

// file: app/page.tsx
import { Collapsible } from './collapsible';
import { Rows } from './rows';

export default function Page() {
  return (
    <Collapsible title="Orders">
      <Rows />
    </Collapsible>
  );
}

// file: app/collapsible.tsx
'use client';

import { useState } from 'react';

export function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);

  return (
    <section>
      <button onClick={() => setOpen(!open)}>{title}</button>
      {open ? children : null}
    </section>
  );
}

// file: app/rows.tsx
export async function Rows() {
  const rows = await Promise.resolve(['#1 Socks', '#2 Hat']);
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
<!DOCTYPE html><html lang="en"><head></head><body><section><button>Orders</button><ul><li>#1 Socks</li><li>#2 Hat</li></ul></section></body></html>
```

Three client files would have been one too many. `providers.tsx` and
`collapsible.tsx` ship; `rows.tsx` does not, because nothing imports it into
the client graph.

</details>

:::keypoints
- A client component may render a server component as `children`, never import one.
- A server component may import a client component freely.
- Keep providers in their own client file and wrap `children` in the layout.
- Re-export a hook-based library from a client file to use it anywhere.
- The page is the composer: it can import both kinds.
- What you pass as `children` has already been rendered.
:::
