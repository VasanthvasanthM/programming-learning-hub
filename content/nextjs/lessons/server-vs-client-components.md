---
title: Server and client components
description: What each kind of component can do, how to decide which one you need, and why starting every file on the server produces a smaller and simpler app.
kind: lesson
track: nextjs
block: B · Components
order: 11
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Server components run only on the server and send HTML. Client components are also sent to the browser, so they can use state and events. Start every file as a server component and mark only the files that genuinely need the browser."
faq:
  - question: How do I decide which one to use?
    answer: Ask what the component needs. State, events, effects or browser APIs mean client. Data access, secrets and heavy libraries mean server. Default to server.
  - question: Can a client component read from my database?
    answer: No. Its code is sent to the browser, so any credential in it would be public. Fetch on the server and pass the result down as props.
  - question: Does a client component skip server rendering?
    answer: No. It renders on the server for the initial HTML, then runs again in the browser to attach handlers. That second step is hydration.
  - question: Is a server component slower because it runs per request?
    answer: Usually the opposite. It sends finished HTML and no JavaScript, so the browser does less. Many of them are prerendered at build time anyway.
---

Both are React components. The difference is **where the code goes**.

| | Server component | Client component |
| --- | --- | --- |
| Code sent to the browser | no | yes |
| Can read a database or a secret | yes | no |
| Can use `useState`, `onClick` | no | yes |
| Can be `async` | yes | no |
| Default in `app/` | **yes** | only with `'use client'` |

## Example

One page, one of each.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Filter } from './filter';
import { Total } from './total';

export default function Page() {
  return (
    <main>
      <Total />
      <Filter />
    </main>
  );
}

// file: app/total.tsx
export async function Total() {
  const total = await Promise.resolve(1284);
  return <p>Total: {total}</p>;
}

// file: app/filter.tsx
'use client';

import { useState } from 'react';

export function Filter() {
  const [query, setQuery] = useState('');
  return (
    <input
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      placeholder="Filter"
    />
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><p>Total: <!-- -->1284</p><input placeholder="Filter" value=""/></main></body></html>
```

### Example explained

- `Total` is a server component. It awaited data and sent the number.
- `Filter` is a client component. Its `<input>` is in the HTML too.
- Note `value=""` — the initial state rendered on the server.
- The `onChange` handler is **not** in the HTML. It is attached in the browser.

On this page you will learn:

- what each kind can and cannot do
- how to decide in one question
- why "client" does not mean "browser only"
- what hydration actually does

## Deciding in one question

Ask what the component needs.

| It needs | Use |
| --- | --- |
| `useState`, `useReducer`, `useEffect` | client |
| `onClick`, `onChange`, any event | client |
| `window`, `localStorage`, a canvas | client |
| A browser-only library | client |
| To `await` a database or a file | server |
| An API key or a secret | server |
| A large parsing or formatting library | server |
| Nothing from the list above | **server** |

Most components need nothing from the list. Those stay on the server for free.

:::tip
Write the component first, with no directive. Add `'use client'` only when the
build tells you to. That way the boundary ends up where it is needed instead of
where you guessed.
:::

## Client does not mean browser only

A client component renders **twice**.

```text
1. on the server   -> HTML, so the page is visible immediately
2. in the browser  -> the same tree again, attaching handlers
```

Step 2 is **hydration**. It is why the input above appeared in the HTML with
`value=""` and still became interactive.

Two consequences:

- Code in a client component runs on the server too. `window` is undefined
  during that first render, so touching it at the top level crashes.
- A client component is not a performance escape hatch. It costs you the
  JavaScript download on top of the HTML.

## What the names cost you

| Choice | Bundle | Data access |
| --- | --- | --- |
| All server | smallest | direct |
| Server page, client leaves | small | direct, props down |
| `'use client'` on the page | largest | via an endpoint |

The middle row is the shape nearly every App Router page should have.

## Why it works

Next builds two module graphs, and a component's kind is decided by which
graph its file is in.

```text
server graph   app/layout.tsx and everything imported from it
client graph   every 'use client' file and everything imported from it
```

So the kind is a property of the **file**, not of the component:

- **One file, one kind.** Two components in the same file are both the same
  kind.
- **Imports inherit.** A plain helper imported by a client component joins the
  client graph.
- **The default is server.** Nothing has to be declared, which is why the
  smallest app ships no component JavaScript at all.

Props are the bridge, and props are serialised. That is the next lesson.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `'use client'` added "to be safe" | the file and its imports all ship | add it only when a build asks |
| Reading `window` at the top of a client component | it crashes during server rendering | read it inside an effect |
| Fetching from your own endpoint in a server component | a pointless network hop | query the data directly |
| Expecting a client component to skip the server | it renders there first | that is hydration |
| A database call in a client component | there is no database in a browser | fetch on the server, pass props |
| Marking a whole layout to add one button | the layout and its tree ship | mark the button |

## Practice

<details><summary>Build a product row where only the expand toggle is a client component.</summary>

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Details } from './details';

export default async function Page() {
  const product = await Promise.resolve({ name: 'Socks', price: '4.00', stock: 12 });

  return (
    <article>
      <h1>{product.name}</h1>
      <p>{product.price}</p>
      <Details stock={product.stock} />
    </article>
  );
}

// file: app/details.tsx
'use client';

import { useState } from 'react';

export function Details({ stock }: { stock: number }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button onClick={() => setOpen(!open)}>Stock</button>
      {open ? <p>{stock} left</p> : null}
    </div>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><article><h1>Socks</h1><p>4.00</p><div><button>Stock</button></div></article></body></html>
```

The name and price are server-rendered text with no JavaScript behind them.
Only `details.tsx` reaches the browser, and it receives `stock` as a number.

</details>

:::keypoints
- Server components run only on the server and send HTML.
- Client components are sent to the browser as well, so they can use state and events.
- The kind belongs to the **file**, and imports inherit it.
- Default to server; add `'use client'` when a build tells you to.
- A client component still renders on the server first, then hydrates.
- Fetch on the server and pass the result down as props.
:::
