---
title: Headings, outlines and landmarks
description: What each heading level is really sized at, why nesting no longer shrinks an h1, and how headings and landmarks become the two ways to navigate a page.
kind: lesson
track: html
block: B · Structure that means something
order: 6
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Headings are the outline of a document, not a set of six font sizes. Use one h1 for what the page is about and never skip a level, because screen-reader users navigate by jumping from heading to heading and a skipped level reads as missing content.
faq:
  - question: Can a page have more than one h1?
    answer: It is allowed and it is rarely useful. One h1 naming the page, with h2 for each major section, is understood by every tool and by every reader.
  - question: Does an h1 inside a section become smaller?
    answer: Not any more. That rule was in the specification and in browsers for years and has been removed; the measurement below shows a nested h1 at the full 32px in Chrome 159.
  - question: Is it wrong to skip from h2 to h4?
    answer: Yes, in practice. Someone navigating by headings hears the jump as a level with nothing in it. Choose the level by depth and set the size with CSS.
  - question: What is a landmark?
    answer: A region of the page with a role, such as main, navigation or banner. Screen-reader users list them and jump between them, which is the keyboard version of glancing at a layout.
---

Headings are the single most used navigation feature on the web that most
developers never see working. A screen-reader user commonly starts a page by
listing its headings, and that list *is* the page to them.

On this page you will learn:

- why heading sizes stop being useful at level four
- that a nested `<h1>` is no longer shrunk, and never acted as an `<h2>`
- which elements become landmarks, and what each one is for
- why a skipped level is a defect rather than a style choice

:::syntax
```html
<h1>The page</h1>
<h2>A part of it</h2>
<h3>A part of that part</h3>
```

The number is the **depth in the outline**, not the size. Pick the level, then
set the size in CSS.
:::


Which means the sizes are the least important part. Here they are anyway,
because they explain why so many people pick the wrong one.

```html index.html
<h1 data-measure="font-size">Level 1</h1>
<h2 data-measure="font-size">Level 2</h2>
<h3 data-measure="font-size">Level 3</h3>
<h4 data-measure="font-size">Level 4</h4>
<h5 data-measure="font-size">Level 5</h5>
<h6 data-measure="font-size">Level 6</h6>
<p data-measure="font-size">Ordinary paragraph text</p>
```

```output
element | property  | value
--------+-----------+--------
h1      | font-size | 32px
h2      | font-size | 24px
h3      | font-size | 18.72px
h4      | font-size | 16px
h5      | font-size | 13.28px
h6      | font-size | 10.72px
p       | font-size | 16px
```

Read the last three rows together. `<h4>` is **exactly the same size as body
text**, and `<h5>` and `<h6>` are *smaller* than it. A heading that looks like
a heading stops at level three. That is why people reach for `<h3>` when they
need `<h4>`, and break the outline to keep the appearance.

The fix is to choose the level by depth and set the size with CSS. The two
decisions are unrelated.

## A nested h1 no longer shrinks

Many tutorials still say that an `<h1>` inside a `<section>` is rendered
smaller, as though it were an `<h2>`. That was real, it was in browsers for
years, and it is gone.

```html index.html
<h1 data-label="h1 in body" data-measure="font-size">Top level</h1>
<section>
  <h1 data-label="h1 in section" data-measure="font-size">Inside a section</h1>
  <article>
    <h1 data-label="h1 in section > article" data-measure="font-size">Deeper still</h1>
  </article>
</section>
```

```output
element                 | property  | value
------------------------+-----------+------
h1 in body              | font-size | 32px
h1 in section           | font-size | 32px
h1 in section > article | font-size | 32px
```

All three are 32px. The old "document outline algorithm" promised that
sectioning elements would adjust heading levels for you. No screen reader
ever implemented it. It was removed from the specification, along with the
font-size rule that hinted at it. **The heading level you write is the
heading level you get**, at every depth.

## Landmarks are the other way through a page

```html index.html
<style>
  body { margin: 0; }
</style>
<header data-measure="display">Site name</header>
<nav data-measure="display">Links</nav>
<main data-measure="display">
  <h1>The page</h1>
</main>
<aside data-measure="display">Related</aside>
<footer data-measure="display">Small print</footer>
```

```output
element | property | value
--------+----------+------
header  | display  | block
nav     | display  | block
main    | display  | block
aside   | display  | block
footer  | display  | block
```

Five blocks, no visual difference between them, and five entries in a landmark
list that a `<div>`-only page would not have. Headings give the *outline*;
landmarks give the *regions*. Readers use both, and they are independent of
each other.

Landmarks come from a short, fixed list of elements. Nothing else creates one.

| Element | Landmark role | What it is for | How many per page |
| --- | --- | --- | --- |
| `<main>` | `main` | The content unique to this page | Exactly one |
| `<nav>` | `navigation` | A set of navigation links | Any number — label each one |
| `<header>` | `banner` | Site-level introductory content | One, and only when it is **not** nested in an article or section |
| `<footer>` | `contentinfo` | Site-level closing content | One, with the same nesting rule |
| `<aside>` | `complementary` | Related but separable content | Any number — label each one |
| `<section>` | `region` | A named region of content | Any number, each with a heading or an `aria-label` |
| `<form>` | `form` | A form, once it has an accessible name | Any number |

:::note
`<header>` and `<footer>` change meaning with position. Straight inside
`<body>` they become the `banner` and `contentinfo` landmarks for the whole
page. Inside an `<article>` or `<section>` they are just that piece's header
and footer, and no landmark at all.
:::

:::tip
Give every repeated landmark an `aria-label` — `<nav aria-label="Main">` and
`<nav aria-label="Breadcrumb">`. Without labels a landmark list shows several
identical entries, which is no more useful than having none.
:::

## Why it works

A screen reader does not read a page top to bottom, any more than you do. It
offers the same two shortcuts a sighted reader uses without thinking. Skim the
headings to find the part you want. Glance at the regions to find the
navigation or the footer.

Both shortcuts are built from markup and nothing else. No heuristic is looking
at your font sizes.

That is why a skipped level is a real defect rather than a style preference.
The heading list is a tree, and a jump from `<h2>` to `<h4>` means a branch
with no label. The listener cannot tell whether content is missing or the
author was careless, and the only honest interpretation is the pessimistic one.

It is also why the outline algorithm was removed. It promised that `<h1>`
inside a `<section>` would *act* as an `<h2>`, so authors could write
self-contained components. The promise was never kept by a single assistive
technology, so pages written to rely on it had broken outlines while appearing
correct. Removing it was the honest fix: the specification now says what
browsers have always actually done.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Choosing a level by how big it looks | `<h4>` is body-text size and `<h5>`/`<h6>` are smaller, so appearance pushes you to the wrong level | Pick the level by depth, then set the size in CSS |
| Skipping a level to get a smaller heading | The outline has a branch with no label, and only the people who rely on it can see the damage | Write the correct level and style it |
| No `<h1>`, or an `<h1>` that is the site name on every page | The page's own outline has no root, and every page claims the same title | The `<h1>` names *this page*; the site name goes in the header and the `<title>` |
| Wrapping the whole page in `<main>`, header and footer included | "Skip to main content" skips to the top of the page, which is where the reader already was | `<main>` holds only what is unique to this page |
| Using a heading purely to make text big | It appears in the heading list as a section that does not exist | Use a `<p>` with a class, and keep the outline honest |
| Expecting `<h1>` in a `<section>` to act as `<h2>` | It does not, and never did in any assistive technology | Write the level you mean at every depth |

:::warning
A skipped heading level is invisible to you and immediately obvious to someone
listing the headings. It is the cheapest accessibility defect to avoid and one
of the most common to ship.
:::

## Practice

**Is a heading inside an `<aside>` part of the page outline?** Predict it, then
read both measurements.

```html index.html
<main>
  <h1 data-measure="font-size">Order history</h1>
  <h2 data-measure="font-size">Last 30 days</h2>
</main>
<aside>
  <h2 data-label="aside heading" data-measure="font-size,parent">Help</h2>
</aside>
```

```output
element       | property  | value
--------------+-----------+------
h1            | font-size | 32px
h2            | font-size | 24px
aside heading | font-size | 24px
aside heading | parent    | aside
```

Yes — it is the same element with the same level, and it appears in the
heading list between the others regardless of which region it sits in.
Headings and landmarks are two separate structures over the same document, so
a heading inside an `<aside>` is both "in the aside" and "in the outline". If
that heading does not belong in the page's outline, it should not be a heading.

:::keypoints
- Headings are a navigation feature: many readers start a page by listing them.
- The level is the depth in the outline; the size is a CSS decision, and the two are unrelated.
- `<h4>` is exactly body-text size and `<h5>`/`<h6>` are smaller — which is why people pick the wrong level.
- A nested `<h1>` stays 32px; the old outline algorithm was removed because nothing ever implemented it.
- Landmarks come from a fixed list of elements, and repeated ones need an `aria-label` to be told apart.
- Headings and landmarks are two independent structures over the same document, and readers use both.
:::
