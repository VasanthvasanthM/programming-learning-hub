---
title: Third-party components
description: Why a library that uses hooks breaks a server component, how one re-export file fixes it everywhere, and what that wrapper costs in bundle size.
kind: lesson
track: nextjs
block: B · Components
order: 24
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A library whose components use hooks and ship no 'use client' directive cannot be imported by a server component. Re-export it from one small client file and import that instead, which marks the boundary once for the whole app."
faq:
  - question: Why do some libraries work and others do not?
    answer: The ones that work ship 'use client' in their own build. Anything written before the App Router, or published for both routers, usually does not.
  - question: Does the wrapper file need to do anything?
    answer: No. A single line re-exporting the component is enough. The directive is the whole content; the file exists to carry it.
  - question: Does wrapping add to the bundle?
    answer: The wrapper itself is nothing, but the library it names is now in the client graph, so the library ships. That was already true of any component you interact with.
  - question: What if I only need one component from a big library?
    answer: Re-export only that one. Importing the package root can pull in far more than you asked for, depending on how the package is built.
---

A library whose components use hooks and carry **no** `'use client'` cannot be
imported by a server component.

Re-export it from one client file and import that.

:::syntax
```tsx
// app/carousel.tsx
'use client';

export { Carousel } from 'some-carousel-library';
```

One line. The directive is the whole point of the file.
:::

## The error without a wrapper

```next-errors
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/vendor/carousel.tsx
import { useState } from 'react';

export function Carousel({ slides }: { slides: string[] }) {
  const [index, setIndex] = useState(0);
  return (
    <div>
      <button onClick={() => setIndex((index + 1) % slides.length)}>Next</button>
      <p>{slides[index]}</p>
    </div>
  );
}

// file: app/page.tsx
import { Carousel } from './vendor/carousel';

export default function Page() {
  return <Carousel slides={['one', 'two']} />;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/vendor/carousel.tsx:1:10
Error: You're importing a module that depends on `useState` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the `"use client"` directive.
    Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
> 1 | import { useState } from 'react';
    |          ^^^^^^^^
  2 |
  3 | export function Carousel({ slides }: { slides: string[] }) {
  4 |   const [index, setIndex] = useState(0);

Ecmascript file had an error

Import trace:
  Server Component:
    ./app/vendor/carousel.tsx
    ./app/page.tsx
```

`app/vendor/carousel.tsx` stands in for the library here, so the error names a
file you can see. With a real package the path is inside `node_modules` and you
cannot add the directive to it.

That is the problem the wrapper solves: you cannot edit the library, so you
mark the boundary on your own side of it.

On this page you will learn:

- why some libraries need this and others do not
- what the wrapper file contains
- what wrapping costs
- which import to wrap

## The wrapper, and what it ships

```next-build
// find: CAROUSEL-LIBRARY-CODE
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/vendor/carousel.tsx
import { useState } from 'react';

export function Carousel({ slides }: { slides: string[] }) {
  const [index, setIndex] = useState(0);
  return (
    <div data-kind="CAROUSEL-LIBRARY-CODE">
      <button onClick={() => setIndex((index + 1) % slides.length)}>Next</button>
      <p>{slides[index]}</p>
    </div>
  );
}

// file: app/carousel.tsx
'use client';

export { Carousel } from './vendor/carousel';

// file: app/page.tsx
import { Carousel } from './carousel';

export default function Page() {
  return <Carousel slides={['one', 'two']} />;
}
```

```output
client bundle contains "CAROUSEL-LIBRARY-CODE": yes
```

### Example explained

- The same library file, unchanged. Only a one-line wrapper was added.
- The build succeeds, and the library's code **is** in the browser bundle.
- That is not a surprise — the carousel has a click handler, so it has to be.
- The wrapper did not make it ship. Using it interactively did.

The search is for a string in the markup, not a function name: see
[what reached the browser](/nextjs/what-reached-the-browser/) for why names
cannot be searched for.

## Which libraries need it

| The package | Needs a wrapper |
| --- | --- |
| Ships `'use client'` in its build | no |
| Published before the App Router | usually yes |
| Supports both routers | usually yes |
| Pure functions, no hooks | no |
| A context provider | yes, always |

There is no list to memorise. Import it, build, and let the error tell you.

:::tip
Do not wrap pre-emptively. A wrapper around a server-safe library turns code
that could have stayed on the server into code that ships.
:::

## Wrap the import you need

```tsx
// Wasteful: pulls whatever the package root exports.
'use client';
export * from 'big-ui-library';
```

```tsx
// Better: name what you use.
'use client';
export { Dialog, Tooltip } from 'big-ui-library';
```

| Wrapper style | Risk |
| --- | --- |
| `export *` | the whole package can land in the bundle |
| Named re-exports | only what you named, and its dependencies |
| One file per component | the clearest, and the most files |

With a well-built package the difference is small. With a badly-built one it is
the difference between 8 KB and 300 KB, and you cannot tell which you have
without measuring.

## Why it works

The directive marks a **module**, and a re-export is a module like any other.

```text
page.tsx (server)
  -> app/carousel.tsx  ('use client')   <- the boundary starts here
       -> the library                    <- now in the client graph
```

So:

- **The library needs no directive of its own.** Being reachable from a client
  module is enough.
- **One wrapper covers the whole app.** Every page imports your file, not the
  package.
- **The wrapper is free; the library is not.** The boundary moved, so
  everything past it ships.
- **You cannot fix it inside `node_modules`.** Even if you edited the file, the
  next install would undo it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Importing a hook-based library in a page | the build error above | re-export it from a client file |
| Editing the file in `node_modules` | works until the next install | wrap it on your side |
| `'use client'` on the page instead | the whole page ships | wrap the library |
| `export *` from a big package | far more ships than you used | name the exports |
| Wrapping a server-safe library | code that could have stayed on the server ships | wrap only what the build rejects |
| Assuming the wrapper is the cost | the library is the cost | measure the bundle |

## Practice

<details><summary>Use a provider-based library from a server layout.</summary>

```next-build
// file: app/layout.tsx
import { Providers } from './providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

// file: app/vendor/toast.tsx
import { createContext, useState } from 'react';

const ToastContext = createContext<string[]>([]);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [messages] = useState<string[]>([]);
  return <ToastContext value={messages}>{children}</ToastContext>;
}

// file: app/providers.tsx
'use client';

export { ToastProvider as Providers } from './vendor/toast';

// file: app/page.tsx
export default async function Page() {
  const orders = await Promise.resolve(3);
  return <p>{orders} orders</p>;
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
└ ○ /_not-found

○  (Static)  prerendered as static content
```

The layout stays a server component and so does the page. One client file
carries the directive, and it is also where the rename happens, so the rest of
the app never mentions the library's own export name.

</details>

:::keypoints
- A hook-based library with no `'use client'` cannot be imported by a server component.
- Re-export it from one client file and import that everywhere.
- The wrapper's only content is the directive and the re-export.
- The library then joins the client bundle, because the boundary moved.
- Name the exports you need rather than using `export *`.
- Wrap only what the build rejects, never pre-emptively.
:::
