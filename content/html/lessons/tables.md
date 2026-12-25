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

On this page you will learn:

- which parts of a table the parser supplies for you
- why `border-spacing` still reports 2px after you collapse the borders
- the difference between a fixed and an automatic layout
- the one attribute that decides whether a table can be read without sight

:::syntax
```html
<table>
  <caption>Orders by region</caption>
  <thead>
    <tr><th scope="col">Region</th><th scope="col">Orders</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">North</th><td>120</td></tr>
  </tbody>
</table>
```

Header cells are `th` with a `scope`; data cells are `td`. The `scope` is what
ties a value to the labels that give it meaning.
:::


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

Two things to read. The `<thead>` is in the children list, and so is a `tbody`
nobody wrote. The parser inserted it around the loose row, which is covered in
[what the parser silently fixes](/html/what-the-parser-fixes/).

Second, `border-collapse` is `separate` with 2px of spacing. That is the gap
between cells everybody tries to remove with `margin` first.

| Part | What it is for | Required? |
| --- | --- | --- |
| `<caption>` | The table's name, announced before its contents | No, but it is the cheapest accessibility win available |
| `<colgroup>`, `<col>` | Styling whole columns without touching every cell | No |
| `<thead>` | The header row group | No — but it is what lets headers repeat when printed |
| `<tbody>` | The body row group | **Inserted for you** if you leave it out |
| `<tfoot>` | A summary row group, such as totals | No |
| `<tr>` | One row | Yes |
| `<th>` | A header cell, naming a row or a column | Yes, if the table has labels — and it does |
| `<td>` | A data cell | Yes |

:::note
`<tbody>` is the surprise. A `<tr>` written straight inside a `<table>` gets
one inserted around it. That is why the selector `table > tr` matches nothing
on any page you have ever written.
:::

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

The default, `table-layout: auto`, does the opposite. The browser reads every
cell, works out the narrowest and widest each column could be, and shares out
the space accordingly.

The results look better, but nothing can be drawn until the whole table has
been read. That is why a long table feels slower to appear than a long list.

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
cell has its own border box, and `border-spacing` sits between them.

In `collapse` mode the table draws one border where two meet. A defined
precedence resolves the conflict: a wider border wins, and a border on the
cell beats one on the row. That is also why you cannot set a margin on a
cell. In collapse mode there is nowhere for it to go.

**Width is either declared or discovered.** `fixed` takes the widths from the
first row and divides the rest equally, which is predictable and fast.
`auto` computes the minimum and maximum content width of every cell first.
Both are correct; they answer different questions, and `fixed` is the one to
reach for whenever a table is wide and the content is uniform.

Headers are the part none of this measures. `<th scope="col">` and
`<th scope="row">` build the relationship between a cell and its labels. A
screen reader uses it to announce "Region, North, Orders, 120" instead of
"North, 120". One attribute separates a readable table from a grid of
numbers.

Nothing above can be measured, because it is not layout. These are the
attributes that decide whether the table means anything.

| Attribute | Goes on | Does | Accessibility note |
| --- | --- | --- | --- |
| `scope="col"` | `<th>` | Names the column below it | Lets a cell be announced as "Orders, 120" instead of "120" |
| `scope="row"` | `<th>` | Names the row beside it | The same, for the other axis |
| `colspan` | `<th>`, `<td>` | Stretches a cell across columns | Keep it in the header; spanned data cells are hard to follow |
| `rowspan` | `<th>`, `<td>` | Stretches a cell down rows | As above |
| `headers` | `<td>` | Points at the `id`s of its header cells | The escape hatch for tables too irregular for `scope` |
| `<caption>` | `<table>` | Names the whole table | Announced first, so a listener knows what they have landed in |

:::tip
If a table is complex enough to need `headers` and `id` on every cell, that is
usually a sign it should be two simpler tables. The simplest table a reader can
understand is the one that needs no escape hatch.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using a table for layout | Rows and columns are announced that carry no meaning, and the reader has to ignore them | Use grid; it does the same job without lying about the content |
| Fighting the 2px gap with margins | Cells cannot have margins, so nothing happens | The gap is `border-spacing`; `border-collapse: collapse` removes it |
| Setting `border-spacing: 0` to fix a collapsed table | It was never the problem — the property keeps its computed value and simply does not apply | Collapse the borders and leave the spacing alone |
| No `<th>` and no `scope` | The table renders perfectly and is unusable without sight | Mark header cells as `<th>` and give each one a `scope` |
| Expecting `table > tr` to match | The row sits inside the inserted `tbody` | Write the `tbody` yourself, or select `table tr` |
| Reaching for `table-layout: fixed` without setting a width | There is nothing to divide, so the layout falls back to measuring content | Give the table a `width` whenever you set `fixed` |

:::warning
A missing `scope` is the commonest accessibility failure in data-heavy pages,
and the least likely to be caught in review. The table looks completely
correct. A listener hears a grid of numbers with no labels.
:::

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
depends on the width of each glyph in the installed font. This site does not
publish a number that changes with the font. That it overflows at all is a
fact about the layout algorithm, and that is the claim being made.

:::keypoints
- Use a table when a value means something because of both its row and its column; layout never passes that test.
- A `<tbody>` is inserted around loose rows, which is why `table > tr` matches nothing.
- The default is `border-collapse: separate` with 2px of `border-spacing` — the gap people try to remove with margins.
- After collapsing, `border-spacing` still reports 2px: the value is computed, it just does not apply.
- `table-layout: fixed` divides the declared width equally and never measures content; `auto` measures everything first.
- `<th scope="…">` and a `<caption>` are what make a table readable without sight, and neither shows up in any measurement.
:::
