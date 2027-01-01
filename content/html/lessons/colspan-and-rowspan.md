---
title: Colspan and rowspan
description: A spanned cell is exactly the width of the cells it replaces, and every row it crosses must lose a cell. How to count, and how spans break a screen reader.
kind: lesson
track: html
block: C · Structure that means something
order: 182
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: colspan makes one cell stand in for several across a row, and rowspan makes it stand in for several down a column. A spanned cell takes exactly the space of the cells it replaced, and every row or column it reaches into must be written with one fewer cell, or the table grows a column nobody wanted.
faq:
  - question: Why does my table have an extra empty column?
    answer: Because a row still has its full number of cells under a rowspan reaching into it. Every row a span crosses has to be written with one fewer cell.
  - question: Can one cell use colspan and rowspan together?
    answer: Yes, and it then blocks out a rectangle. Count both directions when you remove cells from the surrounding rows, which is where most span bugs come from.
  - question: Does colspan="0" work?
    answer: Not in practice. It is specified to mean "to the end of the column group" but browser support is poor enough that writing the real number is the only reliable choice.
  - question: Are spanned cells a problem for screen readers?
    answer: They can be. A simple table is read from its headers automatically; once cells span, the relationship is ambiguous and you may need headers and id to state it explicitly.
---

A spanned cell takes exactly the space of the cells it replaces.

```html index.html
<style>
  body { margin: 0; }
  table { table-layout: fixed; width: 600px; border-collapse: collapse; }
  td { border: 1px solid #333; }
</style>
<table>
  <tr>
    <td data-label="plain cell" data-measure="rect.width,rect.height">1</td><td>2</td><td>3</td>
  </tr>
  <tr>
    <td colspan="2" data-label="colspan 2" data-measure="attr.colspan,prop.colSpan,rect.width">wide</td><td>3</td>
  </tr>
  <tr>
    <td rowspan="2" data-label="rowspan 2" data-measure="attr.rowspan,prop.rowSpan,rect.height">tall</td><td>b</td><td>c</td>
  </tr>
  <tr><td>e</td><td>f</td></tr>
</table>
```

```output
element    | property     | value
-----------+--------------+----------
plain cell | rect.width   | 199.656px
plain cell | rect.height  | 27px
colspan 2  | attr.colspan | 2
colspan 2  | prop.colSpan | 2
colspan 2  | rect.width   | 399.313px
rowspan 2  | attr.rowspan | 2
rowspan 2  | prop.rowSpan | 2
rowspan 2  | rect.height  | 54px
```

The arithmetic is exact. A plain cell is 199.656px and the `colspan="2"`
cell is 399.313px — two cells plus the border between them, which collapsed
into one. The `rowspan="2"` cell is 54px against a plain row's 27px.

So a span does not stretch a cell. It makes one cell occupy the grid
positions that several cells would have occupied.

## Every row a span reaches must lose a cell

Look at the last row of that example: it has **two** cells, not three. The
`rowspan="2"` above it already occupies the first column of that row, so a
third cell would be pushed into a fourth column that does not exist.

That is the whole difficulty with spans, and it is where nearly every
broken table comes from.

| Row | Cells you write | Why |
| --- | --- | --- |
| A normal row in a 3-column table | 3 | One per column |
| A row containing `colspan="2"` | 2 | The span covers two columns |
| A row reached into by a `rowspan` from above | 2 | The span already holds that column |
| A row under a cell with both | Fewer still | Count both directions |

## Why it works

A table is a grid, and the browser fills it position by position. Each cell
claims the next free position on the current row, then as many further
positions as its `colspan` says, and marks positions on following rows as
taken for as many rows as its `rowspan` says.

So a span does not modify a cell's size. It reserves grid positions, and
the size follows from which positions it holds. That is why the measured
width of the spanning cell is exactly two columns rather than some
stretched approximation.

It also explains the extra column. If a row supplies more cells than there
are free positions, the browser does not complain — it widens the grid. One
surplus cell anywhere gives the whole table a new column, and every other
row gets an empty space in it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Keeping the full cell count under a `rowspan` | The table grows a column and every other row gains a gap | Remove one cell from each row the span reaches |
| Counting `colspan` but not `rowspan` | The same, one row lower down | Count both directions for every span |
| `colspan="0"` | Specified, but not reliable across browsers | Write the real number |
| Spanned cells in a complex data table | The header relationship becomes ambiguous to a screen reader | Use `headers` and `id`, or split it into two tables |
| Spans used to get a layout | Grid does this without claiming the content is tabular | Use CSS grid |

## Practice

**How many cells does the bottom row need?** The table is three columns
wide and the cell above spans two rows. Count before reading the markup
again.

The answer is in the example above: **two**. The `rowspan="2"` cell holds
the first column of both rows it covers, so the second row supplies only
the remaining two positions.

A quick way to check any table: for each row, add the number of cells
written in it to the number of positions claimed by spans coming from
above. Every row should total the same number. If one totals more, that is
your extra column.

:::keypoints
- `colspan` and `rowspan` reserve grid positions; the cell's size follows from the positions it holds.
- A spanned cell measures exactly the cells it replaced, plus the borders that collapsed between them.
- Every row a span reaches into must be written with one fewer cell.
- A surplus cell does not raise an error — the table silently grows a column.
- `colspan="0"` is not reliable; write the real number.
- Spans make header relationships ambiguous, so complex tables may need `headers` and `id`.
:::
