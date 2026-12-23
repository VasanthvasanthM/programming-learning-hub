---
title: Grid tracks, and what fr resolves to
description: A grid is columns and rows you declare in advance. What 1fr actually becomes in pixels, how gap is deducted first, and where implicit tracks come from.
kind: lesson
track: css
block: D · Grid
order: 18
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Grid lays out in two dimensions at once from tracks you declare. An fr is a share of the space left after every fixed size and every gap has been taken out, so 1fr is not a percentage and two 1fr tracks are equal only when nothing else competes.
faq:
  - question: Is 1fr the same as 33.33%?
    answer: No. A percentage is a fraction of the whole container, including the gaps; an fr is a share of what remains after fixed tracks and gaps are subtracted. Three 1fr tracks with a gap do not add up to 100%.
  - question: What happens to items beyond the tracks I declared?
    answer: They go into implicit tracks, created automatically and sized by grid-auto-rows or grid-auto-columns, which default to auto.
  - question: Why does my fr track refuse to get smaller?
    answer: An fr track has an automatic minimum of auto, so it will not shrink below its content. minmax(0, 1fr) is the fix, and it is the grid equivalent of min-width 0 on a flex item.
  - question: Does gap count as part of a track?
    answer: No. Gaps are taken out of the container first and the tracks share what is left, which is why adding a gap makes every fr track narrower.
---

A grid is declared, not discovered: you say what the columns and rows are, and
items are placed into them. The declaration is in `fr` units more often than
anything else, and `fr` is the part worth measuring.

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; }
  .ratio { grid-template-columns: 1fr 2fr 1fr; }
  .mixed { grid-template-columns: 200px 1fr 100px; }
</style>
<div class="grid ratio" data-label="1fr 2fr 1fr" data-measure="grid-template-columns"></div>
<div class="grid mixed" data-label="200px 1fr 100px" data-measure="grid-template-columns"></div>
```

```output
element         | property              | value
----------------+-----------------------+------------------
1fr 2fr 1fr     | grid-template-columns | 150px 300px 150px
200px 1fr 100px | grid-template-columns | 200px 300px 100px
```

The computed value of `grid-template-columns` is the **resolved track list in
pixels**, which makes a grid the easiest layout in CSS to check: 1:2:1 of
600px is 150, 300, 150.

The second row is what `fr` really means. The fixed tracks take 200px and
100px first, and the single `1fr` gets the 300px that is left. An `fr` is
*share of the remainder*, not a fraction of the container.

## gap comes out before the tracks are sized

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; grid-template-columns: 1fr 1fr 1fr; }
  .spaced { gap: 20px; }
</style>
<div class="grid" data-label="three 1fr, no gap" data-measure="grid-template-columns"></div>
<div class="grid spaced" data-label="three 1fr, 20px gap" data-measure="grid-template-columns"></div>
```

```output
element             | property              | value
--------------------+-----------------------+------------------------------
three 1fr, no gap   | grid-template-columns | 200px 200px 200px
three 1fr, 20px gap | grid-template-columns | 186.656px 186.672px 186.672px
```

Without a gap each track is 200px. With a 20px gap each is about 186.67px,
because the two gaps are subtracted from the 600px first and the tracks divide
the remaining 560px.

This is the practical difference between `fr` and `%`. Three tracks of `33.33%`
plus two 20px gaps come to 640px and overflow; three tracks of `1fr` always
fit, whatever the gap. It is the single best reason to stop writing percentage
widths in grid.

## Items beyond the template land in implicit tracks

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 400px;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 50px;
    grid-auto-rows: 30px;
  }
  .grid > div { background-color: rgb(230, 240, 250); }
</style>
<div class="grid" data-label="one declared row, four items" data-measure="grid-template-rows,rect.height">
  <div data-label="item 1" data-measure="rect.height"></div>
  <div></div>
  <div data-label="item 3, second row" data-measure="rect.height"></div>
  <div></div>
</div>
```

```output
element                      | property           | value
-----------------------------+--------------------+----------
one declared row, four items | grid-template-rows | 50px 30px
one declared row, four items | rect.height        | 80px
item 1                       | rect.height        | 50px
item 3, second row           | rect.height        | 30px
```

One row was declared and two exist. `grid-template-rows` reports `50px 30px` —
the explicit 50px row and one **implicit** row created to hold the overflow,
sized by `grid-auto-rows`.

Implicit tracks are why a grid never drops content: there is always another
row. Without `grid-auto-rows` they are sized `auto`, which means they fit
their content and are frequently the reason a grid's rows are uneven.

## An fr track has a content floor

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 300px; grid-template-columns: 1fr 1fr; }
  .fixed { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .wide { display: block; width: 250px; height: 20px; }
</style>
<div class="grid" data-label="1fr 1fr with a 250px child" data-measure="grid-template-columns">
  <div><span class="wide"></span></div>
  <div></div>
</div>
<div class="grid fixed" data-label="minmax(0, 1fr) instead" data-measure="grid-template-columns">
  <div><span class="wide"></span></div>
  <div></div>
</div>
```

```output
element                    | property              | value
---------------------------+-----------------------+------------
1fr 1fr with a 250px child | grid-template-columns | 250px 50px
minmax(0, 1fr) instead     | grid-template-columns | 150px 150px
```

Two equal tracks in a 300px grid should be 150px each. The first grid gives
**250px and 50px**, because `1fr` is shorthand for `minmax(auto, 1fr)` and that
`auto` minimum refuses to go below the content.

`minmax(0, 1fr)` removes the floor and the tracks are 150px each, with the
child overflowing. This is the exact grid counterpart of `min-width: 0` on a
flex item, and it is the fix for every "my grid column is wider than I asked
for" report.

## Why it works

Grid sizes tracks in a defined order, and every result above follows from it.

First the container's size is known. Then **gaps are removed** — they are
fixed and nothing can negotiate them away. Then **fixed tracks** take their
declared sizes. Then **content-sized tracks** (`auto`, `min-content`,
`max-content`) are measured. Only then is there a free space, and the `fr`
tracks divide it in proportion to their factors.

That ordering is what makes `fr` reliable where `%` is not. A percentage is
resolved against the container without knowing what else is in the track list,
so it is the author's job to make the sum work out — and it stops working the
moment a gap or a fixed track is added. An `fr` is resolved last, against
whatever is genuinely spare, so the sum is always right by construction.

The content floor is the one piece that surprises people, and it comes from the
same instinct as flexbox's `min-width: auto`: the specification would rather a
track be too wide than its content be clipped by default. `1fr` expanding to
`minmax(auto, 1fr)` is that preference written down. Once you know the
expansion, `minmax(0, 1fr)` is obviously the opt-out rather than a trick.

The last idea is the implicit grid. The tracks you declare are the *explicit*
grid; anything placed outside it extends the grid rather than overflowing it.
This is why grid is forgiving with unknown amounts of content — a gallery of
eleven photos needs no media query to get a fourth row — and why
`grid-auto-rows` is worth setting whenever the rows should be even.

## Common mistakes

**Using `%` instead of `fr` with a gap.** The percentages and the gaps add up
to more than the container and the grid overflows.

**Expecting `1fr` to be a third of the container.** It is a third of what is
left after gaps and fixed tracks.

**Fighting a track that will not shrink.** `1fr` is `minmax(auto, 1fr)`. Use
`minmax(0, 1fr)`.

**Forgetting `grid-auto-rows`.** Implicit rows default to `auto` and size to
their content, which makes rows uneven for no visible reason.

## Practice

**What does `grid-template-columns: 1fr max-content 1fr` resolve to?** Predict
whether the middle track takes space from the others.

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 500px; grid-template-columns: 1fr max-content 1fr; }
  .chip { display: block; width: 120px; height: 20px; }
</style>
<div class="grid" data-label="1fr max-content 1fr" data-measure="grid-template-columns">
  <div></div>
  <div><span class="chip"></span></div>
  <div></div>
</div>
```

```output
element             | property              | value
--------------------+-----------------------+------------------
1fr max-content 1fr | grid-template-columns | 190px 120px 190px
```

The `max-content` track took exactly its content's 120px, and the two `fr`
tracks split the remaining 380px — 190px each. Content-sized tracks are
measured *before* the free space is calculated, so they behave like fixed
tracks whose size you did not have to know in advance. That is the useful case
for `max-content`: a label column that is exactly as wide as its longest label
and no wider.
