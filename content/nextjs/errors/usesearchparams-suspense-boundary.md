---
title: useSearchParams should be wrapped in a suspense boundary
description: Why reading the query string in a client component breaks the build, what Next needs a fallback for, and the two ways to stop it happening.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A client component calling useSearchParams cannot be prerendered, because the query string is not known at build time. Next needs something to put in its place, so the component must sit inside a Suspense boundary with a fallback."
related:
  - route-couldnt-be-rendered-statically
  - hydration-mismatch
faq:
  - question: Why does Next need a boundary?
    answer: It prerenders the page without a query string. The component that reads the query cannot be part of that HTML, so Next needs a fallback to render there instead.
  - question: Can I avoid the hook instead?
    answer: Often yes. A page.tsx receives searchParams as a prop, and reading it there needs no hook and no boundary at all.
  - question: Does the boundary have to be in the same file?
    answer: No. It needs to be anywhere above the component in the tree, so a layout can hold it for every page below.
  - question: Will making the route dynamic fix it?
    answer: Yes, exporting dynamic = 'force-dynamic' stops the prerender attempt. It also gives up static rendering for the whole route, so a boundary is usually better.
---

A client component read the query string, and Next had nothing to prerender in
its place.

```text
⨯ useSearchParams() should be wrapped in a suspense boundary at page "/".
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

// file: app/page.tsx
import { Sort } from './sort';

export default function Page() {
  return (
    <main>
      <h1>Results</h1>
      <Sort />
    </main>
  );
}

// file: app/sort.tsx
'use client';

import { useSearchParams } from 'next/navigation';

export function Sort() {
  const params = useSearchParams();
  return <p>Sorted by {params.get('sort') ?? 'relevance'}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
⨯ useSearchParams() should be wrapped in a suspense boundary at page "/". Read more: https://nextjs.org/docs/messages/missing-suspense-with-csr-bailout
Error occurred prerendering page "/". Read more: https://nextjs.org/docs/messages/prerender-error
Export encountered an error on /page: /, exiting the build.
```

### How to read it

| Part | What it tells you |
| --- | --- |
| `useSearchParams()` | the hook that cannot be prerendered |
| `at page "/"` | the route, not the component file |
| `Compiled successfully` above | this is not a compile error |
| `missing-suspense-with-csr-bailout` | Next's own name for this case |

It names the **page**, not `sort.tsx`. On a large page that is the first thing
to work out: find the client component below it that reads the query.

## Fix 1 — wrap it

```tsx
// app/page.tsx
import { Suspense } from 'react';
import { Sort } from './sort';

export default function Page() {
  return (
    <main>
      <h1>Results</h1>
      <Suspense fallback={<p>Sorted by relevance</p>}>
        <Sort />
      </Suspense>
    </main>
  );
}
```

The heading is prerendered, the fallback stands in for the sort line, and the
real value appears once the browser has the URL.

Make the fallback the same shape as the real content. A one-line fallback for a
one-line component avoids a visible jump.

## Fix 2 — do not use the hook

A `page.tsx` is given `searchParams` directly. No hook, no boundary, and the
value is available on the server:

```tsx
// app/page.tsx
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  const { sort } = await searchParams;

  return (
    <main>
      <h1>Results</h1>
      <p>Sorted by {sort ?? 'relevance'}</p>
    </main>
  );
}
```

This makes the route dynamic, which is the honest cost of needing the query.

| Approach | Route stays static | Needs a boundary |
| --- | --- | --- |
| `<Suspense>` around the hook | yes | yes |
| `searchParams` prop in the page | no | no |
| `dynamic = 'force-dynamic'` | no | no |

## Why it happens

Next prerenders the page at build time, with no request and therefore no query
string.

```text
1. prerender / at build time
2. reach a component that calls useSearchParams()
3. there is no query string to give it
4. look for a fallback to render instead
5. find none -> fail the build
```

So the boundary is not a formality. It is the thing Next renders in place of a
component it cannot yet render.

That also explains why making the route dynamic works: there is no prerender
attempt, so step 1 never happens.

:::note
The same rule covers any client hook that needs the request. `useSearchParams`
is simply the one almost everybody reaches for, usually to read a filter or a
page number that the page's own `searchParams` prop would have supplied.
:::

:::warning
This error appears at **build** time only. `next dev` renders on demand, where
the query always exists, so a page can look finished for weeks and fail on the
first deployment.
:::
