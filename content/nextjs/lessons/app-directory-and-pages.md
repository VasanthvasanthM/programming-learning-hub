---
title: The app directory and pages
description: How a folder becomes a URL in the App Router, which filenames Next.js treats as special, and why a folder with no page.tsx serves nothing at all.
kind: lesson
track: nextjs
block: A · Routing
order: 1
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A folder under app/ becomes a URL segment. A page.tsx inside that folder makes the URL routable. Folders without a page.tsx serve nothing, so app/dashboard/settings/page.tsx is the file that answers /dashboard/settings."
faq:
  - question: Does every folder under app/ become a route?
    answer: Only folders that contain a page.tsx. A folder holding just components is not routable, which is why you can keep helper files next to the page that uses them.
  - question: What is the difference between page.tsx and layout.tsx?
    answer: page.tsx is the content of one URL. layout.tsx wraps that content and every route below it. A layout stays mounted while pages inside it change.
  - question: Can I name the file page.jsx or page.js?
    answer: Yes. The extension can be .js, .jsx, .ts or .tsx. The name must be exactly page, in lower case.
  - question: Why is /_not-found in my build output when I never created it?
    answer: Next adds a default 404 route to every app. You only see it in the route table. Add app/not-found.tsx to replace it with your own.
---

A **folder** under `app/` is a URL segment.

A **`page.tsx`** inside it makes that URL work.

:::syntax
```text
app/page.tsx                      ->  /
app/about/page.tsx                ->  /about
app/dashboard/settings/page.tsx   ->  /dashboard/settings
```

The folder names are the path. The filename never appears in the URL.
:::

## Example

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

// file: app/about/page.tsx
export default function About() {
  return <h1>About</h1>;
}

// file: app/dashboard/settings/page.tsx
export default function Settings() {
  return <h1>Settings</h1>;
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
├ ○ /about
└ ○ /dashboard/settings

○  (Static)  prerendered as static content
```

### Example explained

- Three `page.tsx` files, three routes.
- `app/dashboard/` has no `page.tsx`, so `/dashboard` is not in the table.
- `/_not-found` is Next's own 404 route. Every app has one.
- `○` means the route was prerendered at build time.

On this page you will learn:

- how folders map to URLs
- which filenames are special
- what a route needs before it will serve anything
- how to keep components next to the page that uses them

## The special filenames

Only these names mean something to the router. Everything else is an ordinary
module.

| File | What it does |
| --- | --- |
| `page.tsx` | the content of this URL |
| `layout.tsx` | wraps this route and everything below it |
| `loading.tsx` | shown while this route loads |
| `error.tsx` | shown when this route throws |
| `not-found.tsx` | shown for a 404 in this part of the tree |
| `route.ts` | an API endpoint instead of a page |
| `template.tsx` | like a layout, but remounts on navigation |

A folder may hold all of them, some of them, or none.

## A page must export a default

```next
// file: app/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}
```

```output
<h1>Home</h1>
```

The export must be `default`. A named export is not found by the router.

:::note
There is no `<html>` or `<body>` here, and the HTML has none either. Those come
from `app/layout.tsx`, which the next lesson covers.
:::

## Putting components beside a page

A folder with no `page.tsx` is not a route. So helper files are safe to keep
next to the page that uses them.

```text
app/
  dashboard/
    page.tsx          ->  /dashboard
    chart.tsx             not a route
    use-filters.ts        not a route
```

This is called **colocation**. It is the main reason the App Router does not
mind extra files.

```next
// route: /dashboard
// file: app/dashboard/page.tsx
import { Chart } from './chart';

export default function Dashboard() {
  return (
    <main>
      <h1>Dashboard</h1>
      <Chart points={[3, 1, 4]} />
    </main>
  );
}

// file: app/dashboard/chart.tsx
export function Chart({ points }: { points: number[] }) {
  return <p>{points.join(' / ')}</p>;
}
```

```output
<main><h1>Dashboard</h1><p>3 / 1 / 4</p></main>
```

## Why it works

The router does not read your code. It reads the **file tree**.

```text
1. walk app/ and collect every folder
2. a folder name becomes a URL segment
3. a folder with page.tsx becomes a routable URL
4. everything else is just a file
```

Two consequences follow:

- Renaming a folder changes a URL. There is no route table to update.
- A typo in `page.tsx` produces a 404, not an error. The router simply never
  found a page.

The build prints the finished list, which is why the route table is the fastest
way to check your own tree.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `Page.tsx` with a capital P | the route 404s on Linux, works on Windows | use lower case |
| `export function Page()` | the router finds no page | use `export default` |
| A folder with components and no `page.tsx` | not routable, which is usually intended | add `page.tsx` if you wanted a route |
| Expecting `/dashboard` to work because `/dashboard/settings` does | parent folders are not routes by themselves | add `app/dashboard/page.tsx` |
| Putting `index.tsx` in a folder | ignored; that is the Pages Router name | rename it to `page.tsx` |
| Adding `app/index/page.tsx` for the home page | serves `/index` | the home page is `app/page.tsx` |

## Practice

<details><summary>Build routes for /, /blog and /blog/archive, and keep a post card next to the blog page.</summary>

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

// file: app/blog/page.tsx
import { Card } from './card';

export default function Blog() {
  return <Card title="Latest" />;
}

// file: app/blog/card.tsx
export function Card({ title }: { title: string }) {
  return <h2>{title}</h2>;
}

// file: app/blog/archive/page.tsx
export default function Archive() {
  return <h1>Archive</h1>;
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
├ ○ /blog
└ ○ /blog/archive

○  (Static)  prerendered as static content
```

Three routes, four page-adjacent files, and `card.tsx` is not one of them.

</details>

:::keypoints
- A folder under `app/` is a URL segment; `page.tsx` makes it routable.
- The filename never appears in the URL.
- Only a fixed set of filenames is special: `page`, `layout`, `loading`, `error`, `not-found`, `route`, `template`.
- A page must use `export default`.
- Folders without a `page.tsx` are not routes, so components can live beside pages.
- `/_not-found` appears in every build. It is Next's own 404 route.
:::
