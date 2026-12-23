---
title: Positioning, and what each value moves
description: relative keeps its space, absolute looks for a positioned ancestor, and fixed stops following the viewport the moment anything above it has a transform.
kind: lesson
track: css
block: E · Positioning, stacking and overflow
order: 22
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: relative offsets an element visually while it keeps the space it had. absolute removes it from flow and positions it against the nearest positioned ancestor. fixed does the same against the viewport, unless an ancestor has a transform, in which case that ancestor becomes the reference instead.
faq:
  - question: Why does the gap stay behind a relatively positioned element?
    answer: Because relative only shifts where the element is painted. Its box still occupies the original space in flow, so everything around it is laid out as though it had not moved.
  - question: What does absolute position against when no ancestor is positioned?
    answer: The initial containing block, which is the page. With no offsets set it stays at the place it would have occupied in flow, which is why it sometimes looks like nothing happened.
  - question: Why has my fixed header stopped sticking?
    answer: Almost certainly a transform, filter or will-change on an ancestor. Any of them makes that ancestor the containing block for fixed descendants, so the element scrolls with the page.
  - question: What is inset?
    answer: Shorthand for top, right, bottom and left. inset 0 stretches a positioned element to fill its containing block, which is the shortest way to write an overlay.
---

Five values, and each changes a different thing: whether the element keeps its
space, and what its offsets are measured from.

```html index.html
<style>
  body { margin: 0; }
  .frame { position: relative; width: 400px; height: 120px; }
  .shifted { position: relative; top: 10px; left: 20px; width: 80px; height: 30px; }
  .next { width: 80px; height: 30px; }
  .pinned { position: absolute; top: 10px; right: 10px; width: 60px; height: 30px; }
</style>
<div class="frame" data-label="the frame" data-measure="position">
  <div class="shifted" data-label="relative, top 10 left 20" data-measure="rect.left,rect.top"></div>
  <div class="next" data-label="the element after it" data-measure="rect.top"></div>
  <div class="pinned" data-label="absolute, top 10 right 10" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element                   | property  | value
--------------------------+-----------+---------
the frame                 | position  | relative
relative, top 10 left 20  | rect.left | 20px
relative, top 10 left 20  | rect.top  | 10px
the element after it      | rect.top  | 30px
absolute, top 10 right 10 | rect.left | 330px
absolute, top 10 right 10 | rect.top  | 10px
```

Read the first and second items together. The relative one moved to (20, 10)
as asked — and the element after it is at `rect.top: 30px`, exactly where it
would have been if nothing had moved. **Relative positioning does not change
layout.** The box keeps its original 0–30px space and is merely painted
somewhere else, which is why a relatively positioned element leaves a hole
and overlaps its neighbour instead of pushing it.

The absolute one is at 330px: `right: 10px` in a 400px frame with a 60px
element means 400 − 10 − 60. It was removed from flow entirely, which is why
the two in-flow items ignored it completely.

## absolute looks upwards for something positioned

```html index.html
<style>
  body { margin: 0; }
  .plain { width: 400px; height: 100px; }
  .positioned { position: relative; width: 400px; height: 100px; }
  .child { position: absolute; top: 20px; left: 20px; width: 60px; height: 30px; }
  .nooffsets { position: absolute; width: 60px; height: 30px; }
</style>
<div class="positioned" data-label="A: relative parent at y=0" data-measure="rect.top">
  <div class="child" data-label="A: its absolute child" data-measure="rect.top"></div>
</div>
<div class="plain" data-label="B: unpositioned parent at y=100" data-measure="rect.top">
  <div class="child" data-label="B: its absolute child" data-measure="rect.top"></div>
</div>
<div class="plain" data-label="C: unpositioned parent at y=200" data-measure="rect.top">
  <div class="nooffsets" data-label="C: absolute, no offsets at all" data-measure="rect.top"></div>
</div>
```

```output
element                         | property | value
--------------------------------+----------+------
A: relative parent at y=0       | rect.top | 0px
A: its absolute child           | rect.top | 20px
B: unpositioned parent at y=100 | rect.top | 100px
B: its absolute child           | rect.top | 20px
C: unpositioned parent at y=200 | rect.top | 200px
C: absolute, no offsets at all  | rect.top | 200px
```

Each parent reports its own position so the children can be read against it.
All three children ask for the same `top: 20px`, and the parents sit at 0, 100
and 200.

**A** has a `relative` parent at y=0, and its child is at 20 — twenty pixels
inside the parent.

**B** has an *unpositioned* parent at y=100, and its child is at 20 as well.
Not 120. The parent is not a containing block, so the offset resolved against
the page instead, and the child is now sitting a hundred pixels above the
element it is written inside. That pair of numbers is the whole lesson: 20
against 120 is the difference between the page and the parent, and B took the
page.

`position: relative` with no offsets at all is therefore the most useful
declaration here. It changes nothing visible and makes the element a reference
point for everything absolute inside it.

**C** is the case that looks like a bug rather than a rule. Its child sets no
offsets, so it stayed at its **static position** — y=200, where flow would
have put it — and nothing appears to have happened, even though it has left
the flow and stopped affecting its siblings.

## A transform captures fixed positioning

```html index.html
<style>
  body { margin: 0; }
  .spacer { height: 100px; }
  .shell { width: 400px; height: 120px; }
  .transformed { transform: translateX(0); }
  .fixed { position: fixed; top: 20px; left: 30px; width: 50px; height: 20px; }
</style>
<div class="spacer"></div>
<div class="shell">
  <div class="fixed" data-label="fixed, ordinary ancestors" data-measure="rect.top,rect.left"></div>
</div>
<div class="shell transformed" data-label="ancestor with a transform" data-measure="rect.top">
  <div class="fixed" data-label="fixed, inside the transform" data-measure="rect.top,rect.left"></div>
</div>
```

```output
element                     | property  | value
----------------------------+-----------+------
fixed, ordinary ancestors   | rect.top  | 20px
fixed, ordinary ancestors   | rect.left | 30px
ancestor with a transform   | rect.top  | 220px
fixed, inside the transform | rect.top  | 240px
fixed, inside the transform | rect.left | 30px
```

The first fixed element is 20px from the top of the **viewport**, as promised.
The second is inside an ancestor carrying `transform: translateX(0)` — a
transform that moves nothing at all — and it is measured from that ancestor
instead.

This is the single most reported "my fixed header broke" cause, and the
offending declaration is usually `transform`, `filter` or `will-change` added
for an animation somewhere far away in the stylesheet. A transform makes an
element the containing block for any `fixed` descendant, and nothing reports
it.

## inset fills the containing block

```html index.html
<style>
  body { margin: 0; }
  .frame { position: relative; width: 400px; height: 120px; }
  .overlay { position: absolute; inset: 0; }
  .inset-some { position: absolute; inset: 10px 20px; }
</style>
<div class="frame">
  <div class="overlay" data-label="inset: 0" data-measure="rect.width,rect.height"></div>
</div>
<div class="frame">
  <div class="inset-some" data-label="inset: 10px 20px" data-measure="rect.width,rect.height,rect.left"></div>
</div>
```

```output
element          | property    | value
-----------------+-------------+------
inset: 0         | rect.width  | 400px
inset: 0         | rect.height | 120px
inset: 10px 20px | rect.width  | 360px
inset: 10px 20px | rect.height | 100px
inset: 10px 20px | rect.left   | 20px
```

`inset: 0` sets all four offsets to zero, so the element stretches to its
containing block's full 400 × 120. It is the shortest correct way to write an
overlay, and it replaces the `top: 0; right: 0; bottom: 0; left: 0` block that
everybody used to write.

`inset: 10px 20px` follows the usual two-value pattern — 10px top and bottom,
20px left and right — leaving 360 × 100.

## Why it works

The two questions each value answers are independent, and keeping them apart
explains everything above.

**Does the element keep its space?** `static` and `relative` do; `absolute` and
`fixed` do not. Relative was designed as a *paint-time nudge* precisely so
that moving something slightly would never reflow the page around it — which
is useful and is also why it leaves a hole.

**What are the offsets measured from?** This is the containing block, and the
rules are short: for `absolute`, the nearest ancestor with a `position` other
than `static`; for `fixed`, the viewport. Both have the same exception, and it
is the one worth memorising: an ancestor with a `transform`, `filter`,
`backdrop-filter`, `perspective`, `contain: paint` or `will-change` naming any
of those becomes the containing block instead.

That exception is not arbitrary. A transform establishes a new coordinate
system, and a `fixed` descendant has to be drawn in some coordinate system —
being "fixed to the viewport" inside a rotated parent is not a coherent
request. The specification resolves it by making the transformed element the
reference. The practical consequence is that adding `will-change: transform`
to make an animation smoother can silently unfix a header three components
away.

`position: sticky` is the fifth value and is genuinely different: the element
stays in flow and keeps its space, then stops at an offset once scrolling
would carry it past — covered in
[overflow and scrolling](/css/overflow-and-scrolling/).

## Common mistakes

**Expecting `relative` to move surrounding content.** It never does. Use a
margin, or a layout that accounts for it.

**Absolute positioning with no positioned ancestor.** The offsets resolve
against the page. Add `position: relative` to the intended parent.

**A `transform` on an ancestor of a `fixed` element.** The element is now
fixed to that ancestor and scrolls with the page.

**Writing four offset properties.** `inset` is one declaration and does the
same thing.

## Practice

**Where does an absolutely positioned element go when only `top` is set?**
Predict whether the horizontal position comes from the parent or from flow.

```html index.html
<style>
  body { margin: 0; }
  .frame { position: relative; width: 400px; height: 120px; }
  .pad { padding-left: 50px; }
  .half { position: absolute; top: 40px; width: 60px; height: 20px; }
  .spacer { height: 10px; }
</style>
<div class="frame pad">
  <div class="spacer"></div>
  <div class="half" data-label="absolute, only top set" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element                | property  | value
-----------------------+-----------+------
absolute, only top set | rect.left | 50px
absolute, only top set | rect.top  | 40px
```

The vertical offset came from the containing block — 40px from the frame's top
— while the horizontal position was **left at its static position**, 50px in,
inside the padding where it would have sat in flow. An offset you do not set is
`auto`, and `auto` means "stay where flow would have put you on this axis".

So an absolutely positioned element can take one coordinate from its containing
block and the other from the flow it has supposedly left. That hybrid is
deliberate and is why a dropdown with only `top: 100%` set lines up under its
trigger without any horizontal offset at all.
