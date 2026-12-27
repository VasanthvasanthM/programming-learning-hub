---
title: Linking and navigation
description: What next/link renders, why it beats a plain anchor tag inside your app, and which navigation jobs need the router hook in a client component instead.
kind: lesson
track: nextjs
block: A · Routing
order: 6
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Use <Link href=\"/about\"> from next/link for navigation inside your app. It renders a plain anchor tag, then intercepts the click and swaps only the parts of the page that changed, instead of reloading the document."
faq:
  - question: What does Link actually render?
    answer: An ordinary anchor tag with your href. The difference is the click handler it attaches in the browser, which swaps route segments instead of reloading the page.
  - question: When should I use a plain anchor instead?
    answer: For external URLs, and for anything that must leave your app. Link only helps for routes your own app serves.
  - question: Do I need 'use client' to use Link?
    answer: No. Link works inside a server component. Only the router hooks, like useRouter and usePathname, need a client component.
  - question: How do I navigate after a form submits or a timer fires?
    answer: Use useRouter from next/navigation inside a client component, then call router.push. There is no link to click in that case.
---

Use `<Link>` from `next/link` for links **inside your app**.

It renders a plain `<a>`, then makes the click swap only what changed.

:::syntax
```tsx
import Link from 'next/link';

<Link href="/about">About</Link>
```

`href` takes the same paths your folders produce.
:::

## Example

```next
// file: app/page.tsx
import Link from 'next/link';

export default function Home() {
  return (
    <nav>
      <Link href="/about">About</Link>
      <Link href="/blog/hello">A post</Link>
    </nav>
  );
}
```

```output
<nav><a href="/about">About</a><a href="/blog/hello">A post</a></nav>
```

### Example explained

- Two `<Link>` elements produced two `<a>` elements.
- The `href` came through unchanged.
- No wrapper, no extra attributes, no `'use client'` needed.
- The difference is invisible in HTML. It is in the click.

On this page you will learn:

- what `Link` renders and what it adds
- when a plain `<a>` is the right choice
- how to pass query strings
- how to navigate without a click

## Link or anchor

| Target | Use | Why |
| --- | --- | --- |
| A route in this app | `<Link href="/about">` | no full reload, layouts stay mounted |
| An external site | `<a href="https://…">` | `Link` cannot help; it is another origin |
| A file download | `<a href="/report.pdf">` | not a route |
| An anchor on this page | `<a href="#top">` | no navigation at all |

```next
// file: app/layout.tsx
import Link from 'next/link';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/">Home</Link>
          <Link href="/blog" prefetch={false}>Blog</Link>
          <Link href="/search?q=socks">Search</Link>
          <a href="https://example.com">External</a>
        </nav>
        {children}
      </body>
    </html>
  );
}

// file: app/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><nav><a href="/">Home</a><a href="/blog">Blog</a><a href="/search?q=socks">Search</a><a href="https://example.com">External</a></nav><h1>Home</h1></body></html>
```

### Example explained

- All four came out as `<a>` with the href you gave.
- `prefetch={false}` left **no trace in the HTML**. It changes browser
  behaviour, not markup.
- A query string in `href` is passed through as written.
- The external link is a plain `<a>`, and there is no reason for it not to be.

## Navigating without a click

A link needs something to click. For navigation after a submit, a timer or a
check, use the router hook.

```tsx
'use client';

import { useRouter } from 'next/navigation';

export function SaveButton() {
  const router = useRouter();
  return <button onClick={() => router.push('/done')}>Save</button>;
}
```

| Hook | Gives you | Needs `'use client'` |
| --- | --- | --- |
| `useRouter()` | `push`, `replace`, `back`, `refresh` | yes |
| `usePathname()` | the current path | yes |
| `useSearchParams()` | the current query string | yes |

:::warning
These three are hooks, so the file needs `'use client'`. `Link` does not. A
nav bar that only links can stay a server component.
:::

## Why it works

`Link` renders an anchor and attaches a click handler in the browser.

```text
1. render <a href="/about">
2. in the browser, intercept the click
3. fetch only the segments that changed
4. swap them in, keeping the layouts mounted
```

Three consequences:

- **Layout state survives.** A sidebar's scroll position is not lost, because
  the sidebar was never unmounted.
- **No white flash.** The document is not replaced, so the browser never
  repaints from scratch.
- **It degrades to a normal link.** With JavaScript disabled it is still an
  `<a href>` that works.

Prefetching is the fourth part: Next fetches a linked route in the background
when the link appears, which is why navigation often looks instant.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `<a href="/about">` inside the app | a full page reload, layout state lost | use `<Link>` |
| `<Link>` to an external site | no benefit, and prefetch noise | use a plain `<a>` |
| `useRouter` in a server component | the boundary error | add `'use client'` |
| Importing `useRouter` from `next/router` | that is the Pages Router module | import from `next/navigation` |
| Expecting `prefetch` to change the HTML | it changes fetching, not markup | check the network panel |
| `router.push` for an external URL | it is for app routes | use `window.location` |

## Practice

<details><summary>Build a nav that links to three routes and stays a server component.</summary>

```next
// file: app/layout.tsx
import Link from 'next/link';

const pages = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs/intro', label: 'Docs' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          {pages.map((page) => (
            <Link key={page.href} href={page.href}>
              {page.label}
            </Link>
          ))}
        </nav>
        {children}
      </body>
    </html>
  );
}

// file: app/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><nav><a href="/">Home</a><a href="/pricing">Pricing</a><a href="/docs/intro">Docs</a></nav><h1>Home</h1></body></html>
```

No `'use client'` anywhere. The nav is data plus `Link`, and neither needs the
browser.

</details>

:::keypoints
- `<Link href="…">` from `next/link` is for routes your app serves.
- It renders a plain `<a>` and intercepts the click.
- Layouts stay mounted, so their state survives navigation.
- `Link` works in a server component; the router hooks do not.
- Use a plain `<a>` for external URLs and files.
- `useRouter`, `usePathname` and `useSearchParams` come from `next/navigation`.
:::
