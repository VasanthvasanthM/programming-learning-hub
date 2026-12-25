---
title: Grid placement, lines and spans
description: Items are placed between numbered lines, not into cells. What negative line numbers count from, what span really does, and when dense packing reorders a grid.
kind: lesson
track: css
block: D · Grid
order: 20
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A grid of three columns has four lines, and an item is placed by naming the line it starts at and the line it ends at. Negative numbers count back from the last line, which is the only way to reach the end of a grid whose column count you do not know.
faq:
  - question: Why does grid-column 3 not mean the third column?
    answer: Because the numbers are lines, not columns. grid-column 3 starts at line 3, which is the start of the third column, and ends at line 4 by default — so it does happen to fill it.
  - question: What does -1 refer to?
    answer: The last line of the explicit grid. grid-column 1 / -1 spans every declared column however many there are, which is the normal way to make a full-width row.
  - question: Does grid-auto-flow dense change the DOM order?
    answer: No. It changes only the visual placement, so the tab order and the reading order no longer match the screen. Use it for galleries, not for anything interactive.
  - question: Can two grid items overlap?
    answer: Yes, deliberately. Place both in the same tracks and they stack, with painting order decided by DOM order and z-index — which is how a caption is laid over an image.
---

The numbers in `grid-column` and `grid-row` are **lines**, not cells. Three
columns produce four lines, numbered from 1, and an item is the region between
the line it starts at and the line it ends at.

On this page you will learn:

- why the numbers are lines and not cells, and the off-by-one that follows
- what negative line numbers count from, and what they cannot reach
- what `span` does that a line number does not
- why `grid-auto-flow: dense` is wrong for anything focusable

:::syntax
```css
.item { grid-column: 2 / 4; }      /* from line 2 to line 4 — two tracks */
.item { grid-column: 3; }          /* short for 3 / 4                    */
.item { grid-column: 1 / -1; }     /* the whole explicit grid            */
.item { grid-column: span 2; }     /* two tracks wide, position unstated */
.item { grid-area: 1 / 2 / 3 / 4; } /* row-start / col-start / row-end / col-end */
```

Three columns produce **four** lines, numbered from 1. An item is the region between two of them.
:::

| Written | Means | Note |
| --- | --- | --- |
| `grid-column: 1` | line 1 to line 2 | one track — the end line defaults to start + 1 |
| `grid-column: 2 / 4` | line 2 to line 4 | two tracks |
| `grid-column: 1 / -1` | the first line to the last line of the **explicit** grid | the normal way to make a full-width row |
| `grid-column: -2 / -1` | the last track alone | counting back from the end |
| `grid-column: span 2` | two tracks wide, wherever auto-placement finds room | a width, not a position |
| `grid-column: 2 / span 2` | starts at line 2, two tracks wide | the two forms combine |
| `grid-row` | the same, vertically | identical rules |

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: repeat(3, 1fr); }
  .grid > div { height: 24px; }
  .a { grid-column: 1; }
  .b { grid-column: 2 / 4; }
  .c { grid-column: 3; }
</style>
<div class="grid">
  <div class="a" data-label="grid-column: 1" data-measure="rect.left,rect.width"></div>
  <div class="b" data-label="grid-column: 2 / 4" data-measure="rect.left,rect.width"></div>
  <div class="c" data-label="grid-column: 3" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element            | property   | value
-------------------+------------+------
grid-column: 1     | rect.left  | 0px
grid-column: 1     | rect.width | 200px
grid-column: 2 / 4 | rect.left  | 200px
grid-column: 2 / 4 | rect.width | 400px
grid-column: 3     | rect.left  | 400px
grid-column: 3     | rect.width | 200px
```

`grid-column: 1` is shorthand for `1 / 2` — start at line 1, end at line 2 —
so it fills exactly the first 200px track. `grid-column: 2 / 4` runs from line
2 to line 4 and is **400px**, two tracks wide.

The third item asked for line 3 while the second already occupies lines 2 to 4.
They overlap: both begin at 400px. Grid allows that, and nothing warns you,
which is why a placement mistake looks like a missing item rather than an
error.

## Negative lines count from the end

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: repeat(4, 1fr); }
  .grid > div { height: 24px; }
  .full { grid-column: 1 / -1; }
  .last { grid-column: -2 / -1; }
</style>
<div class="grid">
  <div class="full" data-label="grid-column: 1 / -1" data-measure="rect.left,rect.width"></div>
  <div class="last" data-label="grid-column: -2 / -1" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element              | property   | value
---------------------+------------+------
grid-column: 1 / -1  | rect.left  | 0px
grid-column: 1 / -1  | rect.width | 600px
grid-column: -2 / -1 | rect.left  | 450px
grid-column: -2 / -1 | rect.width | 150px
```

`1 / -1` spans the whole explicit grid — 600px — without knowing that there
are four columns. `-2 / -1` is the last track alone, starting at 450px.

This is the reason negative lines exist. A full-width banner inside a grid
whose column count comes from `repeat(auto-fit, ...)` cannot name a positive
end line, because nobody knows what it will be. `-1` is always the end.

## span says how many, not where

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: repeat(3, 1fr); }
  .grid > div { height: 24px; }
  .two { grid-column: span 2; }
</style>
<div class="grid">
  <div data-label="auto-placed, first" data-measure="rect.left,rect.width"></div>
  <div class="two" data-label="span 2, auto-placed" data-measure="rect.left,rect.width"></div>
  <div data-label="auto-placed, third" data-measure="rect.left,rect.width,rect.top"></div>
</div>
```

```output
element             | property   | value
--------------------+------------+------
auto-placed, first  | rect.left  | 0px
auto-placed, first  | rect.width | 200px
span 2, auto-placed | rect.left  | 200px
span 2, auto-placed | rect.width | 400px
auto-placed, third  | rect.left  | 0px
auto-placed, third  | rect.width | 200px
auto-placed, third  | rect.top   | 24px
```

The first item takes track one. The `span 2` item needs two adjacent tracks and
only tracks two and three are left, so it takes them. The third item has no
room on that row at all and moves to a new one — its `rect.top` is 24px, below
the others.

`span` is a width, not a position. Combined with auto-placement it is how a
grid lays out mixed-size cards without anybody computing which row each one
lands on.

## dense packing fills the holes, and reorders

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: repeat(3, 1fr); }
  .grid > div { height: 24px; }
  .dense { grid-auto-flow: dense; }
  .wide { grid-column: span 2; }
</style>
<div class="grid" data-label="default flow" data-measure="rect.top">
  <div class="wide" data-label="plain: A spans 2" data-measure="rect.left,rect.top"></div>
  <div class="wide" data-label="plain: B spans 2" data-measure="rect.left,rect.top"></div>
  <div data-label="plain: C is one wide" data-measure="rect.left,rect.top"></div>
</div>
<div class="grid dense" data-label="dense flow" data-measure="rect.top">
  <div class="wide" data-label="dense: A spans 2" data-measure="rect.left,rect.top"></div>
  <div class="wide" data-label="dense: B spans 2" data-measure="rect.left,rect.top"></div>
  <div data-label="dense: C is one wide" data-measure="rect.left,rect.top"></div>
</div>
```

```output
element              | property  | value
---------------------+-----------+------
default flow         | rect.top  | 0px
plain: A spans 2     | rect.left | 0px
plain: A spans 2     | rect.top  | 0px
plain: B spans 2     | rect.left | 0px
plain: B spans 2     | rect.top  | 24px
plain: C is one wide | rect.left | 400px
plain: C is one wide | rect.top  | 24px
dense flow           | rect.top  | 48px
dense: A spans 2     | rect.left | 0px
dense: A spans 2     | rect.top  | 48px
dense: B spans 2     | rect.left | 0px
dense: B spans 2     | rect.top  | 72px
dense: C is one wide | rect.left | 400px
dense: C is one wide | rect.top  | 48px
```

Each grid reports its own top, so subtract it to read the items' rows.

Three items in three columns, and the first two each want two adjacent tracks.
A takes tracks 1 and 2. B cannot fit in the single track left, so it starts a
second row — and **track 3 of the first row is now a hole**.

In the default flow, C is placed after B: same row as B, third track, 24px
below its grid. The hole stays empty, because auto-placement only ever moves
forward.

In the dense grid, C is on the **first** row instead, in the track A and B left
empty. It is drawn above and before the item it follows in the markup.

That is the trade. `dense` guarantees no holes and breaks the correspondence
between document order and visual order, so a keyboard user tabs through the
grid in an order that does not match what they see. Fine for a photo wall,
wrong for anything focusable.

## Why it works

Grid places items in two passes, and knowing the passes removes most of the
mystery.

First, every item with a **definite position** is placed: anything naming a
line, like `grid-column: 2 / 4`. These are honoured exactly, which is why two
of them can land on top of each other — the specification does not treat
overlap as an error, because overlap is a feature that layered designs rely on.

Second, the remaining items are **auto-placed** in document order, each into
the first position where it fits, moving forward only. "Forward only" is the
default `grid-auto-flow: row`, and it is what keeps document order and visual
order in step: an item never moves backwards past one that came before it, so a
hole stays a hole. `dense` lifts exactly that restriction, which is why it
fills holes and why it desynchronises the two orders.

Lines rather than cells is the other design decision worth understanding. If
the numbers named cells, spanning would need a separate syntax and a full-width
element would have to know the column count. Numbering the lines makes
`1 / -1` possible and makes `span` a simple count, at the cost of one
off-by-one everybody meets once: three columns, four lines.

Negative numbering completes it. Lines are numbered 1 to n+1 from the start and
−1 to −(n+1) from the end, so an item can be anchored to whichever edge is
known. Note the one limit: negative lines count from the end of the **explicit**
grid, so they do not reach rows created implicitly by overflow.

**How items get placed.**

| Pass | What happens | Consequence |
| --- | --- | --- |
| 1 | Every item with a **definite position** (naming a line) is placed exactly there | two of them can land on top of each other, and nothing warns you |
| 2 | The rest are **auto-placed** in document order, each into the first position where it fits | forward only, so a hole left behind stays a hole |

| `grid-auto-flow` | Fills holes? | Document order matches visual order? | Use it for |
| --- | --- | --- | --- |
| `row` (default) | no | **yes** | anything with links, buttons or inputs in it |
| `column` | no | yes, down each column | a layout that reads top to bottom first |
| `dense` | **yes** | **no** — items move backwards past earlier ones | a photo wall, and nothing focusable |

:::warning
`dense` guarantees no holes and breaks the correspondence between document order
and visual order, so a keyboard user tabs through the grid in an order that does
not match what they see. Fine for a gallery, wrong for anything interactive.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `grid-column: 3` as "the third column" | It is line 3. It happens to fill the third column, and the difference bites as soon as you write an end line too | Count lines: three columns, four lines |
| Expecting an overlap to be reported | Two items placed in the same tracks stack silently, so a placement mistake looks like a missing item rather than an error | Check `rect.left` when an item seems to have vanished — overlap is a feature layered designs rely on |
| `grid-auto-flow: dense` on interactive content | Focus order follows the DOM, so the tab sequence jumps around the screen | Keep `dense` for galleries |
| Using `-1` to reach an implicit row | Negative lines count from the end of the **explicit** grid only | Declare the row, or anchor from the start instead |
| Naming a positive end line in an `auto-fit` grid | Nobody knows how many columns there will be, so the number is wrong at some width | `1 / -1` is always the end |
| A mistyped line number | The grid *extends* to reach it, creating implicit tracks sized `auto` — so the item comes out 0px wide instead of erroring | A track list longer than the one you wrote is the signal |

## Practice

**What happens when an item is placed on a line that does not exist?** Predict
whether it is clamped or the grid grows.

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: repeat(2, 1fr); }
  .grid > div { height: 24px; }
  .far { grid-column: 4 / 5; }
</style>
<div class="grid" data-label="two declared columns" data-measure="grid-template-columns">
  <div data-label="normal item" data-measure="rect.left,rect.width"></div>
  <div class="far" data-label="placed at line 4 / 5" data-measure="rect.left,rect.width"></div>
</div>
```

```output
element              | property              | value
---------------------+-----------------------+--------------------
two declared columns | grid-template-columns | 300px 300px 0px 0px
normal item          | rect.left             | 0px
normal item          | rect.width            | 300px
placed at line 4 / 5 | rect.left             | 600px
placed at line 4 / 5 | rect.width            | 0px
```

The grid grew. Read the track list carefully: it reports **four** tracks,
`300px 300px 0px 0px`. The first two are the ones that were declared; the last
two are **implicit** columns the browser created so that a line 5 could exist
at all. Implicit tracks are sized `auto`, so each is only as wide as its
content — nothing, here.

Two things are worth taking from that. Placing an item past the end of the
explicit grid is neither an error nor clamped: the grid extends to reach it.
And the computed value of `grid-template-columns` reports the implicit tracks
alongside the explicit ones, so a track list longer than the one you wrote is
itself the signal that something was placed outside the grid — which is how a
mistyped line number produces an item of zero width instead of a warning.

:::keypoints
- The numbers in `grid-column` and `grid-row` are lines, not cells: three columns produce four lines.
- `grid-column: 3` is shorthand for `3 / 4`, which is why it looks like it names a column.
- Negative lines count back from the end of the **explicit** grid, so `1 / -1` spans every declared column whatever the count.
- `span` is a width, not a position, and combines with auto-placement to lay out mixed-size cards.
- Definitely-placed items go first and may overlap silently; the rest are auto-placed in document order, forward only.
- `grid-auto-flow: dense` fills the holes by letting items move backwards, which desynchronises reading order from focus order.
:::
