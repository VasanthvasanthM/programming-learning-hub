---
title: Semantic elements, and what they change
description: Semantic elements render exactly like a div, which is why people doubt they matter. Here is what they really change, measured, and what no measurement can show.
kind: lesson
track: html
block: C · Structure that means something
order: 150
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A semantic element says what a piece of content is, not how it looks. Visually almost all of them are identical to a div, and the measurements below prove it. What changes is the information available to assistive technology, to search engines and to anyone reading the markup later.
faq:
  - question: Is section just a div with a nicer name?
    answer: Visually, yes — identical computed styles. The difference is that a section is a labelled region of content, so it should have a heading; if you cannot name it, a div is the honest choice.
  - question: Can I have more than one nav or aside on a page?
    answer: Yes. Give each one an accessible name with aria-label when there is more than one, otherwise they cannot be told apart in a list of landmarks.
  - question: Does using semantic elements improve search ranking?
    answer: Not directly and not measurably. It improves how reliably a page can be understood and summarised, which matters more now that answers are extracted from pages rather than only linked.
  - question: How many main elements may a page have?
    answer: One. A second makes "skip to main content" ambiguous, and the landmark stops meaning the thing it exists to mean.
---

The usual objection to semantic HTML is that it changes nothing on screen.
That objection is exactly right, and worth measuring.

```html index.html
<style>
  body { margin: 0; }
</style>
<div data-measure="display,width">A div</div>
<section data-measure="display,width">A section</section>
<article data-measure="display,width">An article</article>
<main data-measure="display,width">The main content</main>
<nav data-measure="display,width">Navigation</nav>
<aside data-measure="display,width">An aside</aside>
<footer data-measure="display,width">A footer</footer>
```

```output
element | property | value
--------+----------+-------
div     | display  | block
div     | width    | 1200px
section | display  | block
section | width    | 1200px
article | display  | block
article | width    | 1200px
main    | display  | block
main    | width    | 1200px
nav     | display  | block
nav     | width    | 1200px
aside   | display  | block
aside   | width    | 1200px
footer  | display  | block
footer  | width    | 1200px
```

Seven elements, one result. Anybody who tells you a `<section>` looks
different from a `<div>` has not measured it.

So the only way to choose is by meaning.

| Element | Use it when the content is | Accessibility role | What people write instead |
| --- | --- | --- | --- |
| `<main>` | The content unique to this page | `main` | `<div id="content">` |
| `<nav>` | A set of navigation links | `navigation` | `<div class="menu">` |
| `<header>` | Introductory content for the page or a section | `banner`, or nothing when nested | `<div class="header">` |
| `<footer>` | Closing content for the page or a section | `contentinfo`, or nothing when nested | `<div class="footer">` |
| `<aside>` | Related to, but separable from, the main content | `complementary` | `<div class="sidebar">` |
| `<article>` | A self-contained piece that stands on its own | `article` | `<div class="post">` |
| `<section>` | A named region of content, with a heading | `region` when it has a name | `<div class="section">` |
| `<figure>`, `<figcaption>` | An illustration and its caption | `figure` | `<div class="image">` + `<p>` |
| `<div>` | A box you needed for layout, with no meaning | `generic` | — already the honest answer |

The same holds for text: `b` and `strong` draw identically, as do `i` and
`em`. [Text formatting](/html/text-formatting/) measures that pair.

:::warning
`<section>` is the one that gets overused. It is a *named* region, so it
expects a heading. If you cannot name it, use a `<div>` — an unnamed region
adds a nameless entry to the landmark list, which is worse than nothing.
:::

## What actually changes

Three things, and none of them are visible:

1. **Landmarks.** `main`, `nav`, `header`, `footer` and `aside` map to
   accessibility roles. A screen-reader user can list them and jump between
   them, which is the keyboard equivalent of glancing at a layout. A page
   built from `div` has nothing to list.
2. **Meaning in the tree.** The role is there whether or not a particular
   tool uses it today.
3. **Readability for people.** `<article>` tells the next developer the
   block is self-contained; `<div class="article">` tells them somebody
   picked a class name.

Not on that list: appearance, ranking, speed.

One semantic element does have a visible default.

```html index.html
<style>
  body { margin: 0; }
</style>
<figure data-measure="display,margin-inline-start,margin-inline-end">
  <figcaption data-measure="display">A caption</figcaption>
</figure>
```

```output
element    | property            | value
-----------+---------------------+------
figure     | display             | block
figure     | margin-inline-start | 40px
figure     | margin-inline-end   | 40px
figcaption | display             | block
```

`<figure>` carries a 40px indent on both sides. It is the one that will move
your layout, and a reset is usually the answer.

## Why it works

Every element has a defined meaning, and nearly all of it lives in the
**accessibility tree**, built alongside the DOM. Each element maps to a
role: `nav` to `navigation`, `main` to `main`, `button` to `button`. That
role is what a screen reader, a voice control tool or an audit reads.

A `div` maps to `generic`, which carries nothing. That is the entire
distinction — and because the page renders identically either way, it is
easy to get wrong and hard to notice.

So the question is never "which tag looks right" but "what is this
content". If you can name the region, `<section>` with a heading. If it is a
box you needed for layout, `<div>`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Replacing every `<div>` with `<section>` | Unnamed regions clutter the landmark list | Layout wrappers stay `<div>`; `<section>` only where you can write a heading |
| Expecting a visible change | The measurements above are the proof there is not one | Judge it in the accessibility tree, not the layout |
| Several `<nav>` elements with no labels | They appear as identical, indistinguishable entries | Give each an `aria-label` |
| Being surprised by `<figure>` moving things | It carries a 40px indent on both sides | Reset its margin |
| More than one `<main>` | "Skip to main content" becomes ambiguous | Exactly one, holding only what is unique to this page |

## Practice

**Does `<header>` mean the top of the page?** Measure what the browser does,
then read what the role becomes.

```html index.html
<style>
  body { margin: 0; }
</style>
<header data-label="page header" data-measure="display,parent">Site name</header>
<article>
  <header data-label="article header" data-measure="display,parent">Article title</header>
</article>
```

```output
element        | property | value
---------------+----------+--------
page header    | display  | block
page header    | parent   | body
article header | display  | block
article header | parent   | article
```

Identical display, identical treatment by CSS. The difference is invisible
here and real in the accessibility tree: a `header` whose nearest ancestor
is `body` becomes the `banner` landmark for the page, while one inside an
`article` is just that article's header and no landmark at all.

Same element, different meaning, decided entirely by where it sits.

:::keypoints
- Semantic elements and `<div>` are visually identical — the measurements here prove it.
- What changes is the accessibility tree: each element maps to a role, and `div` maps to `generic`.
- Choose by asking what the content is, never which tag looks right.
- `<section>` is a named region and expects a heading; a layout wrapper stays a `<div>`.
- `<figure>` is the one with a visible default: a 40px indent on both sides.
- The same element can mean different things depending on where it sits, as `header` does.
:::
