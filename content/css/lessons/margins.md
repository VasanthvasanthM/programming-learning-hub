---
title: CSS margins
description: Margin is space outside the box. Two vertical margins collapse into one, a child's margin can escape its parent, and auto centres a block. All measured.
kind: lesson
track: css
block: C · Boxes, units and values
order: 17
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Margin is space outside the border. Two vertical margins between siblings collapse into the larger of the two rather than adding up, and a child's top margin escapes a parent that has no padding or border, moving the parent instead. margin with auto on both sides centres a block in its container.
faq:
  - question: Why is the gap between two boxes smaller than the two margins?
    answer: Vertical margins between siblings collapse. The gap is the larger of the two, not their sum. Horizontal margins never collapse.
  - question: Why does my child's margin move the parent?
    answer: A top margin escapes a parent with no padding, border or other separator at that edge. Adding either to the parent stops it.
  - question: How do I centre a block horizontally?
    answer: Give it a width and margin-inline auto, or margin 0 auto. The browser splits the leftover space equally between the two sides.
  - question: Do margins collapse inside flexbox or grid?
    answer: No. Collapsing only happens in normal flow, which is one more reason layouts built with flex or grid behave more predictably.
---

Margin is space **outside** the border. It pushes other boxes away.

## Two margins collapse into one

```html index.html
<style>
  body { margin: 0; }
  .a, .b { height: 40px; margin: 20px 0; background-color: rgb(200, 225, 255); }
</style>
<div class="a" data-label="first box" data-measure="rect.top,rect.bottom"></div>
<div class="b" data-label="second box" data-measure="rect.top"></div>
```

```output
element    | property    | value
-----------+-------------+------
first box  | rect.top    | 20px
first box  | rect.bottom | 60px
second box | rect.top    | 80px
```

The first box ends at 60 and the second starts at 80. The gap is **20px**, not
the 40 you get by adding the two margins.

Adjacent vertical margins collapse to the larger of the two. Horizontal margins
never do.

## A child's margin can escape

```html index.html
<style>
  body { margin: 0; }
  .parent { background-color: rgb(225, 235, 245); }
  .child { height: 30px; margin-top: 40px; background-color: rgb(0, 90, 200); }
  .fixed { background-color: rgb(225, 235, 245); padding-top: 1px; }
</style>
<div class="parent" data-label="parent, no padding" data-measure="rect.top"><div class="child" data-label="its child" data-measure="rect.top"></div></div>
<div class="fixed" data-label="parent with 1px padding" data-measure="rect.top"><div class="child" data-label="its child" data-measure="rect.top"></div></div>
```

```output
element                 | property | value
------------------------+----------+------
parent, no padding      | rect.top | 40px
its child               | rect.top | 40px
parent with 1px padding | rect.top | 70px
its child               | rect.top | 111px
```

In the first pair the parent and child start at **the same place**. The child's
40px margin did not move the child down inside the parent — it moved the parent.

In the second pair one pixel of padding stopped that, and the child sits 41px
below its parent's top.

## auto centres a block

```html index.html
<style>
  body { margin: 0; width: 600px; }
  .centred { width: 200px; height: 30px; margin: 0 auto; background-color: rgb(0, 90, 200); }
</style>
<div class="centred" data-measure="rect.left,rect.right,margin-left"></div>
```

```output
element     | property    | value
------------+-------------+------
div.centred | rect.left   | 200px
div.centred | rect.right  | 400px
div.centred | margin-left | 200px
```

`auto` resolved to a real number: 200px each side, splitting the 400px of spare
room. The box needs a width for this to mean anything.

`margin-inline: auto` is the modern spelling and does the same thing.

## Why it works

Collapsing exists because normal flow was designed for documents. Give every
paragraph `margin: 1em 0` and, without collapsing, the gap between two
paragraphs would be double the gap above the first one.

The parent case is the same rule seen from outside. If nothing separates a
parent's top edge from its child's — no padding, no border — then the two edges
are in the same place, so their margins are adjacent and collapse together. The
result is carried by the outermost box.

This is why collapsing is absent from flexbox and grid. Those lay out boxes, not
prose, and a gap you asked for twice should be twice as big.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting two 20px margins to give 40px | You get 20px | Put the margin on one side only, or use `gap` |
| A margin on the first child moving the parent | The whole block shifts down | Add padding or a border, or use `gap` on the parent |
| `margin: 0 auto` with no width | Nothing centres; the box is already full width | Give it a `width` or `max-width` |
| Fighting collapse with negative margins | It works until the content changes | Use flex or grid, where margins do not collapse |

:::keypoints
- Margin is space outside the border.
- Adjacent vertical margins collapse to the larger one; horizontal margins never collapse.
- A child's margin escapes a parent with no padding or border at that edge.
- `margin: 0 auto` centres a block that has a width.
- Margins do not collapse in flexbox or grid.
:::
