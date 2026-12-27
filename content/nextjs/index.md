---
title: Learn Next.js
description: The App Router from the boundary outwards — server and client components, routes as folders, data and mutations, with every example really built and rendered.
kind: track
nav: Next.js
slug: index
reviewed: 2026-12-27
---

Next.js is React with a server attached. You write the same components, and
the framework decides which of them run on the server, which reach the
browser, and what HTML arrives first.

Almost every confusing Next.js error is that one decision, surfacing late.

## App Router only

This track teaches the **App Router** — the `app/` directory — and nothing
else. That is a scope decision, settled on purpose:

| | |
| --- | --- |
| Taught here | `app/`, server components, `'use client'`, server actions |
| Not taught here | `pages/`, `getServerSideProps`, `getStaticProps`, `_app`, `_document` |

The Pages Router still works and still ships in Next 16. It is not where
anybody should start in 2026, and covering both doubles every page: two
routing models, two data models, two mental models of what a component is.

:::note
**Migrating from `pages/`?** The two routers run side by side in one project,
so a migration is route by route rather than all at once. The thing to
unlearn first is that a component is a client component by default — in `app/`
it is not.
:::

## How this track works

Every example was **really run** with **Next.js 16.5.3**, and the output is
compared byte-for-byte on every build.

| What you see | What produced it |
| --- | --- |
| An HTML string | The route rendered in Node, with its layouts composed as Next composes them |
| A route table | A real `next build` |
| An error | A real `next build` that really failed |

Most pages use the first of those, because it is honest and it is fast. The
HTML shown is the initial HTML a server sends, which is the thing readers
mostly want to see.

Error pages use a real build, because a rule is only a rule if something
enforces it. When a page says Next rejects an arrangement, a build rejected
it, and the message shown is the one Next 16.5.3 printed — which for several
of them is **not** the message quoted in older guides.

:::warning
Next changes its diagnostics between versions. Every page here states the
version it was checked against in its own front matter. If your message reads
differently, check your version before checking your code.
:::

## An example is a project

A Next example is not a file. `app/blog/[slug]/page.tsx` is not a filename,
it is a route — so the paths are part of the lesson and every example shows
them:

```text
// file: app/page.tsx       <- the path IS the route
// file: app/counter.tsx
```

Each `// file:` marker starts a real file in a real project. Copy the blocks
into those paths and you have the thing that was run.

## Before you start

You need **React** — components, props, state and the rendering model. This
track does not re-teach them, and a reader who is unsure what a re-render is
will blame Next.js for React behaviour.

Start with [what React does](/react/what-react-does/), then
[useState](/react/use-state/) and
[why components re-render](/react/why-components-re-render/). Come back when
`useState` holds no surprises.

The examples are written in TypeScript, as Next.js projects are.
