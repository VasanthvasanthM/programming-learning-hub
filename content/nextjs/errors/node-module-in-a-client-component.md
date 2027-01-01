---
title: Node modules do not work in a client component
description: What Turbopack prints when browser code imports node:fs, why the error names a chunk rather than your mistake, and the three ways out.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A client component imported a Node built-in such as node:fs. There is no filesystem in a browser, so the bundler cannot produce a chunk for it. Move the work to a server component, a server action, or a route handler."
related:
  - event-handlers-cannot-be-passed
  - server-actions-must-be-async
faq:
  - question: Why is the error about a chunk rather than about my import?
    answer: Because the failure happens while generating the browser bundle. The import trace at the bottom names your file, which is the part to read first.
  - question: Can I polyfill the module?
    answer: For a few, yes, with configuration. For a filesystem, no. The right answer is almost always to do the work on the server instead.
  - question: Why did it work in the Pages Router?
    answer: Webpack used to stub some Node built-ins to empty objects, so the import silently did nothing. Turbopack fails loudly instead.
  - question: How do I stop this happening again?
    answer: Add import 'server-only' to the module. Any client file importing it then fails with a message naming that rule, rather than deep inside the bundler.
---

A client component imported a Node built-in. There is no filesystem in a
browser.

```text
the chunking context (unknown) does not support external modules (request: node:fs)
```

## The code that produces it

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
import { Report } from './report';

export default function Page() {
  return <Report />;
}

// file: app/report.tsx
'use client';

import { readFileSync } from 'node:fs';

export function Report() {
  const text = readFileSync('report.txt', 'utf8');
  return <pre>{text}</pre>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/report.tsx
Error: Code generation for chunk item errored
An error occurred while generating the chunk item [project]/app/report.tsx [app-client] (ecmascript)

Caused by:
- the chunking context (unknown) does not support external modules (request: node:fs)

Debug info:
- An error occurred while generating the chunk item [project]/app/report.tsx [app-client] (ecmascript)
- Execution of <EcmascriptModuleAsset as EcmascriptChunkPlaceable>::chunk_item_content failed
- Execution of *EcmascriptChunkItemContent::new failed
- Execution of EcmascriptModuleContent::new failed
- the chunking context (unknown) does not support external modules (request: node:fs)

Import trace:
  Server Component:
    ./app/report.tsx
    ./app/page.tsx
```

### How to read it

This one is noisier than the other build errors, so read it in this order.

| Read | For |
| --- | --- |
| `Import trace` at the bottom | **your file**: `./app/report.tsx` |
| `(request: node:fs)` | the module that cannot be bundled |
| `[app-client]` | the bundle it was being built for |
| The `Debug info` block | nothing; it is Turbopack's internals |

Four of those lines are the same sentence at four levels of the bundler. The
two that matter are the request and the trace.

:::note
The trace says "Server Component" even though `report.tsx` is marked
`'use client'`. It is describing the import chain from the server tree, which
is how the file was reached. Read it as the path to the file, not as a claim
about its kind.
:::

## Fix 1 — do the work on the server

Usually the component did not need to be a client component at all.

```tsx
// app/report.tsx — no directive
import { readFileSync } from 'node:fs';

export async function Report() {
  const text = readFileSync('report.txt', 'utf8');
  return <pre>{text}</pre>;
}
```

A server component can read files, because it runs where files exist.

## Fix 2 — keep the interactivity, move the data

When the component genuinely needs state, split it. The server reads, the
client displays.

```tsx
// app/page.tsx — server
import { readFileSync } from 'node:fs';
import { ReportView } from './report-view';

export default async function Page() {
  const text = readFileSync('report.txt', 'utf8');
  return <ReportView text={text} />;
}
```

```tsx
// app/report-view.tsx — client
'use client';

import { useState } from 'react';

export function ReportView({ text }: { text: string }) {
  const [wrap, setWrap] = useState(false);
  return (
    <>
      <button onClick={() => setWrap(!wrap)}>Toggle wrap</button>
      <pre style={{ whiteSpace: wrap ? 'pre-wrap' : 'pre' }}>{text}</pre>
    </>
  );
}
```

A string crosses the boundary happily. A filesystem does not.

## Fix 3 — fetch it at runtime

If the file has to be read after the page loads, expose it through a
[route handler](/nextjs/route-handlers/) and fetch it from the client.

| You need | Use |
| --- | --- |
| The contents at render time | a server component |
| The contents plus interactivity | server reads, client displays |
| The contents on demand, later | a route handler plus `fetch` |
| The contents in the browser | not possible; there is no filesystem |

## Which modules do this

| Import | In a client component |
| --- | --- |
| `node:fs`, `node:path`, `node:crypto` | fails |
| `node:child_process`, `node:net` | fails |
| A library that imports one of those | fails, naming the library |
| `crypto.randomUUID()` from the Web API | fine |
| A pure library with no Node imports | fine |

The third row is the common case in a real project: you did not import
`node:fs`, a dependency did, and the trace names the dependency.

## Why it happens

The bundler has to produce a file the browser can run. A Node built-in has no
browser equivalent to emit, so chunk generation fails.

```text
'use client' file
  -> follow imports
  -> reach node:fs
  -> nothing to emit for a browser
  -> fail
```

Webpack used to stub several of these to empty objects, which is why older
tutorials import them in components and nobody noticed: the call silently
returned nothing. Turbopack refuses instead, which is more work on the day and
less work for the next year.

## Stopping it happening again

```tsx
import 'server-only';

export function readReport() {
  return readFileSync('report.txt', 'utf8');
}
```

A client file importing this now fails with a message about the
`server-only` rule, naming your module, rather than failing four levels deep
in the bundler. On a module that touches the filesystem, a database or a
secret, it is worth the one line.
