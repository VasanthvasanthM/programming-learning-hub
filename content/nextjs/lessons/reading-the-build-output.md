---
title: Reading the build output
description: What every marker in the Next.js route table means, which numbers are worth acting on, and how to catch a route that turned dynamic by accident.
kind: lesson
track: nextjs
block: E · Production
order: 50
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "The route table printed by next build lists every route your file tree produced and how each one will be rendered. The markers are the report: a circle is prerendered, a filled circle came from generateStaticParams, and the f-shape runs per request."
faq:
  - question: Where do the route names come from?
    answer: Your folders. The table is the router's own view of app/, which makes it the quickest way to check that a path you expected really exists.
  - question: Why is a route I never wrote in the list?
    answer: /_not-found is Next's default 404 route. Every app has one whether or not you added app/not-found.tsx.
  - question: What are the Revalidate and Expire columns?
    answer: They appear when a route exports revalidate. Revalidate is how long the cached render is served before a refresh, and Expire is the hard limit.
  - question: Does the table show bundle sizes?
    answer: Not in Next 16.5.3. The First Load JS column that older guides show was removed, so size is checked with the bundle analyser instead.
---

`next build` prints a table of every route your `app/` folder produced.

It is the router's own view of your file tree. Read it on every build.

## Example

One project with every route kind in it.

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
  return <h1>Shop</h1>;
}

// file: app/blog/[slug]/page.tsx
export function generateStaticParams() {
  return [{ slug: 'hello' }, { slug: 'goodbye' }];
}

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <h1>{slug}</h1>;
}

// file: app/feed/page.tsx
export const revalidate = 120;

export default async function Feed() {
  return <p>Feed</p>;
}

// file: app/me/page.tsx
import { cookies } from 'next/headers';

export default async function Me() {
  const store = await cookies();
  return <p>{store.get('id')?.value ?? 'guest'}</p>;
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
✓ Generating static pages using <workers> workers (8/8) in <time>
  Finalizing page optimization ...

Route (app)          Revalidate  Expire
┌ ○ /
├ ○ /_not-found
├ ƒ /api/health
├   /blog/[slug]
│ ├ ● /blog/hello
│ └ ● /blog/goodbye
├ ○ /feed                    2m      1y
└ ƒ /me

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

| Row | What it tells you |
| --- | --- |
| `○ /` | prerendered during this build |
| `ƒ /api/health` | a route handler, so it runs per request |
| `/blog/[slug]` with no marker | the pattern, not a page |
| `● /blog/hello` | one real URL, prerendered from `generateStaticParams` |
| `○ /feed  2m  1y` | static, refreshed after two minutes |
| `ƒ /me` | read a cookie, so it needs the request |

On this page you will learn:

- what each marker means
- which columns appear and when
- how to spot an accidental dynamic route
- what the table does **not** tell you

## The markers

| Marker | Name | When it is used |
| --- | --- | --- |
| `○` | Static | prerendered once, at build time |
| `●` | SSG | prerendered from `generateStaticParams` |
| `ƒ` | Dynamic | rendered on every request |

A dynamic pattern such as `/blog/[slug]` appears **unmarked**, with its
prerendered URLs nested under it. That indent is doing real work: it tells you
which values Next actually built.

:::note
The `(8/8)` in the progress line counts prerendered pages, not routes. Here
that is `/`, `/_not-found`, `/feed`, two blog posts and the internal pages Next
adds.
:::

## The Revalidate and Expire columns

These two appear only when some route exports `revalidate`.

```tsx
export const revalidate = 120;   // seconds
```

| Column | Meaning |
| --- | --- |
| Revalidate | how long a cached render is served before a refresh is triggered |
| Expire | the hard limit, after which a stale render is no longer served |

`120` seconds printed as `2m`, and the default expiry printed as `1y`. Both are
configuration, so they are stable: the same code always prints the same values.

## Catching an accidental dynamic route

This is the main reason to read the table.

```text
before a change:   ○ /pricing
after a change:    ƒ /pricing
```

One `cookies()` call in a shared component is enough to flip it. Nothing fails,
nothing warns, and the page simply costs a server render from then on.

Two ways to catch it:

| Approach | Effect |
| --- | --- |
| Read the table on every build | you see the marker change |
| `export const dynamic = 'error'` | the build fails instead |

The second one is better for a route that must stay static.

## What the table does not tell you

| Question | Where to look instead |
| --- | --- |
| How big is my JavaScript? | the bundle analyser; sizes are no longer in this table |
| Which page is slow? | timings per route in your host's logs |
| Did my data load? | `console.log` in the component, which prints during the build |
| Is my metadata right? | the rendered HTML `<head>` |

:::warning
Older tutorials show a `First Load JS` column beside every route. Next 16.5.3
does not print it. If a guide shows sizes in this table, it was written for an
earlier version, and its other details may be stale too.
:::

## Why it works

The table is printed after Next has already done the work, so it reports facts
rather than intentions.

```text
1. compile
2. typecheck
3. collect page data   <- your module-level code runs
4. prerender every route it can
5. print what happened
```

That ordering explains what you see:

- **A route in the table exists.** The router found a `page.tsx` or a
  `route.ts` for it.
- **A marker is a result.** Next tried to prerender and either succeeded or
  found a request API in the way.
- **Nested URLs under a pattern were really built.** They are files on disk
  now.
- **Your logs appear in step 3 and 4.** That is why `console.log` in a server
  component shows up in the middle of the output.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Never reading the table | dynamic routes appear unnoticed | read it on every build |
| Expecting a size column | it was removed in Next 16 | use the bundle analyser |
| Expecting `/blog/[slug]` to be marked | the pattern is not a page | read the nested URLs |
| Treating `/_not-found` as a bug | every app has it | add `not-found.tsx` to style it |
| Reading build durations as performance | they are this machine's | measure requests, not builds |
| Assuming a prerendered route is fresh | it was built once | add `revalidate` |

## Practice

<details><summary>Produce a table with one static route, two prerendered posts and one endpoint.</summary>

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
  return <h1>Docs</h1>;
}

// file: app/guide/[page]/page.tsx
export function generateStaticParams() {
  return [{ page: 'install' }, { page: 'deploy' }];
}

export default async function Guide({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  return <h1>{page}</h1>;
}

// file: app/api/version/route.ts
export async function GET() {
  return Response.json({ version: '1.0.0' });
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (6/6) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/version
└   /guide/[page]
  ├ ● /guide/install
  └ ● /guide/deploy

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```

Four rows, three markers, and no `Revalidate` column — because no route in this
project exports `revalidate`. The columns appear only when something uses them.

</details>

:::keypoints
- The route table is the router's own view of your `app/` folder.
- `○` prerendered, `●` prerendered from `generateStaticParams`, `ƒ` per request.
- A dynamic pattern is unmarked; the URLs built from it are nested under it.
- `Revalidate` and `Expire` appear only when a route exports `revalidate`.
- A marker that flips from `○` to `ƒ` is the warning you will not otherwise get.
- Next 16.5.3 prints no bundle sizes in this table.
:::
