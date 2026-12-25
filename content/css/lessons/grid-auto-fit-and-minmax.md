---
title: auto-fit, auto-fill and minmax
description: The one grid declaration that replaces a set of media queries, and the measured difference between auto-fit and auto-fill that nobody describes reliably.
kind: lesson
track: css
block: D · Grid
order: 19
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: repeat(auto-fit, minmax(200px, 1fr)) makes a grid fit as many columns as will hold 200px and share the rest between them, responding to the container with no media query. auto-fill keeps the empty tracks it created; auto-fit collapses them to zero.
faq:
  - question: What is the real difference between auto-fit and auto-fill?
    answer: Only what happens to tracks with nothing in them. auto-fill keeps them at their full size; auto-fit collapses them to 0px so the filled tracks take the whole row. With enough items to fill every track they are identical.
  - question: Which should I use?
    answer: auto-fit when a short row should stretch to fill the width, auto-fill when items should keep a consistent size and the row may end early. Neither is a default to prefer blindly.
  - question: Why does my minmax overflow on a narrow screen?
    answer: Because the minimum is a hard floor. minmax(300px, 1fr) can never be narrower than 300px, so a 280px container overflows. Using min(300px, 100%) as the minimum fixes it.
  - question: Does this replace media queries entirely?
    answer: For a grid of similar things, largely yes. It responds to the container rather than the window, which is usually what was wanted, and is why so many breakpoints turn out to be unnecessary.
---

One declaration does the job of three media queries:

On this page you will learn:

- how one declaration replaces a set of media queries
- the measured difference between `auto-fit` and `auto-fill`, and when it shows
- why a `minmax` minimum overflows on the narrowest phones
- the `min()` wrapper that makes the pattern safe everywhere

:::syntax
```css
.grid {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
}
```

As many columns as will hold 150px, sharing the rest equally — and never wider than the container.
:::

| | `auto-fill` | `auto-fit` |
| --- | --- | --- |
| Tracks created | as many as fit | as many as fit |
| Tracks **with items** | full size | full size |
| Tracks with **nothing** in them | kept at their size | **collapsed to 0px** |
| One item in a 600px grid of `minmax(150px, 1fr)` | `150px 150px 150px 150px` | `600px 0px 0px 0px` |
| Four items in the same grid | identical | identical |
| Reach for it when | every card should stay the same size, and a row may end early | a short row should stretch to fill the width |

```css
grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
```

Read it inside out. `minmax(150px, 1fr)` is a track at least 150px wide that
otherwise takes an equal share. `repeat(auto-fit, ...)` means "as many of those
as fit". The result responds to the container, which is what a breakpoint was
usually trying to approximate.

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
  .w600 { width: 600px; }
  .w320 { width: 320px; }
  .grid > div { height: 24px; }
</style>
<div class="grid w600" data-label="600px wide, four items" data-measure="grid-template-columns">
  <div></div><div></div><div></div><div></div>
</div>
<div class="grid w320" data-label="320px wide, four items" data-measure="grid-template-columns">
  <div></div><div></div><div></div><div></div>
</div>
```

```output
element                | property              | value
-----------------------+-----------------------+------------------------
600px wide, four items | grid-template-columns | 150px 150px 150px 150px
320px wide, four items | grid-template-columns | 160px 160px
```

The same stylesheet produced four columns in the 600px container and two in the
320px one. Nothing measured the window; the grid divided the space it was
given.

## The difference between auto-fit and auto-fill

Every article on this subject says auto-fit "collapses empty tracks". Here is
what that means in numbers.

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 600px; }
  .fit { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
  .fill { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .grid > div { height: 24px; }
</style>
<div class="grid fit" data-label="auto-fit, ONE item" data-measure="grid-template-columns"><div></div></div>
<div class="grid fill" data-label="auto-fill, ONE item" data-measure="grid-template-columns"><div></div></div>
<div class="grid fit" data-label="auto-fit, four items" data-measure="grid-template-columns">
  <div></div><div></div><div></div><div></div>
</div>
<div class="grid fill" data-label="auto-fill, four items" data-measure="grid-template-columns">
  <div></div><div></div><div></div><div></div>
</div>
```

```output
element               | property              | value
----------------------+-----------------------+------------------------
auto-fit, ONE item    | grid-template-columns | 600px 0px 0px 0px
auto-fill, ONE item   | grid-template-columns | 150px 150px 150px 150px
auto-fit, four items  | grid-template-columns | 150px 150px 150px 150px
auto-fill, four items | grid-template-columns | 150px 150px 150px 150px
```

With **one** item the two differ completely. `auto-fit` reports
`600px 0px 0px 0px`: it created four tracks, found three of them empty, and
collapsed those to zero, so the single item stretched across the whole
container. `auto-fill` reports `150px 150px 150px 150px` and keeps all four,
leaving the item at 150px with three empty tracks beside it.

With **four** items the two are identical. No track is empty, so there is
nothing to collapse.

That is the entire difference, and it only shows up when there are fewer items
than tracks. Choose by what should happen to a short last row: `auto-fit` to
stretch it, `auto-fill` to keep every card the same size as the rows above.

## The minimum is a hard floor

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; width: 250px; }
  .rigid { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
  .safe { grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); }
  .grid > div { height: 24px; }
</style>
<div class="grid rigid" data-label="minmax(300px, 1fr) in 250px" data-measure="grid-template-columns,scroll.width,overflowing">
  <div></div>
</div>
<div class="grid safe" data-label="minmax(min(300px, 100%), 1fr)" data-measure="grid-template-columns,overflowing">
  <div></div>
</div>
```

```output
element                       | property              | value
------------------------------+-----------------------+------
minmax(300px, 1fr) in 250px   | grid-template-columns | 300px
minmax(300px, 1fr) in 250px   | scroll.width          | 300px
minmax(300px, 1fr) in 250px   | overflowing           | yes
minmax(min(300px, 100%), 1fr) | grid-template-columns | 250px
minmax(min(300px, 100%), 1fr) | overflowing           | no
```

A 300px minimum inside a 250px container produces a 300px track and an
overflow — `minmax` means what it says, and the minimum is not negotiable.
This is the one failure mode of the pattern, and it appears exactly where it
hurts most: on the narrowest phones.

`min(300px, 100%)` as the minimum fixes it. The track wants 300px but never
more than the container, so it drops to the container's width and nothing
overflows.

:::note
Gaps are part of the fitting calculation, not an afterthought. Three 150px tracks
need two gaps — 3 × 150 + 2 × 20 = 490px, which fits in 500px — while four would
need 660px. So adding a gap can remove a column, and that is arithmetic rather
than a rounding artefact.
:::

## Why it works

`repeat(auto-fit, ...)` works because the browser does arithmetic the author
cannot: it knows the container's width at layout time, so the number of tracks
is a *result* rather than a declaration.

The repeat count is the largest number of tracks whose minimums, plus the gaps
between them, still fit. For `minmax(150px, 1fr)` in 600px with no gap that is
four. Then normal track sizing runs and the `1fr` maximums share out everything
above the minimums, which is why the columns come out even rather than ragged.

`auto-fill` stops there. `auto-fit` adds one step: any track in the repeated
range with no item in it is collapsed to zero, and the remaining tracks
re-divide the space. The two names are unhelpful — both of them fill, and both
of them fit — and the behaviour is precise, which is why the measurement above
is worth more than the vocabulary.

The hard minimum follows from `minmax` being a constraint rather than a
preference. A track whose minimum cannot be satisfied overflows, because the
alternative is silently ignoring something the author stated.
`min(300px, 100%)` works by making the stated minimum conditional: it is the
author saying "300px, unless that is more than I have", which is what they
meant in the first place.

This pattern is the strongest argument that container-relative layout beats
window-relative layout. A card grid written this way behaves correctly inside a
sidebar, inside a modal and on a phone, with one declaration and no knowledge
of where it was placed.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `auto-fit` when cards should stay a fixed size | A lone card on the last row stretches across the entire container | `auto-fill` keeps it the size of its neighbours |
| A minimum larger than the narrowest container | `minmax(300px, 1fr)` produces a 300px track inside a 250px box and overflows — exactly where it hurts most, on the narrowest phones | `minmax(min(300px, 100%), 1fr)` makes the minimum conditional |
| Adding media queries on top of it | The grid already responds to its container, so a breakpoint can only disagree with it | Delete the breakpoints and trust the track list |
| Expecting a difference with a full grid | With no empty tracks, `auto-fit` and `auto-fill` produce identical output | The difference only exists when there are fewer items than tracks |
| Forgetting that gaps are part of the fitting calculation | Three 150px tracks plus two 20px gaps fit in 500px; four would need 660px, so adding a gap can remove a column | Count minimums **and** gaps when predicting the column count |
| Reading the two names for guidance | Both of them fill, and both of them fit — the names tell you nothing | Remember one number: `auto-fit` collapses empty tracks to 0px |

## Practice

**How many columns does `repeat(auto-fill, minmax(150px, 1fr))` create in a
500px container with a 20px gap?** Predict it, then read the tracks.

```html index.html
<style>
  body { margin: 0; }
  .grid {
    display: grid;
    width: 500px;
    gap: 20px;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }
  .grid > div { height: 24px; }
</style>
<div class="grid" data-label="500px, 20px gap" data-measure="grid-template-columns"><div></div></div>
```

```output
element         | property              | value
----------------+-----------------------+------------------------------
500px, 20px gap | grid-template-columns | 153.328px 153.328px 153.328px
```

Three tracks, not four and not two of 150px. The browser fits as many 150px
minimums as it can *including* the gaps between them: three tracks need two
gaps, so 3 × 150 + 2 × 20 = 490px, which fits inside 500px, while four would
need 660px. Whatever is left over is then shared by the three `1fr` maximums.
Gaps are part of the fitting calculation, which is why adding a gap can remove
a column.

:::keypoints
- `repeat(auto-fit, minmax(150px, 1fr))` fits as many 150px columns as it can and shares the rest between them.
- The column count is a *result* of the container's width, not a declaration — which is what a breakpoint was usually approximating.
- `auto-fill` keeps empty tracks at full size; `auto-fit` collapses them to 0px. That is the entire difference.
- With no empty tracks the two are identical, so the choice only matters for a short last row.
- A `minmax` minimum is a hard constraint: it will overflow rather than be ignored.
- `min(300px, 100%)` as the minimum says "300px, unless that is more than I have" — which is what you meant.
:::
