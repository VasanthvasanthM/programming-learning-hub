---
title: Static and dynamic rendering
description: How Next decides whether a route is prerendered or rendered per request, which APIs force the dynamic choice, and how to read both markers in the route table.
kind: lesson
track: nextjs
block: C · Data
order: 21
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Next prerenders every route it can at build time. Reading cookies, headers or searchParams needs the request, so those routes become dynamic instead. The route table marks them, and you never configure it by hand unless you want to."
faq:
  - question: How do I know whether a route is static or dynamic?
    answer: Run next build and read the markers. A circle means prerendered at build time, and the f-shaped mark means server-rendered on demand.
  - question: What makes a route dynamic?
    answer: Using cookies(), headers(), searchParams or connection(), or exporting dynamic = 'force-dynamic'. Any one of them is enough.
  - question: Is static always better?
    answer: It is faster and cheaper, but it cannot see the request. A page that greets the signed-in user has to be dynamic, or has to fetch that part in the browser.
  - question: Can I keep most of a page static and still read a cookie?
    answer: Yes. Move the cookie-reading part into its own component inside a Suspense boundary, so only that part waits for the request.
---

Next **prerenders** every route it can, at build time.

A route that needs the request cannot be prerendered. It becomes dynamic.

| Marker | Means |
| --- | --- |
| `○ (Static)` | rendered once at build time |
| `ƒ (Dynamic)` | rendered on every request |
| `● (SSG)` | prerendered from `generateStaticParams` |

## Example

Three routes, three decisions, one build.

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

// file: app/profile/page.tsx
import { cookies } from 'next/headers';

export default async function Profile() {
  const store = await cookies();
  return <p>Theme: {store.get('theme')?.value ?? 'default'}</p>;
}

// file: app/now/page.tsx
export const dynamic = 'force-dynamic';

export default async function Now() {
  return <p>Rendered on demand</p>;
}

// file: app/static/page.tsx
export default async function Static() {
  return <p>Rendered at build time</p>;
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

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /now
├ ƒ /profile
└ ○ /static

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

- `/profile` called `cookies()`, so it **must** see the request. Dynamic.
- `/now` is dynamic because it says so. Nothing in its code required it.
- `/static` is `async` and awaits nothing from the request. Still static.
- `/` and `/static` were rendered once, during this build.

Being `async` does not make a route dynamic. Needing the **request** does.

On this page you will learn:

- what makes a route dynamic
- how to read the markers
- how to force either choice
- how to keep most of a page static

## What forces dynamic

| In your code | Effect |
| --- | --- |
| `await cookies()` | dynamic |
| `await headers()` | dynamic |
| `searchParams` in a page | dynamic |
| `await connection()` | dynamic |
| `export const dynamic = 'force-dynamic'` | dynamic |
| `export const revalidate = 0` | dynamic |
| `fetch(..., { cache: 'no-store' })` | dynamic |
| `await` on your own database | **no effect** |

The last row surprises people. Awaiting a database is fine: the result is
baked into the prerendered HTML at build time.

:::warning
If your data changes between builds, static rendering will serve the old
value. That is what `revalidate` is for, not `dynamic`.
:::

## Choosing on purpose

```tsx
// app/reports/page.tsx
export const dynamic = 'force-dynamic';   // always per request
export const revalidate = 60;             // or: rebuild at most once a minute
```

| You want | Export |
| --- | --- |
| Always fresh, per request | `dynamic = 'force-dynamic'` |
| Rebuilt periodically | `revalidate = <seconds>` |
| Never changes | nothing; the default is static |
| Fail the build if it is not static | `dynamic = 'error'` |

`dynamic = 'error'` is the useful one. It turns an accidental dynamic route
into a build failure instead of a surprise on the bill.

## Keeping most of a page static

A single cookie read makes the whole route dynamic. Move it into a child
inside a Suspense boundary and only that child waits.

```tsx
// app/page.tsx — stays static
import { Suspense } from 'react';
import { Greeting } from './greeting';

export default function Page() {
  return (
    <main>
      <h1>Shop</h1>
      <Suspense fallback={<p>…</p>}>
        <Greeting />
      </Suspense>
    </main>
  );
}
```

```tsx
// app/greeting.tsx — the only dynamic part
import { cookies } from 'next/headers';

export async function Greeting() {
  const store = await cookies();
  return <p>Hello {store.get('name')?.value ?? 'there'}</p>;
}
```

The shell is prerendered and the greeting streams in. This is **partial
prerendering**, and it is the reason the boundary matters.

## Why it works

Next tries to render every route at build time, with no request available.

```text
1. render the route during the build
2. if it asks for the request -> it cannot be prerendered
3. mark it dynamic and render it per request instead
```

So the decision is **discovered**, not declared:

- **Any request API forces it.** `cookies()` cannot answer without a request,
  so the route is pushed to request time.
- **Your own data does not.** A database read has an answer at build time, and
  that answer is baked in.
- **The markers are the proof.** The route table is the only place the
  decision is visible, which is why reading it is a habit worth forming.
- **A boundary limits the damage.** Only what is inside it waits for the
  request.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A stale page in production | it was prerendered at build time | add `revalidate`, or make it dynamic |
| `cookies()` in a layout | every route below it becomes dynamic | read it in a leaf inside `<Suspense>` |
| `force-dynamic` to fix stale data | every request now renders | `revalidate` is usually what you meant |
| Assuming `async` means dynamic | awaiting data is fine at build time | only request APIs force it |
| Never running `next build` | you cannot see any of this | the route table is the report |
| `searchParams` on a page you want static | reading it forces dynamic | read it in a child inside a boundary |

## Practice

<details><summary>Make one route static, one revalidating and one per request, then prove it.</summary>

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
export default async function Home() {
  const posts = await Promise.resolve(3);
  return <p>{posts} posts</p>;
}

// file: app/feed/page.tsx
export const revalidate = 60;

export default async function Feed() {
  const items = await Promise.resolve(['a', 'b']);
  return <p>{items.length} items</p>;
}

// file: app/me/page.tsx
import { headers } from 'next/headers';

export default async function Me() {
  const list = await headers();
  return <p>{list.get('user-agent') ? 'known' : 'unknown'}</p>;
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

Route (app)      Revalidate  Expire
┌ ○ /
├ ○ /_not-found
├ ○ /feed                1m      1y
└ ƒ /me

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

`/` awaits data and stays static. `/feed` is static with a revalidate window.
`/me` read a header, so it is dynamic.

</details>

:::keypoints
- Next prerenders every route it can; needing the request makes a route dynamic.
- `cookies()`, `headers()`, `searchParams` and `connection()` all force it.
- Awaiting your own database does **not** force it.
- `○` is prerendered, `ƒ` is per request, `●` is from `generateStaticParams`.
- `revalidate` keeps a route static but refreshes it on a timer.
- Wrap the request-dependent part in `<Suspense>` to keep the rest static.
:::
