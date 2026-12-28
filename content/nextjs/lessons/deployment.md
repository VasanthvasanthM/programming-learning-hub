---
title: Deployment
description: What next build produces, which of the three output modes you need, and why a static export cannot serve half the features in this track.
kind: lesson
track: nextjs
block: E · Production
order: 55
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "next build produces a .next directory that next start serves. Set output to standalone for a self-contained server to copy into a container, or export for plain static files, which works only if no route needs a server."
faq:
  - question: What do I actually deploy?
    answer: The .next directory, package.json, node_modules and public. With output set to standalone, Next assembles a folder containing only what the server needs, and you copy that.
  - question: When can I use a static export?
    answer: Only when every route is static. No server actions, no route handlers, no dynamic rendering and no image optimiser. The build tells you if a route disqualifies you.
  - question: Do I need Node in production?
    answer: For anything with a dynamic route, a server action or a route handler, yes. A fully static export is just files and needs no runtime at all.
  - question: Why is my deployed page stale?
    answer: It was prerendered at build time. Either revalidate it or make it dynamic; redeploying is not a cache strategy.
---

`next build` produces a `.next` directory. `next start` serves it.

| Output mode | Produces | Needs a server |
| --- | --- | --- |
| default | `.next` for `next start` | yes |
| `standalone` | a self-contained server folder | yes |
| `export` | plain HTML, CSS and JS | **no** |

## What a normal build leaves you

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

// file: app/api/health/route.ts
export async function GET() {
  return Response.json({ ok: true });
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
└ ƒ /api/health

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

- `/` is `○`, so its HTML is already written and could be served by anything.
- `/api/health` is `ƒ`, so **something must run it** per request.
- One `ƒ` row is enough to rule out a static export.
- The route table is therefore your deployment checklist.

On this page you will learn:

- how to read the table as a hosting requirement
- what `standalone` is for
- when a static export is possible
- what makes a deployed page stale

## Reading the table as a requirement

| The table contains | You need |
| --- | --- |
| only `○` and `●` | a static file host |
| any `ƒ` | a Node server, or a platform that runs one |
| a route handler | the same |
| a server action | the same |
| `next/image` without a custom loader | the optimiser, so a server |

Check it before choosing a host, not after.

## Standalone, for containers

```ts
const nextConfig = {
  output: 'standalone',
};

export default nextConfig;
```

This writes `.next/standalone`, containing a small server and only the
`node_modules` it traced as needed.

| Without it | With it |
| --- | --- |
| Copy `.next`, `package.json`, `node_modules` | copy `.next/standalone` |
| `npm ci --omit=dev` in the image | nothing to install |
| A large image | a much smaller one |

Two things it does not copy, and you must:

```text
.next/static  ->  .next/standalone/.next/static
public        ->  .next/standalone/public
```

:::warning
Forgetting those two copies is the classic standalone bug. The server starts,
the HTML arrives, and every stylesheet, script and image 404s.
:::

## Static export, when you qualify

```ts
const nextConfig = {
  output: 'export',
};
```

This writes an `out` directory of plain files. The build fails if any route
needs a server.

| Works | Does not work |
| --- | --- |
| Static and `generateStaticParams` routes | dynamic routes |
| `next/link`, client components | server actions |
| Client-side data fetching | route handlers |
| Images with `unoptimized: true` | the image optimiser |
| Metadata | `cookies()` and `headers()` |

So a documentation site exports happily and an application does not. Check the
route table first: every row must be `○` or `●`.

## Why a deployed page is stale

The most common deployment surprise is not a failure. It is old data.

```text
build time   /prices is prerendered with today's prices
a month later   /prices still shows them
```

| Fix | Effect |
| --- | --- |
| `export const revalidate = 3600` | rebuilt at most hourly, still fast |
| `export const dynamic = 'force-dynamic'` | rendered per request |
| `revalidateTag` from a webhook | rebuilt when the data changes |
| Redeploying | works once, then the problem returns |

Redeploying to refresh content is the sign that a route needs `revalidate`.

## Why it works

A build is a **sorting** step: each route is put in one of two piles.

```text
can be rendered now  ->  HTML on disk
needs a request      ->  a function to run later
```

Everything above follows:

- **The table is the manifest.** It lists which pile each route landed in.
- **A static export is only the first pile.** If the second is not empty, the
  export cannot represent your app.
- **`standalone` packages the second pile.** It is the runner for the routes
  that need running, plus what they import.
- **Stale pages are the first pile working as designed.** They were rendered
  once, which is why they are fast.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Static export with a route handler | the build fails | remove it, or drop the export |
| `standalone` without copying `.next/static` | every asset 404s | copy it into the standalone folder |
| Choosing a host before reading the table | a `ƒ` route cannot be served | read it first |
| Redeploying to refresh content | the data goes stale again | add `revalidate` |
| `next build` without `next start` locally | problems appear in production first | run the production server once |
| Committing `.next` | a large, stale directory | build on the host |

## Practice

<details><summary>Decide what this app can be hosted on, and make the price page refresh hourly.</summary>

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

// file: app/prices/page.tsx
export const revalidate = 3600;

export default async function Prices() {
  const prices = await Promise.resolve({ basic: 9 });
  return <p>{prices.basic} a month</p>;
}

// file: app/docs/[slug]/page.tsx
export function generateStaticParams() {
  return [{ slug: 'install' }];
}

export default async function Doc({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <h1>{slug}</h1>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (5/5) in <time>
  Finalizing page optimization ...

Route (app)          Revalidate  Expire
┌ ○ /
├ ○ /_not-found
├   /docs/[slug]
│ └ ● /docs/install
└ ○ /prices                  1h      1y

○  (Static)  prerendered as static content
●  (SSG)     prerendered as static HTML (uses generateStaticParams)
```

Every row is `○` or `●`, so this one could be a static export — and the
`Revalidate` column shows `/prices` refreshing hourly, which an export would
not do. That is the trade: exporting gives up the refresh.

Add one route handler and the table gains an `ƒ`, and the decision changes.

</details>

:::keypoints
- `next build` writes `.next`; `next start` serves it.
- The route table is a hosting requirement: any `ƒ` row means a server.
- `output: 'standalone'` packages a self-contained server for a container.
- With standalone you must copy `.next/static` and `public` yourself.
- `output: 'export'` needs every route to be static.
- A stale deployed page needs `revalidate`, not a redeploy.
:::
