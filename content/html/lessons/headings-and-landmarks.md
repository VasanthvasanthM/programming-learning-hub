---
title: Headings, outlines and landmarks
description: Why nesting no longer shrinks an h1, which elements become landmarks, and how headings and landmarks give a reader two independent ways through a page.
kind: lesson
track: html
block: C · Structure that means something
order: 160
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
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

Many readers start a page by listing its headings. That list *is* the page
to them, which makes the level a navigation decision, not a size one.

[Your first HTML page](/html/your-first-page/) measured the six sizes: `h4`
is already body-text size and `h5` and `h6` are smaller. That is why people
reach for `h3` when they need `h4` and break the outline to keep the look.

Pick the level by depth. Set the size in CSS. The two decisions are
unrelated.

## A nested h1 no longer shrinks

Tutorials still say an `h1` inside a `section` renders smaller, as though it
were an `h2`. That was real, and it is gone.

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

All three at 32px. The old "document outline algorithm" promised that
sectioning elements would adjust heading levels for you. No screen reader
ever implemented it, so it was removed along with the font-size rule that
hinted at it. **The level you write is the level you get**, at every depth.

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

Five blocks, no visual difference, and five entries in a landmark list that
a `div`-only page would not have. Headings give the *outline*; landmarks
give the *regions*. Readers use both.

| Element | Landmark role | What it is for | How many per page |
| --- | --- | --- | --- |
| `<main>` | `main` | The content unique to this page | Exactly one |
| `<nav>` | `navigation` | A set of navigation links | Any number — label each |
| `<header>` | `banner` | Site-level introductory content | One, and only when **not** nested in an article or section |
| `<footer>` | `contentinfo` | Site-level closing content | One, same nesting rule |
| `<aside>` | `complementary` | Related but separable content | Any number — label each |
| `<section>` | `region` | A named region of content | Any number, each with a heading or `aria-label` |
| `<form>` | `form` | A form, once it has an accessible name | Any number |

:::tip
Give every repeated landmark an `aria-label` — `<nav aria-label="Main">`,
`<nav aria-label="Breadcrumb">`. Without labels the list shows several
identical entries, which is no more useful than none.
:::

## Why it works

A screen reader does not read a page top to bottom, any more than you do. It
offers the same two shortcuts a sighted reader uses without thinking: skim
the headings to find the part you want, glance at the regions to find the
navigation. Both are built from markup alone — no heuristic is looking at
your font sizes.

That is why a skipped level is a defect rather than a preference. The
heading list is a tree, and a jump from `h2` to `h4` is a branch with no
label. The listener cannot tell whether content is missing or the author was
careless.

It is also why the outline algorithm was removed. It promised a
self-contained component could use `h1` anywhere, no assistive technology
ever kept the promise, and pages written to rely on it had broken outlines
while looking correct.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Choosing a level by how big it looks | Appearance pushes you to the wrong level, because `h4` is body-text size | Pick by depth, style in CSS |
| Skipping a level to get smaller text | A branch of the outline has no label, visible only to the people who rely on it | Write the correct level and style it |
| An `<h1>` that is the site name on every page | The page's own outline has no root and every page claims the same title | The `h1` names *this page*; the site name goes in the header and `<title>` |
| Wrapping the whole page in `<main>` | "Skip to main content" skips to where the reader already was | `<main>` holds only what is unique to this page |
| A heading used to make text big | It appears in the heading list as a section that does not exist | A `<p>` with a class |

:::warning
A skipped heading level is invisible to you and immediately obvious to
someone listing the headings. It is the cheapest accessibility defect to
avoid and one of the most commonly shipped.
:::

## Practice

**Is a heading inside an `<aside>` part of the page outline?** Predict it,
then read both measurements.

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

Yes. Same element, same level, and it appears in the heading list between
the others whichever region it sits in. Headings and landmarks are two
separate structures over one document, so that heading is both "in the
aside" and "in the outline".

If a heading does not belong in the page's outline, it should not be a
heading.

:::keypoints
- Headings are a navigation feature: many readers start a page by listing them.
- The level is depth in the outline; the size is a CSS decision, and the two are unrelated.
- A nested `h1` stays 32px — the old outline algorithm was removed because nothing implemented it.
- Landmarks come from a fixed list of elements, and repeated ones need an `aria-label`.
- Headings and landmarks are independent structures over the same document, and readers use both.
:::
