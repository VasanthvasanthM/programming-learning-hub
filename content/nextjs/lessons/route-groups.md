---
title: Route groups
description: How a folder in round brackets organises the app directory without adding a URL segment, and why that is the only clean way to give a subtree its own layout.
kind: lesson
track: nextjs
block: A · Routing
order: 5
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A folder named in round brackets, like (marketing), is a route group. It does not appear in the URL. Use it to give part of your app its own layout, or to group files, without changing a single address."
faq:
  - question: Does a route group change the URL?
    answer: No. That is its whole purpose. app/(marketing)/pricing/page.tsx serves /pricing, exactly as app/pricing/page.tsx would.
  - question: Why would I use one?
    answer: To give a subtree its own layout. Without a group you would need a real folder, which would add a segment to every URL inside it.
  - question: Can two groups define the same route?
    answer: No. If (a)/about/page.tsx and (b)/about/page.tsx both exist, both resolve to /about and the build fails on the conflict.
  - question: Can a route group hold its own root layout?
    answer: Yes. If no layout sits above them, each group can own its html and body tags, which lets two parts of a site have completely different shells.
---

A folder in **round brackets** is a route group.

It organises files. It does **not** appear in the URL.

```text
app/(marketing)/pricing/page.tsx   ->  /pricing
```

:::syntax
```text
app/
  (marketing)/        <- not in any URL
    layout.tsx        <- applies to everything inside
    pricing/page.tsx  -> /pricing
```

Any name works, as long as it is wrapped in `( )`.
:::

## Example

```next
// route: /pricing
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/(marketing)/layout.tsx
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <nav>Marketing nav</nav>
      {children}
    </div>
  );
}

// file: app/(marketing)/pricing/page.tsx
export default function Pricing() {
  return <h1>Pricing</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><div><nav>Marketing nav</nav><h1>Pricing</h1></div></body></html>
```

### Example explained

- The URL is `/pricing`, with no `marketing` in it.
- The group's layout still applied, so the nav is there.
- A group is invisible to the URL and visible to the layout tree.

On this page you will learn:

- what the round brackets do
- why a plain folder is not a substitute
- how to give two parts of a site different layouts
- what happens when two groups claim the same URL

## Group versus folder

Both organise files. Only one of them is free.

| | `app/marketing/pricing` | `app/(marketing)/pricing` |
| --- | --- | --- |
| URL | `/marketing/pricing` | `/pricing` |
| Can have its own layout | yes | yes |
| Shows up in the address bar | yes | no |

So the group is the tool for *layout* grouping, and a plain folder is the tool
for *URL* grouping.

## Two groups, two layouts

This is the main use. Split the app in two, give each half its own shell, and
keep every URL short.

```next
// route: /dashboard
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/(marketing)/layout.tsx
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div><nav>Marketing</nav>{children}</div>;
}

// file: app/(marketing)/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}

// file: app/(marketing)/pricing/page.tsx
export default function Pricing() {
  return <h1>Pricing</h1>;
}

// file: app/(app)/layout.tsx
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div><aside>Sidebar</aside>{children}</div>;
}

// file: app/(app)/dashboard/page.tsx
export default function Dashboard() {
  return <h1>Dashboard</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><div><aside>Sidebar</aside><h1>Dashboard</h1></div></body></html>
```

`/dashboard` got the sidebar. `/pricing` would get the nav instead. Neither URL
mentions a group.

Here is the same project's route table:

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/(marketing)/layout.tsx
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div><nav>Marketing</nav>{children}</div>;
}

// file: app/(marketing)/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}

// file: app/(marketing)/pricing/page.tsx
export default function Pricing() {
  return <h1>Pricing</h1>;
}

// file: app/(app)/layout.tsx
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div><aside>Sidebar</aside>{children}</div>;
}

// file: app/(app)/dashboard/page.tsx
export default function Dashboard() {
  return <h1>Dashboard</h1>;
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
├ ○ /dashboard
└ ○ /pricing

○  (Static)  prerendered as static content
```

Four routes, no group names. `(marketing)` and `(app)` appear nowhere.

:::note
`app/(marketing)/page.tsx` serves `/`. A group adds no segment, so a page
directly inside one is the page of the folder above.
:::

## Why it works

The router builds URLs from folder names, then **drops** any name wrapped in
round brackets.

```text
app/(app)/dashboard/page.tsx
  (app)       dropped from the URL, kept in the layout tree
  dashboard   /dashboard
```

Two rules follow from that one step:

- **Layouts still apply.** The group is a real folder in the tree, so its
  `layout.tsx` wraps everything inside it.
- **URLs can collide.** Two groups that lead to the same path produce the same
  URL twice, and the build refuses it.

A group can also hold its own root layout, when nothing above it has one. That
is how two halves of a site get entirely different `<html>` shells.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `/marketing/pricing` | the group is not in the URL | use a plain folder for a real segment |
| Two groups with the same inner path | the build fails on duplicate routes | one route, one owner |
| Using a group to hide a segment from users | it is not security, only tidiness | authorisation goes in code |
| A space in the group name | the folder is not recognised | keep it simple: `(marketing)` |
| Expecting a group to isolate state | it is only a folder | state is per component, not per group |
| Repeating `<html>` in a group layout under a root layout | two documents | only one root layout in any path |

## Practice

<details><summary>Give /login a bare page with no site navigation, while / keeps it.</summary>

```next
// route: /login
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/(site)/layout.tsx
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div><nav>Home / Pricing</nav>{children}</div>;
}

// file: app/(site)/page.tsx
export default function Home() {
  return <h1>Home</h1>;
}

// file: app/(auth)/login/page.tsx
export default function Login() {
  return <h1>Sign in</h1>;
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><h1>Sign in</h1></body></html>
```

`/login` sits in `(auth)`, which has no layout of its own, so it gets only the
root layout. `/` sits in `(site)` and keeps the nav. Both URLs stay one segment
long.

</details>

:::keypoints
- `(name)` is a route group: it organises files and adds no URL segment.
- Its `layout.tsx` still wraps everything inside it.
- A page directly inside a group serves the parent folder's URL.
- Two groups resolving to the same URL is a build error.
- Use a group for layout grouping, a plain folder for URL grouping.
- A group can own a root layout when nothing above it has one.
:::
