---
title: Search params
description: How a page reads the query string, why searchParams is a Promise that makes a route dynamic, and the pattern that keeps the rest of the page prerendered.
kind: lesson
track: nextjs
block: C · Data
order: 33
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A page receives searchParams as a Promise of the query string. Awaiting it makes the route dynamic, because the query is part of the request. Pass the unawaited promise to a child inside Suspense to keep the shell prerendered."
faq:
  - question: Why is searchParams a Promise?
    answer: So Next can start rendering before the query is read. Awaiting it is the moment the route becomes dynamic, and delaying that await is what lets the shell prerender.
  - question: Which pages receive searchParams?
    answer: Only page.tsx. Layouts do not get it, because a layout is shared across navigations that change the query.
  - question: What type are the values?
    answer: A string, or an array of strings when the key repeats, or undefined when it is absent. Always convert and validate before using them.
  - question: How do I read the query in a client component?
    answer: useSearchParams from next/navigation. It needs 'use client', and the component must sit inside a Suspense boundary.
---

A page receives `searchParams`: a **Promise** of the query string.

Awaiting it makes the route dynamic.

:::syntax
```tsx
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return <p>{q}</p>;
}
```

Only `page.tsx` receives it. Layouts do not.
:::

## Example

For the URL `/search?q=socks&page=2&tag=new&tag=sale`:

```next
// route: /search
// query: q=socks&page=2&tag=new&tag=sale
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/search/page.tsx
export default async function Search({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; tag?: string | string[] }>;
}) {
  const { q, page, tag } = await searchParams;
  const tags = Array.isArray(tag) ? tag : tag ? [tag] : [];

  return (
    <main>
      <p>q: {q ?? '(none)'}</p>
      <p>page: {page ?? '1'}</p>
      <p>tags: {tags.length}</p>
    </main>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><p>q: <!-- -->socks</p><p>page: <!-- -->2</p><p>tags: <!-- -->2</p></main></body></html>
```

### Example explained

- `q` and `page` arrived as **strings**. `page` is `"2"`, not `2`.
- `tag` appeared twice in the URL, so it arrived as an array of two.
- A key that is absent is `undefined`, which is why every read has a fallback.
- The single-or-array shape is why the `Array.isArray` line exists.

On this page you will learn:

- the shape of every value
- why reading it makes the route dynamic
- how to keep the rest of the page static
- how to read the query in a client component

## The value shapes

| In the URL | Arrives as |
| --- | --- |
| `?q=socks` | `'socks'` |
| `?tag=new&tag=sale` | `['new', 'sale']` |
| nothing | `undefined` |
| `?page=2` | `'2'`, a string |
| `?flag` | `''`, an empty string |

:::warning
A key can be a string **or** an array, depending on the URL a visitor typed.
Code that assumes a string will break on `?tag=a&tag=b`, and a visitor can
always send that.
:::

## Reading it makes the route dynamic

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}

// file: app/search/page.tsx
export default async function Search({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return <p>{q ?? 'nothing'}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (4/4) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
└ ƒ /search

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

`/` is static. `/search` is dynamic, because the query belongs to the request
and no build can know it.

## Keeping the shell static

Do not await it in the page. Pass the **promise** to a child inside a Suspense
boundary, and await it there.

```next
// route: /search
// query: q=socks
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/search/layout.tsx
import { Suspense } from 'react';

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <h1>Search</h1>
      <Suspense fallback={<p>Searching…</p>}>{children}</Suspense>
    </main>
  );
}

// file: app/search/page.tsx
import { Results } from './results';

export default function Search({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  return <Results query={searchParams} />;
}

// file: app/search/results.tsx
export async function Results({ query }: { query: Promise<{ q?: string }> }) {
  const { q } = await query;
  return <p>Results for {q ?? 'everything'}</p>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Search</h1><!--$?--><template id="B:0"></template><p>Searching…</p><!--/$--></main><script>[react hydration runtime]</script><div hidden id="S:0"><p>Results for <!-- -->socks</p></div><script>[react hydration runtime]</script></body></html>
```

### Example explained

- `page.tsx` is **not** `async`. It never awaits, so it never blocks.
- `<h1>Search</h1>` is in the first part of the stream.
- `Results` awaited the promise and arrived later, inside the boundary.
- A promise is a valid prop. Passing it is how you defer the await.

## In a client component

`useSearchParams` reads the query in the browser.

```tsx
'use client';

import { useSearchParams } from 'next/navigation';

export function Sort() {
  const params = useSearchParams();
  return <p>Sorted by {params.get('sort') ?? 'relevance'}</p>;
}
```

| | `searchParams` prop | `useSearchParams()` |
| --- | --- | --- |
| Where | `page.tsx` only | any client component |
| Type | `Promise<object>` | a `URLSearchParams` |
| Needs `'use client'` | no | yes |
| Needs a Suspense boundary | no | **yes** |

:::warning
A client component calling `useSearchParams` must sit inside a `<Suspense>`
boundary. Without one the build fails, because the component cannot be
prerendered and Next has nothing to show in its place.
:::

## Why it works

The query string is part of the request, and a build has no request.

```text
1. Next tries to prerender /search
2. the page awaits searchParams
3. there is no answer at build time
4. the route is marked dynamic
```

So the await is the trigger, not the prop:

- **Receiving the prop is free.** A page that never awaits it stays static.
- **Awaiting it opts in.** That is the exact line that makes the route dynamic.
- **The promise can be handed on.** Whoever awaits it is the part that waits,
  which is why passing it into a boundary keeps the shell prerendered.
- **Layouts never get it.** A layout survives a query change without
  re-rendering, so the value would be stale by design.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `searchParams.q` without `await` | you hold a Promise, not the value | `await searchParams` |
| Assuming a value is a string | `?tag=a&tag=b` gives an array | check with `Array.isArray` |
| Using `page` as a number | it is the string `'2'` | `Number(page)` and validate |
| Expecting `searchParams` in a layout | it is not passed there | read it in the page |
| `useSearchParams` with no Suspense boundary | the build fails | wrap the component |
| Awaiting in the page when a child could | the whole route waits | pass the promise down |

## Practice

<details><summary>Read a page number and a filter, with the shell still prerendered.</summary>

```next
// route: /orders
// query: status=open&page=3
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/orders/layout.tsx
import { Suspense } from 'react';

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <h1>Orders</h1>
      <Suspense fallback={<p>Loading orders…</p>}>{children}</Suspense>
    </main>
  );
}

// file: app/orders/page.tsx
import { List } from './list';

export default function Orders({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  return <List query={searchParams} />;
}

// file: app/orders/list.tsx
export async function List({
  query,
}: {
  query: Promise<{ status?: string; page?: string }>;
}) {
  const { status, page } = await query;
  const pageNumber = Number(page ?? '1');
  const safePage = Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1;

  return (
    <p>
      {status ?? 'all'} orders, page {safePage}
    </p>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Orders</h1><!--$?--><template id="B:0"></template><p>Loading orders…</p><!--/$--></main><script>[react hydration runtime]</script><div hidden id="S:0"><p>open<!-- --> orders, page <!-- -->3</p></div><script>[react hydration runtime]</script></body></html>
```

Three choices make this work:

- **The page is not `async`.** It hands the promise on and returns immediately.
- **The boundary is in the layout**, so the heading is in the first chunk.
- **`page` is validated.** A visitor can send `?page=banana`, and `Number`
  would give `NaN`.

</details>

:::keypoints
- `searchParams` is a `Promise` and only `page.tsx` receives it.
- Values are a string, an array of strings, or `undefined`.
- Awaiting it is what makes the route dynamic.
- Pass the promise into a `<Suspense>` boundary to keep the shell prerendered.
- `useSearchParams` reads it in a client component and requires a boundary.
- Every value comes from the visitor, so validate before use.
:::
