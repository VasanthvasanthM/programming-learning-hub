---
title: Request deduplication
description: Why two components can ask for the same data without querying twice, what React's cache wrapper really covers, and the boundary where the deduplication stops.
kind: lesson
track: nextjs
block: C · Data
order: 32
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Wrap a data function in cache() from React and every component in one page tree can call it while it runs once. That removes the need to thread props through components that do not use the data. A layout and its page do not share it."
faq:
  - question: Does fetch dedupe on its own?
    answer: Identical fetch calls within one render are deduplicated by Next. Your own database functions are not, which is what cache() is for.
  - question: How long does the cache last?
    answer: One render. It is a per-request memo, not shared storage, so no two users ever see each other's data.
  - question: Can I just pass the data down as props instead?
    answer: Yes, and often you should. cache() earns its place when passing props would mean threading them through components that do not use the data.
  - question: Is this the same as 'use cache'?
    answer: No. cache() dedupes within one render. 'use cache' persists a result between requests, which is a different problem with a different risk.
---

Wrap a data function in `cache()` and it runs **once per render**, however many
components ask for it.

:::syntax
```tsx
import { cache } from 'react';

export const getSettings = cache(async () => {
  return db.settings.find();
});
```

Wrap the function where it is defined, not where it is called.
:::

## Example

Two calls to a cached function, two to an uncached one. The `console.log`
lines in the build output are the proof.

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
import { cache } from 'react';

export const getSettings = cache(async () => {
  console.log('getSettings ran');
  return { theme: 'dark' };
});

export async function getPlain() {
  console.log('getPlain ran');
  return { theme: 'light' };
}

// file: app/page.tsx
import { getSettings, getPlain } from './db';

export default async function Page() {
  const a = await getSettings();
  const b = await getSettings();
  const c = await getPlain();
  const d = await getPlain();
  return <p>{a.theme} {b.theme} {c.theme} {d.theme}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getSettings ran
getPlain ran
getPlain ran
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

### Example explained

- `getSettings` was called twice and the log shows it **once**.
- `getPlain` was called twice and the log shows it **twice**.
- Both returned the right value. Deduplication is invisible to the caller.
- Same page, same build. The only difference is `cache()`.

On this page you will learn:

- what `cache()` deduplicates
- how far the deduplication reaches
- where it stops, measured rather than assumed
- how it differs from a persistent cache

## It spans the component tree

This is the useful part. Two sibling components, neither aware of the other,
one query.

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
import { cache } from 'react';

export const getUser = cache(async (id: number) => {
  console.log('getUser ' + id);
  return { id, name: 'Ada' };
});

// file: app/page.tsx
import { Header } from './header';
import { Sidebar } from './sidebar';

export default function Page() {
  return (
    <main>
      <Header />
      <Sidebar />
    </main>
  );
}

// file: app/header.tsx
import { getUser } from './db';

export async function Header() {
  const user = await getUser(1);
  return <header>{user.name}</header>;
}

// file: app/sidebar.tsx
import { getUser } from './db';

export async function Sidebar() {
  const user = await getUser(1);
  return <aside>{user.name}</aside>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getUser 1
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

One line. `Header` and `Sidebar` both asked, and neither had to be given the
user as a prop.

That is the pattern this feature exists for.

## Where it stops

A layout and its page do **not** share the memo.

```next-build
// file: app/layout.tsx
import { getUser } from './db';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser(1);

  return (
    <html lang="en">
      <body>
        <header>{user.name}</header>
        {children}
      </body>
    </html>
  );
}

// file: app/db.ts
import { cache } from 'react';

export const getUser = cache(async (id: number) => {
  console.log('getUser ' + id);
  return { id, name: 'Ada' };
});

// file: app/page.tsx
import { getUser } from './db';

export default async function Page() {
  const user = await getUser(1);
  return <p>Signed in as {user.name}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getUser 1
getUser 1
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

### Example explained

- Same cached function, same argument, **two** log lines.
- The layout and the page are rendered as separate units, so each gets its own
  memo.
- Inside either one, deduplication still works, as the previous example shows.

:::warning
Most guides describe `cache()` as deduplicating "across your app". On
Next 16.5.3 it deduplicates across a **page tree**, and a layout is not part of
its page's tree. If a layout and a page both need the same record, expect two
queries.
:::

## What is deduplicated

| Call | Deduplicated |
| --- | --- |
| Two identical `fetch()` calls in one render | yes, by Next |
| Two `cache()` calls in one component | yes |
| Two `cache()` calls in sibling components | yes |
| The same call in a layout and its page | **no** |
| A plain `async` function, called twice | no |
| The same call in a later request | no, by design |

The **arguments** are the key. `getUser(1)` and `getUser(2)` are separate
entries; `getUser(1)` twice is one.

## Not a persistent cache

`cache()` lives for one render. It is a memo, not storage.

| | `cache()` | `'use cache'` |
| --- | --- | --- |
| Scope | one render | between requests |
| Shared between users | never | yes |
| Risk if misused | none | serving one user's data to another |
| Cleared by | finishing the render | revalidation |

So `cache()` is always safe for per-user data. A persistent cache is not.

## Why it works

`cache()` gives the function a memo keyed on its arguments, stored in the
render that is currently running.

```text
1. first call   -> run the function, store the promise
2. later calls  -> return the stored promise
3. render ends  -> the store is discarded
```

Which explains every row of the table:

- **The arguments are the key**, so different arguments do not share an entry.
- **A promise is stored, not a value**, so two callers during one in-flight
  request wait on the same one.
- **Nothing leaks between users**, because the store belongs to the render.
- **A layout is its own render**, so it has its own store.
- **It must wrap the definition.** Wrapping at the call site builds a new memo
  every time and caches nothing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `cache(fn)` called inside a component | a new memo each render, no deduplication | wrap it where it is defined |
| Expecting a layout and page to share one call | two queries, as measured above | fetch in one of them and pass it down |
| Expecting it to last between requests | every request runs the function | that is `'use cache'` |
| Caching a function that takes an object | the key compares by identity and misses | pass primitives |
| Threading props only to avoid a second query | needless coupling | `cache()` the function |
| Assuming your ORM dedupes | most do not within a render | wrap your own helpers |

## Practice

<details><summary>Let two unrelated components show the same user, with one query.</summary>

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
import { cache } from 'react';

export const getUser = cache(async (id: number) => {
  console.log('getUser ' + id);
  return { id, name: 'Ada', unread: 2 };
});

// file: app/page.tsx
import { Avatar } from './avatar';
import { Inbox } from './inbox';

export default function Page() {
  return (
    <main>
      <Avatar />
      <Inbox />
    </main>
  );
}

// file: app/avatar.tsx
import { getUser } from './db';

export async function Avatar() {
  const user = await getUser(1);
  return <span>{user.name}</span>;
}

// file: app/inbox.tsx
import { getUser } from './db';

export async function Inbox() {
  const user = await getUser(1);
  return <span>{user.unread} unread</span>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getUser 1
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

Both components are in the page tree, so one query serves both. Move either
one into `app/layout.tsx` and the log gains a second line.

</details>

:::keypoints
- `cache()` from React makes a function run once per render, whatever calls it.
- The arguments are the cache key.
- It spans a page's component tree, so siblings share one query.
- It does **not** span a layout and its page: that is two renders, measured.
- Identical `fetch()` calls are already deduplicated by Next.
- Wrap the definition, never the call site.
:::
