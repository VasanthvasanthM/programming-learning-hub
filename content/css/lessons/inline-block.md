---
title: inline-block
description: Boxes that sit on one line and still honour width and height. Measured against block, plus the whitespace gap that has puzzled people for fifteen years.
kind: lesson
track: css
block: E · Normal flow and flexbox
order: 35
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: inline-block puts a box on the same line as its neighbours while still honouring width, height, padding and margin, which display inline does not. Because the boxes are inline-level, the whitespace between them in the HTML is rendered as a real space, which is the gap people try to remove with negative margins.
faq:
  - question: What is the difference between inline and inline-block?
    answer: Both sit on a line, but inline ignores width and height. inline-block honours them, which is the only reason to choose it.
  - question: Why is there a gap between my inline-block boxes?
    answer: The newline between the tags in your HTML is rendered as a space, because the boxes are inline-level. It is content, not margin.
  - question: How do I remove that gap?
    answer: Put the closing and opening tags on the same line, or use flexbox, which does not render whitespace between items at all.
  - question: Is inline-block still needed?
    answer: Rarely for layout — flexbox and grid are better. It is still useful for a single element, such as a button or badge, that must sit in a line of text and take a height.
---

`inline-block` sits on a line like text, and takes a width and a height like a
block.

## Two boxes on one line

```html index.html
<style>
  body { margin: 0; }
  span { background-color: rgb(200, 225, 255); }
  .ib { display: inline-block; width: 100px; height: 40px; }
</style>
<span class="ib" data-label="first inline-block" data-measure="rect.top,offset.width,offset.height"></span><span class="ib" data-label="second inline-block" data-measure="rect.top,offset.width,offset.height"></span>
```

```output
element             | property      | value
--------------------+---------------+------
first inline-block  | rect.top      | 0px
first inline-block  | offset.width  | 100px
first inline-block  | offset.height | 40px
second inline-block | rect.top      | 0px
second inline-block | offset.width  | 100px
second inline-block | offset.height | 40px
```

Both boxes report `rect.top: 0px` — the **same line** — and both are a full
100 by 40.

That combination is the whole point. `display: inline` would put them on one
line and ignore the width and height entirely.

## Block stacks instead

```html index.html
<style>
  body { margin: 0; }
  span { background-color: rgb(200, 225, 255); }
  .blk { display: block; width: 100px; height: 40px; }
</style>
<span class="blk" data-label="first block" data-measure="rect.top,offset.height"></span><span class="blk" data-label="second block" data-measure="rect.top,offset.height"></span>
```

```output
element      | property      | value
-------------+---------------+------
first block  | rect.top      | 0px
first block  | offset.height | 40px
second block | rect.top      | 40px
second block | offset.height | 40px
```

Identical markup, one declaration changed, and the second box has moved to
`rect.top: 40px`. Blocks take a line each.

## The whitespace gap

Notice the markup above: the two spans are written with **no newline between
them**. That is deliberate.

```xml index.html
<!-- a newline between the tags renders as a space, so a gap appears -->
<span class="ib"></span>
<span class="ib"></span>

<!-- no newline, no gap -->
<span class="ib"></span><span class="ib"></span>
```

Because the boxes are inline-level, the newline in your source is collapsed to a
single space and **rendered** between them. It is content, not margin, which is
why no amount of `margin: 0` removes it.

The historical fixes were ugly — negative margins, `font-size: 0` on the parent,
comments between the tags. The real fix is to use
[flexbox](/css/flexbox-axes/), which lays out boxes and never renders the
whitespace between them.

## Why it works

`display` takes two values: how the box behaves **outside**, among its siblings,
and how it lays out **inside**, for its children. `inline-block` is the pair
"inline outside, block inside" — the box participates in a line, and its
contents lay out as a block.

That is exactly why width and height apply. Those properties are meaningless on
an inline box, because an inline box is a run of text fragments that wraps
between lines and has no single rectangle to size. An inline-block is one
rectangle that happens to sit in a line.

The whitespace follows from the same fact. Anything taking part in a line is
laid out among text, and the space between two words is text.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `width` on `display: inline` | Silently ignored | `inline-block`, or `block` |
| Fighting the gap with `margin: -4px` | Breaks at a different font size | Remove the newline, or use flexbox |
| `font-size: 0` on the parent to kill the gap | Inherited by anything that forgets to set its own | Use flexbox |
| `inline-block` for a whole page layout | Whitespace-sensitive and hard to align | Grid or flexbox |
| Expecting `vertical-align` to centre the row | It aligns against the text baseline, not the box | `align-items: center` in flexbox |

:::keypoints
- `inline-block` is "inline outside, block inside" — on a line, but sizeable.
- `display: inline` ignores `width` and `height`; `inline-block` honours them.
- Blocks take a line each, measured here as `rect.top` 0 and 40.
- The gap between inline-blocks is a rendered space from your source newline.
- For layout, reach for flexbox or grid; keep `inline-block` for single elements in text.
:::
