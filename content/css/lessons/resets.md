---
title: Resets, and what each line is for
description: A modern reset is about ten declarations, and every one fixes a measurable default. What each removes, what it must not remove, and where to put it.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 6
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A reset removes browser defaults that fight modern layout — body margin, heading and paragraph margins, list indents, the inline gap under images — and sets box-sizing to border-box. It should not remove focus outlines or list semantics, and it belongs in the first cascade layer.
faq:
  - question: Do I still need a full reset like the old ones?
    answer: No. Browsers agree on defaults far more than they did, so about ten declarations covers it. Stripping every default makes a page less readable, not more consistent.
  - question: Why border-box on everything?
    answer: Because width then means the width you see. With the default content-box, padding and border are added on top, and every layout becomes arithmetic.
  - question: Is it safe to remove focus outlines?
    answer: No. The outline is the only indication a keyboard user has of where they are. Replace it with something visible; never only remove it.
  - question: Where should the reset go?
    answer: In the first @layer. Unlayered CSS is the strongest layer, so a reset outside one overrides the components it was meant to sit beneath.
---

A reset is not a ritual. Every line in a good one removes a specific,
measurable default that gets in the way. Here are the defaults, before
anything is done about them.

```html index.html
<body data-label="body" data-measure="margin-top,margin-left">
  <h1 data-measure="margin-top,margin-bottom">Heading</h1>
  <ul data-measure="padding-inline-start,margin-top">
    <li>Item</li>
  </ul>
  <div data-measure="box-sizing"></div>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3C/svg%3E"
       alt="" data-measure="display,max-width">
  <button data-measure="font-size">Button</button>
</body>
```

```output
element | property             | value
--------+----------------------+------------
body    | margin-top           | 8px
body    | margin-left          | 8px
h1      | margin-top           | 21.44px
h1      | margin-bottom        | 21.44px
ul      | padding-inline-start | 40px
ul      | margin-top           | 16px
div     | box-sizing           | content-box
img     | display              | inline
img     | max-width            | none
button  | font-size            | 13.3333px
```

Six defaults, each of which is a real nuisance: an 8px margin on the body, a
heading margin that collapses out of its container, a 40px list indent that is
padding rather than margin, `content-box` sizing, an image that is inline and
unbounded, and a button that ignores the page font.

## And here they are, dealt with

```html index.html
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; }
  h1, h2, h3, p, figure, blockquote, dl, dd { margin: 0; }
  ul[role="list"], ol[role="list"] { list-style: none; padding: 0; }
  img, picture, video, canvas, svg { display: block; max-width: 100%; }
  input, button, textarea, select { font: inherit; }
  p, h1, h2, h3 { overflow-wrap: break-word; }
</style>
<body data-label="body" data-measure="margin-top">
  <h1 data-measure="margin-top,margin-bottom">Heading</h1>
  <ul role="list" data-measure="padding-inline-start">
    <li>Item</li>
  </ul>
  <div data-measure="box-sizing"></div>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3C/svg%3E"
       alt="" data-measure="display,max-width">
  <button data-measure="font-size">Button</button>
</body>
```

```output
element | property             | value
--------+----------------------+-----------
body    | margin-top           | 0px
h1      | margin-top           | 0px
h1      | margin-bottom        | 0px
ul      | padding-inline-start | 0px
div     | box-sizing           | border-box
img     | display              | block
img     | max-width            | 100%
button  | font-size            | 16px
```

Nine declarations, and every measurement above is now a predictable value.
Two of them deserve a note.

`ul[role="list"]` rather than plain `ul` is deliberate. Removing the markers
from a list makes Safari stop announcing it as a list, so the convention is to
restate the role in the markup and only strip the styling from lists that have
said so. A reset that silently removes list semantics from every list on the
page is doing harm, quietly.

`display: block` on images removes the baseline gap — the few pixels of
descender space under an inline image, the same gap measured in
[iframes and embedded content](/html/iframes-and-embeds/).

## What a reset must not do

```html index.html
<style>
  .bad:focus { outline: none; }
  .good:focus-visible { outline: 3px solid rgb(0, 90, 200); outline-offset: 2px; }
</style>
<button data-focus data-label="browser default, focused" data-measure="outline-style,outline-width">One</button>
<button class="bad" data-focus data-label="outline: none, focused" data-measure="focusable,outline-style,outline-width">Two</button>
<button class="good" data-focus data-label="replaced ring, focused" data-measure="focusable,outline-style,outline-width,outline-color">Three</button>
```

```output
element                  | property      | value
-------------------------+---------------+----------------
browser default, focused | outline-style | auto
browser default, focused | outline-width | 1px
outline: none, focused   | focusable     | yes
outline: none, focused   | outline-style | none
outline: none, focused   | outline-width | 3px
replaced ring, focused   | focusable     | yes
replaced ring, focused   | outline-style | solid
replaced ring, focused   | outline-width | 3px
replaced ring, focused   | outline-color | rgb(0, 90, 200)
```

These three are measured **while focused**, which is the only state in which
the question means anything. The browser's own ring is `auto` — a
platform-drawn outline, not a CSS border. The second button has removed it and
put nothing back, and note that it is still `focusable: yes`: the control is
still in the tab order, a keyboard user can still reach it, and there is now
no way to see that they have. Nothing reports a problem, because for the
person who wrote it with a mouse there is no problem.

The third replaces the ring rather than removing it, using `:focus-visible`
instead of `:focus`. That pseudo-class applies when the browser judges a ring
should be shown — on keyboard focus, not on a mouse click — so keyboard users
get an indicator and a clicked button does not grow a box around it.

## Put it in the first layer

```html index.html
<style>
  @layer reset, components;
  @layer reset {
    h1 { margin: 0; font-size: 32px; }
  }
  @layer components {
    .title { margin-top: 24px; font-size: 48px; }
  }
</style>
<h1 class="title" data-measure="margin-top,font-size">Title</h1>
```

```output
element  | property   | value
---------+------------+------
h1.title | margin-top | 24px
h1.title | font-size  | 48px
```

The component wins on both properties, with no specificity contest at all: a
single class beat an element selector because the layer was compared first.
That is what a reset in the first layer buys — it can never accidentally
override a component, however its selectors are written.

## Why it works

Browser defaults were designed for an unstyled document, and they are good at
that job. An HTML file with no CSS is readable: headings are large, paragraphs
are separated, lists are indented, links are identifiable. None of that is
accidental, and a reset that removes all of it leaves a page *less* readable
until the author replaces every removed default by hand — which is why the
total resets of the 2000s have fallen out of use.

What remains worth removing is the set of defaults that conflict with modern
layout rather than with taste:

- **`box-sizing: border-box`** makes `width` mean the width of the visible box.
  With the default, padding and border are added outside the declared width,
  so a 300px box with 20px of padding is 340px wide, and every flexible layout
  becomes arithmetic. There is a whole page on
  [box-sizing](/css/box-sizing/).
- **Margins on text elements** come from an era when a document was a single
  column. In a grid or flex layout the container controls spacing with `gap`,
  and an inherited heading margin fights it — and collapses out of the top of
  the container, which is rarely what anybody wants.
- **The image baseline gap** exists because an image is inline and sits on a
  text baseline. In a layout where the image is a block of its own, that gap is
  a mysterious few pixels under every picture.
- **Form control fonts** are set by the browser and therefore do not inherit.
  This is the single most-reported "why does my CSS not apply" case for
  buttons.

The layer placement is the newest part of the advice and the one most resets
still get wrong. Before `@layer`, keeping a reset weak meant writing it with
the lowest possible specificity and hoping. Now it can be declared as the first
layer and the question is settled structurally — and the one thing to remember
is that leaving it *unlayered* has the opposite effect, because unlayered CSS
is treated as the strongest layer of all.

## Common mistakes

**`outline: none` with nothing in its place.** It removes the only focus
indicator a keyboard user has, and it looks fine to whoever wrote it.

**`list-style: none` on every list.** Safari stops announcing such a list as a
list. Scope it to `ul[role="list"]` and restate the role in the markup.

**Resetting every default, as the old resets did.** Browsers agree on defaults
now; stripping all of them creates work and makes unstyled content worse.

**Leaving the reset outside `@layer`.** It then beats everything else you write.

## Practice

**Does `box-sizing: border-box` on `*` reach a pseudo-element?** Predict it —
the answer is why every reset lists three selectors instead of one.

```html index.html
<style>
  .only-star * { box-sizing: border-box; }
  .with-pseudo *, .with-pseudo *::before { box-sizing: border-box; }
  .probe::before { content: "x"; display: block; width: 50px; padding: 10px; }
  .probe { width: 50px; padding: 10px; }
</style>
<div class="only-star"><div class="probe" data-label="element under * only" data-measure="box-sizing,rect.width"></div></div>
<div class="with-pseudo"><div class="probe" data-label="element, pseudo listed" data-measure="box-sizing,rect.width"></div></div>
```

```output
element                | property   | value
-----------------------+------------+-----------
element under * only   | box-sizing | border-box
element under * only   | rect.width | 50px
element, pseudo listed | box-sizing | border-box
element, pseudo listed | rect.width | 50px
```

Both elements are `border-box` and 50px wide, because `*` matches elements and
each `.probe` is an element. What `*` does not match is `::before` and
`::after`, which is why the three-selector form exists — a pseudo-element with
padding would otherwise still be sized as `content-box` and be wider than the
box it decorates, with nothing in the stylesheet to explain it.
