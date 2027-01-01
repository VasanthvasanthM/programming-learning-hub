---
title: Borders, radius, and why outline is different
description: A border needs a style or it is zero pixels wide. Rounded corners, one-sided borders, and the measured proof that an outline takes up no space at all.
kind: lesson
track: css
block: C · Boxes, units and values
order: 26
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A border has a width, a style and a colour, and the style is the one that cannot be left out — without it the border computes to zero pixels wide. border-radius rounds the corners, 50 per cent makes a circle of a square, and a border adds its width to the size of the box. An outline looks similar and takes up no space at all.
faq:
  - question: Why is my border invisible?
    answer: Almost always a missing border-style. A width and a colour on their own compute to a width of zero, because the starting style is none.
  - question: What is the difference between a border and an outline?
    answer: A border is part of the box and adds to its size. An outline is drawn over the top and takes no space, which is why focus rings use it.
  - question: How do I make a circle?
    answer: Give a square element border-radius of 50 per cent. For a pill, use a radius larger than half the height, such as 9999px.
  - question: Does a border change the width of my element?
    answer: Yes, unless box-sizing is border-box. A 200px box with a 4px border is 208px wide by default, and the measurements on this page show it.
---

A border is three things at once: a width, a style and a colour.

## One declaration, three values

```html index.html
<style>
  div { width: 200px; padding: 6px; margin-bottom: 8px; }
  .framed { border: 3px solid rgb(0, 90, 200); }
</style>
<div class="framed" data-measure="border-top-width,border-top-style,border-top-color">This box has a border.</div>
<div data-measure="border-top-width,border-top-style">This one has none.</div>
```

```output
element    | property         | value
-----------+------------------+----------------
div.framed | border-top-width | 3px
div.framed | border-top-style | solid
div.framed | border-top-color | rgb(0, 90, 200)
div        | border-top-width | 0px
div        | border-top-style | none
```

`border` takes the width, the style and the colour in any order. The box with no
border reports a width of `0px` and a style of `none`.

Those two starting values matter more than they look.

## The style is the part you cannot skip

```html index.html
<style>
  div { width: 200px; padding: 6px; margin-bottom: 8px; }
  .width-only { border-width: 4px; border-color: rgb(200, 0, 0); }
  .with-style { border-width: 4px; border-color: rgb(200, 0, 0); border-style: solid; }
</style>
<div class="width-only" data-measure="border-top-width,border-top-style">Width and colour, no style</div>
<div class="with-style" data-measure="border-top-width,border-top-style">Width, colour and style</div>
```

```output
element        | property         | value
---------------+------------------+------
div.width-only | border-top-width | 0px
div.width-only | border-top-style | none
div.with-style | border-top-width | 4px
div.with-style | border-top-style | solid
```

Both boxes asked for `4px`. The first one got `0px`.

A border with no style is not drawn, so its width computes to zero no matter
what you asked for. This is the single most common reason a border does not
appear.

The styles are `solid`, `dashed`, `dotted`, `double`, `groove`, `ridge`,
`inset`, `outset`, `hidden` and `none`. In practice you will use the first three.

## One side at a time

```html index.html
<style>
  .quote {
    width: 200px;
    padding: 6px 12px;
    border-left: 4px solid rgb(0, 90, 200);
  }
</style>
<div class="quote" data-measure="border-left-width,border-top-width,border-right-width,border-bottom-width">One side only</div>
```

```output
element   | property            | value
----------+---------------------+------
div.quote | border-left-width   | 4px
div.quote | border-top-width    | 0px
div.quote | border-right-width  | 0px
div.quote | border-bottom-width | 0px
```

`border-left`, `border-right`, `border-top` and `border-bottom` each take the
same three values. The other three sides stay at zero.

A single left border is the usual way to mark a quotation or a callout.

## Rounded corners

```html index.html
<style>
  div { width: 80px; height: 80px; margin-bottom: 8px; border: 3px solid rgb(0, 90, 200); }
  .soft   { border-radius: 12px; }
  .circle { border-radius: 50%; }
  .pill   { width: 160px; height: 40px; border-radius: 9999px; }
</style>
<div class="soft" data-measure="border-radius"></div>
<div class="circle" data-measure="border-top-left-radius"></div>
<div class="pill" data-measure="border-top-left-radius"></div>
```

```output
element    | property               | value
-----------+------------------------+-------
div.soft   | border-radius          | 12px
div.circle | border-top-left-radius | 50%
div.pill   | border-top-left-radius | 9999px
```

One value rounds all four corners. `50%` turns a square into a circle, because
each radius becomes half of its own side.

For a pill, use any radius bigger than half the height. `9999px` is the usual
way to say "as round as it goes" without measuring anything.

## A border makes the box bigger

```html index.html
<style>
  div { width: 200px; padding: 6px; margin-bottom: 8px; }
  .bordered { border: 4px solid rgb(0, 90, 200); }
  .outlined { outline: 4px solid rgb(0, 150, 0); }
</style>
<div class="bordered" data-measure="offset.width">A 4px border</div>
<div class="outlined" data-measure="offset.width">A 4px outline</div>
<div data-measure="offset.width">Neither</div>
```

```output
element      | property     | value
-------------+--------------+------
div.bordered | offset.width | 220px
div.outlined | offset.width | 212px
div          | offset.width | 212px
```

All three asked for `width: 200px`. The bordered one takes **220px** on the
page: 200 of content, 12 of padding, and 8 of border across two sides.

The outlined box is the same size as the plain one. An **outline takes no
space**. It is drawn over the top of everything, outside the border, and the
layout does not move to make room for it.

That is exactly what a focus ring needs, which is why browsers draw theirs with
an outline and why removing it is an accessibility bug.

## Why it works

A border sits between the padding and the margin, so it is part of the box the
layout reserves space for. Widen it and everything around it moves.
[box-sizing](/css/box-sizing/) is how you stop that.

An outline is not part of the box at all. It is painted afterwards, on its own,
and can overlap whatever is next to it.

The zero-width border follows from the same idea. `border-style` decides whether
there is a line to draw; `border-width` only says how thick that line would be.
With nothing to draw, a width of four pixels is four pixels of nothing, so the
browser resolves it to zero and reserves no space.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `border-width` and `border-color` with no style | Computes to `0px` and nothing is drawn | Add `border-style`, or use the `border` shorthand |
| `outline: none` to hide a focus ring | Keyboard users cannot see where they are | Restyle it with `:focus-visible` instead of removing it |
| A border added to a fixed-width box | The box grows and the layout shifts | `box-sizing: border-box` |
| `border-radius: 50%` on a rectangle | An oval, not a circle | A circle needs a square box |
| Four `border-left` rules to make a frame | Four declarations doing one job | `border: 1px solid` sets all four sides |

## Practice

:::quiz
An element has `border-width: 5px` and `border-color: red`, and nothing else
about borders. What does the browser report for `border-top-width`?

- [ ] `5px`, with a red line drawn
- [ ] `5px`, with no line drawn
- [x] `0px`
- [ ] `medium`
> The starting value of border-style is none, so there is no line to draw and the width resolves to zero. The element reserves no space for a border either, which is why nothing shifts when you add the style later.
:::

:::quiz
A `200px` wide box has `padding: 10px` and `border: 5px solid`, with the default
box-sizing. How wide is it on the page?

- [ ] 200px
- [ ] 220px
- [x] 230px
- [ ] 210px
> Content is 200, padding adds 10 on each side, and the border adds 5 on each side: 200 + 20 + 10. Under box-sizing: border-box the same declarations would give 200px total, with the content squeezed to 170.
:::

:::quiz
Why do browsers draw focus rings with `outline` rather than `border`?

- [ ] An outline can be a different colour
- [x] An outline takes no space, so nothing on the page moves when it appears
- [ ] A border cannot be drawn around a focused element
- [ ] An outline is drawn faster
> A focus ring appears and disappears as the user tabs through a page. If it were a border, every element would grow by its width the moment it was focused and the whole layout would jump. An outline is painted over the top and reserves nothing.
:::

:::keypoints
- `border` takes a width, a style and a colour, in any order.
- Without `border-style` the width computes to `0px`. This is why most invisible borders are invisible.
- `border-left`, `border-right`, `border-top` and `border-bottom` style one side.
- `border-radius: 50%` makes a circle of a square; a radius over half the height makes a pill.
- A border adds to the size of the box unless `box-sizing: border-box` is set.
- An outline takes no space and is painted over the top, which is what a focus ring needs.
:::
