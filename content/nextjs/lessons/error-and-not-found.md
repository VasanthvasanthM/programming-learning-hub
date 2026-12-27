---
title: error.tsx and not-found.tsx
description: How Next turns two filenames into boundaries for a thrown error and a missing page, why error.tsx must be a client component, and what notFound actually does.
kind: lesson
track: nextjs
block: A · Routing
order: 8
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "error.tsx catches anything thrown in its segment and must be a client component. not-found.tsx renders when a route does not exist, or when your code calls notFound(). Both wrap their own segment and everything below it."
faq:
  - question: Why must error.tsx be a client component?
    answer: It is a React error boundary, and error boundaries need state and a reset handler. The build refuses the file without the directive and says so by name.
  - question: Does error.tsx catch errors in the layout above it?
    answer: No. A boundary wraps what is below it, and its own segment's layout is above it. Put an error.tsx in the parent segment to catch that.
  - question: What does notFound() do?
    answer: It throws a sentinel error. Next catches it and renders the nearest not-found.tsx instead of your page, with a 404 status.
  - question: Do I need both files?
    answer: No. Next has a default 404 page, and an uncaught error shows a generic message in production. The files replace those defaults with your own.
---

Two filenames, two boundaries.

| File | Catches |
| --- | --- |
| `error.tsx` | anything **thrown** in this segment |
| `not-found.tsx` | a missing route, or a `notFound()` call |

:::syntax
```tsx
'use client';   // error.tsx MUST have this

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <button onClick={reset}>Try again</button>;
}
```

`not-found.tsx` needs no directive. `error.tsx` always does.
:::

## Example

`notFound()` is the normal way to say "this record does not exist".

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/not-found.tsx
export default function NotFound() {
  return <h1>No such page</h1>;
}

// file: app/page.tsx
import { notFound } from 'next/navigation';

export default async function Page() {
  const post = null as { title: string } | null;
  if (!post) notFound();
  return <h1>{post.title}</h1>;
}
```

```output
[404 Not Found]
<h1>No such page</h1>
```

### Example explained

- `notFound()` stopped the page. Nothing after it ran.
- The response is a **404**, not a 200 with an error message on it.
- `app/not-found.tsx` rendered instead of the page.
- TypeScript is happy with `post.title` below, because `notFound()` never
  returns.

On this page you will learn:

- what `notFound()` really does
- why `error.tsx` must be a client component
- which errors each boundary catches
- what happens with no boundary at all

## Without a boundary

Remove `not-found.tsx` and the call still works. Next has its own 404 page.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { notFound } from 'next/navigation';

export default async function Page() {
  const post = null as { title: string } | null;
  if (!post) notFound();
  return <h1>{post.title}</h1>;
}
```

```output
[404 Not Found]
```

That is the `/_not-found` route every build prints. Adding `not-found.tsx`
replaces its contents, not its existence.

## error.tsx must be a client component

Leave the directive out and the build stops with a message naming the file.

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
export default function Home() {
  return <h1>Home</h1>;
}

// file: app/error.tsx
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <button onClick={reset}>Try again</button>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/error.tsx:1:1
Error: app/error.tsx must be a Client Component. Add the "use client" directive the top of the file to resolve this issue.
    Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
> 1 | export default function Error({ reset }: { error: Error; reset: () => void }) {
    | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
> 2 |   return <button onClick={reset}>Try again</button>;
    | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
> 3 | }
    | ^
  4 |

Ecmascript file had an error
```

The message names the file and the fix. Add `'use client'` as line 1 and it
builds.

:::note
This is a different error from the one on the
[`'use client'` boundary page](/nextjs/use-client-boundary/). That one is about
a hook you imported. This one is about a filename Next requires to be a client
component, whatever is inside it.
:::

## What each boundary covers

| Thrown in | `app/error.tsx` catches | `app/dashboard/error.tsx` catches |
| --- | --- | --- |
| `app/page.tsx` | yes | no |
| `app/dashboard/page.tsx` | yes | yes, first |
| `app/dashboard/layout.tsx` | yes | **no** |
| `app/layout.tsx` | no | no |

The rule: a boundary wraps what is **below** it. Its own layout is above it, so
it cannot catch that layout's error.

To catch a root layout error you need `app/global-error.tsx`, which replaces
the whole document and must render its own `<html>` and `<body>`.

## Why it works

Both files become wrappers around the segment, and both work by catching.

```text
notFound()   throws a sentinel  ->  Next renders the nearest not-found.tsx
throw        any error          ->  React finds the nearest error boundary
```

That explains the parts people trip on:

- **`notFound()` never returns.** Its type is `never`, so code after it is
  unreachable and TypeScript narrows accordingly.
- **`error.tsx` needs state.** A boundary stores the error and offers `reset`,
  and state means a client component.
- **A boundary cannot catch its own layout.** The layout renders outside it.
- **The 404 is a status, not a page.** `notFound()` sets it; `not-found.tsx`
  only decides what it looks like.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `error.tsx` with no `'use client'` | the build fails, naming the file | add the directive as line 1 |
| Returning after `notFound()` | unreachable code | it never returns |
| Expecting `error.tsx` to catch its own layout | the error escapes upwards | put one in the parent segment |
| Rendering your own 404 markup in a page | a 200 response that says "not found" | call `notFound()` for a real 404 |
| Expecting `error.tsx` to catch a 404 | `notFound()` is not an error | use `not-found.tsx` |
| `global-error.tsx` without `<html>` | a blank document | it replaces the root layout |

## Practice

<details><summary>Show a custom 404 for a missing post, from a dynamic route.</summary>

```next
// route: /blog/missing
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/blog/not-found.tsx
export default function NotFound() {
  return <p>That post does not exist.</p>;
}

// file: app/blog/[slug]/page.tsx
import { notFound } from 'next/navigation';

const posts: Record<string, string> = { hello: 'Hello world' };

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const title = posts[slug];
  if (!title) notFound();

  return <h1>{title}</h1>;
}
```

```output
[404 Not Found]
<p>That post does not exist.</p>
```

The boundary is at `app/blog/`, one level above the dynamic segment, so it
covers every post. A `not-found.tsx` inside `[slug]` would work too and would
be scoped more narrowly than you want.

</details>

:::keypoints
- `error.tsx` catches throws in its segment and **must** be a client component.
- `not-found.tsx` renders for a missing route or a `notFound()` call.
- `notFound()` throws a sentinel and never returns, so it narrows types.
- A boundary covers what is below it, never its own layout.
- `app/global-error.tsx` is the only thing that catches a root layout error.
- Both files replace Next's defaults rather than creating the behaviour.
:::
