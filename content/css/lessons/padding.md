---
title: CSS padding
description: Padding is space inside the box. The one-to-four value shorthand, and measured proof that a percentage padding is read from the width even on the top.
kind: lesson
track: css
block: C · Boxes, units and values
order: 18
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Padding is space between the content and the border, and it takes the background. The shorthand accepts one to four values, clockwise from the top. A percentage padding resolves against the containing block's width on every side, so padding-top of 10 per cent is 10 per cent of the width, not the height.
faq:
  - question: What is the difference between padding and margin?
    answer: Padding is inside the border and takes the element's background. Margin is outside it, is always transparent, and can collapse.
  - question: How many values does the padding shorthand take?
    answer: One to four. One sets all sides, two sets vertical then horizontal, three sets top, horizontal, bottom, and four goes clockwise from the top.
  - question: Why is my percentage padding-top so large?
    answer: Percentages on every padding side resolve against the containing block's width, including top and bottom. That asymmetry is what the old aspect-ratio hack relied on.
  - question: Does padding make my element bigger?
    answer: Under the default content-box, yes. With box-sizing set to border-box it is taken out of the width you declared instead.
---

Padding is space **inside** the border, between it and the content. It takes the
element's background.

## One to four values

```html index.html
<style>
  div { background-color: rgb(225, 235, 245); margin-bottom: 4px; }
  .one  { padding: 10px; }
  .two  { padding: 10px 30px; }
  .four { padding: 4px 8px 16px 32px; }
</style>
<div class="one" data-measure="padding-top,padding-right">one value</div>
<div class="two" data-measure="padding-top,padding-right">two values</div>
<div class="four" data-measure="padding-top,padding-right,padding-bottom,padding-left">four values</div>
```

```output
element  | property       | value
---------+----------------+------
div.one  | padding-top    | 10px
div.one  | padding-right  | 10px
div.two  | padding-top    | 10px
div.two  | padding-right  | 30px
div.four | padding-top    | 4px
div.four | padding-right  | 8px
div.four | padding-bottom | 16px
div.four | padding-left   | 32px
```

One value sets all four sides. Two sets vertical then horizontal. Four goes
**clockwise from the top**: top, right, bottom, left.

Three values is the odd one out — top, horizontal, bottom.

## A percentage is read from the width

```html index.html
<style>
  .pct { width: 400px; padding: 10%; background-color: rgb(225, 235, 245); }
</style>
<div class="pct" data-measure="padding-top,padding-left,offset.width"></div>
```

```output
element | property     | value
--------+--------------+----------
div.pct | padding-top  | 118.391px
div.pct | padding-left | 118.391px
div.pct | offset.width | 637px
```

`padding-top` came back as 118px, the same as `padding-left`. Both are 10% of
the **containing block's width**, not of its height.

Every padding side works this way. It is the only reason the old
padding-top aspect-ratio trick ever worked, and it is why a percentage padding
is rarely what you want now that `aspect-ratio` exists.

## Why it works

Percentages have to resolve against something definite. A box's height usually
depends on its content, and its content's height could depend on the padding —
so resolving a vertical percentage against the height would be circular.

The width is already known by the time padding is resolved, so the spec picks it
for all four sides. The asymmetry is deliberate, not an oversight.

Padding also differs from margin in what it carries. It is inside the border, so
the element's own background paints across it, and it never collapses with
anything.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `padding: 10px 20px 30px` read as four sides | The left side silently copies the right | Use one, two or four values |
| A percentage `padding-top` expecting height | You get a share of the width | Use `aspect-ratio`, or a fixed value |
| Padding added to a fixed-width box | The box grows | `box-sizing: border-box` |
| Padding used to push a neighbour away | It pads the inside; the neighbour does not move | That is `margin`, or `gap` |

:::keypoints
- Padding is inside the border and takes the background.
- The shorthand runs clockwise from the top: top, right, bottom, left.
- Two values are vertical then horizontal; three are top, horizontal, bottom.
- A percentage on **any** side resolves against the containing block's width.
- Padding never collapses, unlike margin.
:::
