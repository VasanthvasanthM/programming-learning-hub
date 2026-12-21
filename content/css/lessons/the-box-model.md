---
title: The box model, measured
description: Content, padding, border and margin, with the real numbers. Why percentage padding uses the width even vertically, and where a child's margin escapes to.
kind: lesson
track: css
block: B · Boxes, units and values
order: 7
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Every element is a content box wrapped in padding, then a border, then margin. Padding and border add to the space the element occupies unless box-sizing says otherwise, and margin is outside the element entirely, which is why it collapses and they do not.
faq:
  - question: Why is vertical padding in percent so large?
    answer: Because a percentage padding or margin always resolves against the containing block's width, in every direction. That is what made the old padding-top aspect-ratio trick work.
  - question: Why does my child's top margin push the parent down?
    answer: The margins collapsed. With nothing between them — no padding, border or new formatting context — the child's top margin becomes the parent's.
  - question: Do margins collapse inside flexbox and grid?
    answer: No. Margin collapsing only happens in normal flow, which is one of the quieter reasons modern layouts feel more predictable.
  - question: Do two adjacent margins add up?
    answer: No, the larger of the two wins. 30px below one element and 20px above the next gives a 30px gap, not 50px.
---

Four boxes, one inside the next: content, padding, border, margin. The
measurements make the arithmetic concrete.

```html index.html
<style>
  body { margin: 0; }
  .box {
    width: 300px;
    height: 100px;
    padding: 20px;
    border: 5px solid rgb(0, 0, 0);
    margin: 10px;
  }
</style>
<div class="box" data-measure="width,client.width,offset.width,rect.width,box-sizing,rect.left"></div>
```

```output
element | property     | value
--------+--------------+------------
div.box | width        | 300px
div.box | client.width | 340px
div.box | offset.width | 350px
div.box | rect.width   | 350px
div.box | box-sizing   | content-box
div.box | rect.left    | 10px
```

Five different widths for one element, and each answers a different question:

- **`width: 300px`** — the content box, which is what you declared.
- **`client.width: 340px`** — content plus padding (300 + 20 + 20).
- **`offset.width: 350px`** — plus the borders (340 + 5 + 5). This is the
  space the element actually takes up.
- **`rect.left: 10px`** — the margin is outside all of it, pushing the border
  box across.

Margin is never part of the element's size. That single fact explains why
`width: 100%` plus a margin overflows its container, and why padding and
border do not.

## A percentage padding always uses the width

```html index.html
<style>
  body { margin: 0; }
  .outer { width: 400px; }
  .inner { padding: 10%; }
</style>
<div class="outer">
  <div class="inner" data-measure="padding-top,padding-right,padding-bottom,padding-left"></div>
</div>
```

```output
element   | property       | value
----------+----------------+------
div.inner | padding-top    | 40px
div.inner | padding-right  | 40px
div.inner | padding-bottom | 40px
div.inner | padding-left   | 40px
```

All four are 40px — including the top and bottom, which are 10% of the
**width**, not of any height. This is not a quirk, it is the specified
behaviour for percentage padding and percentage margin in every direction, and
it is what made the old `padding-top: 56.25%` trick produce a 16/9 box before
`aspect-ratio` existed.

The reason is circularity: a parent's height often depends on its children's
height, so resolving a child's vertical padding against the parent's height
would be defined in terms of itself. Width is settled first in normal flow, so
width is what the specification uses.

## Margins collapse, and padding does not

```html index.html
<style>
  body { margin: 0; }
  .box { height: 40px; }
  .first { margin-bottom: 30px; }
  .second { margin-top: 20px; }
</style>
<div class="box first" data-label="first box, margin-bottom 30" data-measure="rect.bottom"></div>
<div class="box second" data-label="second box, margin-top 20" data-measure="rect.top"></div>
```

```output
element                     | property    | value
----------------------------+-------------+------
first box, margin-bottom 30 | rect.bottom | 40px
second box, margin-top 20   | rect.top    | 70px
```

The first box ends at 40px and the second starts at 70px, so the gap is
**30px** — the larger of the two margins, not their sum. Adjacent vertical
margins in normal flow collapse into one.

## A child's margin can escape its parent

```html index.html
<style>
  body { margin: 0; }
  .kid { height: 40px; margin-top: 30px; }
  .padded { padding-top: 1px; }
  .flexed { display: flex; flex-direction: column; }
</style>
<div data-label="plain parent" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top"></div>
</div>
<div class="padded" data-label="parent with 1px of padding" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top"></div>
</div>
<div class="flexed" data-label="flex parent" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top"></div>
</div>
```

```output
element                    | property    | value
---------------------------+-------------+------
plain parent               | rect.top    | 30px
plain parent               | rect.height | 40px
its child                  | rect.top    | 30px
parent with 1px of padding | rect.top    | 70px
parent with 1px of padding | rect.height | 71px
its child                  | rect.top    | 101px
flex parent                | rect.top    | 141px
flex parent                | rect.height | 70px
its child                  | rect.top    | 171px
```

Three parents, one child each, with identical markup inside.

The **plain parent** starts at exactly the same y position as its child, and
its height is 40px — the child's height alone. The child's 30px top margin
collapsed *through* the parent and became the parent's own margin, pushing the
parent down instead of the child in.

The **padded parent** is 71px tall: 1px of padding, then 30px of margin, then
the 40px child. A single pixel of padding was enough to stop the collapse,
because there is now something between the parent's top edge and the child's.

The **flex parent** is 70px tall and its child sits 30px inside it. Margins
never collapse in a flex container, which is why this behaviour surprises
people far less than it used to.

## Why it works

The box model is four boxes because the four jobs are genuinely different.
Content is the element. Padding is space *inside* the background. Border sits
at the edge of the background. Margin is space *outside* the element, and
belongs to no one.

That last point is the whole of margin collapsing. Because a margin is not
part of any element, there is no way to ask whose it is when two of them meet,
and the choice is between adding them (so a 30px separation between sections
becomes 60px as soon as both sides declare it) or taking the larger. Taking
the larger is what makes a document of mixed headings and paragraphs look
evenly spaced: every element declares the space it wants around it, and
neighbours get the greater of the two requests rather than the total.

The collapse "through" a parent follows from the same logic. If nothing — no
padding, no border, no new formatting context — separates the parent's top
edge from the child's, then the two edges are at the same place, and a margin
at that place cannot belong to one of them and not the other. One pixel of
padding separates the edges and the question disappears.

Flex and grid containers establish their own formatting context, and inside
one the items are laid out by the container rather than by flow, so margins
have nothing to collapse with. This is why `gap` is such a relief: it is space
the *container* controls, so it never collapses, never doubles, and never
escapes.

## Common mistakes

**`width: 100%` with padding or a margin.** Padding is solved by
`box-sizing: border-box`; margin is not, because margin is outside the box.
Use a container with padding instead.

**Expecting percentage vertical padding to use the height.** It uses the
width, always.

**Fighting a collapsing margin with more margin.** Add padding, a border, or a
new formatting context — or use `gap` and stop setting margins on children.

**Assuming adjacent margins add up.** The larger one wins.

## Practice

**What is the gap between two boxes whose margins are 30px and 20px, inside a
flex column with no gap?** Predict it before reading — flex changes the answer.

```html index.html
<style>
  body { margin: 0; }
  .col { display: flex; flex-direction: column; }
  .box { height: 40px; }
  .first { margin-bottom: 30px; }
  .second { margin-top: 20px; }
</style>
<div class="col">
  <div class="box first" data-label="first box" data-measure="rect.bottom"></div>
  <div class="box second" data-label="second box" data-measure="rect.top"></div>
</div>
```

```output
element    | property    | value
-----------+-------------+------
first box  | rect.bottom | 40px
second box | rect.top    | 90px
```

50px, not 30px. The two margins did not collapse, because collapsing happens
only in normal flow — so inside a flex container they add up exactly as a
beginner would expect, and exactly unlike the same markup in flow. Both
behaviours are correct; the difference is which layout mode the parent is in,
and this is the single best argument for setting spacing with `gap` and
leaving child margins at zero.
