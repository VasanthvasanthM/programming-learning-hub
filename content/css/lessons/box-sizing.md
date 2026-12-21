---
title: box-sizing, and why border-box won
description: With content-box, a 300px box with padding is not 300px wide. Measured both ways, including the case border-box cannot fix and the inheritance trick.
kind: lesson
track: css
block: B · Boxes, units and values
order: 8
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: The default content-box means width sets the content area only, so padding and border are added outside it and the visible box is wider than the number you wrote. border-box makes width mean the width of the visible box, which is what almost everybody expects.
faq:
  - question: Why is border-box not the default?
    answer: Because content-box is what the original specification said, and changing it now would alter the layout of every page written before the change. The reset exists for exactly this reason.
  - question: Does border-box fix margins too?
    answer: No. Margin is outside the element entirely, so a 100% wide box with a margin still overflows. Only padding and border are brought inside.
  - question: Should I set it on * or inherit it?
    answer: Either works. The inherit pattern lets a third-party component opt out by setting its own value, which matters in a shared codebase and not much otherwise.
  - question: Does box-sizing affect height as well?
    answer: Yes, identically. A declared height with border-box includes vertical padding and borders.
---

One declaration changes what the word `width` means. Here are both meanings,
measured on identical boxes.

```html index.html
<style>
  body { margin: 0; }
  .box { width: 300px; padding: 20px; border: 5px solid rgb(0, 0, 0); }
  .content { box-sizing: content-box; }
  .border { box-sizing: border-box; }
</style>
<div class="box content" data-label="content-box" data-measure="width,client.width,offset.width"></div>
<div class="box border" data-label="border-box" data-measure="width,client.width,offset.width"></div>
```

```output
element     | property     | value
------------+--------------+------
content-box | width        | 300px
content-box | client.width | 340px
content-box | offset.width | 350px
border-box  | width        | 300px
border-box  | client.width | 290px
border-box  | offset.width | 300px
```

Same declarations, two different boxes on the page.

With **content-box**, `width: 300px` sizes the content alone and the padding
and borders are added outside it: the element occupies 350px. The number you
wrote appears nowhere on screen — you have to calculate 300 + 20 + 20 + 5 + 5
to know how wide the thing is.

With **border-box**, `width: 300px` means the visible box is 300px. The
padding and border are taken out of the inside, so the content area shrinks to
250px instead.

Read the computed `width` carefully, because it is not what you might expect:
it reports **300px**, the same as the declared value. `getComputedStyle` gives
the width *in the element's own box-sizing model*, so under `border-box` it is
reporting the border box. The shrunken content area only shows up in
`client.width: 290px` — the 250px content plus the 40px of padding. If you
ever script against a width, this is the row that matters.

## The case that makes it matter

```html index.html
<style>
  body { margin: 0; }
  .row { width: 600px; }
  .half { width: 50%; padding: 16px; border: 2px solid rgb(0, 0, 0); float: left; }
  .cb { box-sizing: content-box; }
  .bb { box-sizing: border-box; }
</style>
<div class="row">
  <div class="half cb" data-label="50% content-box" data-measure="offset.width"></div>
  <div class="half cb" data-label="50% content-box" data-measure="offset.width"></div>
</div>
<div class="row">
  <div class="half bb" data-label="50% border-box" data-measure="offset.width"></div>
  <div class="half bb" data-label="50% border-box" data-measure="offset.width"></div>
</div>
```

```output
element         | property     | value
----------------+--------------+------
50% content-box | offset.width | 336px
50% content-box | offset.width | 336px
50% border-box  | offset.width | 300px
50% border-box  | offset.width | 300px
```

Two halves of a 600px row. With `content-box` each is 336px, so the pair comes
to 672px and the second one wraps to a new line — the classic broken
two-column layout. With `border-box` each is exactly 300px and they fit, with
the padding taken from the inside where it belongs.

This is the whole argument. As soon as a width is a percentage and the element
has padding, `content-box` requires arithmetic that cannot be done at all,
because you would have to know the parent's pixel width to subtract from it.

## What border-box does not fix

```html index.html
<style>
  body { margin: 0; }
  * { box-sizing: border-box; }
  .row { width: 600px; }
  .full { width: 100%; padding: 20px; margin: 10px; border: 2px solid rgb(0, 0, 0); }
</style>
<div class="row" data-label="600px row" data-measure="rect.width">
  <div class="full" data-label="100% wide with a 10px margin" data-measure="offset.width,rect.right"></div>
</div>
```

```output
element                      | property     | value
-----------------------------+--------------+------
600px row                    | rect.width   | 600px
100% wide with a 10px margin | offset.width | 600px
100% wide with a 10px margin | rect.right   | 610px
```

The child is exactly 600px wide inside a 600px parent, and its right edge is
at 610px — ten pixels outside. `border-box` brought the padding and the border
inside the declared width; the margin is outside the element entirely and
nothing can bring it in.

The fix is never a calculation. Put the padding on the parent and let the
child be `width: auto`, which is what normal flow does correctly on its own.

## Inheriting it instead of forcing it

```html index.html
<style>
  html { box-sizing: border-box; }
  *, *::before, *::after { box-sizing: inherit; }
  .opt-out { box-sizing: content-box; }
</style>
<div data-label="ordinary element" data-measure="box-sizing">
  <div class="opt-out" data-label="a component opting out" data-measure="box-sizing">
    <div data-label="its child, inheriting the opt-out" data-measure="box-sizing"></div>
  </div>
</div>
```

```output
element                           | property   | value
----------------------------------+------------+------------
ordinary element                  | box-sizing | border-box
a component opting out            | box-sizing | content-box
its child, inheriting the opt-out | box-sizing | content-box
```

The same end result for everything that does not care, and a component that
sets `content-box` on itself now passes that down to its own children rather
than being contradicted by the global rule. `box-sizing` is not an inherited
property, so `inherit` here is doing the work explicitly — which is the point
of the pattern.

## Why it works

`content-box` is not a mistake, it is the original definition: `width` was
specified as the width of the content area, with padding and border described
as things that surround it. On a page of flowing text that is a perfectly
reasonable model, because nothing is being fitted into anything.

It became wrong when layout arrived. The moment two elements have to share a
container, their widths are expressed as fractions of it, and `content-box`
makes the declared fraction not the fraction that ends up on screen. The
required arithmetic — subtract the padding and border from the percentage —
cannot even be written in CSS without `calc()` and knowledge of the parent's
units.

Internet Explorer famously implemented the border-box behaviour instead, and
for years that was cited as a bug. In hindsight the consensus reversed: the
"wrong" model was the useful one, and when `box-sizing` was added to the
specification it was so that authors could choose it. Every modern reset
chooses it, and it is close to the only universally agreed line in CSS.

The default cannot be changed now for the same reason the `<iframe>` border
cannot: it would reflow every page written in the last twenty-five years. So
the two lines in a reset are permanent furniture.

## Common mistakes

**Setting a width and padding without `border-box`.** The element is wider
than its declared width, every time.

**Expecting `border-box` to contain a margin.** It never will. Margin is
outside the box by definition.

**Forgetting `::before` and `::after` in the universal selector.** `*` does not
match pseudo-elements, so a pseudo-element with padding is still sized the old
way, as measured on the [resets](/css/resets/) page.

**Using `calc(100% - 40px)` to work around it.** It works and it is fragile.
`border-box` plus padding on the parent needs no arithmetic at all.

## Practice

**What width does an element get when its padding alone is wider than the
width it declared?** Predict it before reading.

```html index.html
<style>
  body { margin: 0; }
  .tight { box-sizing: border-box; width: 50px; padding: 40px; border: 5px solid rgb(0, 0, 0); }
</style>
<div class="tight" data-label="50px wide, 80px of padding" data-measure="width,client.width,offset.width"></div>
```

```output
element                    | property     | value
---------------------------+--------------+------
50px wide, 80px of padding | width        | 90px
50px wide, 80px of padding | client.width | 80px
50px wide, 80px of padding | offset.width | 90px
```

The element is **90px** wide, not 50px: 80px of padding plus 10px of border,
with the content box floored at zero. `border-box` cannot make padding and
border fit inside a width smaller than they are, so once the content has been
squeezed out of existence the declared width stops being honoured at all.

Note that the computed `width` reports 90px here too — the used value, not the
50px that was asked for. `border-box` is a floor, not a contract, which is
worth knowing before you put 2rem of padding on a narrow sidebar.
