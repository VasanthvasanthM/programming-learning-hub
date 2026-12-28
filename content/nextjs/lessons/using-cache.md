---
title: The 'use cache' directive
description: How 'use cache' stores a result between requests, the flag it needs in Next 16, and the two columns the build prints to show you what it decided.
kind: lesson
track: nextjs
block: C · Data
order: 34
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "'use cache' marks a function or a whole file as cacheable between requests. Next stores the result, keyed on the arguments, and serves it until it is revalidated. It needs the cacheComponents flag turned on, or the build refuses it."
faq:
  - question: How is this different from cache() from React?
    answer: cache() lasts one render. 'use cache' lasts between requests and between users, so it is storage rather than a memo, and it must never hold per-user data.
  - question: Why does my build fail with "please enable the feature flag"?
    answer: Because 'use cache' is behind cacheComponents in Next 16.5.3. Add it to next.config and the same code builds.
  - question: What are the Revalidate and Expire columns?
    answer: The cache profile the route ended up with. Revalidate is when a refresh is triggered; Expire is when a stale entry stops being served. The default shows as 15m and 1y.
  - question: Can I cache a function that reads cookies?
    answer: No. A cached result is shared, so anything request-specific would leak between users. Read the request outside the cached function and pass what you need as an argument.
---

`'use cache'` stores a result **between requests**.

The arguments are the key, and the result is shared by everyone.

:::syntax
```tsx
async function getTotals() {
  'use cache';
  return db.totals.find();
}
```

First line of the function, or first line of the file to cache everything in it.
:::

## Example

```next-build
// flag: cacheComponents
// flag: partialPrefetching
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
async function getTotals() {
  'use cache';
  console.log('getTotals ran');
  return { orders: 12 };
}

export default async function Page() {
  const a = await getTotals();
  const b = await getTotals();
  return <p>{a.orders} and {b.orders} orders</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)
- Cache Components enabled
- Partial Prefetching enabled

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getTotals ran
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)      Revalidate  Expire
┌ ○ /                   15m      1y
└ ○ /_not-found

○  (Static)  prerendered as static content
```

### Example explained

- `getTotals` was called twice and the log shows it **once**.
- The banner lists the two flags the config turned on.
- `Revalidate 15m` and `Expire 1y` are the default cache profile.
- Those columns appear because something in the app is cached.

On this page you will learn:

- the flag it needs, and the error without it
- how it differs from `cache()`
- what the two columns mean
- what must never be cached

## It needs a flag

Without the config, the same code does not compile.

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
async function getTotals() {
  'use cache';
  return { orders: 12 };
}

export default async function Page() {
  const totals = await getTotals();
  return <p>{totals.orders} orders</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/page.tsx:2:3
Error: To use "use cache", please enable the feature flag `cacheComponents` in your Next.js config.

    Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage
  1 | async function getTotals() {
> 2 |   'use cache';
    |   ^^^^^^^^^^^
  3 |   return { orders: 12 };
  4 | }
  5 |

Ecmascript file had an error
```

The fix is in `next.config`:

```ts
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
```

:::warning
Turn on `cacheComponents` without `partialPrefetching` and the build prints a
long warning telling you to set it either way. Set both.
:::

## Against cache()

Two things with similar names and opposite scopes.

| | `cache()` from React | `'use cache'` |
| --- | --- | --- |
| Lasts | one render | between requests |
| Shared between users | never | **yes** |
| Purpose | avoid a second query in one render | avoid a query on most requests |
| Safe for per-user data | yes | **no** |
| Revalidated by | the render ending | time, or a tag |

The important row is "shared between users". A memo cannot leak; a cache can.

So the question to ask is not "is this slow" but "would I be happy for the next
visitor to see this exact result".

## What the columns mean

| Column | Meaning |
| --- | --- |
| Revalidate | after this long, the next request triggers a refresh |
| Expire | after this long, a stale entry is no longer served at all |

Between the two, Next serves the stale value and refreshes in the background.
That is why a cached page feels instant and still updates.

Set them with `cacheLife`:

```tsx
import { unstable_cacheLife as cacheLife } from 'next/cache';

async function getTotals() {
  'use cache';
  cacheLife('hours');
  return db.totals.find();
}
```

## What must never be cached

| Inside a cached function | Verdict |
| --- | --- |
| A query with no user in it | fine |
| `cookies()` or `headers()` | **never** |
| Anything keyed on the signed-in user | **never** |
| A public price list | fine |
| A per-user basket | **never** |

If you need a per-user value, read it outside and pass it in as an argument —
then it is part of the key, and two users get two entries.

## Why it works

The directive turns the function into a cache lookup keyed on its arguments.

```text
1. call getTotals(7)
2. look for an entry for those arguments
3. hit  -> return the stored value
   miss -> run the function, store the result
4. after Revalidate, refresh in the background
5. after Expire, stop serving the stale value
```

Which explains the rules:

- **Arguments are the key**, so anything that varies must be an argument rather
  than something read inside.
- **A request API inside would be invisible to the key**, which is why reading
  cookies in a cached function is refused.
- **The columns are per route**, because the route inherits the shortest
  profile of anything it cached.
- **It needs a flag** because the whole Cache Components model changes how
  routes are built, not just how one function behaves.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `cacheComponents` in the config | the build error above | add the flag |
| `cacheComponents` without `partialPrefetching` | a long build warning | set both |
| Caching a per-user lookup | one user sees another's data | pass the user id as an argument |
| Reading `cookies()` inside | refused, because the key cannot see it | read it outside and pass it in |
| Expecting `cache()` behaviour | that one lasts a render, not a day | they are different tools |
| Caching something that must be live | stale prices, stale stock | leave it uncached |

## Practice

<details><summary>Cache a public price list for an hour, keyed by currency.</summary>

```next-build
// flag: cacheComponents
// flag: partialPrefetching
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/prices.ts
export async function getPrices(currency: string) {
  'use cache';
  console.log('getPrices ' + currency);
  return { currency, basic: 9, pro: 29 };
}

// file: app/page.tsx
import { getPrices } from './prices';

export default async function Page() {
  const gbp = await getPrices('GBP');
  const usd = await getPrices('USD');
  const again = await getPrices('GBP');

  return (
    <p>
      {gbp.basic} {usd.basic} {again.basic}
    </p>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)
- Cache Components enabled
- Partial Prefetching enabled

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
getPrices GBP
getPrices USD
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)      Revalidate  Expire
┌ ○ /                   15m      1y
└ ○ /_not-found

○  (Static)  prerendered as static content
```

Three calls, two log lines. `GBP` and `USD` are separate entries because the
argument is part of the key, and the second `GBP` call was served from the
first one's result.

Nothing here is per-user, which is the test a cached function has to pass.

</details>

:::keypoints
- `'use cache'` stores a result between requests, keyed on the arguments.
- It needs `cacheComponents` in the config, and `partialPrefetching` beside it.
- `cache()` lasts one render; this lasts until it is revalidated.
- A cached result is shared between users, so per-user data must not go in it.
- `Revalidate` triggers a refresh; `Expire` stops the stale value being served.
- Anything that varies belongs in the arguments, not read inside.
:::
