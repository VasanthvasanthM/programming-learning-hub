---
title: Metadata
description: How the metadata export becomes real tags in the head, how a title template fills itself in, and which tags Next writes that you never asked for.
kind: lesson
track: nextjs
block: E · Production
order: 41
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "Export a metadata object from a layout or page and Next writes the matching tags into the head. Export generateMetadata instead when the values depend on params or on data, because that version can be async and await them."
faq:
  - question: When do I need generateMetadata instead of metadata?
    answer: When the values depend on the route's params or on fetched data. A plain object is evaluated at build time with no arguments, so it cannot know the slug.
  - question: How does the title template work?
    answer: A layout sets a template such as '%s · Acme'. A page below it sets a plain title, and Next substitutes it into the template.
  - question: Do I have to write Twitter tags myself?
    answer: No. Giving openGraph a title and description makes Next emit matching twitter:card, twitter:title and twitter:description tags as well.
  - question: Can a client component set metadata?
    answer: No. Both exports are read on the server during rendering, so they only work in a server component, which layouts and pages are by default.
---

Export `metadata` from a layout or a page. Next writes the tags.

:::syntax
```tsx
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Home',
  description: 'Everything you need',
};
```

An export, not a component. It can go in any layout or page.
:::

## Example

A layout sets the defaults, and the page sets its own title.

```next-build
// show: head
// file: app/layout.tsx
export const metadata = {
  title: { default: 'Acme', template: '%s · Acme' },
  description: 'Everything you need',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
export const metadata = {
  title: 'Home',
};

export default function Home() {
  return <h1>Home</h1>;
}
```

```output
<meta charSet="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Home</title>
<meta name="description" content="Everything you need"/>
```

### Example explained

- The `<title>` is the page's, not the layout's.
- The `description` came from the layout, because the page set none.
- `charSet` and `viewport` are Next's, added to every page.
- This is the real `<head>` from the prerendered HTML, with the script tags
  removed — their filenames are content hashes.

Metadata **merges down the tree**. The nearest value wins, key by key.

On this page you will learn:

- how the metadata export becomes tags
- how a title template fills itself in
- when you need `generateMetadata`
- which tags Next adds on your behalf

## generateMetadata, for values you must look up

A plain object is evaluated with no arguments, so it cannot know the slug.
Export a function instead.

```next-build
// show: head
// route: /blog/hello
// file: app/layout.tsx
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Acme', template: '%s · Acme' },
  description: 'Everything you need',
};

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

// file: app/blog/[slug]/page.tsx
import type { Metadata } from 'next';

export function generateStaticParams() {
  return [{ slug: 'hello' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  return {
    title: slug,
    description: `The post about ${slug}`,
    openGraph: { title: slug, type: 'article' },
    alternates: { canonical: `/blog/${slug}` },
  };
}

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <h1>{slug}</h1>;
}
```

```output
<meta charSet="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>hello · Acme</title>
<meta name="description" content="The post about hello"/>
<link rel="canonical" href="/blog/hello"/>
<meta property="og:title" content="hello"/>
<meta property="og:description" content="The post about hello"/>
<meta property="og:type" content="article"/>
<meta name="twitter:card" content="summary"/>
<meta name="twitter:title" content="hello"/>
<meta name="twitter:description" content="The post about hello"/>
```

### Example explained

Four things happened that the code does not spell out:

| In the output | Where it came from |
| --- | --- |
| `hello · Acme` | the layout's template, with the page's title in `%s` |
| `og:description` | copied from `description`; the code never set it |
| three `twitter:*` tags | generated because `openGraph` was present |
| `rel="canonical"` | the `alternates.canonical` value |

You wrote four fields and Next wrote nine tags.

:::note
`generateMetadata` receives the same `params` promise as the page, and it can
be `async`. Use it to look up a title from your database.
:::

## The fields worth knowing

| Field | Produces |
| --- | --- |
| `title` | `<title>` |
| `title: { default, template }` | the fallback and the pattern for pages below |
| `description` | `<meta name="description">` |
| `openGraph` | `og:*` tags, plus matching `twitter:*` |
| `alternates.canonical` | `<link rel="canonical">` |
| `robots` | `<meta name="robots">` |
| `icons` | `<link rel="icon">` |

The full list is long. These seven cover almost every real page.

## Where the title template applies

```text
app/layout.tsx       title: { default: 'Acme', template: '%s · Acme' }
app/page.tsx         title: 'Home'      ->  "Home · Acme"
app/about/page.tsx   (no title)         ->  "Acme"
```

| The page sets | The title becomes |
| --- | --- |
| a plain string | the template, filled in |
| nothing | the layout's `default` |
| its own `template` | applies to pages **below** it, not itself |
| `title: { absolute: 'X' }` | exactly `X`, ignoring the template |

:::warning
A `template` never applies to the layout that declares it. That is what
`default` is for, and a layout with a template and no default has no title of
its own.
:::

## Why it works

Both exports are read on the server while the route renders, before any HTML
is written.

```text
1. walk the layouts down to the page
2. read metadata or generateMetadata at each level
3. merge them, nearest value winning
4. write the tags into <head>
```

That order explains the behaviour:

- **It merges per key.** A page that sets only a title keeps the layout's
  description.
- **A function can await.** `generateMetadata` runs in the same pass as the
  component, so it can fetch.
- **It cannot be dynamic in the browser.** Both exports run on the server, so a
  client component has no way to contribute.
- **Derived tags are filled in.** Next copies `description` into
  `og:description` and derives the `twitter:*` set, because almost everybody
  wants the same values in all three places.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `metadata` in a client component | it is ignored silently | move it to a server component |
| Expecting `metadata` to see `params` | it takes no arguments | use `generateMetadata` |
| A `template` with no `default` | that layout's own route has no title | add `default` |
| Setting `twitter` by hand as well | duplicated tags | let `openGraph` derive them |
| Exporting both `metadata` and `generateMetadata` | the build fails on the conflict | pick one per file |
| Checking metadata in the browser inspector | the DOM is post-hydration | read the HTML the server sent |

## Practice

<details><summary>Give every page a suffixed title, and one page a canonical URL.</summary>

```next-build
// show: head
// route: /pricing
// file: app/layout.tsx
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Socks Co', template: '%s | Socks Co' },
  description: 'Socks, delivered',
};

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

// file: app/pricing/page.tsx
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing',
  alternates: { canonical: '/pricing' },
  robots: { index: true, follow: true },
};

export default function Pricing() {
  return <h1>Pricing</h1>;
}
```

```output
<meta charSet="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Pricing | Socks Co</title>
<meta name="description" content="Socks, delivered"/>
<meta name="robots" content="index, follow"/>
<link rel="canonical" href="/pricing"/>
```

The title used the template. The description fell through from the layout. The
canonical and robots tags are the page's own.

</details>

:::keypoints
- Export `metadata` for fixed values, `generateMetadata` for looked-up ones.
- Metadata merges down the tree, with the nearest value winning per key.
- A `title` template applies to pages below the layout, never to it.
- `openGraph` also produces the `twitter:*` tags.
- Both exports run on the server, so a client component cannot set metadata.
- Read the HTML the server sent, not the inspector's DOM.
:::
