---
title: Dynamic routes
description: How a folder named in square brackets matches any value, why params is a Promise you must await in Next 15 and later, and how to prerender a known set of pages.
kind: lesson
track: nextjs
block: A · Routing
order: 3
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A folder named [slug] matches any single URL segment. The matched value arrives as params, which is a Promise in Next 15 and later, so a page must await it. The folder name is the key: app/blog/[slug] gives you params.slug."
faq:
  - question: Why do I have to await params?
    answer: Since Next 15, params is a Promise. It lets Next start rendering before the value is resolved. Reading it without awaiting gives you a Promise object, not the string.
  - question: What does the folder name become?
    answer: The key. app/blog/[slug] gives params.slug, and app/users/[id] gives params.id. Rename the folder and the key changes with it.
  - question: Can one route have two dynamic segments?
    answer: Yes. app/[category]/[id]/page.tsx matches /shoes/42 and gives you both keys. Each pair of brackets matches exactly one segment.
  - question: Is a dynamic route always rendered on demand?
    answer: No. Add generateStaticParams and Next prerenders a page for each value you return. Without it, the route is server-rendered on demand.
---

A folder in **square brackets** matches any single segment.

```text
app/blog/[slug]/page.tsx   ->  /blog/hello   /blog/anything
```

:::syntax
```tsx
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;   // await it. It is a Promise.
  return <h1>{slug}</h1>;
}
```

The folder name `[slug]` becomes the key `params.slug`.
:::

## Example

```next
// route: /blog/hello-world
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/blog/[slug]/page.tsx
export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  return (
    <article>
      <h1>{slug}</h1>
      <p>One post, served by one file.</p>
    </article>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><article><h1>hello-world</h1><p>One post, served by one file.</p></article></body></html>
```

### Example explained

- The folder is `[slug]`, so the key is `slug`.
- The URL was `/blog/hello-world`, so `slug` is `"hello-world"`.
- `params` was awaited. Skipping the await gives a Promise, not a string.
- One file serves every post.

On this page you will learn:

- how bracket folders match a segment
- why `params` must be awaited
- how to use two dynamic segments at once
- how to prerender a known list of pages

## The folder name is the key

| Folder | URL | `params` |
| --- | --- | --- |
| `app/blog/[slug]` | `/blog/hello` | `{ slug: 'hello' }` |
| `app/users/[id]` | `/users/42` | `{ id: '42' }` |
| `app/[category]/[id]` | `/shoes/42` | `{ category: 'shoes', id: '42' }` |

Every value is a **string**. `/users/42` gives `'42'`, never `42`.

## Two dynamic segments

Each pair of brackets matches exactly one segment.

```next
// route: /shoes/42
// file: app/[category]/[id]/page.tsx
export default async function Item({
  params,
}: {
  params: Promise<{ category: string; id: string }>;
}) {
  const { category, id } = await params;

  return <p>{category} #{id}</p>;
}
```

```output
<p>shoes<!-- --> #<!-- -->42</p>
```

## Static or dynamic

A dynamic route is server-rendered on demand by default. `generateStaticParams`
turns it into a set of prerendered pages.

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

// file: app/blog/[slug]/page.tsx
export function generateStaticParams() {
  return [{ slug: 'hello' }, { slug: 'goodbye' }];
}

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <h1>{slug}</h1>;
}

// file: app/users/[id]/page.tsx
export default async function User({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <h1>User {id}</h1>;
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
├   /blog/[slug]
│ ├ ● /blog/hello
│ └ ● /blog/goodbye
└ ƒ /users/[id]

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

- `/blog/[slug]` has `generateStaticParams`, so it is marked `●` (SSG).
- The table names the two URLs it prerendered.
- `/users/[id]` has none, so it is `ƒ` and runs per request.
- Both files look nearly identical. The export is the whole difference.

## Why it works

The router matches a URL segment by segment, and a bracket folder is a
**wildcard** at its position.

```text
/blog/hello-world
  blog          exact folder match
  hello-world   no exact match, so [slug] takes it
```

An exact folder always wins over a bracket folder at the same level. So
`app/blog/archive/page.tsx` serves `/blog/archive` even when `[slug]` exists
beside it.

`params` is a Promise so that Next can begin rendering the shell before the
value is known. That is also why the type is `Promise<{ slug: string }>` and
why the page is `async`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `params.slug` without `await` | you get `undefined` or a type error | `const { slug } = await params` |
| A non-async page reading `params` | it cannot await, so it breaks | mark the page `async` |
| Expecting a number from `/users/42` | it is the string `'42'` | convert it yourself |
| `[slug]` matching two segments | it matches one; `/blog/a/b` 404s | use `[...slug]` for many |
| Two bracket folders in one place | the build fails on the clash | one dynamic folder per level |
| Expecting prerendering without `generateStaticParams` | the route is dynamic | export `generateStaticParams` |

## Practice

<details><summary>Serve /docs/intro from one file, and show which value arrived.</summary>

```next
// route: /docs/intro
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/docs/[page]/page.tsx
export default async function Doc({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;

  return (
    <main>
      <h1>{page}</h1>
      <p>Folder [page], so the key is page.</p>
    </main>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>intro</h1><p>Folder [page], so the key is page.</p></main></body></html>
```

Rename the folder to `[slug]` and the key becomes `slug`. The URL does not
change at all.

</details>

:::keypoints
- `[folder]` matches one URL segment, and the folder name is the key.
- `params` is a Promise: `const { slug } = await params`.
- Every matched value is a string.
- An exact folder beats a bracket folder at the same level.
- Dynamic routes are server-rendered on demand by default.
- `generateStaticParams` prerenders one page per value you return.
:::
