---
title: Catch-all routes
description: How [...slug] takes every remaining URL segment as an array, what the extra brackets in [[...slug]] change, and when each one is the right choice.
kind: lesson
track: nextjs
block: A · Routing
order: 4
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A folder named [...path] matches one or more remaining segments and hands them to you as an array of strings. Double brackets, [[...path]], also match zero segments, so the folder's own URL works too and the key may be missing."
faq:
  - question: What is the difference between [...slug] and [[...slug]]?
    answer: One pair of brackets needs at least one segment. Two pairs also match zero, so the parent URL itself is served by the same file. That is the only difference.
  - question: What type is the value?
    answer: An array of strings, in URL order. With an optional catch-all matching nothing, the key is absent, so type it as string[] or undefined.
  - question: Does a catch-all match across slashes?
    answer: Yes. That is the point. /docs/a/b/c gives ['a', 'b', 'c'] from a single file, where [slug] would only match one segment.
  - question: Can a normal folder sit beside a catch-all?
    answer: Yes, and the exact folder wins. app/docs/about/page.tsx serves /docs/about even when app/docs/[...path] exists next to it.
---

`[...path]` takes **every remaining segment** as an array.

```text
app/docs/[...path]/page.tsx   ->  /docs/a   /docs/a/b   /docs/a/b/c
```

:::syntax
```tsx
export default async function Page({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;   // ['a', 'b', 'c']
  return <p>{path.join('/')}</p>;
}
```

The value is an array of strings, in URL order.
:::

## Example

```next
// route: /docs/getting-started/install
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/docs/[...path]/page.tsx
export default async function Docs({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;

  return (
    <main>
      <p>Segments: {path.length}</p>
      <ol>
        {path.map((part) => (
          <li key={part}>{part}</li>
        ))}
      </ol>
    </main>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><p>Segments: <!-- -->2</p><ol><li>getting-started</li><li>install</li></ol></main></body></html>
```

### Example explained

- The URL has three segments. `docs` matched the folder.
- The catch-all took the **two that were left**.
- The value is `['getting-started', 'install']`, in order.
- One file now serves a documentation tree of any depth.

On this page you will learn:

- how a catch-all collects the rest of the URL
- what the second pair of brackets changes
- which URLs each form does and does not serve
- how an exact folder beside a catch-all behaves

## One pair or two

| Folder | Matches | Does **not** match |
| --- | --- | --- |
| `[slug]` | `/docs/a` | `/docs/a/b`, `/docs` |
| `[...path]` | `/docs/a`, `/docs/a/b` | `/docs` |
| `[[...path]]` | `/docs`, `/docs/a`, `/docs/a/b` | — |

The second pair of brackets buys you exactly one thing: the parent URL.

## The optional catch-all

With `[[...path]]`, the folder's own URL is served by the same file.

```next
// route: /files
// file: app/files/[[...path]]/page.tsx
export default async function Files({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <p>{path ? path.join(' / ') : 'no segments'}</p>;
}
```

```output
<p>no segments</p>
```

The same file, with segments this time:

```next
// route: /files/a/b
// file: app/files/[[...path]]/page.tsx
export default async function Files({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <p>{path ? path.join(' / ') : 'no segments'}</p>;
}
```

```output
<p>a / b</p>
```

:::warning
When an optional catch-all matches nothing, the key is **absent** — not an
empty array. Type it as `string[] | undefined` and check it before calling
`.join()` or `.map()`.
:::

## In the route table

Both forms are dynamic, and the build prints the bracket form you wrote.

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

// file: app/docs/[...path]/page.tsx
export default async function Docs({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return <h1>{path.join('/')}</h1>;
}

// file: app/files/[[...path]]/page.tsx
export default async function Files({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <h1>{path ? path.join('/') : 'root'}</h1>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /docs/[...path]
└ ƒ /files/[[...path]]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Three pages were prerendered: `/`, `/_not-found`, and nothing else. A catch-all
has no known list of URLs, so it waits for a request.

## Why it works

The router matches segments left to right, and a catch-all is the **last**
thing it tries at its level.

```text
/docs/a/b
  docs   exact folder
  a      no exact folder, no [slug], so [...path] takes the rest
```

The order is fixed and worth memorising:

| Priority | Folder kind |
| --- | --- |
| 1 | exact name |
| 2 | `[slug]` |
| 3 | `[...path]` or `[[...path]]` |

So an exact folder beside a catch-all always wins. `app/docs/about/page.tsx`
serves `/docs/about`, and the catch-all never sees it.

An optional catch-all is the only dynamic folder that can match at its own
level, which is why it is the one that can serve the parent URL.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `[...path]` expected to serve `/docs` | the parent URL 404s | use `[[...path]]` |
| `path.join()` on an optional catch-all | crashes when the key is absent | check it, or type it `string[] \| undefined` |
| Typing the value as `string` | a type error, or `"a,b"` from a join | it is `string[]` |
| Expecting prerendering | a catch-all has no URL list | add `generateStaticParams` |
| Both `[...path]` and `[[...path]]` in one folder | the build fails on the clash | pick one |
| Expecting the catch-all to beat an exact folder | the exact folder wins | that is the intended order |

## Practice

<details><summary>Serve a docs tree of any depth, and show the breadcrumb trail.</summary>

```next
// route: /docs/guides/routing/dynamic
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/docs/[...path]/page.tsx
export default async function Docs({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const title = path[path.length - 1];

  return (
    <main>
      <nav>{['docs', ...path].join(' > ')}</nav>
      <h1>{title}</h1>
    </main>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><nav>docs &gt; guides &gt; routing &gt; dynamic</nav><h1>dynamic</h1></main></body></html>
```

The array makes both jobs easy: the last item is the page title, and the whole
array is the trail. Note that `>` arrives as `&gt;` — React escapes text, which
is what stops a URL segment becoming markup.

</details>

:::keypoints
- `[...path]` matches one or more remaining segments and gives you `string[]`.
- `[[...path]]` also matches zero, so it serves the parent URL too.
- With zero segments the key is **absent**, not an empty array.
- Matching order is exact folder, then `[slug]`, then catch-all.
- Both forms are dynamic unless you add `generateStaticParams`.
- Values are always strings, in URL order.
:::
