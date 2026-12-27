---
title: Route handlers
description: How a route.ts file serves an API endpoint instead of a page, which HTTP methods it exports, and why you rarely need one in an App Router project.
kind: lesson
track: nextjs
block: A · Routing
order: 9
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A route.ts file turns its folder into an HTTP endpoint instead of a page. Export a function named after each method you support, such as GET or POST, and return a Response. A folder cannot hold both route.ts and page.tsx."
faq:
  - question: Can a folder have both page.tsx and route.ts?
    answer: No. One URL cannot be both a page and an endpoint, so the build fails with a conflict. Put the endpoint under a different path, such as /api.
  - question: Which methods can I export?
    answer: GET, POST, PUT, PATCH, DELETE, HEAD and OPTIONS. Anything you do not export returns 405 Method Not Allowed automatically.
  - question: Do I need route handlers to fetch data for my own pages?
    answer: Usually not. A server component can query the database directly, so an endpoint in the middle adds a network hop for nothing.
  - question: What should I return?
    answer: A Response. Response.json(value) covers most cases, and the second argument sets the status and headers.
---

A `route.ts` file makes its folder an **HTTP endpoint**, not a page.

```text
app/api/health/route.ts   ->  GET /api/health
```

:::syntax
```ts
export async function GET() {
  return Response.json({ ok: true });
}
```

One exported function per method. The name is the method.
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

// file: app/api/health/route.ts
export async function GET() {
  return Response.json({ ok: true });
}

// file: app/api/orders/route.ts
export async function GET() {
  return Response.json([{ id: 1 }]);
}

export async function POST(request: Request) {
  const body = await request.json();
  return Response.json({ created: body }, { status: 201 });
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
├ ƒ /api/health
└ ƒ /api/orders

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

- Both endpoints are in the route table beside the page.
- They are marked `ƒ`, so they run per request.
- `/api/orders` exports two methods and appears **once**. The table lists URLs.
- `request` is a standard `Request`. There is no custom req/res object.

On this page you will learn:

- how a filename becomes an endpoint
- which method names Next looks for
- how to read params, the body and the query string
- when not to write one at all

## The method exports

| Export | Handles |
| --- | --- |
| `GET` | `GET` requests |
| `POST`, `PUT`, `PATCH`, `DELETE` | the matching method |
| `HEAD`, `OPTIONS` | those, with sensible defaults if omitted |
| anything else | nothing; the name must match exactly |

A method you do not export returns **405 Method Not Allowed**. You do not write
that check yourself.

## Reading the request

```ts
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');
  return Response.json({ q });
}

export async function POST(request: Request) {
  const body = await request.json();
  return Response.json(body, { status: 201 });
}
```

| What you want | How to get it |
| --- | --- |
| Query string | `new URL(request.url).searchParams` |
| JSON body | `await request.json()` |
| Form body | `await request.formData()` |
| A header | `request.headers.get('…')` |
| A dynamic segment | the second argument, `{ params }` |

Dynamic segments work exactly as they do for pages:

```ts
// app/api/orders/[id]/route.ts
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return Response.json({ id });
}
```

`params` is a Promise here too, for the same reason it is on a page.

## You probably do not need one

This is the part most tutorials skip.

| Goal | Pages Router | App Router |
| --- | --- | --- |
| Show data on a page | endpoint + `fetch` | query the database in the page |
| Submit a form | endpoint + `fetch` | a server action |
| Serve a webhook | endpoint | `route.ts` |
| Serve a public API | endpoint | `route.ts` |

A server component already runs on the server. Calling your own endpoint from
it adds an HTTP hop, re-serialises the data and makes errors harder to trace.

:::warning
Route handlers are for things **outside** your app: webhooks, a public API, a
file download, an OAuth callback. For your own pages and forms, use server
components and server actions.
:::

## Why it works

`route.ts` and `page.tsx` are read by the same router, and they claim the same
URL in two different ways.

```text
app/api/health/route.ts   ->  a Response for /api/health
app/about/page.tsx        ->  HTML for /about
```

Hence the three rules worth remembering:

- **One per folder.** A URL cannot be both, so the two files conflict and the
  build says so.
- **The export name is the contract.** The router looks for `GET`, not for a
  default export.
- **It is the Web API.** `Request` and `Response` are the standard ones, so the
  same handler code runs on Node and on an edge runtime.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `page.tsx` and `route.ts` in one folder | the build fails on a conflict | move the endpoint under `/api` |
| `export default` instead of `GET` | the method is not found | export a function named for the method |
| `res.json(...)` from Express habit | there is no `res` | return `Response.json(...)` |
| Forgetting `await request.json()` | you hold a Promise, not the body | `await` it |
| Calling your own endpoint from a server component | an extra network hop | query the data directly |
| Reading `params` synchronously | it is a Promise | `await params` |

## Practice

<details><summary>Add a health check and an orders endpoint that accepts a POST.</summary>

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

// file: app/api/health/route.ts
export async function GET() {
  return Response.json({ ok: true }, { status: 200 });
}

// file: app/api/orders/[id]/route.ts
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return Response.json({ id });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return new Response(null, { status: 204 });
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
├ ƒ /api/health
└ ƒ /api/orders/[id]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

`/api/orders/[id]` appears once in the table with its bracket form, exactly as
a dynamic page would. `PUT` and `POST` are not exported, so they answer 405.

</details>

:::keypoints
- `route.ts` makes its folder an endpoint; `page.tsx` makes it a page.
- One folder cannot hold both.
- Export one function per method, named `GET`, `POST` and so on.
- Unexported methods answer 405 automatically.
- `Request` and `Response` are the standard Web APIs.
- For your own pages and forms, prefer server components and server actions.
:::
