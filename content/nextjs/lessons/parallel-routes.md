---
title: Parallel routes
description: How an @folder becomes a second slot in one layout, why every slot must cover the same URLs in Next 16, and what default.tsx is actually for.
kind: lesson
track: nextjs
block: A · Routing
order: 10
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A folder named @sales becomes a named slot. The layout receives it as a prop beside children, so one URL can render several independent sections. Every slot must be able to render every URL the others can, or the build fails."
faq:
  - question: Does an @folder appear in the URL?
    answer: No. Like a route group it adds no segment. It adds a prop to the layout instead, named after the folder without the at sign.
  - question: What is default.tsx for?
    answer: It is what a slot renders for a URL it has no page for. Without one, that URL has no complete route and Next 16 fails the build.
  - question: Why did this work in Next 14 and not now?
    answer: Strict route matching became the default in Next 16. Mismatched slots used to render nothing silently; now they stop the build and name the missing file.
  - question: How is this different from just rendering two components?
    answer: Each slot navigates independently and has its own loading and error files. Two components in one page share the page's loading state.
---

A folder named `@sales` becomes a **named slot** in its layout.

The layout receives it as a prop, beside `children`.

:::syntax
```text
app/dashboard/
  layout.tsx          receives { children, sales, team }
  page.tsx            -> children
  @sales/page.tsx     -> sales
  @team/page.tsx      -> team
```

The `@` never appears in the URL.
:::

## Example

One URL, three sections, each from its own file.

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/dashboard/layout.tsx
export default function DashboardLayout({
  children,
  sales,
  team,
}: {
  children: React.ReactNode;
  sales: React.ReactNode;
  team: React.ReactNode;
}) {
  return (
    <div>
      <section>{children}</section>
      <aside>{sales}</aside>
      <aside>{team}</aside>
    </div>
  );
}

// file: app/dashboard/page.tsx
export default function Dashboard() {
  return <h1>Overview</h1>;
}

// file: app/dashboard/@sales/page.tsx
export default async function Sales() {
  const total = await Promise.resolve(1284);
  return <p>Sales: {total}</p>;
}

// file: app/dashboard/@team/page.tsx
export default function Team() {
  return <p>Team: 6 people</p>;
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
┌ ○ /_not-found
└ ○ /dashboard

○  (Static)  prerendered as static content
```

### Example explained

- Five files, **one** route: `/dashboard`.
- `@sales` and `@team` add no segments, so there is no `/dashboard/sales`.
- The layout's props are named after the folders, without the `@`.
- `page.tsx` arrives as `children`, as always.

On this page you will learn:

- how a slot becomes a layout prop
- the rule Next 16 enforces across slots
- what `default.tsx` does
- when a slot is worth the trouble

## Slots are props

| Folder | Layout prop |
| --- | --- |
| `page.tsx` | `children` |
| `@sales/page.tsx` | `sales` |
| `@team/page.tsx` | `team` |

A layout that forgets to render one of them simply renders nothing there. No
error, no warning — exactly like forgetting `children`.

## Every slot must cover every URL

This is the rule that catches people, and in Next 16 it is enforced.

Add `app/dashboard/@team/settings/page.tsx` and `/dashboard/settings` becomes a
URL the `team` slot can render. The other slots cannot, so the build stops.

```next-errors
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/dashboard/layout.tsx
export default function DashboardLayout({
  children,
  sales,
  team,
}: {
  children: React.ReactNode;
  sales: React.ReactNode;
  team: React.ReactNode;
}) {
  return (
    <div>
      <section>{children}</section>
      <aside>{sales}</aside>
      <aside>{team}</aside>
    </div>
  );
}

// file: app/dashboard/page.tsx
export default function Dashboard() {
  return <h1>Overview</h1>;
}

// file: app/dashboard/@sales/page.tsx
export default async function Sales() {
  const total = await Promise.resolve(1284);
  return <p>Sales: {total}</p>;
}

// file: app/dashboard/@team/page.tsx
export default async function Team() {
  return <p>Team: 6 people</p>;
}

// file: app/dashboard/@team/settings/page.tsx
export default function TeamSettings() {
  return <p>Team settings</p>;
}

// file: app/dashboard/@sales/default.tsx
export default function SalesDefault() {
  return null;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
⚠ Strict route matching is enabled by default. This validation indicates a bug in your app's route structure, but you can temporarily restore loose route matching by setting `deprecated.looseRouteMatching` to `true` in your Next.js config.

> Build error occurred
Error: Turbopack build failed with 2 errors:
./app/dashboard/layout.tsx
Error: Parallel route slots cannot render the same URLs
The following layouts have parallel route slots that cannot render the same URLs:
app/dashboard/layout.tsx
- /dashboard/settings is missing a matching page or default.tsx in children

Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.

./app/dashboard/@team/settings/page.tsx
Error: Unmatched app pages
The following page files do not match any complete route:
- app/dashboard/@team/settings/page.tsx

Every page must be part of at least one complete route. Add matching pages or default files for the sibling parallel route slots, or remove the unreachable pages.
```

### How to read it

| Line | What it means |
| --- | --- |
| `Strict route matching is enabled by default` | this is new in Next 16 |
| `missing a matching page or default.tsx in children` | the slot to fix, named |
| `Unmatched app pages` | the file that can never be reached |
| `@sales/default.tsx` present | which is why `sales` is **not** in the list |

The fix is `app/dashboard/default.tsx`. The error names the slot that needs it,
so you do not have to work it out.

:::warning
This built silently in Next 14. Mismatched slots rendered nothing, which looked
like a styling problem rather than a routing one. Strict matching turns that
into a build failure that names the file.
:::

## What default.tsx renders

A slot's `default.tsx` is what it shows for a URL it has no page for.

| Slot has | At `/dashboard/settings` |
| --- | --- |
| `settings/page.tsx` | that page |
| `default.tsx` only | the default |
| neither | **build error** |

Returning `null` is normal and common. The file exists to say "this slot shows
nothing here", which is different from "this slot was forgotten".

## When a slot is worth it

| Use a slot | Use a component |
| --- | --- |
| The section navigates on its own | it changes only with the page |
| It needs its own `loading.tsx` | the page's loading state is fine |
| It needs its own `error.tsx` | one boundary covers everything |
| A modal over the current page | no independent URL |

If a section always changes with the page, a plain component is simpler and has
none of the URL-matching rules.

## Why it works

A slot is a folder the router reads but never puts in the URL.

```text
app/dashboard/@sales/page.tsx
  @sales      -> a prop named `sales`, no URL segment
  page.tsx    -> what that prop renders at /dashboard
```

So one URL resolves to **several** trees at once, and the layout places them.
Two consequences follow directly:

- **Every slot must answer every URL.** The layout renders all its slots on
  every matching URL, so a slot with nothing to show has to say so with
  `default.tsx`.
- **Each slot navigates alone.** It is its own subtree, so it has its own
  loading and error boundaries, and a navigation inside one leaves the others
  mounted.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A slot with deeper routes than its siblings | the strict-matching build error | add `default.tsx` to each sibling |
| Forgetting to render a slot prop | that section is silently missing | render every prop the folders declare |
| Expecting `/dashboard/sales` to exist | `@` adds no segment | use a real folder for a real URL |
| `default.tsx` that returns nothing | a render error | return `null` explicitly |
| Using slots for sections that always change together | needless rules | use components |
| Enabling `looseRouteMatching` to silence it | the mismatch is still there | add the missing file |

## Practice

<details><summary>Give a dashboard an independent activity feed beside its main page.</summary>

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/dashboard/layout.tsx
export default function DashboardLayout({
  children,
  activity,
}: {
  children: React.ReactNode;
  activity: React.ReactNode;
}) {
  return (
    <div>
      <main>{children}</main>
      <aside>{activity}</aside>
    </div>
  );
}

// file: app/dashboard/page.tsx
export default function Dashboard() {
  return <h1>Overview</h1>;
}

// file: app/dashboard/@activity/page.tsx
export default async function Activity() {
  const events = await Promise.resolve(['signup', 'refund']);
  return (
    <ul>
      {events.map((event) => (
        <li key={event}>{event}</li>
      ))}
    </ul>
  );
}

// file: app/dashboard/@activity/loading.tsx
export default function ActivityLoading() {
  return <p>Loading activity…</p>;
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
┌ ○ /_not-found
└ ○ /dashboard

○  (Static)  prerendered as static content
```

Two slots, one URL, and the feed has its own `loading.tsx`. Because neither slot
has routes the other lacks, no `default.tsx` is needed yet — add
`@activity/settings/page.tsx` and the build will ask for one.

</details>

:::keypoints
- `@folder` is a named slot and adds no URL segment.
- The layout receives it as a prop named after the folder.
- Every slot must be able to render every URL its siblings can.
- `default.tsx` is what a slot shows for a URL it has no page for.
- Strict route matching is the Next 16 default and names the missing file.
- Use a slot only when the section navigates, loads or fails independently.
:::
