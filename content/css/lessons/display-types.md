---
title: Display types, inside and out
description: display sets two things at once — how a box behaves outside and how it lays out inside. Why width does nothing on an inline box, and what none really removes.
kind: lesson
track: css
block: C · Boxes, units and values
order: 21
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Display has two parts: the outer type decides how the box behaves among its siblings, and the inner type decides how its children are laid out. That is why display block and display flex differ only on the inside, and why width has no effect on an inline box.
faq:
  - question: Why does width do nothing on a span?
    answer: Because width does not apply to a non-replaced inline box. Its size comes from its content. Use inline-block, or make it a flex item, if it needs a width.
  - question: What is the difference between display none and visibility hidden?
    answer: none removes the box from layout entirely, so it occupies no space. hidden keeps the box and the space, and only stops it being painted.
  - question: Is display inline-block still needed?
    answer: Rarely for layout, since flex and grid do that better. It is still the simplest way to give a single inline thing a width, a height or vertical padding that works.
  - question: Does display flex change the element itself?
    answer: Only its inside. The element is still a block as far as its own siblings are concerned; its children are what become flex items.
---

`display` is two settings written as one word. `display: block` is really
"outside: block, inside: flow". `display: flex` is "outside: block, inside:
flex".

That is why the two behave identically from the outside and completely
differently within.

On this page you will learn:

- why `display` is really two settings, and what each half controls
- why `width` and vertical padding do nothing on an inline box
- what `display: none` removes that `visibility: hidden` keeps
- what happens to a flex item that asks for `display: inline`

:::syntax
```css
.thing { display: block; }        /* really: block flow        */
.thing { display: inline-block; } /* really: inline flow-root  */
.thing { display: flex; }         /* really: block flex        */
.thing { display: inline-flex; }  /* really: inline flex       */
```

The first word is how the box behaves among its siblings. The second is how
its children are laid out.
:::

| Value | Outside — among siblings | Inside — its children | Width and height apply? |
| --- | --- | --- | --- |
| `block` | starts a new line, fills the width | normal flow | yes |
| `inline` | sits in a line of text | normal flow | **no** — size comes from content |
| `inline-block` | sits in a line of text | normal flow, independent | yes |
| `flex` | behaves as a block | flex items in a row | yes |
| `inline-flex` | sits in a line of text | flex items in a row | yes |
| `grid` | behaves as a block | grid items in tracks | yes |
| `contents` | **no box at all** — children rise to the parent | — | no |
| `none` | removed from layout entirely | — | no box to size |

```html index.html
<style>
  body { margin: 0; font-size: 16px; line-height: 1.5; }
  .sized { width: 300px; height: 100px; padding: 20px; }
  .ib { display: inline-block; }
  .chip { display: inline-block; width: 50px; height: 20px; vertical-align: top; }
</style>
<div data-label="line holding the inline span" data-measure="rect.height">
  <span class="sized" data-label="inline span" data-measure="display,width,rect.width"><span class="chip"></span></span>
</div>
<div class="sized" data-label="block div" data-measure="display,rect.width,rect.height"><span class="chip"></span></div>
<span class="sized ib" data-label="inline-block span" data-measure="display,rect.width,rect.height"><span class="chip"></span></span>
```

```output
element                      | property    | value
-----------------------------+-------------+-------------
line holding the inline span | rect.height | 24px
inline span                  | display     | inline
inline span                  | width       | 300px
inline span                  | rect.width  | 90px
block div                    | display     | block
block div                    | rect.width  | 340px
block div                    | rect.height | 140px
inline-block span            | display     | inline-block
inline-block span            | rect.width  | 340px
inline-block span            | rect.height | 140px
```

All three contain the same 50 × 20px chip, so the numbers are comparable.

The span's computed `width` is `300px` and its actual width is 90px — the 50px
chip plus its own 40px of horizontal padding.

**Width and height do not apply to a non-replaced inline box.** The declaration
is kept, reported and ignored. The block and the inline-block, with identical
declarations, are 340 × 140px.

The first row is the other half. The line holding that inline span is **24px**
tall, exactly the line-height of the text (1.5 × 16px), even though the span
declares 20px of vertical padding and a 100px height.

Padding on an inline box is *drawn* but adds nothing to the line box. That is
why an inline element with a background bleeds over the lines above and below
instead of pushing them apart.

One word — `inline-block` — fixes all of it. It changes the outer type and
leaves the inside as flow.

## The inner type is what flex and grid change

```html index.html
<style>
  body { margin: 0; }
  .shell { width: 600px; }
  .shell > div { height: 40px; }
  .flex { display: flex; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; }
</style>
<div class="shell flex" data-label="flex container" data-measure="display,rect.width">
  <div data-label="flex item" data-measure="display,rect.width"></div>
  <div data-measure="rect.width"></div>
</div>
<div class="shell grid" data-label="grid container" data-measure="display,rect.width">
  <div data-label="grid item" data-measure="display,rect.width"></div>
  <div data-measure="rect.width"></div>
</div>
```

```output
element        | property   | value
---------------+------------+------
flex container | display    | flex
flex container | rect.width | 600px
flex item      | display    | block
flex item      | rect.width | 0px
div            | rect.width | 0px
grid container | display    | grid
grid container | rect.width | 600px
grid item      | display    | block
grid item      | rect.width | 300px
div            | rect.width | 300px
```

Both containers are 600px wide and behave as blocks among their siblings. The
outer type did not change.

What changed is their children. The flex items shrank to their content, the grid
items took half the width each, and both report `display: block` themselves — an
item's own display type is unrelated to how its parent arranges it.

## none removes the box; hidden keeps the space

```html index.html
<style>
  body { margin: 0; }
  .box { height: 40px; }
  .gone { display: none; }
  .invisible { visibility: hidden; }
</style>
<div class="box" data-label="first" data-measure="rect.bottom"></div>
<div class="box gone" data-label="display: none" data-measure="display,rect.height,rect.width"></div>
<div class="box invisible" data-label="visibility: hidden" data-measure="display,rect.height,rect.top"></div>
<div class="box" data-label="last" data-measure="rect.top"></div>
```

```output
element            | property    | value
-------------------+-------------+------
first              | rect.bottom | 40px
display: none      | display     | none
display: none      | rect.height | 0px
display: none      | rect.width  | 0px
visibility: hidden | display     | block
visibility: hidden | rect.height | 40px
visibility: hidden | rect.top    | 40px
last               | rect.top    | 80px
```

The `display: none` element has no box at all: zero width, zero height, no
position.

The `visibility: hidden` element still has its full 40px and still occupies its
place in flow. Only the painting stopped.

**The ways to hide something, compared.**

| Technique | Box in layout? | Painted? | In the accessibility tree? | Focusable? | Reach for it when |
| --- | --- | --- | --- | --- | --- |
| `display: none` | no | no | no | no | the content is genuinely not there |
| `visibility: hidden` | **yes, keeps its space** | no | no | no | it must not move the layout when it appears |
| `opacity: 0` | yes | no (but still hit-testable) | **yes** | **yes** | you are animating it in or out |
| `hidden` attribute | no | no | no | no | the same as `display: none`, stated in the markup |
| A visually-hidden class | yes, 1px clipped | effectively no | **yes** | yes | text only a screen reader should get |

## Why it works

Splitting `display` into an outer and an inner type is how the specification now
defines it. The old single keywords are shorthands: `block` is `block flow`,
`inline-block` is `inline flow-root`, `flex` is `block flex`.

Read it that way and most of the confusing cases answer themselves. A flex
container is still a block among its siblings, because the row is on the inside.

One piece comes from flow layout rather than from this split: why `width` is
ignored on an inline box. An inline box is part of a line, and lines are laid
out by breaking text into fragments.

A single inline box can be split across three lines. Asking what the width of
such a box would mean has no good answer, so the specification says width and
height do not apply.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting `width` on a `<span>` or an `<a>` | The declaration is kept and reported by `getComputedStyle`, and completely ignored — the box is the size of its content | `display: inline-block`, or make it a flex or grid item |
| Vertical padding on an inline element | It is drawn but adds nothing to the line box, so the background bleeds over the lines above and below | `inline-block` changes the outer type and leaves the inside as flow |
| `display: none` for something that should keep its space | The layout jumps when it appears | `visibility: hidden` holds the place |
| `opacity: 0` to hide something | Still focusable, still clickable, still announced | `display: none`, or `visibility: hidden` if the space must stay |
| Expecting `display: flex` to make an element inline | Only the inside changed; the element is still a block among its siblings | `display: inline-flex` |
| Setting `display: inline` on a flex child | The container *blockifies* its items and overrides it outright | Nothing to fix — but stop expecting inline behaviour inside a flex container |

## Practice

**What happens to `display: inline` on a flex item?** Predict whether the
declaration survives.

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; }
  .row > * { height: 40px; }
  .inliney { display: inline; width: 100px; }
</style>
<div class="row">
  <span class="inliney" data-label="span asking for display: inline" data-measure="display,rect.width,rect.height">one</span>
  <span class="inliney" data-label="the other one" data-measure="display,rect.width">two</span>
</div>
```

```output
element                         | property    | value
--------------------------------+-------------+------
span asking for display: inline | display     | block
span asking for display: inline | rect.width  | 100px
span asking for display: inline | rect.height | 40px
the other one                   | display     | block
the other one                   | rect.width  | 100px
```

The computed `display` is **block**, not inline. A flex container *blockifies*
its items, overriding the declaration entirely.

And because they are blocks now, the `width: 100px` and `height: 40px` that an
inline span would have ignored are both honoured.

The children of a flex container stop being inline whatever they ask for. That
is why a row of spans behaves nothing like a line of text.

:::keypoints
- `display` sets two things: the **outer** type (how the box sits among siblings) and the **inner** type (how its children are laid out).
- `block` is `block flow`, `inline-block` is `inline flow-root`, `flex` is `block flex`. The old keywords are shorthands.
- `width`, `height` and vertical padding do not apply to a non-replaced inline box, because one inline box can be split across several lines.
- A flex or grid container is still a block among its siblings. Only the inside changed.
- A flex or grid container blockifies its items, so a child's own `display: inline` is overridden.
- `display: none` removes the box; `visibility: hidden` keeps the box and its space and only stops the painting.
:::
