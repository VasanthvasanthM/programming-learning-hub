---
title: Intercepting routes
description: How a folder in round brackets with dots catches a navigation and shows it in place, why the full page still exists, and what the route table reveals.
kind: lesson
track: nextjs
block: A · Routing
order: 11
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A folder named (.)photos catches a link to /photos from inside your app and renders it in the current layout instead of navigating away. The real route still exists, so a reload or a shared link shows the full page."
faq:
  - question: What do the dots mean?
    answer: They count levels, like a relative path. (.) is the same level, (..) is one above, (..)(..) is two above, and (...) is the app root.
  - question: Does the interception apply to a direct visit?
    answer: No. Only to a client-side navigation from inside your app. Typing the URL or reloading renders the real route, which is what makes a shared link work.
  - question: Why do I need a parallel route as well?
    answer: Because the intercepted content has to render somewhere alongside the current page. The slot is that somewhere, and its default.tsx is what shows when nothing is intercepted.
  - question: Is this just a modal?
    answer: A modal is the usual use, but the mechanism is general. Anything that should appear in place on navigation and standalone on a direct visit fits.
---

A folder like `(.)photos` **catches** a navigation to `/photos` and renders it
where you are.

The real route still exists for a direct visit.

:::syntax
```text
app/
  @modal/(.)photos/[id]/page.tsx   the intercepted view
  photos/[id]/page.tsx             the real page
```

`(.)` counts levels, like `./` in a path.
:::

## Example

A link, a modal on click, and a full page on reload.

```next-build
// file: app/layout.tsx
export default function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        {modal}
      </body>
    </html>
  );
}

// file: app/page.tsx
import Link from 'next/link';

export default function Home() {
  return (
    <main>
      <Link href="/photos/1">Photo one</Link>
    </main>
  );
}

// file: app/default.tsx
export default function Default() {
  return null;
}

// file: app/@modal/default.tsx
export default function ModalDefault() {
  return null;
}

// file: app/@modal/(.)photos/[id]/page.tsx
export default async function PhotoModal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <dialog open>Photo {id} in a modal</dialog>;
}

// file: app/photos/[id]/page.tsx
export default async function Photo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <h1>Photo {id}</h1>;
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
├ ƒ /(.)photos/[id]
└ ƒ /photos/[id]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

### Example explained

- `/(.)photos/[id]` and `/photos/[id]` are **both** in the table.
- They are separate entries, because they are separate renders.
- Clicking the link inside the app gets the first, in the modal slot.
- Reloading that URL gets the second, as a whole page.
- `app/default.tsx` and `app/@modal/default.tsx` both return `null`.

On this page you will learn:

- what the dot notation counts
- why the real route must still exist
- why a parallel slot is part of the recipe
- when the interception does and does not happen

## The dot notation

The dots are relative, and they count **route segments**, not folders on disk.

| Marker | Matches a route |
| --- | --- |
| `(.)photos` | at the same level |
| `(..)photos` | one level above |
| `(..)(..)photos` | two levels above |
| `(...)photos` | from the `app` root |

A slot folder such as `@modal` adds no segment, so `(.)` inside `app/@modal/`
still means "the same level as `app/`".

:::warning
Two levels up is written `(..)(..)`, not `(...)`. The three-dot form means the
root. It looks like a typo and is not.
:::

## Interception is for in-app navigation only

| How the URL is reached | What renders |
| --- | --- |
| A `<Link>` click inside the app | the intercepted view |
| Typing the URL | the real page |
| A reload | the real page |
| A shared link | the real page |

That split is the whole point. A modal is pleasant while browsing and useless
when somebody sends you the link.

So the real page is not scaffolding. It is half the feature.

## Why the slot is required

The intercepted content has to appear **somewhere** while the current page
stays on screen. A parallel slot is that somewhere.

```text
app/layout.tsx            renders {children} and {modal}
app/@modal/default.tsx    null, when nothing is intercepted
app/@modal/(.)photos/...  the modal, when something is
```

| File | Why it exists |
| --- | --- |
| `app/@modal/default.tsx` | the slot shows nothing on most URLs |
| `app/default.tsx` | the `children` slot needs the same cover |
| `app/@modal/(.)photos/[id]/page.tsx` | the intercepted view |
| `app/photos/[id]/page.tsx` | the real route |

Without the `default.tsx` files the slots have no answer for other URLs, which
is the strict-matching error from
[parallel routes](/nextjs/parallel-routes/).

## Why it works

The router matches two trees for one URL and picks by **how you arrived**.

```text
client-side navigation  ->  @modal/(.)photos/[id]   the current page stays
a fresh request         ->  photos/[id]             a whole page
```

Hence the behaviour:

- **Both appear in the route table.** They are two renders, not one with a
  flag.
- **A reload cannot intercept.** There is no current page to render over, so
  the real route answers.
- **Dismissing is a navigation.** The URL put the modal there, so closing it
  means going back, not setting state.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No real `photos/[id]/page.tsx` | a shared link 404s | the real route is half the feature |
| No `default.tsx` in the slot | the strict-matching build error | add it, returning `null` |
| Expecting a reload to show the modal | it shows the full page | that is the design |
| `(..)` when the slot adds no segment | dots count segments, not folders | `@modal` is not a level |
| Closing the modal with state | the URL still says `/photos/1` | navigate back |
| Using it for a dialog with no URL | needless routing | plain state is fine |

## Practice

<details><summary>Open settings over the current page, and still serve it on reload.</summary>

```next-build
// file: app/layout.tsx
export default function RootLayout({
  children,
  panel,
}: {
  children: React.ReactNode;
  panel: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        {panel}
      </body>
    </html>
  );
}

// file: app/default.tsx
export default function Default() {
  return null;
}

// file: app/@panel/default.tsx
export default function PanelDefault() {
  return null;
}

// file: app/page.tsx
import Link from 'next/link';

export default function Home() {
  return (
    <main>
      <Link href="/settings">Settings</Link>
    </main>
  );
}

// file: app/@panel/(.)settings/page.tsx
export default function SettingsPanel() {
  return <dialog open>Settings, in a panel</dialog>;
}

// file: app/settings/page.tsx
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
├ ○ /(.)settings
└ ○ /settings

○  (Static)  prerendered as static content
```

Four files beyond the pages, and each is required: two `default.tsx` files for
strict matching, the interceptor, and the real route a shared link needs.

</details>

:::keypoints
- `(.)folder` intercepts a navigation to that route and renders it in place.
- The dots count route segments: `(.)`, `(..)`, `(..)(..)`, `(...)`.
- Interception happens only for in-app navigation, never on a reload.
- The real route must still exist, and that is what makes a shared link work.
- A parallel slot gives the intercepted view somewhere to render.
- Both routes appear separately in the build's route table.
:::
