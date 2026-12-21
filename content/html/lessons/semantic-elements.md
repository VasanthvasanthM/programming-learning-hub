---
title: Semantic elements, and what they change
description: Semantic elements render exactly like a div, which is why people doubt they matter. Here is what they really change, measured, and what no measurement can show.
kind: lesson
track: html
block: B · Structure that means something
order: 5
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A semantic element says what a piece of content is, not how it looks. Visually almost all of them are identical to a div, and the measurements below prove it. What changes is the information available to assistive technology, to search engines and to anyone reading the markup later.
faq:
  - question: Is section just a div with a nicer name?
    answer: Visually, yes — identical computed styles. The difference is that a section is a labelled region of content, so it should have a heading; if you cannot name it, a div is the honest choice.
  - question: What is the difference between b and strong?
    answer: None at all in appearance. strong means the content is important, b means it is merely drawn differently with no added importance. Use strong when you mean it and b for a keyword in a sentence.
  - question: Can I have more than one nav or aside on a page?
    answer: Yes. Give each one an accessible name with aria-label when there is more than one, otherwise they cannot be told apart in a list of landmarks.
  - question: Does using semantic elements improve search ranking?
    answer: Not directly and not measurably. It improves how reliably a page can be understood and summarised, which matters more now that answers are extracted from pages rather than only linked.
---

The most common objection to semantic HTML is that it changes nothing. That
objection is half right, and it is worth seeing exactly how right.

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

Seven different elements, one result. There is no visual difference to find,
because the browser's default stylesheet gives all of them `display: block`
and nothing else. Anybody who tells you a `<section>` looks different from a
`<div>` has not measured it.

## The same is true of the inline pairs

```html index.html
<p>
  <b data-measure="font-weight,font-style">bold</b>
  <strong data-measure="font-weight,font-style">strong</strong>
  <i data-measure="font-weight,font-style">italic</i>
  <em data-measure="font-weight,font-style">emphasis</em>
</p>
```

```output
element | property    | value
--------+-------------+-------
b       | font-weight | 700
b       | font-style  | normal
strong  | font-weight | 700
strong  | font-style  | normal
i       | font-weight | 400
i       | font-style  | italic
em      | font-weight | 400
em      | font-style  | italic
```

`<b>` and `<strong>` are both 700. `<i>` and `<em>` are both italic. Choosing
between them never changes a pixel.

## What does change

Nothing above can be measured with CSS, because none of it is CSS. Three
things actually change, and it is worth being precise rather than enthusiastic
about them:

1. **Landmarks.** `<main>`, `<nav>`, `<header>`, `<footer>` and `<aside>` map
   to accessibility roles. A screen-reader user can list the landmarks on a
   page and jump between them, which is the keyboard equivalent of glancing at
   a layout. A page built from `<div>` has no landmarks to list.
2. **Element semantics for text.** `<strong>` is announced with emphasis by
   some screen readers where `<b>` is not, and `<em>` likewise. The
   information is in the tree whether or not any particular tool uses it.
3. **Readability for people.** `<article>` tells the next developer that the
   block is self-contained. A `<div class="article">` tells them somebody
   chose a class name.

Note what is *not* on that list: appearance, ranking, and performance. A
semantic page is not faster and it does not win a position in search results
by itself.

There is also one element with a real, visible default that surprises people:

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

`<figure>` carries a 40px indent on both sides from the default stylesheet. It
is the one semantic element that will visibly move your layout, and a reset is
usually the answer.

## Why it works

Every element in HTML has a defined meaning, and almost all of that meaning
lives in one place: the **accessibility tree**, built alongside the DOM.
Each element maps to a role (`<nav>` to `navigation`, `<main>` to `main`,
`<button>` to `button`), and that role is what a screen reader, a voice
control tool or an automated audit reads.

A `<div>` maps to `generic`, which carries no information at all. That is the
entire distinction. It is not a matter of taste, and it is not enforced by
anything — the page renders identically, which is exactly why this is so easy
to get wrong and so hard to notice.

This is also why the right question to ask is never "which tag looks right".
It is "what is this content". If the answer is "a region of the page I can
name", that is a `<section>` with a heading. If the answer is "a box I needed
for layout", that is a `<div>`, and reaching for `<section>` instead is worse
than using the div, because it adds a region with no name to the landmark list.

## Common mistakes

**Replacing every `<div>` with `<section>`.** A section is a named region and
is expected to have a heading. Unnamed sections clutter the structure a screen
reader presents, so a layout wrapper should stay a `<div>`.

**Using `<b>` and `<i>` to mean importance and emphasis.** They mean
"different, but not more important". Nothing breaks, but the distinction you
intended is not in the document.

**More than one `<nav>` with no labels.** They appear in the landmark list as
identical entries. Add `aria-label` so each can be told apart.

**Expecting a visible change.** The measurements above are the proof that
there is not one. If a page looks different after a change like this, the
cause is a default such as the `<figure>` indent, not the semantics.

## Practice

**Does `<header>` mean the top of the page?** Not necessarily, and the element
does not change when nested. Measure what the browser does, then read what the
role becomes.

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
here and real in the accessibility tree: a `<header>` whose nearest ancestor
is `<body>` becomes the `banner` landmark for the whole page, while one inside
an `<article>` is just that article's header and no landmark at all. Same
element, different meaning, decided entirely by where it sits.
