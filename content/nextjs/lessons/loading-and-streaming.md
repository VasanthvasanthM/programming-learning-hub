---
title: loading.tsx and streaming
description: How a loading.tsx file becomes a Suspense boundary around a route, what the server really sends while data is pending, and when to place the boundary by hand.
kind: lesson
track: nextjs
block: A · Routing
order: 7
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A loading.tsx file wraps its route in a Suspense boundary automatically. The server sends the layout and that fallback immediately, then streams the real content into the same response when the data is ready."
faq:
  - question: Do I have to write Suspense myself?
    answer: Not for a whole route. loading.tsx does it for you, at that segment. Write Suspense by hand when you want one slow part to stream while the rest of the page shows.
  - question: Does loading.tsx need 'use client'?
    answer: No. It is an ordinary server component. It renders once as the fallback and needs no state or events.
  - question: Why does my loading.tsx never appear?
    answer: Because nothing suspended. If the page awaits nothing slow, the content is ready before the shell is flushed and there is no pending state to show.
  - question: Is the page sent twice?
    answer: No. It is one HTTP response. The fallback arrives in the first part and the real content arrives later in the same stream, with a small script that swaps them.
---

A `loading.tsx` file wraps its route in a **Suspense boundary**.

The server sends the fallback at once, then streams the content in.

:::syntax
```text
app/
  dashboard/
    loading.tsx   <- the fallback
    page.tsx      <- the slow page
```

No imports, no wiring. The file being there is the whole setup.
:::

## Example

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/loading.tsx
export default function Loading() {
  return <p>Loading…</p>;
}

// file: app/page.tsx
export default async function Page() {
  const rows = await new Promise<string[]>((done) => setTimeout(() => done(['a', 'b']), 30));
  return <ul>{rows.map((r) => <li key={r}>{r}</li>)}</ul>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><!--$?--><template id="B:0"></template><p>Loading…</p><!--/$--><script>[react hydration runtime]</script><div hidden id="S:0"><ul><li>a</li><li>b</li></ul></div><script>[react hydration runtime]</script></body></html>
```

### Example explained

Read the HTML in order. It is one response, in two parts.

| Piece | What it is |
| --- | --- |
| `<!--$?-->` | "a boundary starts here, still pending" |
| `<p>Loading…</p>` | your `loading.tsx`, sent immediately |
| `<!--/$-->` | the boundary ends |
| `<div hidden id="S:0">` | the real content, streamed in later |
| `[react hydration runtime]` | the script that swaps one for the other |

The user sees the fallback first. Nothing is fetched twice.

On this page you will learn:

- what `loading.tsx` does without being imported
- what the server really sends while data is pending
- when to place a boundary by hand instead
- why a fallback sometimes never appears

## Where the boundary goes

`loading.tsx` wraps **its own segment and everything below it**, inside that
segment's layout.

```text
app/dashboard/layout.tsx     stays visible
app/dashboard/loading.tsx    the fallback for everything below
app/dashboard/page.tsx       replaced when ready
```

So the layout keeps rendering while the page is pending. That is what makes a
sidebar stay put during a slow load.

| File | Scope |
| --- | --- |
| `app/loading.tsx` | the whole app |
| `app/dashboard/loading.tsx` | `/dashboard` and below |
| `<Suspense>` in a page | just the part you wrapped |

## Streaming one slow part

A route-wide fallback hides the whole page. Often only one part is slow.

Place the boundary yourself and the rest of the page renders straight away.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Suspense } from 'react';
import { Slow } from './slow';

export default function Page() {
  return (
    <main>
      <h1>Dashboard</h1>
      <Suspense fallback={<p>Loading sales…</p>}>
        <Slow />
      </Suspense>
    </main>
  );
}

// file: app/slow.tsx
export async function Slow() {
  const total = await new Promise<number>((done) => setTimeout(() => done(42), 30));
  return <p>Sales: {total}</p>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Dashboard</h1><!--$?--><template id="B:0"></template><p>Loading sales…</p><!--/$--></main><script>[react hydration runtime]</script><div hidden id="S:0"><p>Sales: <!-- -->42</p></div><script>[react hydration runtime]</script></body></html>
```

### Example explained

- `<h1>Dashboard</h1>` is in the first part. It was never pending.
- Only `<Slow />` sits inside the boundary.
- The page is useful before the slow data arrives.

That is the whole difference: `loading.tsx` covers a route, `<Suspense>`
covers a component.

:::note
The page itself is **not** `async` here. The `await` lives in `Slow`, which is
what lets the rest of the page render immediately.
:::

## Why it works

Next renders to a **stream**, not to a string.

```text
1. render the tree
2. hit a pending component inside a boundary
3. flush everything up to that point, with the fallback
4. keep rendering
5. flush the real content when it resolves
```

The markers in the HTML are how the browser finishes the job:

- `<!--$?-->` tells React this boundary is still pending.
- `<div hidden id="S:0">` carries the content, out of view.
- The script moves the content into the boundary and removes the fallback.

Two rules follow:

- **Only components inside a boundary can stream.** An `await` in the page
  itself blocks the whole page unless a `loading.tsx` wraps it.
- **A fast page shows no fallback.** If nothing is pending when the shell is
  flushed, there is nothing to replace.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `loading.tsx` at the app root for one slow page | the entire app flashes a spinner | put it next to the slow route |
| Expecting a fallback with no slow data | nothing appears | the content was ready first |
| `await` in the page, hoping one part streams | the whole page waits | move the await into a child inside `<Suspense>` |
| `'use client'` in `loading.tsx` | unnecessary bundle | it is a server component |
| A fallback of a different height | layout shift when it swaps | match the real content's shape |
| Fetching the same data in the fallback | two fetches, slower page | the fallback shows nothing real |

## Practice

<details><summary>Keep a header visible while two slow panels stream in separately.</summary>

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { Suspense } from 'react';
import { Panel } from './panel';

export default function Page() {
  return (
    <main>
      <h1>Reports</h1>
      <Suspense fallback={<p>Loading sales…</p>}>
        <Panel name="sales" ms={20} />
      </Suspense>
      <Suspense fallback={<p>Loading refunds…</p>}>
        <Panel name="refunds" ms={40} />
      </Suspense>
    </main>
  );
}

// file: app/panel.tsx
export async function Panel({ name, ms }: { name: string; ms: number }) {
  await new Promise((done) => setTimeout(done, ms));
  return <p>{name} ready</p>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Reports</h1><!--$?--><template id="B:0"></template><p>Loading sales…</p><!--/$--><!--$?--><template id="B:1"></template><p>Loading refunds…</p><!--/$--></main><script>[react hydration runtime]</script><div hidden id="S:0"><p>sales<!-- --> ready</p></div><script>[react hydration runtime]</script><div hidden id="S:1"><p>refunds<!-- --> ready</p></div><script>[react hydration runtime]</script></body></html>
```

Two boundaries, two ids. The header and both fallbacks are in the first part,
and each panel arrives in its own later chunk.

</details>

:::keypoints
- `loading.tsx` wraps its segment in Suspense, with no imports.
- The layout stays visible while the page below it is pending.
- The response is one stream: fallback first, content later, one fetch.
- `<!--$?-->` and `<div hidden id="S:0">` are the markers that make it work.
- Use `<Suspense>` by hand to stream one slow part of a page.
- Move the `await` into the component you wrapped, not the page.
:::
