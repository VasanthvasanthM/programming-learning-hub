---
title: Layouts and nesting
description: How layout.tsx wraps every route below it, how nested layouts compose from the root down, and why a layout does not re-render when you navigate inside it.
kind: lesson
track: nextjs
block: A · Routing
order: 2
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A layout.tsx wraps its own route and every route below it. Layouts nest, so a page inside two folders with layouts is wrapped by both, outermost first. The root layout must render the html and body tags, because nothing above it does."
faq:
  - question: Does a layout re-render when I navigate between pages inside it?
    answer: No. Next keeps the layout mounted and swaps only the page below it. State inside a layout survives navigation, which is why a sidebar keeps its scroll position.
  - question: Why does my root layout need html and body tags?
    answer: Because nothing wraps it. The root layout is the outermost thing Next renders, so it owns the document shell. Nested layouts must not repeat those tags.
  - question: What is the difference between layout.tsx and template.tsx?
    answer: A layout stays mounted across navigation. A template remounts on every navigation, so its state resets and its effects run again.
  - question: Can a layout fetch data?
    answer: Yes. A layout is a server component like a page, so it can be async and await data. It runs once per request, not once per page inside it.
---

A `layout.tsx` wraps its own route **and everything below it**.

Layouts nest. The outermost one renders first.

:::syntax
```tsx
export default function Layout({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>;
}
```

`children` is the page, or the next layout down. It is required.
:::

## Example

```next
// route: /dashboard/settings
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>Acme</header>
        {children}
      </body>
    </html>
  );
}

// file: app/dashboard/layout.tsx
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <nav>Sidebar</nav>
      <main>{children}</main>
    </div>
  );
}

// file: app/dashboard/settings/page.tsx
export default function Settings() {
  return <h1>Settings</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><header>Acme</header><div><nav>Sidebar</nav><main><h1>Settings</h1></main></div></body></html>
```

### Example explained

- Two layouts and one page, for the URL `/dashboard/settings`.
- The root layout rendered first, so `<header>` is outermost.
- The dashboard layout rendered next, so `<nav>` is inside the body.
- The page is innermost, inside `<main>`.

On this page you will learn:

- how `children` connects a layout to what is below it
- the order nested layouts render in
- what belongs in the root layout and what must not
- why layouts keep their state during navigation

## The nesting order

The URL decides which layouts apply. One per folder, from the root down.

```text
URL           /dashboard/settings

app/layout.tsx                 <- always
app/dashboard/layout.tsx       <- because /dashboard is in the URL
app/dashboard/settings/page.tsx
```

The HTML comes out in that same order, outside in.

| Folder in the URL | Has a layout? | Applies |
| --- | --- | --- |
| `app/` | yes | always |
| `app/dashboard/` | yes | to `/dashboard` and below |
| `app/dashboard/settings/` | no | — |

A folder without a `layout.tsx` adds nothing. It is not an error.

## The root layout is special

`app/layout.tsx` is required, and it owns the document.

| Rule | Root layout | Nested layout |
| --- | --- | --- |
| Required | yes | no |
| Renders `<html>` and `<body>` | yes | never |
| Can be `async` | yes | yes |
| Receives `children` | yes | yes |

:::warning
Only the root layout renders `<html>` and `<body>`. A nested layout that
repeats them produces invalid HTML with two documents inside each other.
:::

## A layout can fetch data

A layout is a server component, so it can be `async`.

```next
// route: /reports
// file: app/layout.tsx
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await Promise.resolve({ name: 'Ada' });

  return (
    <html lang="en">
      <body>
        <header>Signed in as {user.name}</header>
        {children}
      </body>
    </html>
  );
}

// file: app/reports/page.tsx
export default function Reports() {
  return <h1>Reports</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><header>Signed in as <!-- -->Ada</header><h1>Reports</h1></body></html>
```

The layout fetched once. Every page below it gets that header.

## Why it works

Next builds **one tree per URL** out of the files on the path.

```text
1. split the URL into segments
2. for each segment, collect layout.tsx if present
3. nest them, outermost first
4. put page.tsx at the centre
```

That produces the behaviour people find surprising:

- **Navigation inside a layout does not remount it.** Only the segments that
  changed are replaced, so the layout and its state stay.
- **A layout runs once, not once per child.** It is above the page, not around
  each item on it.
- **Sibling routes share a layout instance.** Moving from `/dashboard/settings`
  to `/dashboard/billing` swaps the page only.

So a sidebar keeps its scroll position for free. That is the point of the
design.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting to render `children` | the page disappears, with no error | render `{children}` |
| `<html>` inside a nested layout | two documents, broken HTML | only the root layout has it |
| No `app/layout.tsx` at all | the build fails | every app needs a root layout |
| Expecting a layout to re-run on navigation | stale data, no refetch | use the page, or `template.tsx` |
| Putting `useState` in a layout without a directive | the boundary error | mark the client part, not the layout |
| Fetching per-page data in a layout | it cannot read the page's params properly | fetch in the page |

## Practice

<details><summary>Wrap /shop and everything under it in a shop layout, without touching the home page.</summary>

```next
// route: /shop/socks
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/shop/layout.tsx
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <p>Basket: 0</p>
      {children}
    </div>
  );
}

// file: app/shop/socks/page.tsx
export default function Socks() {
  return <h1>Socks</h1>;
}

// file: app/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><div><p>Basket: 0</p><h1>Socks</h1></div></body></html>
```

The basket line comes from `app/shop/layout.tsx`. Render `/` instead and it is
not there, because the home page is not under `app/shop/`.

</details>

:::keypoints
- `layout.tsx` wraps its own route and every route below it.
- `children` is the page or the next layout down, and it must be rendered.
- Layouts nest from the root down, outermost first.
- Only `app/layout.tsx` renders `<html>` and `<body>`, and it is required.
- A layout stays mounted during navigation, so its state survives.
- Layouts are server components, so they can be `async`.
:::
