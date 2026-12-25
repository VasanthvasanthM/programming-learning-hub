---
title: Flexbox axes, and why they swap
description: Flexbox has a main axis and a cross axis, and flex-direction decides which is which. Every alignment property follows from that, including the confusing ones.
kind: lesson
track: css
block: C · Normal flow and flexbox
order: 14
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A flex container has a main axis set by flex-direction and a cross axis at right angles to it. justify-content always works along the main axis and align-items along the cross axis, so changing the direction to column swaps which property controls which direction.
faq:
  - question: Why does justify-content stop working when I set flex-direction column?
    answer: It did not stop; the main axis became vertical, so it is now distributing space top to bottom. The property you want for left and right is align-items.
  - question: Why does a flex item stretch to full height?
    answer: Because align-items defaults to stretch, which makes items fill the cross axis. Set align-items to flex-start, or give the item its own cross-size.
  - question: What is the difference between row-reverse and wrap-reverse?
    answer: row-reverse flips the main axis, so items run right to left. wrap-reverse flips the cross axis, so new lines stack upwards.
  - question: Does reversing the direction change the tab order?
    answer: No, and that is the problem. Focus still follows the DOM, so a visually reversed row is navigated in the opposite order to how it reads.
---

Flexbox has exactly two axes and one property that decides which is which.
Everything else refers to them by name, so once the axes are clear the rest of
flexbox is bookkeeping.

On this page you will learn:

- what the main and cross axes are, and which property follows which
- why `justify-content` seems to stop working in a column
- why an item with no height fills the container
- why reversing an axis is not a way to reorder content

:::syntax
```css
.container {
  display: flex;
  flex-direction: row;        /* row | row-reverse | column | column-reverse */
  justify-content: center;    /* along the MAIN axis  */
  align-items: center;        /* along the CROSS axis */
  gap: 12px;
}
```

`flex-direction` decides which axis is which. Every other property refers to them by name.
:::

| `flex-direction` | Main axis | Cross axis | `justify-content` moves things | `align-items` moves things |
| --- | --- | --- | --- | --- |
| `row` (default) | left to right | top to bottom | left and right | up and down |
| `row-reverse` | right to left | top to bottom | left and right, from the right | up and down |
| `column` | top to bottom | left to right | **up and down** | **left and right** |
| `column-reverse` | bottom to top | left to right | up and down, from the bottom | left and right |

:::warning
`justify-content` is not "horizontal alignment" and `align-items` is not
"vertical alignment". They are main-axis and cross-axis alignment, and in a
column they refer to the opposite screen directions. This single confusion
accounts for most of the time people spend fighting flexbox.
:::

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; flex-direction: row; width: 400px; height: 120px; }
  .col { display: flex; flex-direction: column; width: 400px; height: 120px; }
  .item { width: 60px; height: 30px; }
</style>
<div class="row" data-label="row container">
  <div class="item" data-label="row: first item" data-measure="rect.left,rect.top"></div>
  <div class="item" data-label="row: second item" data-measure="rect.left,rect.top"></div>
</div>
<div class="col" data-label="column container">
  <div class="item" data-label="column: first item" data-measure="rect.left,rect.top"></div>
  <div class="item" data-label="column: second item" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element             | property  | value
--------------------+-----------+------
row: first item     | rect.left | 0px
row: first item     | rect.top  | 0px
row: second item    | rect.left | 60px
row: second item    | rect.top  | 0px
column: first item  | rect.left | 0px
column: first item  | rect.top  | 120px
column: second item | rect.left | 0px
column: second item | rect.top  | 150px
```

In the row the second item moved **across**; in the column it moved **down**.
The items are identical and only `flex-direction` changed. That is the main
axis: the direction items are placed along.

## The same property, two different directions

```html index.html
<style>
  body { margin: 0; }
  .box { display: flex; width: 400px; height: 120px; justify-content: center; }
  .row { flex-direction: row; }
  .col { flex-direction: column; }
  .item { width: 60px; height: 30px; }
</style>
<div class="box row">
  <div class="item" data-label="centred in a row" data-measure="rect.left,rect.top"></div>
</div>
<div class="box col">
  <div class="item" data-label="centred in a column" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element             | property  | value
--------------------+-----------+------
centred in a row    | rect.left | 170px
centred in a row    | rect.top  | 0px
centred in a column | rect.left | 0px
centred in a column | rect.top  | 165px
```

One declaration, `justify-content: center`, and two different results. In the
row it centred horizontally — left is 170px, which is (400 − 60) ÷ 2. In the
column it centred *vertically* and left the item flush against the left edge.

`justify-content` is not "horizontal alignment". It is **main-axis
alignment**, and `flex-direction` decides where the main axis points. This one
confusion accounts for most of the time people spend fighting flexbox.

## Stretch is the default on the cross axis

```html index.html
<style>
  body { margin: 0; }
  .box { display: flex; width: 400px; height: 120px; }
  .start { align-items: flex-start; }
  .item { width: 60px; }
  .fixed { height: 30px; }
</style>
<div class="box" data-label="default align-items">
  <div class="item" data-label="item with no height" data-measure="rect.height,align-self"></div>
  <div class="item fixed" data-label="item with height 30" data-measure="rect.height"></div>
</div>
<div class="box start" data-label="align-items: flex-start">
  <div class="item" data-label="item with no height" data-measure="rect.height"></div>
</div>
```

```output
element             | property    | value
--------------------+-------------+------
item with no height | rect.height | 120px
item with no height | align-self  | auto
item with height 30 | rect.height | 30px
item with no height | rect.height | 0px
```

An item with no height filled the container's full 120px, because
`align-items` defaults to `stretch`. The item that declared `height: 30px`
kept it — stretch only applies when the cross size is `auto`.

This default is why a flex row of cards all end up the same height without
anybody asking for it, which is usually welcome, and why a single icon beside
some text suddenly becomes 100px tall, which is not.

## Reversing an axis moves the start, not the order

```html index.html
<style>
  body { margin: 0; }
  .box { display: flex; width: 400px; height: 60px; }
  .rev { flex-direction: row-reverse; }
  .item { width: 60px; height: 30px; }
</style>
<div class="box">
  <div class="item" data-label="normal: first in the DOM" data-measure="rect.left"></div>
  <div class="item" data-label="normal: second in the DOM" data-measure="rect.left"></div>
</div>
<div class="box rev">
  <div class="item" data-label="reversed: first in the DOM" data-measure="rect.left"></div>
  <div class="item" data-label="reversed: second in the DOM" data-measure="rect.left"></div>
</div>
```

```output
element                     | property  | value
----------------------------+-----------+------
normal: first in the DOM    | rect.left | 0px
normal: second in the DOM   | rect.left | 60px
reversed: first in the DOM  | rect.left | 340px
reversed: second in the DOM | rect.left | 280px
```

With `row-reverse` the first item in the DOM is drawn at 340px — the far right
— and the second at 280px. The main-axis *start* moved to the right-hand edge,
so items are placed from there.

What did **not** change is the document. Keyboard focus still visits the first
item in the DOM first, so a reversed row is tabbed through in the opposite
order to the one it reads in. Use reversal for genuinely mirrored layouts, not
to reorder content — if the order matters, change the markup.

**Which property to reach for.**

| Goal | Property | Note |
| --- | --- | --- |
| Distribute items along the main axis | `justify-content` | on the **container** |
| Align every item across the cross axis | `align-items` | on the container; defaults to `stretch` |
| Align **one** item differently | `align-self` | on the **item** |
| Distribute wrapped **lines** on the cross axis | `align-content` | does nothing unless `flex-wrap: wrap` and more than one line |
| Centre on both axes | `justify-content: center` plus `align-items: center` | or `place-content: center` with a single item |
| Push one item to the far end | `margin-left: auto` in a row | an auto margin still absorbs leftover main-axis space, exactly as in flow |
| Space between items | `gap` | space the container owns, so it never collapses or doubles |

:::note
`align-items` has no `space-between`, and that is not an oversight: the cross
axis of a single-line container holds exactly one line, and distributing space
between one thing is meaningless. `align-content` is the one that does it, and
only once the container wraps.
:::

## Why it works

The axes exist so that one set of properties can describe layout in any
direction. Before flexbox, every alignment property was tied to a physical
direction — `text-align: left`, `vertical-align: middle` — and a component
built for a row had to be rewritten for a column.

Naming the axes logically instead solves two problems at once. The obvious one
is `flex-direction`: `justify-content: space-between` means the same thing in
a row and a column without a second property. The less obvious one is writing
mode. In a right-to-left language the main-axis start of a `row` is the right
edge, automatically, with no change to the stylesheet. That is why the
properties are called justify and align rather than horizontal and vertical,
and it is why the newer `inline-size` and `block-size` properties follow the
same convention.

The `stretch` default has a reason too. A flex container is laying items out
along one axis, so it has nothing to say about how big they should be on the
other one — and the most useful guess, nearly always, is "the same as each
other", which stretch achieves by filling the line. Matching card heights is
the common case and comes free.

The last piece is why `align-items` has no `space-between`: the cross axis of
a single-line flex container contains exactly one line, and distributing space
between one thing is meaningless. That is what `align-content` is for, and it
only does anything when the container wraps onto more than one line — which is
the other most common flexbox surprise.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `justify-content` as horizontal | In a column it distributes space top to bottom, and the property looks broken | It follows the **main** axis; `align-items` is the one that moves things sideways in a column |
| `align-items: space-between` | The value does not exist, so the declaration is dropped silently | `align-content: space-between`, and only with `flex-wrap: wrap` |
| Letting `stretch` size an icon | A 24px icon beside a paragraph becomes as tall as the row | `align-self: center`, or give the item its own cross size |
| `align-content` on a single-line container | Nothing happens at all | It distributes *lines* — add `flex-wrap: wrap`, or use `align-items` |
| `row-reverse` or `order` to reorder content | The visual order changes and the focus order does not, so keyboard users tab backwards through the row | Change the markup; reserve reversal for genuinely mirrored layouts |
| Expecting `stretch` to override a declared size | An item with `height: 30px` keeps it | Stretch only applies when the cross size is `auto` |

## Practice

**Where does `align-items: center` put an item in a `column` container?**
Predict it — the trap is assuming it is still vertical.

```html index.html
<style>
  body { margin: 0; }
  .box {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    width: 400px;
    height: 120px;
  }
  .item { width: 60px; height: 30px; }
</style>
<div class="box">
  <div class="item" data-label="the only item" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element       | property  | value
--------------+-----------+------
the only item | rect.left | 170px
the only item | rect.top  | 90px
```

`align-items: center` centred it **horizontally** — 170px from the left — and
`justify-content: flex-end` pushed it to the **bottom**, 90px down. Both
properties did exactly what they always do; the column direction swapped which
screen direction each one refers to. Read them as main and cross and they
never surprise you again.

:::keypoints
- A flex container has a main axis, set by `flex-direction`, and a cross axis at right angles to it.
- `justify-content` always works along the main axis; `align-items` always works along the cross axis.
- Setting `flex-direction: column` swaps which screen direction each of those refers to.
- `align-items` defaults to `stretch`, which is why a row of cards match heights for free and a lone icon becomes enormous.
- `align-content` distributes wrapped lines, so it does nothing on a single-line container.
- Reversing an axis moves the start, not the document order — focus still follows the DOM.
:::
