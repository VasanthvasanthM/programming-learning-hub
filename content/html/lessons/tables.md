---
title: Tables for data, and how they measure
description: What a table is for, the row group you never wrote, why cells have a 2px gap by default, and how fixed and automatic layout divide the available width.
kind: lesson
track: html
block: B · Structure that means something
order: 8
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A table is for data with two dimensions, where a cell means something because of the row and the column it is in. Headers are what make it readable: a th with a scope tells a screen reader which cells it describes, and without them a table is a grid of numbers with no labels.
faq:
  - question: Is it wrong to use a table for layout?
    answer: Yes, now that grid and flexbox exist. A layout table announces rows and columns that do not mean anything, which makes the page harder to navigate for the people using a screen reader.
  - question: Why is there a small gap between my cells?
    answer: border-collapse defaults to separate, with border-spacing of 2px. Set border-collapse to collapse and the gap and the doubled borders both go away.
  - question: Do I need thead and tbody?
    answer: tbody is inserted either way. thead is worth writing — it marks which rows are headers, and it is what lets a long table repeat its header when printed.
  - question: What does scope actually do?
    answer: It says whether a header describes its row or its column, so a screen reader can announce the right label before each cell. On a simple table it is one attribute that makes the whole thing readable.
---

A table is the right element whenever a value means something because of *both*
its row and its column. That is the test, and layout never passes it.

Start with the structure, because one element in it is always a surprise.

```html index.html
<table data-measure="children,display,border-collapse,border-spacing">
  <thead data-measure="display">
    <tr><th scope="col" data-measure="display,font-weight,text-align">Region</th><th scope="col">Orders</th></tr>
  </thead>
  <tr><td data-measure="display,parent">North</td><td>120</td></tr>
</table>
```

```output
element | property        | value
--------+-----------------+-------------------
table   | children        | thead tbody
table   | display         | table
table   | border-collapse | separate
table   | border-spacing  | 2px
thead   | display         | table-header-group
th      | display         | table-cell
th      | font-weight     | 700
th      | text-align      | center
td      | display         | table-cell
td      | parent          | tr
```

Two things to read. The `<thead>` is in the children list and so is a `tbody`
nobody wrote — the parser inserted it around the loose row, which is covered
in [what the parser silently fixes](/html/what-the-parser-fixes/). And
`border-collapse` is `separate` with 2px of spacing, which is the gap between
cells that everybody tries to remove with `margin` first.

## Collapsing the borders

```html index.html
<style>
  table { border-collapse: collapse; }
  td, th { border: 1px solid #333; }
</style>
<table data-measure="border-collapse,border-spacing">
  <tr><th scope="col" data-measure="border-right-width">A</th><th scope="col">B</th></tr>
  <tr><td data-measure="border-top-width">1</td><td>2</td></tr>
</table>
```

```output
element | property           | value
--------+--------------------+---------
table   | border-collapse    | collapse
table   | border-spacing     | 2px
th      | border-right-width | 1px
td      | border-top-width   | 1px
```

With `collapse`, adjacent borders become one shared border rather than two
side by side. Note the second row carefully: `border-spacing` is **still
reported as 2px**. The property keeps its computed value; it simply does not
apply in collapsed mode. That is a useful thing to know before you spend an
afternoon setting it to zero — the value was never the problem.

## Fixed layout divides the width; automatic layout measures the content

```html index.html
<style>
  body { margin: 0; }
  table { table-layout: fixed; width: 600px; border-collapse: collapse; }
</style>
<table>
  <tr>
    <td data-label="cell 1" data-measure="rect.width">one</td>
    <td data-label="cell 2" data-measure="rect.width">two</td>
    <td data-label="cell 3" data-measure="rect.width">three</td>
  </tr>
  <tr>
    <td colspan="2" data-label="cell spanning 2" data-measure="rect.width">spans two columns</td>
    <td>three</td>
  </tr>
</table>
```

```output
element         | property   | value
----------------+------------+------
cell 1          | rect.width | 200px
cell 2          | rect.width | 200px
cell 3          | rect.width | 200px
cell spanning 2 | rect.width | 400px
```

With `table-layout: fixed`, the first row decides the columns and the width is
divided equally between them: 600 ÷ 3 = 200px each. A cell with `colspan="2"`
is then exactly the width of two columns, 400px, with no measuring of its
contents at all.

The default, `table-layout: auto`, does the opposite: the browser reads every
cell in the table, works out the narrowest and widest each column could be,
and distributes the space accordingly. It gives better-looking results and it
cannot start drawing until it has seen the whole table — which is why a long
table feels slower to appear than a long list.

## Why it works

A table is the only part of HTML with a layout algorithm of its own, older
than flexbox and grid and still unlike both. Understanding three things covers
most of it.

**It is a box tree with required levels.** `display: table` expects
`table-row-group`, which expects `table-row`, which expects `table-cell`. The
parser inserts a `tbody` because that level cannot be skipped, exactly as the
content model demands. When you set `display: flex` on a `<table>` you are not
adjusting a table, you are replacing that whole algorithm, which is why rows
and cells stop behaving.

**Borders belong to the model, not to the cells.** In `separate` mode every
cell has its own border box and `border-spacing` sits between them. In
`collapse` mode the table resolves conflicts between neighbouring borders and
draws one, using a defined precedence — a wider border wins, and a border on
the cell beats one on the row. That resolution is why you cannot set a margin
on a cell: in collapse mode there is nowhere for it to go.

**Width is either declared or discovered.** `fixed` takes the widths from the
first row and divides the rest equally, which is predictable and fast.
`auto` computes the minimum and maximum content width of every cell first.
Both are correct; they answer different questions, and `fixed` is the one to
reach for whenever a table is wide and the content is uniform.

Headers are the part none of this measures. `<th scope="col">` and
`<th scope="row">` build the relationship between a cell and its labels, and a
screen reader uses it to announce "Region, North, Orders, 120" instead of
"North, 120". It is one attribute and it is the difference between a readable
table and a grid of numbers.

## Common mistakes

**Using a table for layout.** It announces rows and columns that carry no
meaning, and grid does the same job without lying about the content.

**Fighting the 2px gap with margins.** Cells cannot have margins. The gap is
`border-spacing`, and `border-collapse: collapse` removes it.

**No `<th>` and no `scope`.** The table renders and is unusable without sight.
This is the most common accessibility failure in data-heavy pages.

**Expecting `table > tr` to match.** The row is inside the inserted `tbody`,
so that selector matches nothing.

## Practice

**What happens to a cell's width when the table is narrower than its content?**
Predict whether the text overflows or the table grows.

```html index.html
<style>
  body { margin: 0; }
  table { table-layout: fixed; width: 200px; border-collapse: collapse; }
  td { font-family: Arial; font-size: 16px; }
</style>
<table data-measure="rect.width">
  <tr>
    <td data-label="narrow cell" data-measure="rect.width,overflowing">supercalifragilistic</td>
    <td>b</td>
  </tr>
</table>
```

```output
element     | property    | value
------------+-------------+------
table       | rect.width  | 200px
narrow cell | rect.width  | 100px
narrow cell | overflowing | yes
```

The cell stays at its declared share of 100px and the content overflows it
without the table growing. `table-layout: fixed` means what it says: the
content never gets a vote. With the default `auto` the table would have grown
instead, which is the behaviour most people expect and the reason a wide table
breaks a narrow layout.

Only `overflowing` is reported here, deliberately. How far the word overflows
depends on the width of each glyph in the installed font, and a number that
changes with the font is a number this site will not publish — that it
overflows at all is a fact about the layout algorithm, which is the claim the
page is making.
