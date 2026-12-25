---
title: Flexbox patterns worth knowing
description: Five layouts flexbox does better than anything else — the nav bar, the sticky footer, the media object, the sidebar that wraps, and the equal-width row.
kind: lesson
track: css
block: C · Normal flow and flexbox
order: 17
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Flexbox is at its best on one-dimensional layouts where one element should take the leftover space. The nav bar, the sticky footer, the media object and the sidebar that wraps without a media query all come from that single idea, expressed four ways.
faq:
  - question: When should I use grid instead of flexbox?
    answer: When the layout is two-dimensional, or when items must line up in both directions. Flexbox sizes along one axis at a time, so a row and the row below it know nothing about each other.
  - question: How does a sticky footer work without a fixed height?
    answer: A column container at least as tall as the viewport, with the main content as the only growing item. The footer then sits after content that has already taken all the slack.
  - question: Can flexbox wrap without a media query?
    answer: Yes. flex-wrap plus a flex-basis in the shorthand makes items wrap when they no longer fit, which responds to the container rather than the window.
  - question: Why do my flex items not line up with the row below?
    answer: Because each flex line is sized independently. If columns must align across rows, that is a grid.
---

Flexbox answers one question well: *who takes the leftover space?* Each pattern
below is that question with a different answer.

On this page you will learn:

- five layouts flexbox does better than anything else, each measured
- the one `flex` value that makes each pattern work
- the `min-width: 0` detail most write-ups leave out
- where flexbox stops and grid starts

:::syntax
```css
.nav    { display: flex; align-items: center; gap: 16px; }
.nav    > .last  { margin-left: auto; }   /* push one item to the end  */
.page   { display: flex; flex-direction: column; min-height: 100dvh; }
.page   > main   { flex: 1; }             /* absorb the slack          */
.media  > .avatar{ flex: 0 0 48px; }      /* this size, no negotiation */
.media  > .body  { flex: 1; min-width: 0; }
```

Every pattern below is the same question — *who takes the leftover space?* — answered differently.
:::

| Pattern | Who takes the leftover | The key declaration |
| --- | --- | --- |
| Navigation bar | nobody grows; one auto margin takes it all | `margin-left: auto` on the last item |
| Sticky footer | exactly one item grows | `flex: 1` on `main`, `min-height: 100dvh` on the page |
| Media object | one item refuses to change, one takes the rest | `flex: 0 0 48px` and `flex: 1; min-width: 0` |
| Sidebar that wraps | both grow; their **bases** decide when it wraps | `flex-wrap: wrap` plus a basis in each `flex` |
| Equal-width row | all items start from zero, so growth alone sizes them | `flex: 1` on every child |

## The navigation bar

```html index.html
<style>
  body { margin: 0; }
  .nav { display: flex; align-items: center; gap: 16px; width: 600px; height: 48px; }
  .logo { width: 80px; height: 24px; }
  .link { width: 60px; height: 20px; }
  .right { margin-left: auto; }
</style>
<div class="nav">
  <div class="logo" data-label="logo" data-measure="rect.left,rect.top"></div>
  <div class="link" data-label="first link" data-measure="rect.left"></div>
  <div class="link" data-label="second link" data-measure="rect.left"></div>
  <div class="link right" data-label="sign in, pushed right" data-measure="rect.left,rect.right"></div>
</div>
```

```output
element               | property   | value
----------------------+------------+------
logo                  | rect.left  | 0px
logo                  | rect.top   | 12px
first link            | rect.left  | 96px
second link           | rect.left  | 172px
sign in, pushed right | rect.left  | 540px
sign in, pushed right | rect.right | 600px
```

Three declarations do the whole thing. `align-items: center` puts everything
on the same centre line — the logo's top is at 12px, centred in the 48px bar
without anybody calculating it. `gap` spaces the links. `margin-left: auto` on
the last item absorbs the remaining space, so it ends flush at 600px.

No floats, no absolute positioning, and nothing to recalculate when a link is
added.

## The sticky footer

```html index.html
<style>
  body { margin: 0; }
  .page { display: flex; flex-direction: column; height: 400px; }
  .head { height: 50px; }
  .main { flex: 1; }
  .foot { height: 60px; }
</style>
<div class="page">
  <div class="head" data-label="header" data-measure="rect.top,rect.height"></div>
  <div class="main" data-label="main, flex: 1" data-measure="rect.height"></div>
  <div class="foot" data-label="footer" data-measure="rect.top,rect.bottom"></div>
</div>
```

```output
element       | property    | value
--------------+-------------+------
header        | rect.top    | 0px
header        | rect.height | 50px
main, flex: 1 | rect.height | 290px
footer        | rect.top    | 340px
footer        | rect.bottom | 400px
```

The main region is **290px** — the 400px page minus the two fixed bands — and
the footer sits at 340px, flush with the bottom. With little content, `main`
stretches and the footer stays down. With a lot, `main` grows past the
container and the footer is pushed below the fold, where it belongs. Replace
`height: 400px` with `min-height: 100dvh` and that is the whole pattern.

## The media object

```html index.html
<style>
  body { margin: 0; }
  .media { display: flex; gap: 12px; width: 500px; }
  .avatar { flex: 0 0 48px; height: 48px; }
  .body { flex: 1; min-width: 0; }
  .line { display: block; height: 16px; }
</style>
<div class="media">
  <div class="avatar" data-label="avatar, flex: 0 0 48px" data-measure="rect.width"></div>
  <div class="body" data-label="body, flex: 1" data-measure="rect.width"><span class="line"></span></div>
</div>
```

```output
element                | property   | value
-----------------------+------------+------
avatar, flex: 0 0 48px | rect.width | 48px
body, flex: 1          | rect.width | 440px
```

An avatar that must not change size, and a text column that takes everything
else: 48px and 440px, with the 12px gap between them. `flex: 0 0 48px` is the
idiom for "this size, no negotiation", and `flex: 1` is "all the rest".

`min-width: 0` on the body is the detail people leave out. Without it the text
column cannot shrink below its content, which is the floor described in
[flex-grow, flex-shrink and flex-basis](/css/flex-grow-shrink-basis/) — and it
is why long words break a card layout.

## The sidebar that wraps with no media query

```html index.html
<style>
  body { margin: 0; }
  .holder { display: flex; flex-wrap: wrap; gap: 16px; }
  .wide { width: 700px; }
  .narrow { width: 360px; }
  .side { flex: 1 1 200px; height: 40px; }
  .content { flex: 3 1 420px; height: 40px; }
</style>
<div class="holder wide" data-label="700px container">
  <div class="side" data-label="sidebar" data-measure="rect.width,rect.top"></div>
  <div class="content" data-label="content" data-measure="rect.width,rect.top"></div>
</div>
<div class="holder narrow" data-label="360px container">
  <div class="side" data-label="sidebar" data-measure="rect.width,rect.top"></div>
  <div class="content" data-label="content" data-measure="rect.width,rect.top"></div>
</div>
```

```output
element | property   | value
--------+------------+------
sidebar | rect.width | 216px
sidebar | rect.top   | 0px
content | rect.width | 468px
content | rect.top   | 0px
sidebar | rect.width | 360px
sidebar | rect.top   | 40px
content | rect.width | 360px
content | rect.top   | 96px
```

Identical CSS, two container widths, two layouts. At 700px the two sit side by
side. At 360px the content's 420px basis no longer fits beside a 200px
sidebar, so it wraps — and the measured `rect.top` values prove it: in the
narrow container the second item is on a new line, 56px down.

Nothing here knows the size of the *window*. The breakpoint is the sum of the
two bases, so the component responds to the space it is given, which is what
container queries later made explicit.

## The equal-width row

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; gap: 20px; width: 620px; }
  .row > div { flex: 1; height: 40px; }
</style>
<div class="row">
  <div data-label="card 1" data-measure="rect.width"></div>
  <div data-label="card 2" data-measure="rect.width"></div>
  <div data-label="card 3" data-measure="rect.width"></div>
</div>
```

```output
element | property   | value
--------+------------+----------
card 1  | rect.width | 193.328px
card 2  | rect.width | 193.344px
card 3  | rect.width | 193.328px
```

Three cards of about 193.33px each: 620px minus two 20px gaps, divided by
three. `flex: 1` is `1 1 0%`, so every item starts at zero and the free space
— which `gap` has already been deducted from — is shared equally. The cards
stay equal regardless of their content, which is the behaviour `flex-grow: 1`
alone would not give.

The middle card measures a sixteenth of a pixel wider than the other two.
That is not a defect: 580 does not divide into three whole pixels, Chrome lays
out on a 1/64px grid, and the remainder has to land somewhere. It is visible
here only because the number was measured rather than rounded for publication.

## Why it works

Every pattern here is the same mechanism seen from a different angle: flexbox
resolves sizes along one axis, then hands the free space to whoever asked for
it. Choosing a pattern is choosing who asks.

- The nav bar: nobody grows, and one `auto` margin takes everything.
- The sticky footer: exactly one item grows, so it absorbs the slack.
- The media object: one item refuses to change and one takes the remainder.
- The wrapping sidebar: both grow, and their *bases* decide when wrapping
  happens.
- The equal row: all items start from zero, so growth alone decides the size.

This is also where flexbox's limit is. Each flex line is sized independently,
so the third card in row one knows nothing about the third card in row two.
When columns must line up across rows, no amount of flex tuning will do it,
and that is precisely the job grid was added for.

The practical division that holds up: **flexbox for a row or a column of
things whose sizes depend on their content; grid when the structure is known
in advance and has to line up in both directions.** A nav bar is flex. A page
layout with a header, sidebar, content and footer is grid. A row of tags that
wrap is flex. A photo gallery is grid.

**Flexbox or grid?**

| The layout | Reach for | Because |
| --- | --- | --- |
| A navigation bar | flexbox | one row, sizes driven by content |
| A row of tags that wrap | flexbox | each line is independent, and that is fine |
| A page shell — header, sidebar, content, footer | grid | two dimensions, and the regions must line up |
| A photo gallery | grid | the columns must align across every row |
| A form of label-and-field pairs | grid | the label column must be one width throughout |
| A card's internal stack | flexbox | one axis, content-driven |
| A table-like comparison | grid | both axes matter |

:::note
The limit is structural, not stylistic: each flex line is sized independently,
so the third card in row one knows nothing about the third card in row two. No
amount of flex tuning aligns columns across rows — that is precisely the job
grid was added for.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `min-width: 0` on the growing item | Long content floors the item at its min-content size, so a single unbroken word breaks the card layout | `min-width: 0` on the item that is meant to give way |
| `flex-grow: 1` where `flex: 1` was meant | Items keep their content size and only the surplus is shared, so the "equal" columns are not equal | `flex: 1`, which is `1 1 0%` |
| Building a two-dimensional grid out of nested flex rows | The columns do not line up, because each row is measured on its own | Use grid when the structure has to align in both directions |
| `height` rather than `min-height` on a sticky-footer container | With a lot of content the page overflows instead of pushing the footer down | `min-height: 100dvh` |
| `flex-shrink: 0` on more than the one item that needs it | Everything else is squeezed to zero before the overflow appears | Keep it for avatars and icons; give anything larger a shrink of 1 and a `min-width` |
| Relying on a media query for the wrapping sidebar | The component responds to the window rather than to the space it was given | `flex-wrap: wrap` and a basis — the breakpoint becomes the sum of the two bases |

## Practice

**What happens to a `flex: 1` item when a sibling has `flex: 0 0 48px` and the
container is narrower than 48px?** Predict whether the fixed item shrinks.

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 40px; }
  .fixed { flex: 0 0 48px; height: 20px; }
  .fluid { flex: 1; min-width: 0; height: 20px; }
</style>
<div class="row" data-label="40px container" data-measure="rect.width,scroll.width,overflowing">
  <div class="fixed" data-label="flex: 0 0 48px" data-measure="rect.width"></div>
  <div class="fluid" data-label="flex: 1" data-measure="rect.width"></div>
</div>
```

```output
element        | property     | value
---------------+--------------+------
40px container | rect.width   | 40px
40px container | scroll.width | 48px
40px container | overflowing  | yes
flex: 0 0 48px | rect.width   | 48px
flex: 1        | rect.width   | 0px
```

The fixed item keeps all 48px and the fluid one is squeezed to **0px**, so the
row overflows its 40px container. `flex-shrink: 0` is absolute: the item will
not give up a pixel, and everything else is reduced to nothing before the
overflow appears. That is correct for an avatar or an icon, and a good reason
to give anything larger a `flex-shrink` of 1 and a `min-width` instead.

:::keypoints
- Flexbox resolves sizes along one axis, then hands the free space to whoever asked for it. Choosing a pattern is choosing who asks.
- `margin-left: auto` takes free space before `justify-content` sees it — that is the whole navigation bar.
- `flex: 1` on one child of a `min-height: 100dvh` column is the whole sticky footer.
- `flex: 0 0 <size>` means "this size, no negotiation"; pair it with `flex: 1; min-width: 0`.
- `flex-wrap` plus a basis gives a component that reflows on its own container's width, with no media query.
- Each flex line is sized independently. When columns must line up across rows, that is a grid.
:::
