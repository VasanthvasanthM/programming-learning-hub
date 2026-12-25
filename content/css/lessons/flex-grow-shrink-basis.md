---
title: flex-grow, flex-shrink and flex-basis
description: The three numbers in the flex shorthand, with the real pixel widths they produce. Why shrinking is weighted by basis, and why an item refuses to get smaller.
kind: lesson
track: css
block: C · Normal flow and flexbox
order: 15
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: flex-basis is the size an item starts at, flex-grow shares out leftover space in proportion, and flex-shrink removes overflow in proportion to each item's basis as well as its factor. That last weighting is why two items with the same shrink factor lose different amounts.
faq:
  - question: What is the difference between flex-basis and width?
    answer: flex-basis sets the starting size along the main axis and wins over width when both are set. width still acts as a fallback when basis is auto, and still constrains the result through min and max.
  - question: Why does flex 1 not make items equal?
    answer: flex 1 is shorthand for 1 1 0%, which does make them equal. flex-grow 1 on its own leaves the basis at auto, so items start at their content size and only the leftover is shared equally.
  - question: Why will my flex item not shrink below its content?
    answer: Because min-width defaults to auto on a flex item, which floors it at its min-content size. Set min-width 0, or overflow to anything other than visible.
  - question: Does flex-shrink divide the overflow equally?
    answer: No. Each item is weighted by its flex-shrink factor multiplied by its basis, so a larger item loses more even at the same factor.
---

`flex: 1 1 0` is three separate decisions written together: how much to grow,
how much to shrink, and what size to start from. Each one is arithmetic, and
the arithmetic is measurable.

On this page you will learn:

- what each of the three numbers in the `flex` shorthand actually does
- why `flex: 1` and `flex-grow: 1` give completely different layouts
- why two items with the same shrink factor lose different amounts
- why a flex item refuses to shrink below its content

:::syntax
```css
.item { flex: 1 1 0; }
/*           │ │ └── flex-basis:  the size it starts at           */
/*           │ └──── flex-shrink: how eagerly it gives space back */
/*           └────── flex-grow:   how eagerly it takes leftover   */
```

Three separate decisions, written together. Each one is arithmetic you can check.
:::

| Shorthand | Expands to | What you get |
| --- | --- | --- |
| `flex: 1` | `1 1 0%` | **equal columns** — every item starts at nothing and shares the whole width |
| `flex: auto` | `1 1 auto` | items keep their content size and share only the leftover |
| `flex: none` | `0 0 auto` | content size, never grows, never shrinks |
| `flex: 0 1 auto` | — | the default: shrink if you must, never grow |
| `flex: 1 1 200px` | — | starts at 200px, then grows or shrinks from there |
| `flex-grow: 1` alone | `1 1 auto` | **not** equal columns — the basis is still `auto` |

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 600px; }
  .row > div { height: 30px; }
  .one { flex: 1 1 0; }
  .two { flex: 2 1 0; }
  .three { flex: 3 1 0; }
</style>
<div class="row">
  <div class="one" data-label="flex: 1 1 0" data-measure="rect.width"></div>
  <div class="two" data-label="flex: 2 1 0" data-measure="rect.width"></div>
  <div class="three" data-label="flex: 3 1 0" data-measure="rect.width"></div>
</div>
```

```output
element     | property   | value
------------+------------+------
flex: 1 1 0 | rect.width | 100px
flex: 2 1 0 | rect.width | 200px
flex: 3 1 0 | rect.width | 300px
```

With a basis of zero every item starts at nothing, so the whole 600px is
leftover space and `flex-grow` shares it in the ratio 1:2:3 — 100, 200, 300.
This is the case people mean when they say flex-grow is a proportion, and it
is only true when the basis is zero.

## With a basis of auto, only the leftover is shared

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 600px; }
  .row > div { height: 30px; flex: 1 1 auto; }
  .a { width: 100px; }
  .b { width: 200px; }
</style>
<div class="row">
  <div class="a" data-label="flex: 1 1 auto, width 100px" data-measure="rect.width"></div>
  <div class="b" data-label="flex: 1 1 auto, width 200px" data-measure="rect.width"></div>
</div>
```

```output
element                     | property   | value
----------------------------+------------+------
flex: 1 1 auto, width 100px | rect.width | 250px
flex: 1 1 auto, width 200px | rect.width | 350px
```

The items are 250px and 350px — **not** equal, even though both have
`flex-grow: 1`. Their bases are 100 and 200, leaving 300px of free space, and
the equal grow factors split that 300 into 150 each. Each item keeps its own
starting size and gains the same amount.

That is the difference between `flex: 1` and `flex-grow: 1`. The shorthand
`flex: 1` expands to `1 1 0%`, which is the equal-columns case above. Writing
`flex-grow: 1` on its own leaves the basis at `auto`, which is this case.

## Shrinking is weighted by the basis

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; }
  .row > div { height: 30px; }
  .big { flex: 0 1 400px; }
  .small { flex: 0 1 200px; }
  .equal { flex: 0 1 300px; }
  .eager { flex: 0 3 300px; }
</style>
<div class="row">
  <div class="big" data-label="basis 400, shrink 1" data-measure="rect.width"></div>
  <div class="small" data-label="basis 200, shrink 1" data-measure="rect.width"></div>
</div>
<div class="row">
  <div class="equal" data-label="basis 300, shrink 1" data-measure="rect.width"></div>
  <div class="eager" data-label="basis 300, shrink 3" data-measure="rect.width"></div>
</div>
```

```output
element             | property   | value
--------------------+------------+----------
basis 400, shrink 1 | rect.width | 266.672px
basis 200, shrink 1 | rect.width | 133.328px
basis 300, shrink 1 | rect.width | 250px
basis 300, shrink 3 | rect.width | 150px
```

The first row is the one worth staring at. Both items have `flex-shrink: 1`
and they did **not** lose the same amount: the 400px item came down to 266.672
and the 200px item to 133.328. The 600px of content had to lose 200px, and
each item's share was weighted by its basis — 400/600 and 200/600 of the
overflow, so 133.33 and 66.67 respectively.

The second row isolates the factor. Equal bases of 300, with shrink factors 1
and 3, give 250 and 150: the weights are 300 × 1 and 300 × 3, so of the 200px
to lose, one quarter comes off the first and three quarters off the second.

The rule is **basis × factor**, which is the opposite of how growing works —
growing uses the factor alone. The asymmetry is deliberate and explained
below.

**The arithmetic, in one place.**

| | Growing | Shrinking |
| --- | --- | --- |
| Happens when | the items together are **smaller** than the line | the items together are **larger** than the line |
| Weighted by | the `flex-grow` factor alone | `flex-basis` **x** the `flex-shrink` factor |
| So two items with equal factors | gain the same **amount** | lose the same **proportion**, not the same amount |
| Set it to zero to | keep an item at its basis | keep an item at its basis, and overflow instead |
| Floored or capped by | `max-width` / `max-height` | `min-width` / `min-height`, which default to `auto` on a flex item |

:::note
The asymmetry is deliberate. Growing hands out space nobody has a claim on, so
the only sensible input is how much each item *wants* it. Shrinking takes space
away from items already using it, and taking 100px from a 120px item is a far
bigger imposition than taking it from an 800px one.
:::

## The floor that stops an item shrinking

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; }
  .row > div { height: 30px; flex: 1 1 0; }
  .wide { display: inline-block; width: 300px; height: 20px; }
  .zeroed { min-width: 0; }
  .clipped { overflow: hidden; }
</style>
<div class="row">
  <div data-label="item holding a 300px child" data-measure="rect.width,min-width"><span class="wide"></span></div>
  <div data-label="its sibling" data-measure="rect.width"></div>
</div>
<div class="row">
  <div class="zeroed" data-label="same, with min-width: 0" data-measure="rect.width,min-width"><span class="wide"></span></div>
  <div data-label="its sibling" data-measure="rect.width"></div>
</div>
<div class="row">
  <div class="clipped" data-label="same, with overflow: hidden" data-measure="rect.width,min-width"><span class="wide"></span></div>
  <div data-label="its sibling" data-measure="rect.width"></div>
</div>
```

```output
element                     | property   | value
----------------------------+------------+------
item holding a 300px child  | rect.width | 300px
item holding a 300px child  | min-width  | auto
its sibling                 | rect.width | 100px
same, with min-width: 0     | rect.width | 200px
same, with min-width: 0     | min-width  | 0px
its sibling                 | rect.width | 200px
same, with overflow: hidden | rect.width | 200px
same, with overflow: hidden | min-width  | auto
its sibling                 | rect.width | 200px
```

Three identical rows, three different answers.

In the first, both items are `flex: 1 1 0` and should be 200px each. The one
containing a 300px child is **300px** and its sibling is squeezed to 100px,
because `min-width` on a flex item defaults to `auto`, which floors it at its
min-content size. This is the single most reported flexbox bug, usually
phrased as "my sidebar will not shrink" or "my text will not truncate".

The second row sets `min-width: 0` and the items are 200px each as asked, with
the child overflowing. The third achieves the same thing with
`overflow: hidden` — any `overflow` other than `visible` also sets the
automatic minimum size to zero, which is why a scrollable panel never has this
problem.

## Why it works

Growing and shrinking are weighted differently because they are answering
different questions.

**Growing** distributes space that nobody has a claim on. There is 300px
spare; how should it be divided? The only sensible input is how much each item
*wants* it, which is the grow factor. Size is irrelevant — a narrow item
asking for twice as much should get twice as much.

**Shrinking** takes space away from items that are already using it, and
taking 100px from an item that is 120px wide is a much bigger imposition than
taking 100px from one that is 800px wide. Weighting by the basis makes the
loss proportional, so items shrink at the same *rate* rather than by the same
*amount*. Without it, a 1000px item and a 50px item sharing an overflow of
200px would each lose 100px, and the small one would vanish.

The automatic minimum size comes from the same instinct, applied more
bluntly. The specification's authors decided that a flex item should not
shrink so far that its content becomes unreadable by default, so `min-width:
auto` on a flex item resolves to its min-content size — the width of its
longest unbreakable thing. It is a well-intentioned default that surprises
everyone exactly once, because it quietly overrides the explicit `flex: 1` you
wrote. `min-width: 0` opts out, and `overflow` other than `visible` opts out
too, because an element that clips its content has already said it does not
mind the content not fitting.

One last detail: `flex-basis` beats `width` because it is the more specific
statement. `width` says how wide the element is in general; `flex-basis` says
what size it starts at *in this flex layout*. When both are present the
layout-specific one wins, and `width` is left acting as a fallback for when
the basis is `auto`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `flex-grow: 1` expecting equal columns | The basis stays at `auto`, so each item keeps its content size and only the *leftover* is split equally | `flex: 1`, which expands to `1 1 0%` |
| Expecting equal shrink factors to remove equal amounts | A 400px and a 200px item with `flex-shrink: 1` lose 133px and 67px | Shrinking is weighted by basis **x** factor; set an explicit basis if you want equal loss |
| Fighting an item that will not shrink | `min-width` defaults to `auto` on a flex item, flooring it at its min-content size — usually reported as "my sidebar will not shrink" or "my text will not truncate" | `min-width: 0` on the item, or any `overflow` other than `visible` |
| Setting `width` on a flex item and wondering why it is ignored | A `flex-basis` wins over `width`, including one hidden inside a `flex` shorthand | Set the basis, or leave it `auto` so `width` acts as the fallback |
| `flex-shrink: 0` on everything in a row | The items keep their full size and the container overflows | It is right for an icon or a fixed sidebar, and wrong for everything else in the row |
| Writing `flex: 1 1 0` and expecting `%` to matter | `0` and `0%` behave the same here | Either is fine; `flex: 1` says it more clearly |

## Practice

**What happens when `flex-shrink` is 0 and the items do not fit?** Predict
whether they overflow or the container grows.

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; }
  .row > div { height: 30px; flex: 0 0 300px; }
</style>
<div class="row" data-label="the container" data-measure="rect.width,scroll.width,overflowing">
  <div data-label="flex: 0 0 300px" data-measure="rect.width"></div>
  <div data-label="flex: 0 0 300px" data-measure="rect.width"></div>
</div>
```

```output
element         | property     | value
----------------+--------------+------
the container   | rect.width   | 400px
the container   | scroll.width | 600px
the container   | overflowing  | yes
flex: 0 0 300px | rect.width   | 300px
flex: 0 0 300px | rect.width   | 300px
```

Both items keep their full 300px and the container stays at 400px, so 600px of
content sits inside a 400px box — `scroll.width` reports 600 and `overflowing`
is yes. `flex-shrink: 0` means exactly what it says, and the overflow is the
consequence, not a bug. It is the right choice for something that must keep
its size, such as an icon or a fixed sidebar, and the wrong one for everything
else in the row.

:::keypoints
- `flex-basis` is the size an item starts at, and it beats `width` on the main axis.
- `flex: 1` is `1 1 0%` — equal columns. `flex-grow: 1` leaves the basis at `auto` and shares only the leftover.
- Growing is weighted by the grow factor alone; shrinking is weighted by basis **x** shrink factor.
- `min-width` defaults to `auto` on a flex item, which floors it at its min-content size. This is the most-reported flexbox bug.
- `min-width: 0`, or any `overflow` other than `visible`, opts out of that floor.
- `flex-shrink: 0` means the item keeps its size and the container overflows — which is the point, for an icon or a fixed sidebar.
:::
