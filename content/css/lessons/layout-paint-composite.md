---
title: What triggers layout, paint and composite
description: Why animating transform is cheap and animating width is not, which properties fall into which bucket, and how to check rather than guess.
kind: lesson
track: css
block: G · Visual
order: 36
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

Every frame a browser may do three things: work out where boxes go (**layout**),
fill in pixels (**paint**), and assemble the layers on the GPU
(**composite**). Which of the three a change triggers is the difference between
an animation that is smooth on a cheap phone and one that is not.

The clearest evidence is the one this track has already measured several times.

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

The scaled element measures 200px across while its `width` is still 100px: its
*box* did not change, only the mapping of its pixels. The widened element has a
`width` of 200px, because its box really is bigger.

That is the whole distinction. A transform cannot change where any other box
sits, so the browser does not need to ask. A width can, so it does.

## The three buckets

**Layout, then paint, then composite** — the expensive path. Anything that can
change the size or position of a box: `width`, `height`, `padding`, `margin`,
`border-width`, `top`, `left`, `font-size`, `line-height`, `display`,
`position`, and every flex and grid sizing property. Changing one of these on
an animated element means the browser recomputes the geometry of everything
affected on **every frame**.

**Paint, then composite** — the middle path. Properties that change appearance
without moving anything: `color`, `background-color`, `background-image`,
`box-shadow`, `border-radius`, `outline`, `visibility`, `filter` in most cases.
No geometry is recomputed, but pixels are redrawn, and a large area or a big
blur radius makes that genuinely slow.

**Composite only** — the cheap path, and it has essentially two members:
`transform` and `opacity`. Both can be applied to an already-painted layer by
the GPU, so neither layout nor paint runs at all. This is why every piece of
animation advice reduces to "animate transform and opacity", and it is not a
style preference — it is the only pair that skips both stages.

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

Read the neighbours. After the transformed element and after the relatively
positioned one, the neighbour is still at **100px** — immediately after the
original box, as though nothing had moved, because `transform` and a `relative`
offset are both applied after layout and the box keeps its place. After the
margin, the neighbour has been pushed out to **220px**: that one genuinely
changed the layout, and everything after it moved too.

Between the first two there is still a difference the measurements cannot
show: animating `left` recomputes the element's position every frame, while
animating `transform` does not. They look identical in a static reading and
behave differently at 60 frames a second.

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
`none` — it has been promoted to its own layer without being transformed at
all. The second achieves the same promotion the old way, with an identity
transform.

Both cost memory for the layer, and both have the side effects measured
elsewhere on this track: a stacking context, as in
[stacking contexts](/css/stacking-contexts/), and a containing block for fixed
descendants, as in [positioning](/css/positioning/). `will-change` left on an
element permanently is a standing cost for a benefit that only applies while
something is actually animating, which is why the advice is to add it
immediately before and remove it after.

## Why it works

The pipeline is a sequence, and each stage depends on the one before it. Style
produces computed values; layout turns those into boxes; paint turns boxes into
drawing commands; composite assembles the results. Changing something early
invalidates everything after it, which is why the buckets are ordered rather
than separate.

Layout is the expensive stage because it is *global in scope*. Making one
element wider can change where its siblings sit, which can change the height of
their shared parent, which can move everything below it. Browsers work hard to
limit how much gets recomputed, and the work is still proportional to how much
of the page is affected rather than to the size of the change.

Paint is cheaper but proportional to **area**. Repainting a 40px button is
nothing; repainting a full-screen gradient with a 40px blur every frame is not.

Composite is cheap because the pixels already exist. A layer is a texture on
the GPU, and `transform` and `opacity` are exactly the two operations a GPU can
apply to a texture essentially for free — a matrix multiply and an alpha
multiply. That is not a coincidence or an optimisation; it is why those two
properties are the ones that are cheap, and no amount of future work will add
`width` to that list.

The honest limit of this page is that it measures *boxes*, not *frames*. It can
prove that a transform does not change a box and a width does, which is the
mechanism behind the advice. It cannot show you a dropped frame — that needs a
profiler in a real browser, on a real page, ideally on the slowest device your
readers use.

## Common mistakes

**Animating `width`, `height`, `top` or `margin`.** Every frame is a layout.
Use `transform` instead: `scaleX` for width, `translate` for position.

**`will-change` on many elements, permanently.** Each one is a layer in memory,
and the hint only helps while something is animating.

**Animating a large `box-shadow` or `blur`.** No layout, and a very large
repaint. Cross-fade two pre-rendered states instead.

**Assuming `transform` is free.** Compositing is cheap, not free: a very large
layer, or hundreds of them, still costs memory and bandwidth.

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

No. The `opacity: 0` element still measures 100 × 40 and its neighbour is at
**100px**, exactly where it would be if the element were fully visible — the
box is unchanged and only the compositing changed. The `display: none` element
has no box at all, and its neighbour has moved to **0px**, taking the vacated
space.

That is the difference between fading something out and removing it, stated in
measurements: one is a composite-only change that costs almost nothing per
frame, the other is a layout change that moves everything after it. It is also
why fading an element out and *then* setting `display: none` needs
`transition-behavior: allow-discrete` — covered in
[transitions](/css/transitions/) — because the two changes belong to different
stages of the pipeline.
