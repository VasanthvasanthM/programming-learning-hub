---
title: Units, and what each one resolves to
description: What 1em, 1rem, 50% and 1vw actually become in a given place, measured. Why em compounds, why percentages need to know of what, and when px is right.
kind: lesson
track: css
block: B · Boxes, units and values
order: 10
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: An em is the element's own font size, a rem is the root's, a percentage is a fraction of something that depends on the property, and a viewport unit is a fraction of the window. Only rem and px are the same everywhere; the rest depend on where they are written.
faq:
  - question: When should I use rem instead of em?
    answer: rem for anything that should be consistent across the page, such as type scale and spacing. em when a value should scale with the element's own text, which is mostly padding inside a button.
  - question: Why do nested em values get out of hand?
    answer: Because each one resolves against its own element's font size, and font-size in em resolves against the parent's. Two nested 0.9em font sizes give 0.81, not 0.9.
  - question: Is it wrong to use px?
    answer: No. px is right for borders, small offsets and anything that should not scale with text. It is wrong for font sizes, because it ignores the reader's own font-size preference.
  - question: What is the difference between vh and dvh?
    answer: vh is the viewport height with the mobile browser bars assumed visible; dvh is the current height and changes as the bars retract, which stops the classic jump but can cause reflow.
---

Every unit except `px` is a question about context. Here are the answers, in
one place, measured.

```html index.html
<style>
  html { font-size: 16px; }
  body { margin: 0; }
  .frame { width: 400px; font-size: 20px; }
  .em { width: 10em; padding: 1em; }
  .rem { width: 10rem; padding: 1rem; }
  .pct { width: 50%; }
  .vw { width: 10vw; }
  .vh { height: 10vh; }
</style>
<div class="frame">
  <div class="em" data-label="10em, parent font-size 20px" data-measure="width,padding-top,font-size"></div>
  <div class="rem" data-label="10rem, root font-size 16px" data-measure="width,padding-top"></div>
  <div class="pct" data-label="50% of a 400px parent" data-measure="width"></div>
  <div class="vw" data-label="10vw of a 1200px viewport" data-measure="width"></div>
  <div class="vh" data-label="10vh of an 800px viewport" data-measure="height"></div>
</div>
```

```output
element                     | property    | value
----------------------------+-------------+------
10em, parent font-size 20px | width       | 200px
10em, parent font-size 20px | padding-top | 20px
10em, parent font-size 20px | font-size   | 20px
10rem, root font-size 16px  | width       | 160px
10rem, root font-size 16px  | padding-top | 16px
50% of a 400px parent       | width       | 200px
10vw of a 1200px viewport   | width       | 120px
10vh of an 800px viewport   | height      | 80px
```

Five units, five different answers, from one stylesheet:

- **`em`** is the element's own `font-size`, inherited here as 20px, so
  `10em` is 200px and `1em` of padding is 20px.
- **`rem`** ignores all of that and uses the root's 16px: `10rem` is 160px.
- **`%`** is a fraction of the containing block's width for `width` — 200px
  of the 400px frame.
- **`vw`** and **`vh`** are hundredths of the viewport, pinned here to
  1200 × 800, so `10vw` is 120px and `10vh` is 80px.

## em compounds and rem does not

```html index.html
<style>
  html { font-size: 16px; }
  .em-scale { font-size: 0.9em; }
  .rem-scale { font-size: 0.9rem; }
</style>
<div class="em-scale" data-label="em, one level" data-measure="font-size">
  <div class="em-scale" data-label="em, two levels" data-measure="font-size">
    <div class="em-scale" data-label="em, three levels" data-measure="font-size">text</div>
  </div>
</div>
<div class="rem-scale" data-label="rem, one level" data-measure="font-size">
  <div class="rem-scale" data-label="rem, two levels" data-measure="font-size">
    <div class="rem-scale" data-label="rem, three levels" data-measure="font-size">text</div>
  </div>
</div>
```

```output
element           | property  | value
------------------+-----------+---------
em, one level     | font-size | 14.4px
em, two levels    | font-size | 12.96px
em, three levels  | font-size | 11.664px
rem, one level    | font-size | 14.4px
rem, two levels   | font-size | 14.4px
rem, three levels | font-size | 14.4px
```

The `em` column falls away — 14.4, then 12.96, then 11.664 — because each
`font-size: 0.9em` resolves against its *parent's* font size, so three nested
copies multiply to 0.729. The `rem` column is 14.4px at every depth, because
the root never changes.

This is the whole case for `rem` in a type scale. A component that sets
`font-size: 0.9em` works perfectly until somebody nests it in another one.

## A percentage of what, exactly

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 400px; height: 200px; font-size: 20px; }
  .child {
    width: 50%;
    height: 50%;
    padding-top: 10%;
    margin-left: 10%;
    font-size: 50%;
    line-height: 50%;
  }
</style>
<div class="frame">
  <div class="child" data-measure="width,height,padding-top,margin-left,font-size,line-height">text</div>
</div>
```

```output
element   | property    | value
----------+-------------+------
div.child | width       | 200px
div.child | height      | 100px
div.child | padding-top | 40px
div.child | margin-left | 40px
div.child | font-size   | 10px
div.child | line-height | 5px
```

Six percentages, four different reference values:

- `width` and `margin-left` use the containing block's **width**: 200px, 40px.
- `height` uses the containing block's **height**: 100px.
- `padding-top` uses the **width** as well, not the height — the rule from
  [the box model](/css/the-box-model/).
- `font-size` uses the **parent's font size**: 10px.
- `line-height` uses the **element's own** font size, after that 50% was
  applied: 5px, which is why a percentage line height is almost always a
  mistake.

"Percentage" is not one unit. It is a different question per property, and
guessing is how layouts end up with a vertical padding six times too large.

## Where ch and ex come from, and why no number is printed here

`1ch` is the advance width of the character `0` in the element's own font;
`1ex` is roughly the height of a lowercase `x`. They are genuinely useful —
`max-width: 65ch` is the most honest way to express a comfortable line length,
because it tracks the font rather than guessing a pixel width.

What this page deliberately does not do is print what `10ch` measured, because
that number is a property of the installed font and not of CSS. On the machine
that built this page, Courier New at 16px gives an advance of about 9.6px; a
machine substituting a different mono face would give something else, and a
"measured" number that moves between machines is exactly the kind of claim
this site exists not to publish. Use `ch` for line lengths and form field
widths; just do not expect a fixed pixel figure.

## Why it works

The units split into three kinds, and the distinction is what to carry around.

**Absolute** — `px`. Not actually a physical pixel since about 2010; it is a
*reference pixel*, defined so that 96px is an inch at a normal viewing
distance, and the device scales it. This is why `1px` is a hairline on a phone
at 3× density rather than a third of a millimetre. It is right for borders and
small offsets, and wrong for type, because a reader who has raised their
default font size gets nothing from a page written in px.

**Font-relative** — `em`, `rem`, `ch`, `ex`, `lh`. These exist so a design
scales with text rather than fighting it. The difference between `em` and
`rem` is only *whose* font size: `em` is the element's own, which makes it
compound through nesting, and `rem` is the root's, which makes it stable. The
practical division is to use `rem` for anything belonging to the page — type
scale, spacing — and `em` for anything that should track the text of the
component it sits in, which in practice means padding inside buttons and
badges.

**Viewport-relative** — `vw`, `vh`, `vmin`, `vmax`, and the newer `svh`,
`lvh` and `dvh`. Hundredths of the window, which makes them the only units
that know about the screen without a media query. The newer three exist
because a mobile browser's address bar retracts on scroll: `vh` was defined
against the *large* viewport, so `height: 100vh` was taller than the visible
area and the bottom of a full-height section sat under the bar. `svh` is the
small viewport, `lvh` the large one, and `dvh` whatever it is right now — and
`dvh` is the one that stops the clipping, at the cost of reflowing as the bar
moves.

The percentage is not really a unit at all. It is a reference to something the
property chooses, and the choice is in each property's definition. That is
also why it has no meaning on properties with nothing obvious to refer to,
such as `border-width`.

## Common mistakes

**`font-size` in `em` on a component.** It compounds the moment the component
is nested in another one. Use `rem`.

**Assuming a percentage always means "of the parent's matching dimension".**
Vertical padding uses the width; a percentage `font-size` uses the parent's
font size; a percentage `line-height` uses the element's own.

**`height: 100vh` for a full-screen section on mobile.** It is taller than the
visible viewport while the address bar is showing. Use `100dvh`, or `100svh`
if reflow is worse than clipping.

**`px` for font sizes.** It ignores the reader's browser setting, which is the
one accessibility preference nearly everybody who needs it has already set.

## Practice

**What does `line-height: 1.5` compute to on an element whose font size is
`2em`?** Predict it before reading.

```html index.html
<style>
  html { font-size: 16px; }
  .outer { font-size: 20px; line-height: 1.5; }
  .inner { font-size: 2em; }
</style>
<div class="outer" data-label="outer, 20px" data-measure="font-size,line-height">
  <div class="inner" data-label="inner, 2em" data-measure="font-size,line-height">text</div>
</div>
```

```output
element     | property    | value
------------+-------------+------
outer, 20px | font-size   | 20px
outer, 20px | line-height | 30px
inner, 2em  | font-size   | 40px
inner, 2em  | line-height | 60px
```

The inner element is 40px — `2em` of its parent's 20px — and its line height
is **60px**, which is 1.5 × its own 40px rather than the parent's 30px. A
unitless `line-height` inherits as a *number* and each element multiplies by
its own font size, which is exactly why it is the only sane way to write it.
Had the parent said `line-height: 30px`, the inner element would have
inherited 30px against 40px text, and the lines would overlap.
