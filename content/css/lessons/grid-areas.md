---
title: Named grid areas
description: grid-template-areas draws the layout in the stylesheet as text. What the dots mean, why every row must have the same number of columns, and the lines it creates.
kind: lesson
track: css
block: D · Grid
order: 21
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: grid-template-areas names regions in a picture made of text, and each item says which region it belongs to. Rearranging a page layout then means editing the picture rather than recalculating line numbers, and a dot marks a cell deliberately left empty.
faq:
  - question: What does a dot mean in grid-template-areas?
    answer: One empty cell. A run of dots with no spaces, such as three in a row, is still one cell; use separate dots for separate cells.
  - question: What happens if the rows have different lengths?
    answer: The whole declaration is invalid and ignored, so the grid silently falls back to auto placement. It is the most common reason a named layout appears to do nothing.
  - question: Do named areas create line names too?
    answer: Yes. An area called main gives you main-start and main-end lines on both axes, so other items can be positioned against it by name.
  - question: Can an area be non-rectangular?
    answer: No. An L-shaped area makes the declaration invalid. Every named region must form a rectangle.
---

`grid-template-areas` is the only part of CSS where the stylesheet contains a
picture of the layout.

```html index.html
<style>
  body { margin: 0; }
  .page {
    display: grid;
    width: 600px;
    grid-template-columns: 150px 1fr;
    grid-template-rows: 60px 1fr 40px;
    height: 300px;
    grid-template-areas:
      "head head"
      "side main"
      "foot foot";
  }
  .head { grid-area: head; }
  .side { grid-area: side; }
  .main { grid-area: main; }
  .foot { grid-area: foot; }
</style>
<div class="page">
  <div class="head" data-label="header" data-measure="rect.left,rect.width,rect.height"></div>
  <div class="side" data-label="sidebar" data-measure="rect.left,rect.width,rect.height"></div>
  <div class="main" data-label="main" data-measure="rect.left,rect.width"></div>
  <div class="foot" data-label="footer" data-measure="rect.width,rect.top"></div>
</div>
```

```output
element | property    | value
--------+-------------+------
header  | rect.left   | 0px
header  | rect.width  | 600px
header  | rect.height | 60px
sidebar | rect.left   | 0px
sidebar | rect.width  | 150px
sidebar | rect.height | 200px
main    | rect.left   | 150px
main    | rect.width  | 450px
footer  | rect.width  | 600px
footer  | rect.top    | 260px
```

Every region landed where the picture says. The header and footer span both
columns because their names appear twice on those rows; the sidebar is the
150px track and `main` takes the remaining 450px.

The value of this is not the first write, it is the second. Moving the sidebar
to the right is one edit to the picture — `"main side"` — with no line numbers
to recount and nothing else in the file to change.

## A dot is a deliberately empty cell

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 600px;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: 30px 30px;
    grid-template-areas:
      "a . b"
      "c c c";
  }
  .a { grid-area: a; }
  .b { grid-area: b; }
  .c { grid-area: c; }
</style>
<div class="grid">
  <div class="a" data-label="area a" data-measure="rect.left,rect.width"></div>
  <div class="b" data-label="area b" data-measure="rect.left,rect.width"></div>
  <div class="c" data-label="area c" data-measure="rect.left,rect.width,rect.top"></div>
</div>
```

```output
element | property   | value
--------+------------+------
area a  | rect.left  | 0px
area a  | rect.width | 200px
area b  | rect.left  | 400px
area b  | rect.width | 200px
area c  | rect.left  | 0px
area c  | rect.width | 600px
area c  | rect.top   | 30px
```

`a` is in the first track and `b` in the third, with the middle one empty: `b`
starts at 400px rather than 200px. The dot reserved that cell and nothing was
auto-placed into it.

Note that `"a . b"` needs the dots separated by spaces to count as cells. A run
like `"a ... b"` is still **one** empty cell, not three — a quirk worth knowing
before you try to draw a wide gap with dots.

## A mismatched row makes the whole thing invalid

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 600px;
    grid-template-columns: repeat(3, 1fr);
    grid-template-areas:
      "head head head"
      "side main";
  }
  .grid > div { height: 24px; }
  .side { grid-area: side; }
</style>
<div class="grid" data-label="rows of different lengths" data-measure="grid-template-areas,grid-template-columns">
  <div class="side" data-label="the item asking for side" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element                   | property              | value
--------------------------+-----------------------+--------------------------
rows of different lengths | grid-template-areas   | none
rows of different lengths | grid-template-columns | 200px 200px 200px 0px 0px
the item asking for side  | rect.left             | 600px
the item asking for side  | rect.width            | 0px
```

`grid-template-areas` reports **none**. The second row names two cells where
the first names three, so the declaration is invalid and was discarded
entirely.

Then watch what became of the item. With no area called `side` in existence,
`grid-area: side` was read as a *line name* instead, and since no line of that
name exists either, the browser invented one past the end of the grid: the
track list grew to `200px 200px 200px 0px 0px` and the item sits at 600px with
a width of **0px**. It did not fall back into the first cell. It left the
layout altogether and became invisible.

This is the most common failure with named areas and it is completely silent.
If a named layout "does nothing", measure `grid-template-areas` first: `none`
means a mismatched row or a non-rectangular area rather than a misspelled name.

## Named areas create named lines

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 600px;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: 30px 30px;
    grid-template-areas:
      "nav main main"
      "nav main main";
  }
  .nav { grid-area: nav; }
  .over { grid-column: main-start / main-end; grid-row: 2; }
</style>
<div class="grid">
  <div class="nav" data-label="nav area" data-measure="rect.left,rect.width"></div>
  <div class="over" data-label="placed by main-start / main-end" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element                         | property   | value
--------------------------------+------------+------
nav area                        | rect.left  | 0px
nav area                        | rect.width | 200px
placed by main-start / main-end | rect.left  | 200px
placed by main-start / main-end | rect.width | 400px
```

The second item never mentions `grid-area`. It is placed between
`main-start` and `main-end` — lines that exist because an area called `main`
exists — and lands exactly on the main region's 400px.

Every named area silently defines four lines: `name-start` and `name-end` on
each axis. That is what lets one item occupy an area and another be positioned
relative to it without repeating any numbers.

## Why it works

The picture is not decoration; it is parsed into exactly the same line-based
placement described in [grid placement](/css/grid-placement/). Each string is a
row, each word is a column, and a name occupying a rectangle of cells becomes
an item placed between the lines bounding that rectangle. `grid-area: head` is
shorthand for the four line numbers the picture implies.

Two of the rules follow directly from that translation.

**Rows must be the same length** because the strings together define the column
count. Two rows of different widths describe no coherent grid, and there is no
sensible repair — guessing would mean inventing a column the author never
wrote. So the declaration is invalid, and an invalid declaration is dropped,
which is why the symptom is silence rather than an error.

**Areas must be rectangles** for the same reason: an area becomes a start line
and an end line on each axis, and an L-shape cannot be described by four lines.

The dot behaviour is the one piece of pure syntax. A dot is a *null cell
token*, and a sequence of dots with no whitespace is one token, so `...` is one
cell. It reads like three and is one, which is the sort of detail that is
obvious once stated and invisible until measured.

The real argument for named areas is maintenance. Line numbers encode the
layout as arithmetic spread across every item; the picture puts it in one place,
in a form a reader can check by eye. When the layout changes — and a page
layout always changes — the picture is edited once and the items are untouched.

## Common mistakes

**Rows of unequal length.** The whole declaration is discarded. Measure
`grid-template-areas`; `none` is the tell.

**A non-rectangular area.** Also invalid, also silent.

**Using `...` to mean three empty cells.** It is one. Write `. . .`.

**Naming areas and then also setting line numbers on the same items.** The two
compete, and the result is whichever the cascade picked — not whichever picture
you were looking at.

## Practice

**What happens to an item whose `grid-area` names an area that does not
exist?** Predict whether it is hidden, clamped or auto-placed.

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 600px;
    grid-template-columns: repeat(3, 1fr);
    grid-template-areas: "left middle right";
  }
  .grid > div { height: 24px; }
  .ghost { grid-area: nowhere; }
  .real { grid-area: right; }
</style>
<div class="grid">
  <div class="ghost" data-label="grid-area: nowhere" data-measure="rect.left,rect.width"></div>
  <div class="real" data-label="grid-area: right" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element            | property   | value
-------------------+------------+------
grid-area: nowhere | rect.left  | 600px
grid-area: nowhere | rect.width | 0px
grid-area: right   | rect.left  | 400px
grid-area: right   | rect.width | 200px
```

Neither hidden nor clamped nor auto-placed: it is at **600px with a width of
0px**, outside the three declared columns entirely. `grid-area: nowhere` is
read as a *line name* rather than rejected, and since no line called
`nowhere-start` exists, the browser creates implicit tracks beyond the grid and
puts the item there, where it has no width and nothing to show.

So a misspelled area name does not produce a visibly broken layout — it
produces a **missing element**, with every other item still exactly where it
belongs, as the second row shows. That is what makes it hard to find: the part
of the grid you are looking at is correct, and the evidence is in the track
list rather than on the screen.
