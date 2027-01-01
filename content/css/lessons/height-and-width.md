---
title: Height, width, min and max
description: Why width auto and 100 per cent are not the same, how max-width beats width, and measured proof of why height 100 per cent so often resolves to zero.
kind: lesson
track: css
block: C · Boxes, units and values
order: 19
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A block's width is auto by default, which fills the space left after margins. max-width overrides width when it is smaller and min-width overrides it when it is larger, so the pair wins over the declared value. A percentage height needs its parent to have a definite height, or it resolves to zero.
faq:
  - question: Is width auto the same as width 100 per cent?
    answer: Not quite. auto fills what is left after margins, padding and border. 100 per cent is the container's full width, which overflows once you add a margin.
  - question: Which wins, width or max-width?
    answer: max-width, when it is the smaller of the two. min-width wins over both. The clamp order is min, then max, then width.
  - question: Why is my height 100 per cent not working?
    answer: Its parent has no definite height, so there is no number to take a percentage of, and the result is zero. Give the parent a height, or use flex, grid or viewport units.
  - question: Should I use width or max-width for a responsive box?
    answer: max-width. The box then shrinks on a narrow screen instead of overflowing, which is why the one-line responsive image rule uses it.
---

A block element is `width: auto` until you say otherwise. That is not the same
as `100%`.

## auto, 100%, and the two limits

```html index.html
<style>
  .frame { width: 300px; }
  .frame div { background-color: rgb(200, 225, 255); margin-bottom: 4px; }
  .full { width: 100%; }
  .capped { width: 100%; max-width: 180px; }
  .floor { width: 50px; min-width: 120px; }
</style>
<div class="frame">
  <div class="auto" data-label="width: auto" data-measure="width">auto</div>
  <div class="full" data-label="width: 100%" data-measure="width">100%</div>
  <div class="capped" data-label="100% but max-width 180px" data-measure="width">capped</div>
  <div class="floor" data-label="50px but min-width 120px" data-measure="width">floored</div>
</div>
```

```output
element                  | property | value
-------------------------+----------+------
width: auto              | width    | 300px
width: 100%              | width    | 300px
100% but max-width 180px | width    | 180px
50px but min-width 120px | width    | 120px
```

`auto` and `100%` both gave 300px here, because there is no margin in the way.
Add one and they part company: `auto` shrinks to fit, `100%` stays 300 and
overflows.

`max-width` took 100% down to 180. `min-width` took 50px up to 120. **Both
overrule the declared width.**

## A percentage height needs a definite parent

```html index.html
<style>
  .noheight .kid { height: 100%; background-color: rgb(0, 90, 200); }
  .hasheight { height: 60px; }
  .hasheight .kid { height: 100%; background-color: rgb(0, 150, 0); }
</style>
<div class="noheight" data-label="parent with no height" data-measure="height"><div class="kid" data-label="child at height 100%" data-measure="height"></div></div>
<div class="hasheight" data-label="parent with 60px" data-measure="height"><div class="kid" data-label="child at height 100%" data-measure="height"></div></div>
```

```output
element               | property | value
----------------------+----------+------
parent with no height | height   | 0px
child at height 100%  | height   | 0px
parent with 60px      | height   | 60px
child at height 100%  | height   | 60px
```

The first child asked for 100% and got **zero**.

Its parent's height is `auto`, which means "whatever the content needs" — and
the content is asking the parent how tall it is. There is no number, so the
percentage resolves to nothing.

The second parent has a real 60px, so 100% means 60px.

## Why it works

Width and height are not symmetrical, because normal flow fills horizontally and
grows vertically. A block's width comes from its container; its height comes
from its content.

So a percentage width always has something to resolve against, and a percentage
height usually does not.

The clamp order is fixed: the browser works out `width`, then applies
`max-width` if that is smaller, then `min-width` if that is larger. `min-width`
therefore wins every contest, which is what makes it useful for stopping a
column collapsing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `width: 100%` plus a margin | The box overflows its container | Use `width: auto`, or `box-sizing` plus padding |
| `height: 100%` on a child | Resolves to zero | Give the parent a height, or use flex, grid or `dvh` |
| A fixed `width` on a responsive box | It overflows a narrow screen | `max-width` instead |
| `min-width` set wider than the screen | Horizontal scrolling on mobile | Keep it below the narrowest viewport |

:::keypoints
- A block is `width: auto`, which fills what is left after margins.
- `100%` is the container's full width and overflows once a margin is added.
- `max-width` overrules a larger `width`; `min-width` overrules both.
- A percentage height needs a parent with a definite height, or it is zero.
- For responsive boxes, reach for `max-width` rather than `width`.
:::
