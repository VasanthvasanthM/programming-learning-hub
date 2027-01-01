---
title: SVG and canvas
description: An inline SVG is real elements in your document; a canvas is one element holding pixels. Why a canvas sized in CSS comes out blurry, measured both ways.
kind: lesson
track: html
block: D · Links, images and embeds
order: 250
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An inline SVG becomes real elements in the document, so its shapes can be styled, scripted and read out. A canvas is a single element holding a bitmap, and nothing inside it exists to anything else. Sizing a canvas in CSS stretches that bitmap instead of enlarging it, which is why it blurs.
faq:
  - question: Should I use SVG or canvas?
    answer: SVG for anything with meaning or few shapes — icons, charts, diagrams. Canvas when you are drawing many thousands of things per frame, such as a game or a particle field.
  - question: Why is my canvas blurry?
    answer: Because the CSS size and the bitmap size differ, so the browser stretches the pixels. Set the width and height attributes to match the drawn size, usually multiplied by the device pixel ratio.
  - question: Can a screen reader read a canvas?
    answer: No. The pixels carry no structure at all. Anything inside the canvas element is fallback content, so put a real description or a data table there.
  - question: Do I need width and height on an inline SVG?
    answer: They set the box. Add a viewBox too and the drawing scales to whatever size the box ends up, which is what makes an SVG resolution-independent.
---

An inline `<svg>` is not an image. It is elements.

```html index.html
<style>body { margin: 0; }</style>
<svg width="100" height="50" data-label="the svg" data-measure="display,rect.width,rect.height,children">
  <title>A blue bar</title>
  <rect width="100" height="50" fill="#07c" data-label="the rect" data-measure="tag,parent"></rect>
</svg>
```

```output
element  | property    | value
---------+-------------+-----------
the svg  | display     | inline
the svg  | rect.width  | 100px
the svg  | rect.height | 50px
the svg  | children    | title rect
the rect | tag         | rect
the rect | parent      | the svg
```

The `rect` is a real element with a real parent, sitting in the same
document as everything else. You can select it in CSS, attach a handler to
it, and change its fill from script — none of which is true of a picture.

The `<title>` inside the SVG is its accessible name, and it is the first
child for the same reason a `<summary>` is: the browser looks there.

## A canvas is one element holding pixels

```html index.html
<style>body { margin: 0; }</style>
<canvas data-label="canvas, no attributes" data-measure="display,prop.width,prop.height,rect.width,rect.height"></canvas>
<canvas width="400" height="100" data-label="canvas, sized by attributes" data-measure="prop.width,rect.width"></canvas>
```

```output
element                     | property    | value
----------------------------+-------------+-------
canvas, no attributes       | display     | inline
canvas, no attributes       | prop.width  | 300
canvas, no attributes       | prop.height | 150
canvas, no attributes       | rect.width  | 300px
canvas, no attributes       | rect.height | 150px
canvas, sized by attributes | prop.width  | 400
canvas, sized by attributes | rect.width  | 400px
```

300 × 150 again — the same default an iframe and a video get. The `width`
and `height` attributes set both the bitmap and the box, and they match.

Nothing is drawn. A canvas is blank until JavaScript draws on it, which is
the first real difference from SVG: an SVG draws itself from markup.

| | Inline SVG | Canvas |
| --- | --- | --- |
| What it is | Elements in the document | One element holding a bitmap |
| Drawn by | The markup | JavaScript only |
| Styled by | CSS, per shape | Nothing — pixels have no structure |
| Readable by a screen reader | Yes, with `title` and `desc` | No |
| Scales without blurring | Yes, with a `viewBox` | No |
| Suits | Icons, charts, diagrams | Games, thousands of moving things |

## Why it works

SVG is a document format that happens to describe pictures, so its contents
join your document and behave like everything else in it. That is why an SVG
icon can inherit `currentColor`, why a chart's bars can take a hover style,
and why an SVG can be read aloud.

Canvas is a drawing surface. The API paints pixels into a buffer, and once
painted there is no record of what was drawn — no rectangle object, nothing
to select, nothing to announce. That is what makes it fast enough for a
game and useless for an icon.

So the choice is not about how the result looks. It is about whether the
thing you are drawing needs to be *known* afterwards.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Sizing a canvas only in CSS | The bitmap stays its old size and the browser stretches it, so it blurs | Set the `width` and `height` attributes to the real pixel size |
| Expecting a canvas to be accessible | The pixels carry nothing at all | Put a description or a data table inside as fallback |
| An inline SVG with no `title` | It is announced as an unnamed graphic, or skipped | A `<title>` as the first child |
| No `viewBox` on an SVG you want to scale | It keeps its fixed size instead of fitting the box | Add `viewBox="0 0 w h"` |
| Canvas for an icon | No scaling, no styling, and JavaScript required to draw it | An SVG |
| Pasting a huge SVG inline everywhere | The markup repeats on every page that uses it | Reference it with `<img>` or a sprite unless you need to style its parts |

## Practice

**What happens when the CSS size and the bitmap size disagree?**

```html index.html
<style>body { margin: 0; }</style>
<canvas width="100" height="100" style="width: 300px; height: 100px"
        data-label="bitmap 100, box 300" data-measure="prop.width,prop.height,rect.width,rect.height"></canvas>
```

```output
element             | property    | value
--------------------+-------------+------
bitmap 100, box 300 | prop.width  | 100
bitmap 100, box 300 | prop.height | 100
bitmap 100, box 300 | rect.width  | 300px
bitmap 100, box 300 | rect.height | 100px
```

Two different sizes on one element. The bitmap is 100 × 100; the box it is
painted into is 300 × 100.

So every pixel is stretched three times as wide and not at all tall —
squashed and blurred at once. The attributes and the CSS are not two ways of
saying the same thing: one sizes the drawing surface, the other sizes the
box it is displayed in.

:::keypoints
- An inline SVG becomes real elements, so its shapes can be styled, scripted and read out.
- A canvas is one element holding pixels, and nothing inside it exists to anything else.
- Both default to 300 × 150 when nothing sizes them.
- A canvas's `width`/`height` attributes size the bitmap; CSS sizes the box, and a mismatch stretches the pixels.
- Give an inline SVG a `<title>` first child for its accessible name, and a `viewBox` so it scales.
- Choose on whether the drawing needs to be known afterwards, not on how it looks.
:::
