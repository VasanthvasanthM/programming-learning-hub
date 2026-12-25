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

Five values, each answering two questions. Does the element keep its space, and
what are its offsets measured from?

On this page you will learn:

- which values keep the element's space in flow and which remove it
- what each value measures its offsets from
- why a `transform` anywhere above a `fixed` element unfixes it
- what an offset you *do not* set resolves to

:::syntax
```css
.thing { position: relative; top: 10px; left: 20px; }  /* nudge, keep the space */
.thing { position: absolute; inset: 0; }               /* fill the containing block */
.thing { position: fixed; top: 0; }                    /* pin to the viewport */
.thing { position: sticky; top: 0; }                   /* flow, then stop */
```

Two independent questions: does it keep its space, and what are the offsets
measured from?
:::

| Value | Keeps its space in flow? | Offsets measured from | Creates a containing block for absolute children? |
| --- | --- | --- | --- |
| `static` (default) | yes | offsets are ignored entirely | no |
| `relative` | **yes** — it leaves a hole and overlaps neighbours | its own static position | **yes** |
| `absolute` | no | the nearest positioned ancestor, else the page | yes |
| `fixed` | no | the viewport — unless an ancestor is transformed | yes |
| `sticky` | **yes** | its scroll container, once scrolling would carry it past | yes |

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

Read the first two items together. The relative one moved to (20, 10) as asked.
The element after it is at `rect.top: 30px`, exactly where it would have been if
nothing had moved.

**Relative positioning does not change layout.** The box keeps its original
0–30px space and is merely painted elsewhere. That is why it leaves a hole and
overlaps its neighbour instead of pushing it.

The absolute one is at 330px: `right: 10px` in a 400px frame with a 60px element
means 400 − 10 − 60. It left flow entirely, so the two in-flow items ignored it.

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

**A** has a `relative` parent at y=0. Its child is at 20, twenty pixels inside
the parent.

**B** has an *unpositioned* parent at y=100. Its child is at 20 as well, not
120.

The parent is not a containing block, so the offset resolved against the page.
The child now sits a hundred pixels above the element it is written inside.

`position: relative` with no offsets is therefore the most useful declaration
here. It changes nothing visible and makes the element a reference point for
everything absolute inside it.

**C** looks like a bug rather than a rule. Its child sets no offsets, so it
stayed at its **static position** of y=200.

Nothing appears to have happened. But it has left the flow and stopped
affecting its siblings.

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
The second sits inside an ancestor carrying `transform: translateX(0)`, a
transform that moves nothing. It is measured from that ancestor instead.

This is the single most reported "my fixed header broke". A transform makes an
element the containing block for any `fixed` descendant, and nothing reports it.

**What captures a `fixed` element.** Any of these on an ancestor makes *that*
ancestor the containing block. The element then scrolls with the page.

| Declaration | Usually added for |
| --- | --- |
| `transform` — including `translateX(0)`, which moves nothing | an animation or a GPU hint |
| `filter`, `backdrop-filter` | a blur or a colour effect |
| `perspective` | a 3D card flip |
| `contain: paint`, `contain: strict` | a performance optimisation |
| `will-change` naming any of the above | making an animation smoother |

## Why it works

The two questions each value answers are independent, and keeping them apart
explains everything above.

**Does the element keep its space?** `static` and `relative` do; `absolute` and
`fixed` do not. Relative is a *paint-time nudge*: moving something slightly
never reflows the page around it. That is useful, and it is also why it leaves
a hole.

**What are the offsets measured from?** The containing block. For `absolute`
that is the nearest ancestor whose `position` is not `static`. For `fixed` it is
the viewport.

Both have the same exception, and it is the one worth memorising. A
`transform`, `filter`, `backdrop-filter`, `perspective`, `contain: paint` or
`will-change` on an ancestor makes *that* the containing block.

That exception is not arbitrary. A transform establishes a new coordinate
system, and a `fixed` descendant has to be drawn in one. "Fixed to the
viewport" inside a rotated parent is not a coherent request, so the
specification makes the transformed element the reference.

`position: sticky` is the fifth value and is genuinely different. It stays in
flow and keeps its space, then stops at an offset once scrolling would carry it
past. That is covered in [overflow and scrolling](/css/overflow-and-scrolling/).

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `relative` to move surrounding content | It is a paint-time nudge: the box keeps its original space, so the element leaves a hole and overlaps its neighbour | Use a margin, or a layout that accounts for the offset |
| Absolute positioning with no positioned ancestor | The offsets resolve against the page, so the child can end up a hundred pixels above the element it is written inside | `position: relative` on the intended parent — no offsets needed |
| A `transform`, `filter` or `will-change` on an ancestor of a `fixed` element | That ancestor becomes the containing block and the element scrolls with the page | Move the transform, or re-parent the fixed element outside it |
| Writing four separate offset properties | Four declarations where one does the job | `inset: 0` fills the containing block; `inset: 10px 20px` follows the usual two-value pattern |
| Expecting `position: absolute` with no offsets to move | An unset offset is `auto`, which means "stay where flow would have put you on this axis" | Set the offsets you actually want — and note it has left the flow regardless |
| Assuming an absolute element takes both coordinates from the same place | It can take one from its containing block and the other from its static position | That hybrid is deliberate: it is why a dropdown with only `top: 100%` lines up under its trigger |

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

The vertical offset came from the containing block, 40px from the frame's top.
The horizontal position was **left at its static position**: 50px in, inside the
padding, where flow would have put it.

An offset you do not set is `auto`. On that axis, `auto` means "stay where flow
would have put me". So one coordinate can come from the containing block and the
other from the flow the element supposedly left.

That hybrid is deliberate. It is why a dropdown with only `top: 100%` lines up
under its trigger, with no horizontal offset.

:::keypoints
- `static` and `relative` keep the element's space in flow; `absolute` and `fixed` remove it.
- `relative` is a paint-time nudge — it never reflows anything around it, which is why it leaves a hole.
- `absolute` offsets resolve against the nearest ancestor whose `position` is not `static`, and against the page when there is none.
- A `transform`, `filter`, `perspective`, `contain: paint` or `will-change` on an ancestor makes it the containing block for `fixed` descendants.
- `inset: 0` is the shortest correct overlay; it sets all four offsets at once.
- An offset you do not set is `auto`, meaning "stay at my static position on this axis" — so one coordinate can come from flow and the other from the containing block.
:::
