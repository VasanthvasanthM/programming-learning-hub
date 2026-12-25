---
title: Normal flow, before any layout
description: Before flexbox and grid there is flow, and it still lays out most of the web. What auto really means for width and height, and how centring works.
kind: lesson
track: css
block: C · Normal flow and flexbox
order: 13
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: In normal flow a block fills the width available and takes only the height its content needs. That asymmetry is the whole model, and it explains why width auto centres with margin auto while height auto does not, and why a container collapses to nothing when its children float.
faq:
  - question: Why does margin auto centre horizontally but not vertically?
    answer: Because auto margins only absorb leftover space, and in flow there is leftover width but never leftover height — the height is whatever the content needed.
  - question: Why did my container collapse to zero height?
    answer: Its children are floated or absolutely positioned, so they are out of flow and contribute no height. A new formatting context, such as display flow-root, puts it back.
  - question: Is float obsolete?
    answer: For layout, yes. For its original job — text wrapping around an image — it is still the only tool, and that is the one case worth keeping.
  - question: What does display flow-root do?
    answer: It makes an element establish a new block formatting context without any other side effect, so it contains floats and does not collapse margins with its children.
---

Flexbox and grid get the attention, and normal flow still lays out nearly every
paragraph on the web. It has one rule worth internalising, and it is an
asymmetry.

On this page you will learn:

- why `width: auto` fills and `height: auto` fits, and what follows from that
- why `margin: auto` centres horizontally and never vertically
- why a container collapses to nothing around floated children
- where the mysterious few pixels under an image come from

:::syntax
```css
.block  { width: auto; }         /* fill the container */
.block  { height: auto; }        /* fit the content    */
.block  { margin: auto; }        /* absorb leftover space — horizontally only */
.parent { display: flow-root; }  /* contain floats, collapse no margins */
```

One axis expands, the other contracts. Almost all of normal flow follows from that asymmetry.
:::

| In normal flow | `auto` means | Because |
| --- | --- | --- |
| `width` on a block | fill the containing block | the width comes down from the viewport, so there is a definite number to take |
| `height` on a block | fit the content | the height depends on how much text there is, which depends on the width |
| `width` on a float, an inline-block, or an absolutely positioned box | shrink to fit | text has to be able to wrap around it |
| `margin-left` / `margin-right` | absorb the leftover width | there *is* leftover width |
| `margin-top` / `margin-bottom` | zero | there is never leftover height to absorb |

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 500px; height: 300px; }
  .block { background-color: rgb(230, 240, 250); }
  .chip { display: block; width: 60px; height: 20px; }
</style>
<div class="frame">
  <div class="block" data-label="width auto, height auto" data-measure="width,height,rect.width,rect.height"><span class="chip"></span></div>
</div>
```

```output
element                 | property    | value
------------------------+-------------+------
width auto, height auto | width       | 500px
width auto, height auto | height      | 20px
width auto, height auto | rect.width  | 500px
width auto, height auto | rect.height | 20px
```

The block is **500px wide and 20px tall**. Width `auto` means *fill the
container*; height `auto` means *fit the content*. One axis expands, the other
contracts, and almost everything else in flow follows from that.

## Which is why margin auto centres only one way

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 500px; height: 300px; }
  .centred { width: 200px; height: 50px; margin: auto; }
</style>
<div class="frame">
  <div class="centred" data-measure="margin-left,margin-right,margin-top,rect.left,rect.top"></div>
</div>
```

```output
element     | property     | value
------------+--------------+------
div.centred | margin-left  | 150px
div.centred | margin-right | 150px
div.centred | margin-top   | 0px
div.centred | rect.left    | 150px
div.centred | rect.top     | 0px
```

`margin: auto` on all four sides, and only the horizontal ones did anything:
150px each side, placing the box in the middle. The top margin resolved to
`0px` and the box is flush with the top.

An `auto` margin absorbs leftover space. There is leftover *width*, because
the container is 500px and the box asked for 200px. There is no leftover
*height*, because in flow a container's height is whatever its content needed —
so there is nothing for a vertical `auto` to absorb. This is the entire reason
vertical centring was difficult for fifteen years, and why it stopped being
difficult the moment flexbox gave containers a definite height to share out.

## A floated child contributes no height

```html index.html
<style>
  body { margin: 0; }
  .box { width: 400px; background-color: rgb(230, 240, 250); }
  .floated { float: left; width: 100px; height: 80px; }
  .rooted { display: flow-root; }
</style>
<div class="box" data-label="plain container with a float inside" data-measure="rect.height"></div>
<div class="box" data-label="same, with the float" data-measure="rect.height">
  <div class="floated"></div>
</div>
<div class="box rooted" data-label="same, display: flow-root" data-measure="rect.height">
  <div class="floated"></div>
</div>
```

```output
element                             | property    | value
------------------------------------+-------------+------
plain container with a float inside | rect.height | 0px
same, with the float                | rect.height | 0px
same, display: flow-root            | rect.height | 80px
```

The middle container has an 80px child and is **0px tall**. A float is taken
out of flow, so it contributes nothing to its parent's height, and the parent
collapses exactly as though it were empty.

`display: flow-root` fixes it in one declaration: the container establishes a
new block formatting context and a float inside one cannot escape it. This
replaces the clearfix — the `::after { content: ""; display: table; clear:
both }` hack that every stylesheet carried for a decade.

:::note
`display: flow-root` is the single declaration that retired the clearfix. It
makes an element establish a new block formatting context and does nothing else —
so it contains floats, it does not collapse margins with its children, and it
brings none of the side effects that `overflow: hidden` or `display: inline-block`
used to drag along when they were pressed into the same job.
:::

## Inline boxes sit on a baseline

```html index.html
<style>
  body { margin: 0; font-size: 16px; }
  .line { width: 400px; line-height: 0; }
  .tall { display: inline-block; width: 40px; height: 60px; }
  .short { display: inline-block; width: 40px; height: 20px; }
  .topped { vertical-align: top; }
</style>
<div class="line" data-label="baseline-aligned line" data-measure="rect.height">
  <span class="tall" data-label="60px box" data-measure="rect.top"></span><span class="short" data-label="20px box" data-measure="rect.top"></span>
</div>
<div class="line" data-label="vertical-align: top line" data-measure="rect.height">
  <span class="tall topped" data-label="60px box, top" data-measure="rect.top"></span><span class="short topped" data-label="20px box, top" data-measure="rect.top"></span>
</div>
```

```output
element                  | property    | value
-------------------------+-------------+------
baseline-aligned line    | rect.height | 60px
60px box                 | rect.top    | 0px
20px box                 | rect.top    | 40px
vertical-align: top line | rect.height | 60px
60px box, top            | rect.top    | 60px
20px box, top            | rect.top    | 60px
```

In the first line the two boxes have *different* top positions — 0px and 40px,
a difference of exactly 60 − 20 — because their **bottoms** are aligned to the
same text baseline. That is why a row of inline-blocks of differing heights
looks ragged along the top and tidy along the bottom. With
`vertical-align: top` both start at the same y and the raggedness moves to the
bottom instead.

Note `line-height: 0` on the container. It is there so these numbers are the
same on every machine: with a normal line height the line box also reserves
room below the baseline for the font’s descenders, and how much room depends
on the installed font rather than on CSS. That reserved space is the famous
few pixels underneath an image — real, worth knowing about, and not something
this page can honestly put a number on. `line-height: 0` on the wrapper is
also one of the two standard ways to remove it; `display: block` on the child
is the other.

## Why it works

Normal flow is designed for a *document*: a sequence of paragraphs read top to
bottom, in a column whose width is known and whose length is whatever it turns
out to be. Every behaviour above is a consequence of that one assumption.

The width is known because it comes from the viewport, narrowing down through
each container. So `width: auto` can mean "take what is available" — there is
a definite number to take.

The height is not known, because it depends on how much text there is, which
depends on the width, which is why width has to be resolved first. So
`height: auto` can only mean "as much as the content needs". A container
cannot hand out vertical space it does not have, and that is why `auto`
margins, percentage heights and vertical centring were all awkward in flow and
are all straightforward in flexbox and grid, which give the container a
definite size along both axes.

Floats come from the same document model: they exist so text can wrap around a
picture. Taking the float out of flow is what makes the wrapping possible —
the following paragraphs lay out as though it were not there, and only their
line boxes are shortened. Using them to build columns was always a
misappropriation, and the collapsed-parent problem is simply that behaviour
working as specified.

The baseline is the last piece. Inline layout exists to put glyphs on a line,
and glyphs sit on a baseline, so every inline-level box is aligned to one by
default — including an `<img>` or an `inline-block` that contains no text at
all. That default is the cause of the mysterious few pixels under an image,
and `vertical-align: top` or `display: block` are the two ways out of it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `margin: auto` to centre vertically | The vertical margins resolve to `0px` and the box sits flush against the top | There is no leftover height to absorb — use flexbox or grid, which give the container a definite size on both axes |
| A container collapsing around floated children | The parent is 0px tall even with an 80px child inside it | `display: flow-root` on the parent — it establishes a block formatting context and nothing else |
| Still shipping a clearfix | Six lines of pseudo-element doing what one declaration does | `display: flow-root` replaced it entirely |
| `height: 100%` on a child whose parent has an auto height | The percentage has nothing definite to resolve against and is ignored | Give the parent a height, use `dvh`, or use a grid |
| Building columns with floats | Flow was never meant for it, and every float needs containing and clearing | Flexbox and grid were built for exactly this |
| A few mysterious pixels under an image | The image is an inline box sitting on a text baseline, and the line box reserves room below it for descenders | `display: block` on the image, or `line-height: 0` on the wrapper |

## Practice

**What is the width of a floated element with no width set?** Predict it
before reading — the answer is not the same as a block.

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 500px; display: flow-root; }
  .floated { float: left; }
  .chip { display: inline-block; width: 60px; height: 20px; }
</style>
<div class="frame">
  <div class="floated" data-label="floated, no width" data-measure="rect.width"><span class="chip"></span></div>
</div>
<div class="frame">
  <div data-label="in flow, no width" data-measure="rect.width"><span class="chip"></span></div>
</div>
```

```output
element           | property   | value
------------------+------------+------
floated, no width | rect.width | 60px
in flow, no width | rect.width | 500px
```

The floated element is **60px** — the width of its content — while the
identical in-flow block beside it is 500px. Floating changes `width: auto`
from "fill the container" to "shrink to fit", because an element that text
wraps around must have a width the text can wrap around. The same
shrink-to-fit rule applies to absolutely positioned boxes, inline-blocks and
flex items, which is most of the cases where `auto` surprises people.

:::keypoints
- `width: auto` fills the container; `height: auto` fits the content. That asymmetry is the whole model.
- `margin: auto` absorbs leftover space, and in flow there is leftover width but never leftover height.
- Floating or absolutely positioning a box changes `width: auto` from "fill" to "shrink to fit".
- A float is out of flow, so it adds nothing to its parent's height — `display: flow-root` contains it.
- Every inline-level box sits on a text baseline by default, image and inline-block included.
- Flow is designed for a document: a column of known width and unknown length. Flexbox and grid exist for everything else.
:::
