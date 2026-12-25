---
title: Shadows and filters
description: box-shadow draws around a box and drop-shadow follows the pixels. What the computed values reveal, why inset differs, and what a filter does to its descendants.
kind: lesson
track: css
block: G · Visual
order: 34
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: box-shadow draws a copy of the element's border box behind it, so it is always a rectangle. filter drop-shadow traces the actual visible pixels, so it follows transparency in a PNG or an SVG. Both cost paint time, and a filter also creates a stacking context.
faq:
  - question: When should I use drop-shadow instead of box-shadow?
    answer: When the element is not a solid rectangle. A logo with transparency or an SVG icon needs drop-shadow, because box-shadow would outline the whole box including the transparent parts.
  - question: Does box-shadow affect layout?
    answer: No. It is painted outside the border box and takes no space, which is why a shadow can overlap a neighbour and why it never causes a scrollbar.
  - question: What does inset change?
    answer: It draws the shadow inside the padding box instead of outside the border box, which is how a pressed or recessed control is drawn.
  - question: Why did my filter break the layering on the page?
    answer: Because any filter creates a stacking context, so z-index inside the filtered element is sealed off from the rest of the page.
---

A shadow is a painted copy of a shape. Which shape depends entirely on which
property you use, and the computed values show what each one was given.

On this page you will learn:

- which shape each kind of shadow actually draws
- why the computed `box-shadow` never matches what you wrote
- why a filter is not inherited and affects every descendant anyway
- which of these are cheap and which repaint every frame

:::syntax
```css
box-shadow: 0 2px 4px rgba(0,0,0,.3);          /* x  y  blur  colour  */
box-shadow: 0 0 0 3px rgb(0 90 200);           /* spread only — a ring */
box-shadow: inset 0 2px 4px rgba(0,0,0,.4);    /* inside the padding box */
filter: drop-shadow(4px 4px 0 rgb(200 0 0));   /* follows the alpha channel */
```

`box-shadow` copies the **border box**. `drop-shadow` traces the **pixels that were painted**.
:::

| | `box-shadow` | `filter: drop-shadow()` |
| --- | --- | --- |
| Shape | always the border box — a rectangle, or a rounded one | the alpha channel of what was actually painted |
| A circular logo on a transparent square gets | a **square** shadow | a circular shadow |
| Supports `inset` | yes | no |
| Supports spread | yes | no |
| Multiple layers | yes, comma-separated, painted front to back | yes, by chaining functions |
| Affects layout | no | no |
| Starts a stacking context | no | **yes** |
| Cost | cheap — the shape is already known | needs the rendered pixels first |

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .one { box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3); }
  .two { box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.15); }
  .in { box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.4); }
  .spread { box-shadow: 0 0 0 3px rgb(0, 90, 200); }
</style>
<div class="b one" data-label="one shadow" data-measure="box-shadow,rect.width,rect.height"></div>
<div class="b two" data-label="two layered shadows" data-measure="box-shadow"></div>
<div class="b in" data-label="inset" data-measure="box-shadow"></div>
<div class="b spread" data-label="spread only, no blur" data-measure="box-shadow"></div>
```

```output
element              | property    | value
---------------------+-------------+-------------------------------------------------------------------------
one shadow           | box-shadow  | rgba(0, 0, 0, 0.3) 0px 2px 4px 0px
one shadow           | rect.width  | 100px
one shadow           | rect.height | 40px
two layered shadows  | box-shadow  | rgba(0, 0, 0, 0.3) 0px 2px 4px 0px, rgba(0, 0, 0, 0.15) 0px 8px 24px 0px
inset                | box-shadow  | rgba(0, 0, 0, 0.4) 0px 2px 4px 0px inset
spread only, no blur | box-shadow  | rgb(0, 90, 200) 0px 0px 0px 3px
```

Three things worth reading.

The computed value is **normalised**: the colour moves to the front and the
spread is written out even when it was omitted, so `0 2px 4px` becomes
`0px 2px 4px 0px`. Comparing a computed shadow with the one you wrote will
mislead you unless you expect that.

Shadows **stack**, front to back, in the order written. Two of them is the
standard way to make a believable elevation — a tight dark one for contact and
a wide soft one for ambient light.

And the measured box is still 100 × 40. A `box-shadow` is painted outside the
border box and **takes no space at all**, which is why it can overlap a
neighbour and never produces a scrollbar.

The last one is the useful trick: with no blur and only spread,
`box-shadow: 0 0 0 3px` is a ring that behaves like a border without taking up
layout space, which is why it is the usual way to draw a focus ring that does
not shift anything.

## box-shadow is a rectangle; drop-shadow is not

```html index.html
<style>
  body { margin: 0; }
  .icon { width: 60px; height: 60px; }
  .boxed { box-shadow: 4px 4px 0 rgb(200, 0, 0); }
  .dropped { filter: drop-shadow(4px 4px 0 rgb(200, 0, 0)); }
</style>
<img class="icon boxed" alt=""
     src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Ccircle cx='30' cy='30' r='28' fill='%230a7'/%3E%3C/svg%3E"
     data-label="circle with box-shadow" data-measure="box-shadow,filter">
<img class="icon dropped" alt=""
     src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Ccircle cx='30' cy='30' r='28' fill='%230a7'/%3E%3C/svg%3E"
     data-label="circle with drop-shadow" data-measure="box-shadow,filter">
```

```output
element                 | property   | value
------------------------+------------+----------------------------------------
circle with box-shadow  | box-shadow | rgb(200, 0, 0) 4px 4px 0px 0px
circle with box-shadow  | filter     | none
circle with drop-shadow | box-shadow | none
circle with drop-shadow | filter     | drop-shadow(rgb(200, 0, 0) 4px 4px 0px)
```

Both images contain a circle on a transparent square. The first carries a
`box-shadow` and the second a `filter: drop-shadow`, and the measurements show
each element holding exactly one of them.

What the numbers cannot show is the result, so here it is plainly:
`box-shadow` draws a shadow of the **border box** — a 60 × 60 square offset by
4px, visible as a square behind a round logo. `drop-shadow` traces the
**alpha channel** of what was actually painted, so it produces a circular
shadow. For anything with transparency — a PNG logo, an SVG icon, an element
with `clip-path` — `drop-shadow` is the only one that looks right.

This is the honest division of labour on this page: the runner can prove which
property is applied and that neither changes the layout, and it cannot look at
the pixels. A screenshot comparison would be the tool for that, and this
build does not have one.

## A filter affects every descendant

```html index.html
<style>
  body { margin: 0; }
  .panel { width: 200px; }
  .blurred { filter: blur(2px); }
  .child { width: 100px; height: 20px; }
</style>
<div class="panel blurred" data-label="blurred panel" data-measure="filter">
  <div class="child" data-label="its child" data-measure="filter,rect.width"></div>
</div>
```

```output
element       | property   | value
--------------+------------+----------
blurred panel | filter     | blur(2px)
its child     | filter     | none
its child     | rect.width | 100px
```

The child reports `filter: none` and is blurred anyway. A filter is not
inherited — the child's computed value proves that — it is applied to the
rendered result of the element **and its whole subtree**, as one image.

That is also why a filter creates a stacking context, measured in
[stacking contexts](/css/stacking-contexts/): the subtree has to be rendered as
a single picture before it can be processed, so nothing inside it can be
lifted out and painted elsewhere.

**The filter functions, and what each costs.**

| Function | Does | Note |
| --- | --- | --- |
| `blur(len)` | gaussian blur | a large radius is genuinely expensive to paint |
| `brightness(n)`, `contrast(n)`, `saturate(n)` | tone adjustments | `1` is unchanged |
| `grayscale(n)`, `sepia(n)`, `invert(n)`, `hue-rotate(deg)` | colour adjustments | `0` is unchanged for the first three |
| `opacity(n)` | fades the rendered result | not the same as the `opacity` property — this one is part of the chain |
| `drop-shadow(x y blur colour)` | shadow from the alpha channel | no `inset`, no spread |
| `backdrop-filter: …` | the same machinery pointed at what is **behind** the element | how frosted glass is done; the element must be partly transparent to show any of it |

:::note
The functions run **in order**, each operating on the result of the last — so
`blur(2px) brightness(1.2)` is not the same as `brightness(1.2) blur(2px)`.
That is also why the subtree is affected as a unit: it has to be rendered to a
single image before anything can be done to it.
:::

## Why it works

The two properties answer different questions about the same visual idea.

`box-shadow` is part of the **box decoration**, painted in the same pass as
backgrounds and borders. It knows the border box and the border radius and
nothing else, so it is always the shape of the box — a rectangle, or a rounded
rectangle. It is cheap, because the shape is already known.

`filter: drop-shadow` is an **image operation**. The element and its subtree
are rendered to a texture, the alpha channel of that texture is blurred and
offset, and the result is composited behind it. That is what lets it follow a
circle, a logo with transparency or a `clip-path` — and what makes it more
expensive, because it needs the rendered pixels before it can start.

The same reasoning explains the rest of `filter`. Every function in the chain
operates on the rendered result in order, which is why `blur(2px)
brightness(1.2)` is not the same as `brightness(1.2) blur(2px)`, and why the
subtree is affected as a unit rather than per element. `backdrop-filter` is
the same machinery pointed the other way: it processes what is *behind* the
element, which is how frosted glass is done, and it needs the element to be at
least partly transparent to show any of it.

One practical note on cost. Shadows and filters are paint work, not layout
work, so they do not trigger reflow — but a large blur radius is genuinely
expensive to paint, and animating one repaints every frame. Animating
`opacity` or `transform` on an element that already has a shadow is cheap;
animating the shadow itself is not. That distinction is the subject of
[what triggers layout, paint and composite](/css/layout-paint-composite/).

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `box-shadow` on a non-rectangular image | It outlines the whole border box, transparent corners included — a square shadow behind a round logo | `filter: drop-shadow()`, which traces the alpha channel |
| Comparing a computed `box-shadow` to what you wrote | The computed form moves the colour to the front and writes out the spread, so `0 2px 4px` becomes `rgba(…) 0px 2px 4px 0px` | Expect the normalisation before concluding something changed it |
| Expecting a filter to be inherited | It is **not** inherited — the child's computed `filter` is `none` — and it affects descendants anyway, because the subtree is processed as one image | Two different statements, both true |
| Animating a blur or a shadow | Every frame is a repaint, and a large radius is expensive to begin with | Animate `opacity` or `transform`, or cross-fade two pre-rendered states |
| Expecting a shadow to cause an overflow | The scrollable overflow area is computed from **boxes**, and a shadow is paint — it can spill well outside its container and never be detected | When hunting the element making a page too wide, it is not this one |
| Using a border for a focus ring | It takes layout space, so adding it on focus shifts everything | `box-shadow: 0 0 0 3px` is a ring that takes no space; so is `outline` with `outline-offset` |

## Practice

**Does a `box-shadow` make an element overflow its container?** Predict
whether the container reports an overflow.

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 200px; }
  .big-shadow { width: 100px; height: 40px; box-shadow: 0 0 0 60px rgb(0, 90, 200); }
</style>
<div class="frame" data-label="200px frame" data-measure="scroll.width,client.width,overflowing">
  <div class="big-shadow" data-label="100px box with a 60px shadow spread" data-measure="rect.width,rect.height"></div>
</div>
```

```output
element                             | property     | value
------------------------------------+--------------+------
200px frame                         | scroll.width | 200px
200px frame                         | client.width | 200px
200px frame                         | overflowing  | no
100px box with a 60px shadow spread | rect.width   | 100px
100px box with a 60px shadow spread | rect.height  | 40px
```

No. The shadow extends 60px in every direction — well past the 200px frame —
and the frame reports `overflowing: no` with a `scroll.width` equal to its
`client.width`. The element itself still measures exactly 100 × 40.

A shadow is paint, and the scrollable overflow area is computed from **boxes**.
So a shadow can visibly spill outside its container, be clipped by an ancestor
with `overflow: hidden`, and never be detectable by the overflow check from
[testing without a device](/css/testing-without-a-device/). That is usually
what you want, and it is worth knowing before you go looking for the element
that is making your page too wide: it will not be this one.

:::keypoints
- `box-shadow` is box decoration: it copies the border box, so it is always a rectangle or a rounded one.
- `filter: drop-shadow()` is an image operation on the rendered alpha channel, so it follows a circle, a transparent PNG or a `clip-path`.
- The computed `box-shadow` is normalised — colour first, spread written out — so it never matches what you typed.
- Shadows stack front to back in the order written; two of them is the standard way to make a believable elevation.
- A shadow takes no layout space at all, so it can overlap a neighbour and never produces a scrollbar.
- A filter is not inherited, and it is applied to the element and its whole subtree as one image — which is why it starts a stacking context.
- Shadows and filters are paint work, not layout work. Animating one repaints every frame; animating `opacity` on an element that already has one is cheap.
:::
