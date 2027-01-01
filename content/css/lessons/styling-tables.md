---
title: Styling tables
description: border-collapse measured against border-spacing, zebra striping with nth-child, and the one wrapper that stops a wide table breaking a phone layout.
kind: lesson
track: css
block: D · Text and fonts
order: 32
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A table starts with border-collapse separate and 2px of border-spacing, which is why untouched tables have double lines and gaps. Setting border-collapse to collapse makes neighbouring cells share one border. Zebra striping is nth-child on the rows, and a wide table needs an overflow-x wrapper rather than a smaller font.
faq:
  - question: Why does my table have double borders?
    answer: border-collapse is separate by default, so each cell draws its own border and neighbours sit side by side. Set border-collapse to collapse.
  - question: Where do I put padding in a table?
    answer: On the cells, not the table. A table element ignores padding on its own box for layout purposes, and cell padding is what creates the breathing room.
  - question: How do I stripe alternate rows?
    answer: tr:nth-child(even) with a background on the cells. Watch out for hidden rows, which shift the pattern.
  - question: How do I make a table work on a phone?
    answer: Wrap it in a div with overflow-x auto so the table scrolls sideways inside the page rather than widening it.
---

A table has its own layout rules, and two of its starting values surprise people.

## Collapse, spacing and striping

```html index.html
<style>
  table { width: 300px; }
  .collapsed { border-collapse: collapse; }
  table td, table th { border: 1px solid rgb(150, 150, 150); padding: 4px; }
  .striped tr:nth-child(even) td { background-color: rgb(235, 240, 245); }
</style>
<table data-label="separate borders" data-measure="border-collapse,border-spacing">
  <tr><td data-label="a cell, separate" data-measure="rect.left">A</td><td>B</td></tr>
</table>
<table class="collapsed" data-label="collapsed borders" data-measure="border-collapse">
  <tr><td data-label="a cell, collapsed" data-measure="rect.left">A</td><td>B</td></tr>
</table>
<table class="collapsed striped">
  <tr><td data-label="row 1 cell" data-measure="background-color">one</td></tr>
  <tr><td data-label="row 2 cell" data-measure="background-color">two</td></tr>
</table>
```

```output
element           | property         | value
------------------+------------------+-------------------
separate borders  | border-collapse  | separate
separate borders  | border-spacing   | 2px
a cell, separate  | rect.left        | 10px
collapsed borders | border-collapse  | collapse
a cell, collapsed | rect.left        | 8.5px
row 1 cell        | background-color | rgba(0, 0, 0, 0)
row 2 cell        | background-color | rgb(235, 240, 245)
```

Three facts in one table.

A table starts at `border-collapse: separate` with **2px** of `border-spacing` —
that is where the gaps and the double lines come from.

The first cell moves from `10px` to `8.5px` when borders collapse, because
neighbouring cells now share one border instead of drawing two.

And `tr:nth-child(even)` striped the second row and left the first transparent.

## A wide table on a narrow screen

:::syntax
```css
.table-wrap {
  overflow-x: auto;
}
```
```xml index.html
<div class="table-wrap">
  <table>…</table>
</div>
```

The wrapper scrolls sideways. The page does not.
:::

This is the fix worth knowing. A table is as wide as its content needs, so on a
phone it widens the whole document and every other element inherits the
horizontal scroll. Shrinking the font does not solve it; containing the overflow
does.

## Why it works

`separate` is the older model, where every cell is its own box with its own
border and `border-spacing` between them. `collapse` merges adjacent borders
into a single line and resolves conflicts by width, then by style, then by who
owns the edge — which is why a collapsed table ignores `border-spacing` and
`border-radius` on cells.

Striping belongs on the cells rather than the row because in the separate model
the row's background sits behind the spacing too, and a `tr` background can be
painted under cell backgrounds in ways that differ between models. Styling
`tr:nth-child(even) td` is predictable in both.

The overflow wrapper works because a table is not a normal block. It sizes to
its content rather than to its container, so it cannot be told to be narrower —
only to be clipped or scrolled by something around it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Double borders everywhere | `border-collapse` is `separate` by default | `border-collapse: collapse` |
| `padding` on the `table` | No effect on the cell spacing you wanted | Put padding on `td` and `th` |
| `border-radius` on a collapsed table's cells | Ignored in the collapsed model | Use `separate` plus `border-spacing: 0` |
| Striping with `nth-child` over hidden rows | A hidden row flips the whole pattern | `nth-child(even of :not([hidden]))` |
| A wide table with no wrapper | The whole page scrolls sideways on a phone | Wrap it in `overflow-x: auto` |

:::keypoints
- A table starts at `border-collapse: separate` with `2px` of `border-spacing`.
- `collapse` makes neighbouring cells share one border — measured here as a 1.5px shift.
- Padding goes on the cells, not the table.
- Stripe with `tr:nth-child(even) td`, and beware hidden rows.
- A wide table needs an `overflow-x: auto` wrapper or it widens the page.
:::
