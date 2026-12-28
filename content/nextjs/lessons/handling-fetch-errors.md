---
title: Handling data errors
description: When to throw and let a boundary catch it, when to call notFound, and when a try/catch in the component is the right answer instead.
kind: lesson
track: nextjs
block: C · Data
order: 35
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "Three outcomes, three tools. A missing record calls notFound. A failure the whole page cannot survive should throw and let error.tsx catch it. A failure one section can live without belongs in a try/catch inside that section."
faq:
  - question: Should I wrap every fetch in try/catch?
    answer: No. Catching an error you cannot handle just hides it. Throw, and let the nearest error.tsx show something sensible while the real error reaches your logs.
  - question: What is the difference between notFound and throwing?
    answer: notFound sends a 404 and renders not-found.tsx. Throwing sends a 500 and renders error.tsx. A missing record is not a server failure, so the status matters.
  - question: Where should a try/catch go?
    answer: Around the part that can degrade. Put the risky fetch in its own component, catch there, and return a fallback, so the rest of the page is unaffected.
  - question: Will my error message be shown to the user?
    answer: Not in production. Next replaces the message with a generic one and gives the client a digest, so a database error never reaches the browser.
---

Three different failures, three different answers.

| What happened | What to do | What the user gets |
| --- | --- | --- |
| The record does not exist | `notFound()` | 404, `not-found.tsx` |
| The whole page cannot render | throw | 500, `error.tsx` |
| One section failed, the page is still useful | `try`/`catch` | your fallback |

## A missing record is a 404

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/not-found.tsx
export default function NotFound() {
  return <p>No such order.</p>;
}

// file: app/db.ts
export async function getOrder(id: number) {
  if (id !== 1) return null;
  return { id, total: '12.00' };
}

// file: app/page.tsx
import { notFound } from 'next/navigation';
import { getOrder } from './db';

export default async function Page() {
  const order = await getOrder(99);
  if (!order) notFound();

  return <p>Order {order.id}: {order.total}</p>;
}
```

```output
[404 Not Found]
<p>No such order.</p>
```

### Example explained

- `getOrder` returned `null`. That is not an error — the query worked.
- `notFound()` turns it into a **404**, which is the honest status.
- TypeScript narrows `order` after the call, because `notFound()` never returns.
- A thrown error here would have been a 500, which would be wrong.

On this page you will learn:

- why a missing record is not an error
- when to throw instead
- where a `try`/`catch` belongs
- what the user is allowed to see

## A real failure should throw

If the page cannot render without the data, do nothing. Let it throw.

```tsx
export default async function Page() {
  // No try/catch. If this throws, error.tsx catches it.
  const rates = await getRates();
  return <p>{rates.gbp}</p>;
}
```

| Approach | Result |
| --- | --- |
| Let it throw | `error.tsx` shows a retry, the error reaches your logs |
| `catch` and return `null` | a blank page, and nobody is told |
| `catch` and re-throw | the same as not catching, with extra lines |

:::warning
`catch` that swallows the error is the most common mistake on this page. The
page renders half-empty, no alert fires, and the bug lives for weeks.
:::

## A section that can degrade

When the page is still useful without one part, catch **inside that part**.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/db.ts
export async function getRates() {
  throw new Error('rates service unavailable');
}

// file: app/page.tsx
import { getRates } from './db';

export default async function Page() {
  try {
    await getRates();
  } catch {
    return <p>Rates are unavailable right now.</p>;
  }

  return <p>never reached</p>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><p>Rates are unavailable right now.</p></body></html>
```

The page rendered. The user got a sentence instead of a crash.

In a real page, put that `try`/`catch` in a small component and leave the rest
of the page alone:

```tsx
// app/rates.tsx
export async function Rates() {
  try {
    const rates = await getRates();
    return <p>{rates.gbp}</p>;
  } catch {
    return <p>Rates are unavailable right now.</p>;
  }
}
```

Now only the rates box degrades.

## What the user may see

In production Next does not show your error message.

| | Development | Production |
| --- | --- | --- |
| Message | the real one | a generic one |
| Stack | shown | hidden |
| Digest | shown | shown, and logged |

So a database error never reaches the browser, and the digest is how you match
a user's report to a log line.

## Why it works

An unhandled throw in a server component propagates to the nearest error
boundary, exactly as it does in React.

```text
throw         ->  nearest error.tsx  ->  500
notFound()    ->  nearest not-found.tsx  ->  404
try/catch     ->  your own JSX  ->  200
```

So the choice of tool is a choice of **status code**, and the status code is
the part search engines and monitoring act on:

- **404 means "ask for something else".** A crawler drops the URL.
- **500 means "try again later".** A crawler keeps the URL and retries.
- **200 with a fallback means "this is the page".** Use it only when it is.

Returning a 200 page that says "not found" is the worst of the three: it looks
fine to every machine and wrong to every human.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `catch` that returns `null` | a blank section, no alert | throw, or render a fallback |
| Throwing for a missing record | a 500 where a 404 belongs | `notFound()` |
| Rendering your own "not found" markup | a 200 that says 404 | call `notFound()` |
| `try`/`catch` around the whole page | one failure hides everything | catch inside the section |
| Showing `error.message` to users | it is generic in production anyway | show your own copy |
| Expecting `error.tsx` to catch `notFound()` | it is not an error | that is `not-found.tsx` |

## Practice

<details><summary>Let a missing post 404, and a failing comments service degrade.</summary>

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

// file: app/db.ts
const posts: Record<string, string> = { hello: 'Hello world' };

export async function getPost(slug: string) {
  return posts[slug] ?? null;
}

export async function getComments() {
  throw new Error('comments service unavailable');
}

// file: app/blog/[slug]/comments.tsx
import { getComments } from '../../db';

export async function Comments() {
  try {
    await getComments();
    return <p>No comments yet.</p>;
  } catch {
    return <p>Comments are unavailable.</p>;
  }
}

// file: app/blog/[slug]/page.tsx
import { notFound } from 'next/navigation';
import { getPost } from '../../db';
import { Comments } from './comments';

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const title = await getPost(slug);
  if (!title) notFound();

  return (
    <article>
      <h1>{title}</h1>
      <Comments />
    </article>
  );
}
```

```output
[404 Not Found]
<p>That post does not exist.</p>
```

Two failures, two different answers. The missing post is a 404 before anything
else renders. Had the post existed, the comments box alone would have degraded.

</details>

:::keypoints
- A missing record is not an error: call `notFound()` for a real 404.
- A failure the page cannot survive should throw, so `error.tsx` catches it.
- Put a `try`/`catch` inside the section that can degrade, not around the page.
- A `catch` that returns `null` hides the bug and tells nobody.
- Production replaces your error message with a generic one plus a digest.
- Choosing the tool is choosing the status code.
:::
