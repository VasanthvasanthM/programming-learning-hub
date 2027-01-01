---
title: What triggers layout, paint and composite
description: Why animating transform is cheap and animating width is not, which properties fall into which bucket, and how to check rather than guess.
kind: lesson
track: css
block: I · Visual
order: 61
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Changing a geometric property forces the browser to compute layout again, then repaint, then composite. Changing a paint property skips layout. Changing only transform or opacity skips both, which is why those two are the properties worth animating.
faq:
  - question: Which properties are safe to animate?
    answer: transform and opacity, in almost every case. They can be handled by the compositor without the browser laying out or painting the page again.
  - question: Is will-change a performance fix?
    answer: No, it is a hint, and an expensive one. It promotes the element to its own layer permanently, costs memory, and creates a stacking context. Add it just before an animation and remove it after.
  - question: Why is animating width worse than animating transform scale?
    answer: Because a width change moves everything around it, so the browser must lay the page out again on every frame. A scale only changes how existing pixels are mapped.
  - question: How do I find out which bucket a property is in?
    answer: Measure it. If changing it can change where another element sits, it is layout. If it only changes appearance in place, it is paint. transform and opacity are the two that are neither.
---

Every frame a browser may do three things:

- **layout** — work out where the boxes go
- **paint** — fill in the pixels
- **composite** — assemble the layers on the GPU

Which of the three a change triggers is the difference between a smooth
animation and a janky one on a cheap phone.

On this page you will learn:

- which of the three pipeline stages each kind of change triggers
- why `transform` and `opacity` are the only pair that skips both of the first two
- the measurable difference between moving a box and moving its pixels
- what `will-change` actually costs

:::syntax
```css
/* composite only — the cheap path */
.thing { transform: translateX(120px); opacity: 0; }

/* layout, then paint, then composite — the expensive path */
.thing { left: 120px; width: 200px; margin-left: 120px; }
```

If a change can move another box, it is layout. If it only repaints in place, it
is paint.
:::

| Stage | What the browser does | Scope of the work |
| --- | --- | --- |
| **Style** | computed values from the cascade | per element |
| **Layout** | turns computed values into boxes | **global** — one width can move everything below it |
| **Paint** | turns boxes into drawing commands | proportional to **area** |
| **Composite** | assembles the layers on the GPU | nearly free — a matrix multiply and an alpha multiply |

Each stage depends on the one before, so changing something early invalidates
everything after it. That is why the buckets are ordered rather than separate.

```html index.html
<style>
  body { margin: 0; }
  .row { width: 400px; }
  .b { width: 100px; height: 40px; }
  .scaled { transform: scaleX(2); }
  .widened { width: 200px; }
</style>
<div class="row">
  <div class="b scaled" data-label="scaleX(2)" data-measure="width,rect.width"></div>
  <div class="b" data-label="the element after the scaled one" data-measure="rect.top"></div>
</div>
<div class="row">
  <div class="b widened" data-label="width: 200px" data-measure="width,rect.width"></div>
  <div class="b" data-label="the element after the widened one" data-measure="rect.top"></div>
</div>
```

```output
element                           | property   | value
----------------------------------+------------+------
scaleX(2)                         | width      | 100px
scaleX(2)                         | rect.width | 200px
the element after the scaled one  | rect.top   | 40px
width: 200px                      | width      | 200px
width: 200px                      | rect.width | 200px
the element after the widened one | rect.top   | 120px
```

The scaled element measures 200px across while its `width` is still 100px. Its
*box* did not change, only the mapping of its pixels. The widened element has a
`width` of 200px, because its box really is bigger.

That is the whole distinction. A transform cannot change where any other box
sits, so the browser never has to ask. A width can, so it does.

## The three buckets

Every change lands in one of three buckets, and the bucket is the cost.

| Bucket | Properties | Cost per frame |
| --- | --- | --- |
| **Layout → paint → composite** | `width`, `height`, `padding`, `margin`, `border-width`, `top`, `left`, `right`, `bottom`, `font-size`, `line-height`, `display`, `position`, `float`, and every flex and grid sizing property | the geometry of everything affected, recomputed |
| **Paint → composite** | `color`, `background-color`, `background-image`, `box-shadow`, `border-radius`, `outline`, `visibility`, most `filter` use | pixels redrawn, proportional to area — a full-screen 40px blur is genuinely slow |
| **Composite only** | `transform`, `opacity` — and that is essentially the whole list | a texture operation the GPU does for free |

Every piece of animation advice reduces to "animate `transform` and `opacity`".
That is not a style preference. They are the only pair that skips both layout
and paint.

| Want to animate | Use instead |
| --- | --- |
| `width` / `height` | `transform: scaleX()` / `scaleY()` |
| `top` / `left` | `transform: translate()` |
| `margin` for a slide | `transform: translate()` |
| a `box-shadow` or `blur` | cross-fade two pre-rendered states with `opacity` |
| `height: 0 → auto` for a disclosure | `grid-template-rows: 0fr → 1fr` |

## The same movement, two ways

```html index.html
<style>
  body { margin: 0; }
  .track { display: flex; width: 400px; }
  .b { width: 100px; height: 40px; flex: 0 0 100px; }
  .by-transform { transform: translateX(120px); }
  .by-offset { position: relative; left: 120px; }
  .by-margin { margin-left: 120px; }
</style>
<div class="track">
  <div class="b by-transform" data-label="moved by transform" data-measure="rect.left,width"></div>
  <div class="b" data-label="its neighbour" data-measure="rect.left"></div>
</div>
<div class="track">
  <div class="b by-offset" data-label="moved by position relative + left" data-measure="rect.left,width"></div>
  <div class="b" data-label="its neighbour" data-measure="rect.left"></div>
</div>
<div class="track">
  <div class="b by-margin" data-label="moved by margin-left" data-measure="rect.left,width"></div>
  <div class="b" data-label="its neighbour" data-measure="rect.left"></div>
</div>
```

```output
element                           | property  | value
----------------------------------+-----------+------
moved by transform                | rect.left | 120px
moved by transform                | width     | 100px
its neighbour                     | rect.left | 100px
moved by position relative + left | rect.left | 120px
moved by position relative + left | width     | 100px
its neighbour                     | rect.left | 100px
moved by margin-left              | rect.left | 120px
moved by margin-left              | width     | 100px
its neighbour                     | rect.left | 220px
```

Each row is a flex row, so the neighbour sits directly beside the element that
moved. All three moved elements end up 120px from the left, and they are not
equivalent.

Read the neighbours. After the transformed element and the relatively positioned
one, the neighbour is still at **100px**. Nothing moved as far as layout is
concerned: both are applied after it, so the box keeps its place.

After the margin, the neighbour has been pushed out to **220px**. That one
genuinely changed the layout, and everything after it moved too.

One difference the measurements cannot show. Animating `left` recomputes the
element's position every frame; animating `transform` does not. They read
identically here and behave differently at 60 frames a second.

## will-change is a promise, not a fix

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .hinted { will-change: transform; }
  .layer { transform: translateZ(0); }
</style>
<div class="b hinted" data-label="will-change: transform" data-measure="will-change,transform"></div>
<div class="b layer" data-label="transform: translateZ(0)" data-measure="will-change,transform"></div>
```

```output
element                  | property    | value
-------------------------+-------------+-------------------------
will-change: transform   | will-change | transform
will-change: transform   | transform   | none
transform: translateZ(0) | will-change | auto
transform: translateZ(0) | transform   | matrix(1, 0, 0, 1, 0, 0)
```

The hinted element reports `will-change: transform` and a `transform` of
`none`. It has been promoted to its own layer without being transformed at all.
The second achieves the same promotion the old way, with an identity transform.

Both cost memory for the layer. Both also bring side effects measured elsewhere
on this track: a [stacking context](/css/stacking-contexts/), and a containing
block for [fixed descendants](/css/positioning/).

The benefit only applies while something is actually animating. So add
`will-change` immediately before and remove it after.

## Why it works

Layout is the expensive stage because it is *global in scope*. One element
getting wider can move its siblings, change their parent's height, and move
everything below it.

Browsers work hard to limit how much gets recomputed. The work is still
proportional to how much of the page is affected, not to the size of the change.

Paint is cheaper but proportional to **area**. Repainting a 40px button is
nothing; repainting a full-screen gradient with a 40px blur every frame is not.

Composite is cheap because the pixels already exist. A layer is a texture on the
GPU. `transform` and `opacity` are exactly the two operations a GPU applies to a
texture for free: a matrix multiply and an alpha multiply.

That is not a coincidence or an optimisation. It is why those two are the cheap
ones, and no amount of future work will add `width` to the list.

This page measures *boxes*, not *frames*. It can prove that a transform does not
change a box and a width does. It cannot show you a dropped frame. That needs a
profiler on a real page, on the slowest device your readers use.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Animating `width`, `height`, `top` or `margin` | Every frame is a layout, and the work is proportional to how much of the page is affected rather than to the size of the change | `transform: scaleX()` for width, `transform: translate()` for position |
| `will-change` on many elements, permanently | Each one is a layer held in memory, plus a stacking context and a containing block for fixed children — a standing cost for a benefit that only applies while something animates | Add it immediately before the animation and remove it after |
| Animating a large `box-shadow` or `blur` | No layout, and a very large repaint every frame | Cross-fade two pre-rendered states |
| Assuming `transform` is free | Compositing is cheap, not free: a very large layer, or hundreds of them, still costs memory and bandwidth | Promote deliberately, and measure |
| Animating `left` because it looks the same as `translate` | Statically identical — both leave the neighbour where it was — and `left` recomputes the element's position every frame | `transform`, which is applied after layout |
| Treating `transform: translateZ(0)` as a tuning knob | It promotes the element, and it also re-layers the page and re-parents every fixed descendant | Reach for it only when a profiler says the layer is needed |

## Practice

**Does animating `opacity` from 1 to 0 change the layout?** Predict whether the
neighbour moves, and compare it with `display: none`.

```html index.html
<style>
  body { margin: 0; }
  .track { display: flex; width: 400px; }
  .b { width: 100px; height: 40px; flex: 0 0 100px; }
  .faded { opacity: 0; }
  .gone { display: none; }
</style>
<div class="track">
  <div class="b faded" data-label="opacity: 0" data-measure="rect.width,rect.height"></div>
  <div class="b" data-label="neighbour of the faded one" data-measure="rect.left"></div>
</div>
<div class="track">
  <div class="b gone" data-label="display: none" data-measure="rect.width,rect.height"></div>
  <div class="b" data-label="neighbour of the hidden one" data-measure="rect.left"></div>
</div>
```

```output
element                     | property    | value
----------------------------+-------------+------
opacity: 0                  | rect.width  | 100px
opacity: 0                  | rect.height | 40px
neighbour of the faded one  | rect.left   | 100px
display: none               | rect.width  | 0px
display: none               | rect.height | 0px
neighbour of the hidden one | rect.left   | 0px
```

No. The `opacity: 0` element still measures 100 × 40, and its neighbour is at
**100px** — exactly where a fully visible element would put it. The box is
unchanged; only the compositing changed.

The `display: none` element has no box at all. Its neighbour moved to **0px**,
taking the vacated space.

That is the difference between fading something out and removing it. One is a
composite-only change costing almost nothing per frame. The other is a layout
change that moves everything after it.

It is also why fading an element out and *then* setting `display: none` needs
`transition-behavior: allow-discrete`, covered in
[transitions](/css/transitions/). The two changes belong to different stages of
the pipeline.

:::keypoints
- The pipeline is a sequence — style, layout, paint, composite — and changing something early invalidates every stage after it.
- Layout is expensive because it is global in scope: one width can move everything below it.
- Paint is cheaper but proportional to area, so a full-screen blur per frame is slow even though no geometry changed.
- `transform` and `opacity` are the only properties that skip both layout and paint, because they are the two operations a GPU applies to a texture for free.
- A transform cannot change where any other box sits, so the browser never asks — that is the whole mechanism behind the advice.
- `will-change` is a promise, not a fix: it costs a layer in memory and brings a stacking context and a containing block with it.
- This page measures boxes, not frames. A dropped frame needs a profiler, on a real page, on the slowest device your readers use.
:::
