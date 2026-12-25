---
title: Resets, and what each line is for
description: A modern reset is about ten declarations, and each one fixes a default you can measure. What to remove, what to leave alone, and where to put it.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 6
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A reset removes the browser defaults that fight modern layout — the body margin, heading and paragraph margins, the list indent, the gap under an inline image — and switches box-sizing to border-box. It must not remove focus outlines or list semantics, and it belongs in the first cascade layer.
faq:
  - question: Do I still need a big reset like the old ones?
    answer: No. Browsers agree on defaults far more than they used to, so about ten declarations covers it. Stripping every default makes a page less readable, not more consistent.
  - question: Why border-box on everything?
    answer: Because width then means the width you see. With the default, padding and border are added on top and every layout turns into arithmetic.
  - question: Is it safe to remove focus outlines?
    answer: No. The outline is the only clue a keyboard user has about where they are. Replace it with something visible; never just delete it.
  - question: Where should the reset go?
    answer: In the first @layer. Unlayered CSS is the strongest layer, so a reset left outside one overrides the components it was meant to sit under.
---

A reset is not a ritual. Every line in a good one removes a default you can
point at. Here are those defaults, with nothing done about them yet.

On this page you will learn:

- which browser defaults actually fight modern layout, measured before and after
- the ten or so declarations a current reset needs, and what each one fixes
- the two things a reset must never remove
- why the reset belongs in the first `@layer`

:::syntax
```css
@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; }
  h1, h2, h3, p, figure, blockquote, dl, dd { margin: 0; }
  ul[role="list"], ol[role="list"] { list-style: none; padding: 0; }
  img, picture, video, canvas, svg { display: block; max-width: 100%; }
  input, button, textarea, select { font: inherit; }
}
```

Short, layered first, and every line answers a default you can measure.
:::

```html index.html
<body data-label="body" data-measure="margin-top,margin-left">
  <h1 data-measure="margin-top,margin-bottom">A heading</h1>
  <ul data-measure="padding-inline-start,margin-top">
    <li>A list item</li>
  </ul>
  <div data-measure="box-sizing"></div>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23c2185b'/%3E%3C/svg%3E"
       alt="" data-measure="display,max-width">
  <button data-measure="font-size">A button</button>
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

Six defaults, each a real nuisance: an 8px margin round the body, heading
margins that collapse out of their container, a 40px list indent made of
padding, `content-box` sizing, an image that is inline and unbounded, and a
button that ignores the page font.

## The same page, with the reset applied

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
  <h1 data-measure="margin-top,margin-bottom">A heading</h1>
  <ul role="list" data-measure="padding-inline-start">
    <li>A list item</li>
  </ul>
  <div data-measure="box-sizing"></div>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23c2185b'/%3E%3C/svg%3E"
       alt="" data-measure="display,max-width">
  <button data-measure="font-size">A button</button>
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

Nine declarations, and every number above is now predictable. Two of them
need a word.

`ul[role="list"]` instead of plain `ul` is deliberate. Taking the markers off
a list makes Safari stop announcing it as a list, so the convention is to
restate the role in the markup and only strip lists that have said so. A reset
that quietly removes list semantics from every list is doing harm.

`display: block` on images removes the baseline gap — the few pixels of
descender space under an inline image, the same gap measured in
[iframes and embedded content](/html/iframes-and-embeds/).

**Line by line, and the default each one answers.**

| Declaration | The default it replaces | Why it matters |
| --- | --- | --- |
| `box-sizing: border-box` on `*`, `*::before`, `*::after` | `content-box` | `width` becomes the width you see, instead of width plus padding plus border |
| `body { margin: 0 }` | 8px on all four sides | an 8px gutter nobody asked for, visible the moment anything has a background |
| `margin: 0` on headings and text | `margin-block` in `em` | those margins collapse out of the top of their container, and fight `gap` |
| `list-style: none; padding: 0` on `[role="list"]` | a 40px indent made of padding | the indent is padding, not margin, so `margin: 0` alone does nothing |
| `display: block; max-width: 100%` on media | `inline`, unbounded | removes the baseline gap under an image and stops it overflowing its column |
| `font: inherit` on form controls | the browser's own 13.33px font | form controls never inherit the page font, because an explicit value beats an inherited one |
| `overflow-wrap: break-word` on text | `normal` | a long unbroken URL stops widening the whole layout |

:::warning
`ul[role="list"]` rather than plain `ul` is deliberate. Removing the markers
makes Safari stop announcing it as a list, so the convention is to restate the
role in the markup and strip only the lists that said so. A reset that silently
removes list semantics from every list is doing harm.
:::

## What a reset must never do

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; padding: 16px; }
  button { margin-right: 12px; padding: 10px 16px; font: inherit; }
  .bad:focus { outline: none; }
  .good:focus-visible { outline: 3px solid rgb(0, 90, 200); outline-offset: 2px; }
</style>
<button data-focus data-label="browser default, focused" data-measure="outline-style,outline-width">Default ring</button>
<button class="bad" data-focus data-label="outline: none, focused" data-measure="focusable,outline-style,outline-width">No ring at all</button>
<button class="good" data-focus data-label="replaced ring, focused" data-measure="focusable,outline-style,outline-width,outline-color">Replaced ring</button>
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

All three are measured **while focused**, the only state where the question
means anything.

The browser's own ring is `auto` — drawn by the platform, not by CSS. The
second button removed it and put nothing back, and look at the row that
matters: it is still `focusable: yes`. The control is still in the tab order,
a keyboard user can still land on it, and now nobody can see that they have.
Nothing reports a problem, because whoever wrote it was using a mouse.

The third one replaces the ring instead of deleting it, and uses
`:focus-visible` rather than `:focus`. That pseudo-class applies when the
browser thinks a ring is warranted — keyboard focus, not a mouse click — so
keyboard users get an indicator and a clicked button does not sprout a box.

## Put it in the first layer

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  @layer reset, components;
  @layer reset {
    h1 { margin: 0; font-size: 32px; }
  }
  @layer components {
    .title { margin-top: 24px; font-size: 48px; background-color: #e8eef6; }
  }
</style>
<h1 class="title" data-measure="margin-top,font-size">The component won</h1>
```

```output
element  | property   | value
---------+------------+------
h1.title | margin-top | 24px
h1.title | font-size  | 48px
```

The component wins on both properties with no specificity contest at all: one
class beat an element selector because the layer was compared first.

That is what a reset in the first layer buys. It can never accidentally
override a component, however its selectors are written.

## Why it works

Browser defaults were designed for a document with no CSS, and they are good
at that job. An HTML file with no stylesheet is readable: headings are big,
paragraphs are separated, lists are indented, links stand out. A reset that
deletes all of that leaves the page *less* readable until you rebuild every
default by hand, which is why the total resets of the 2000s fell out of use.

What is still worth removing is the handful of defaults that fight modern
layout:

- **`box-sizing: border-box`** makes `width` mean the width you see. By
  default, padding and border are added outside it, so a 300px box with 20px
  of padding is 340px wide. There is a whole page on
  [box-sizing](/css/box-sizing/).
- **Margins on text elements** come from an era when a page was one column. In
  flex or grid the container handles spacing with `gap`, and a heading margin
  fights it — then collapses out of the top of the container.
- **The image baseline gap** exists because an image is inline and sits on a
  text baseline. When the image is a block of its own, that gap is just a
  mysterious few pixels.
- **Form control fonts** are set by the browser, so they never inherit. This is
  the most-reported "why is my CSS not applying" case there is.

The layer placement is the newest part of the advice and the part most resets
still get wrong. Before `@layer`, keeping a reset weak meant writing it with
the lowest specificity you could manage and hoping. Now it is settled
structurally — and leaving it *unlayered* does the exact opposite, because
unlayered CSS is the strongest layer of all.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `outline: none` with nothing in its place | The control stays focusable and in the tab order, but nobody can see where they are — and it looks fine to whoever wrote it with a mouse | Replace the ring, do not delete it: `:focus-visible { outline: 3px solid …; outline-offset: 2px }` |
| `:focus` where you meant `:focus-visible` | A clicked button sprouts a box, so somebody removes the ring entirely and the keyboard user loses it | `:focus-visible` applies when the browser judges a ring is warranted |
| `list-style: none` on every list | Safari stops announcing it as a list, so screen reader users lose the structure | Scope it: `ul[role="list"]`, with the role restated in the markup |
| Resetting every default, as the old resets did | The page is *less* readable until you rebuild every default by hand | Browsers agree now — about ten declarations covers it |
| Leaving the reset outside `@layer` | Unlayered CSS is the strongest layer, so the reset overrides the components it was meant to sit under | `@layer reset, components;` and put it in `reset` |
| `* { box-sizing: border-box }` alone | `*` matches elements, not `::before` or `::after`, so a pseudo-element with padding still bursts out of its parent | Name all three: `*, *::before, *::after` |

## Practice

**Does `box-sizing: border-box` on `*` reach a pseudo-element?** Guess first —
the answer is why every reset lists three selectors instead of one.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .only-star * { box-sizing: border-box; }
  .with-pseudo *, .with-pseudo *::before { box-sizing: border-box; }
  .probe {
    width: 120px;
    margin-bottom: 16px;
    padding: 10px;
    background-color: #1565c0;
  }
  .probe::before {
    content: "::before";
    display: block;
    width: 100px;
    padding: 10px;
    background-color: #ef6c00;
    color: #ffffff;
    font-size: 13px;
  }
</style>
<div class="only-star"><div class="probe" data-label="pseudo NOT listed" data-measure="box-sizing,rect.width,scroll.width,overflowing"></div></div>
<div class="with-pseudo"><div class="probe" data-label="pseudo listed" data-measure="box-sizing,rect.width,scroll.width,overflowing"></div></div>
```

```output
element           | property     | value
------------------+--------------+-----------
pseudo NOT listed | box-sizing   | border-box
pseudo NOT listed | rect.width   | 120px
pseudo NOT listed | scroll.width | 130px
pseudo NOT listed | overflowing  | yes
pseudo listed     | box-sizing   | border-box
pseudo listed     | rect.width   | 120px
pseudo listed     | scroll.width | 120px
pseudo listed     | overflowing  | no
```

Both blue boxes are `border-box` and both are 120px wide, because `*` matches
elements and each `.probe` is an element.

What `*` does not match is `::before` and `::after`. In the first box the
orange strip is 100px of content *plus* 20px of padding, so it bursts out of
its parent — `overflowing: yes`, and the scroll width is wider than the box.
In the second, `::before` is listed, 100px means 100px, and the strip fits.

That is the whole reason resets name all three selectors.

:::keypoints
- A modern reset is about ten declarations, and each one answers a default you can measure.
- `box-sizing: border-box` needs all three selectors — `*` does not match `::before` or `::after`.
- The list indent is padding, not margin, so `margin: 0` on a `ul` changes nothing.
- Form controls never inherit the page font; `font: inherit` is the fix for the most-reported "my CSS is not applying".
- Never remove a focus ring without replacing it, and prefer `:focus-visible` to `:focus`.
- Put the reset in the first `@layer`. Unlayered CSS is the strongest layer of all.
:::
