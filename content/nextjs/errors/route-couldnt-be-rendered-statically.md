---
title: Route couldn't be rendered statically
description: Why a page with dynamic set to error fails the build when it reads cookies, what the Next 16 wording looks like, and the three ways to resolve it.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "The route exports dynamic = 'error', which asks Next to fail rather than fall back to per-request rendering. Something in it then used a request API such as cookies(), so the build stops and names both the route and the API."
related:
  - usesearchparams-suspense-boundary
  - hydration-mismatch
faq:
  - question: Does this error appear without dynamic = 'error'?
    answer: No. Without it, Next quietly marks the route dynamic instead and the build succeeds. The export is what turns the fallback into a failure.
  - question: Will a Suspense boundary fix it?
    answer: No. A boundary changes how much of the page waits, not whether the request was used. The build fails with the identical message, which is measured on this page.
  - question: Which APIs trigger it?
    answer: cookies(), headers(), connection(), searchParams, and a fetch with cache set to no-store. Any one of them needs the request.
  - question: Is this the same as the old "Dynamic server usage" error?
    answer: It is the same cause. The wording changed: older guides quote "Dynamic server usage: Route couldn't be rendered statically", and Next 16.5.3 names the route and the API instead.
---

The route asked to stay static and then read the request.

```text
Error: Route / with `dynamic = "error"` couldn't be rendered statically
because it used `cookies()`.
```

`dynamic = 'error'` means **fail instead of falling back**. Without it, Next
would have marked the route dynamic and moved on.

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
import { cookies } from 'next/headers';

export const dynamic = 'error';

export default async function Page() {
  const store = await cookies();
  return <p>{store.get('theme')?.value ?? 'default'}</p>;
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
Error: Route / with `dynamic = "error"` couldn't be rendered statically because it used `cookies()`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering
Export encountered an error on /page: /, exiting the build.
```

### How to read it

| Part | What it tells you |
| --- | --- |
| `Route /` | which route failed |
| `with dynamic = "error"` | the export that turned a fallback into a failure |
| `used cookies()` | the exact API that needed the request |
| `Compiled successfully` above it | this is not a compile error |

Note that it compiled. This happens during prerendering, so `next dev` can look
perfectly healthy.

## A Suspense boundary does not fix it

This is the assumption worth testing, because it sounds plausible: wrap the
cookie-reading part in a boundary and let only that part be dynamic.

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
import { Suspense } from 'react';
import { Theme } from './theme';

export const dynamic = 'error';

export default function Page() {
  return (
    <main>
      <h1>Shop</h1>
      <Suspense fallback={<p>…</p>}>
        <Theme />
      </Suspense>
    </main>
  );
}

// file: app/theme.tsx
import { cookies } from 'next/headers';

export async function Theme() {
  const store = await cookies();
  return <p>{store.get('theme')?.value ?? 'default'}</p>;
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
Error: Route / with `dynamic = "error"` couldn't be rendered statically because it used `cookies()`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering
Export encountered an error on /page: /, exiting the build.
```

The identical message. The boundary moved the waiting, not the requirement.

## The three fixes

| Fix | When it is right |
| --- | --- |
| Delete `export const dynamic = 'error'` | the route genuinely needs the request |
| Remove the request API | the value was not really needed |
| Move the API out of this route | a child route or a client component can read it |

### 1. The route is meant to be dynamic

Delete the export. The route becomes `ƒ` in the table and renders per request,
which is what it was always going to do.

### 2. The value was not needed

A theme read from a cookie is often better handled in the browser, where it
costs nothing at build time:

```tsx
'use client';

import { useEffect, useState } from 'react';

export function Theme() {
  const [theme, setTheme] = useState('default');
  useEffect(() => {
    setTheme(document.cookie.includes('theme=dark') ? 'dark' : 'default');
  }, []);
  return <p>{theme}</p>;
}
```

The route stays static. The value arrives after hydration.

### 3. Move it to a different route

A dashboard that needs cookies can be its own route, leaving the marketing
pages static. `dynamic = 'error'` then protects exactly the routes you meant
to protect.

## Why the export exists at all

Without it, a route that starts reading cookies silently becomes dynamic. The
build still passes, the page still works, and your hosting bill changes.

```text
no export:          ○ /pricing   ->   ƒ /pricing   (silent)
dynamic = 'error':  the build fails instead
```

So the error is the feature. Put the export on routes that must stay static,
and let the build tell you when a shared component breaks that promise.

:::note
Most search results show this as **"Dynamic server usage: Route couldn't be
rendered statically"**. That was the older wording. Next 16.5.3 names the route
and the offending API instead, which is more useful and matches nothing you
will find quoted.
:::
