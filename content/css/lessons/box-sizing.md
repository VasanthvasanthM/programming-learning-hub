---
title: box-sizing, and why border-box won
description: With content-box, a 300px box with padding is not 300px wide. Both measured side by side, plus the case border-box cannot fix.
kind: lesson
track: css
block: C · Boxes, units and values
order: 20
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: The default content-box means width sets the content area only, so padding and border are added outside it and the visible box is wider than the number you wrote. border-box makes width mean the width of the visible box, which is what nearly everybody expects it to mean.
faq:
  - question: Why is border-box not the default?
    answer: Because content-box is what the original specification said, and changing it now would move the layout of every page written before the change. That is what the reset is for.
  - question: Does border-box fix margins too?
    answer: No. Margin is outside the element entirely, so a 100% wide box with a margin still overflows. Only padding and border are brought inside.
  - question: Should I set it on * or inherit it?
    answer: Either works. The inherit pattern lets a third-party component opt out by setting its own value, which matters in a shared codebase and not much otherwise.
  - question: Does box-sizing affect height as well?
    answer: Yes, in exactly the same way. A declared height with border-box includes vertical padding and borders.
---

One declaration changes what the word `width` means. Here are both meanings on
identical boxes.

On this page you will learn:

- what `width` means under each of the two models, measured side by side
- the percentage-plus-padding case that makes `border-box` non-negotiable
- the one thing `border-box` cannot fix
- how to set it so a component can still opt out

:::syntax
```css
*, *::before, *::after { box-sizing: border-box; }
```

Two lines in a reset, and `width` starts meaning the width you see.
:::

| | `content-box` (the default) | `border-box` |
| --- | --- | --- |
| `width: 300px` sizes | the content area only | the whole visible box |
| Padding and border | added **outside** the width | taken **from inside** the width |
| A 300px box with 20px padding and a 5px border takes up | 350px | 300px |
| `width: 50%` on two siblings with padding | overflows the row | fits exactly |
| Margin | outside, not counted | outside, not counted |
| Use it when | you are sizing flowing text and nothing is being fitted | always, in practice |

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 300px;
    margin-bottom: 14px;
    padding: 20px;
    border: 5px solid rgb(0, 0, 0);
    background-color: #90caf9;
  }
  .inside { background-color: #1565c0; color: #ffffff; font-size: 13px; padding: 10px 0; text-align: center; }
  .content { box-sizing: content-box; }
  .border { box-sizing: border-box; }
</style>
<div class="box content" data-label="content-box" data-measure="width,client.width,offset.width">
  <div class="inside">content-box · width: 300px</div>
</div>
<div class="box border" data-label="border-box" data-measure="width,client.width,offset.width">
  <div class="inside">border-box · width: 300px</div>
</div>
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

Same declarations, two different boxes on screen — the first one is visibly
wider.

With **content-box**, `width: 300px` sizes the dark strip alone and the
padding and border are added outside it, so the element takes 350px. The
number you wrote appears nowhere on screen.

With **border-box**, `width: 300px` is the whole visible box. The padding and
border come out of the inside, so the content area shrinks to 250px.

Read the computed `width` carefully, because it is not what you might expect.
It says **300px** in both rows. `getComputedStyle` reports the width in the
element's own model, so under `border-box` that is the border box. The
shrunken content only shows up in `client.width`.

## The case that makes it matter

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .row { width: 600px; margin-bottom: 14px; background-color: #eceff1; overflow: hidden; }
  .half { width: 50%; padding: 16px; border: 2px solid rgb(0, 0, 0); float: left; color: #ffffff; font-size: 13px; }
  .cb { box-sizing: content-box; background-color: #c2185b; }
  .bb { box-sizing: border-box; background-color: #00897b; }
</style>
<div class="row">
  <div class="half cb" data-label="50% content-box" data-measure="offset.width">50%</div>
  <div class="half cb" data-label="50% content-box" data-measure="offset.width">50%</div>
</div>
<div class="row">
  <div class="half bb" data-label="50% border-box" data-measure="offset.width">50%</div>
  <div class="half bb" data-label="50% border-box" data-measure="offset.width">50%</div>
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

Two halves of a 600px row, twice.

The pink pair is `content-box`: each one is 336px, the two together come to
672px, and the second drops onto a new line. That is the classic broken
two-column layout.

The teal pair is `border-box`: each is exactly 300px and they sit side by
side, with the padding taken from the inside where it belongs.

This is the whole argument. As soon as a width is a percentage and the element
has padding, `content-box` demands arithmetic you cannot do — you would need the
parent's pixel width to subtract from.

## What border-box does not fix

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  * { box-sizing: border-box; }
  .row { width: 600px; background-color: #eceff1; }
  .full { width: 100%; padding: 20px; margin: 10px; border: 2px solid rgb(0, 0, 0); background-color: #ef6c00; color: #ffffff; font-size: 13px; }
</style>
<div class="row" data-label="600px row" data-measure="rect.width">
  <div class="full" data-label="100% wide with a 10px margin" data-measure="offset.width,rect.right">width: 100% and margin: 10px</div>
</div>
```

```output
element                      | property     | value
-----------------------------+--------------+------
600px row                    | rect.width   | 600px
100% wide with a 10px margin | offset.width | 600px
100% wide with a 10px margin | rect.right   | 610px
```

The orange box is exactly 600px wide inside a 600px parent, and its right edge
is at 610px. Ten pixels outside, which you can see it doing.

`border-box` pulled the padding and border inside the declared width. The margin
is outside the element entirely, and nothing can pull it in.

The fix is never a calculation. Put the padding on the parent and let the
child be `width: auto`, which is what normal flow does correctly by itself.

## Inheriting it instead of forcing it

```html index.html
<style>
  html { box-sizing: border-box; }
  *, *::before, *::after { box-sizing: inherit; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  div { padding: 10px; }
  .wrap { background-color: #e8eef6; }
  .opt-out { box-sizing: content-box; background-color: #ffe0b2; }
  .deep { background-color: #ffffff; font-size: 13px; }
</style>
<div class="wrap" data-label="ordinary element" data-measure="box-sizing">
  border-box, from the html rule
  <div class="opt-out" data-label="a component opting out" data-measure="box-sizing">
    content-box, set on this component
    <div class="deep" data-label="its child, inheriting the opt-out" data-measure="box-sizing">its child inherits content-box</div>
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

Everything that does not care gets `border-box`, and a component that sets
`content-box` on itself passes that down to its own children instead of being
contradicted by the global rule.

`box-sizing` is not an inherited property, so `inherit` here is doing the work
explicitly. That is the whole point of the pattern.

## Why it works

`content-box` is not a mistake. It is the original definition: `width` was the
width of the content, with padding and border described as things around it.

For a page of flowing text that is perfectly reasonable, because nothing is
being fitted into anything.

It became wrong when layout arrived. The moment two elements share a container,
their widths get written as fractions of it, and `content-box` makes the fraction
you wrote not the fraction you get.

The arithmetic needed to correct that cannot even be expressed without `calc()`
and knowledge of the parent's units.

The default cannot be changed now — it would reflow every page written in the
last twenty-five years — so those two lines in a reset are permanent furniture.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A width and padding with no `border-box` | The element is wider than its declared width, every time | `*, *::before, *::after { box-sizing: border-box; }` |
| Expecting `border-box` to contain a margin | A `width: 100%` box with `margin: 10px` still hangs 10px outside its parent | Margin is outside the element and nothing pulls it in — put the padding on the parent and let the child be `width: auto` |
| Forgetting `::before` and `::after` in the universal selector | `*` does not match pseudo-elements, so a pseudo with padding bursts out of its parent | Name all three selectors |
| `calc(100% - 40px)` to work around it | It works, and it breaks the moment the padding changes or the units differ | `border-box` plus padding on the parent needs no arithmetic at all |
| Treating `border-box` as a guarantee | Padding of 40px inside a `width: 50px` box gives a 90px element — the declared width stops being honoured once the content is squeezed to nothing | `border-box` is a floor, not a contract; check narrow sidebars with generous padding |

## Practice

**What width does an element get when its padding alone is wider than the
width it declared?** Have a guess.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .tight {
    box-sizing: border-box;
    width: 50px;
    padding: 40px;
    border: 5px solid rgb(0, 0, 0);
    background-color: #6a1b9a;
  }
  .tight div { background-color: #ffffff; height: 20px; }
</style>
<div class="tight" data-label="50px wide, 80px of padding" data-measure="width,client.width,offset.width"><div></div></div>
```

```output
element                    | property     | value
---------------------------+--------------+------
50px wide, 80px of padding | width        | 90px
50px wide, 80px of padding | client.width | 80px
50px wide, 80px of padding | offset.width | 90px
```

It is **90px** wide, not 50px: 80px of padding plus 10px of border, with the
content box squeezed to nothing. The white strip inside has no width left at all.

`border-box` cannot fit padding and border inside a width smaller than they are.
Once the content has been squeezed out, the declared width stops being honoured.

Notice that the computed `width` reports 90px too — the used value, not the 50px
you asked for. `border-box` is a floor, not a contract.

:::keypoints
- `content-box` means `width` sizes the content only, so padding and border are added outside it.
- `border-box` means `width` is the whole visible box, with padding and border taken from inside.
- Margin is outside the element in both models, so `width: 100%` plus a margin always overflows.
- `*` does not match `::before` or `::after` — a reset must name all three selectors.
- `getComputedStyle` reports `width` in the element's own model; `clientWidth` is what shows the shrunken content area.
- `border-box` is a floor, not a contract: padding wider than the declared width wins.
:::
