---
title: Tables for data, and how they measure
description: What a table is for, the row group you never wrote, why cells have a 2px gap by default, and how fixed and automatic layout divide the available width.
kind: lesson
track: html
block: C · Structure that means something
order: 180
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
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

Use a table when a value means something because of *both* its row and its
column. That is the test, and layout never passes it.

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

Two things. There is a `tbody` in the children that nobody wrote — the
parser inserted it around the loose row. And `border-collapse` is
`separate` with 2px of spacing, which is the gap everybody first tries to
remove with a margin.

| Part | What it is for | Required? |
| --- | --- | --- |
| `<caption>` | The table's name, announced before its contents | No, but the cheapest accessibility win available |
| `<colgroup>`, `<col>` | Styling whole columns without touching every cell | No |
| `<thead>` | The header row group | No — but it lets headers repeat when printed |
| `<tbody>` | The body row group | **Inserted for you** if you leave it out |
| `<tfoot>` | A summary row group, such as totals | No |
| `<tr>` | One row | Yes |
| `<th>` | A header cell, naming a row or a column | Yes, if the table has labels — and it does |
| `<td>` | A data cell | Yes |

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

Adjacent borders became one shared border. But read the second row:
`border-spacing` is **still 2px**. The property keeps its computed value and
simply does not apply in collapsed mode — worth knowing before you spend an
afternoon setting it to zero.

## Fixed layout divides; automatic layout measures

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

With `table-layout: fixed` the first row decides the columns and the width
divides equally: 600 ÷ 3. A `colspan="2"` cell is exactly two columns wide,
with no measuring of its contents.

The default `auto` does the opposite — it reads every cell, works out the
narrowest and widest each column could be, and shares the space out. The
result looks better, and nothing can be drawn until the whole table has been
read.

## Why it works

**A table is a box tree with required levels.** `display: table` expects
`table-row-group`, which expects `table-row`, which expects `table-cell`.
The `tbody` appears because that level cannot be skipped. Setting
`display: flex` on a table replaces the whole algorithm, which is why rows
and cells then stop behaving.

**Borders belong to the model, not the cells.** In `separate` mode each cell
has its own border box with `border-spacing` between. In `collapse` mode the
table draws one border where two meet, resolving conflicts by precedence —
a wider border wins, and a cell's border beats a row's. It is also why a
cell cannot take a margin: there is nowhere for it to go.

**Width is either declared or discovered.** `fixed` takes widths from the
first row and is predictable and fast; `auto` computes every cell's minimum
and maximum first. Reach for `fixed` when a table is wide and uniform.

Headers are the part none of this measures.

| Attribute | Goes on | Does |
| --- | --- | --- |
| `scope="col"` | `<th>` | Names the column below it, so a cell is announced as "Orders, 120" |
| `scope="row"` | `<th>` | The same, for the other axis |
| `colspan` | `<th>`, `<td>` | Stretches a cell across columns |
| `rowspan` | `<th>`, `<td>` | Stretches a cell down rows |
| `headers` | `<td>` | Points at the `id`s of its header cells, for irregular tables |
| `<caption>` | `<table>` | Names the whole table; announced first |

:::warning
A missing `scope` is the commonest accessibility failure in data-heavy
pages, and the least likely to be caught in review. The table looks
completely correct. A listener hears a grid of numbers with no labels.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A table for layout | Rows and columns are announced that carry no meaning | Use grid |
| Fighting the 2px gap with margins | Cells cannot have margins, so nothing happens | `border-collapse: collapse` |
| `border-spacing: 0` on a collapsed table | It was never the problem; the value simply does not apply | Collapse and leave the spacing alone |
| No `<th>` and no `scope` | The table renders perfectly and is unusable without sight | Mark headers as `<th>` with a `scope` |
| `table-layout: fixed` with no width | Nothing to divide, so it falls back to measuring content | Set a `width` whenever you set `fixed` |

## Practice

**When the table is narrower than its content, does the text overflow or
does the table grow?**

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

The cell stayed at its declared 100px and the content overflowed without the
table growing. `fixed` means what it says: the content never gets a vote.
With `auto` the table would have grown instead, which is why a wide table
breaks a narrow layout.

Only `overflowing` is reported, deliberately. How far the word overflows
depends on the width of each glyph in the installed font, and this site does
not publish a number that moves with the font.

:::keypoints
- Use a table when a value means something because of both its row and its column.
- A `<tbody>` is inserted around loose rows, which is why `table > tr` matches nothing.
- The default is `border-collapse: separate` with 2px of `border-spacing`.
- After collapsing, `border-spacing` still reports 2px: computed, but not applied.
- `table-layout: fixed` divides the declared width and never measures content; `auto` measures everything first.
- `<th scope="…">` and a `<caption>` make a table readable without sight, and neither shows up in any measurement.
:::
