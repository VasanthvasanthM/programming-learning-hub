---
title: Mobile-first, and why the order matters
description: Writing the narrow layout as the base and adding to it with min-width queries, rather than writing a desktop layout and taking it apart again.
kind: lesson
track: css
block: F · Responsive
order: 29
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Mobile-first means the styles outside any media query describe the narrow layout, and each min-width query only adds to them. The alternative forces every query to undo earlier rules, and undoing accumulates until nobody can tell which declaration is still in effect.
faq:
  - question: Is mobile-first about phones?
    answer: Not really. It is about writing the simplest layout as the base and adding complexity as space allows, which happens to match how a narrow screen works and also produces less CSS.
  - question: Can I mix min-width and max-width queries?
    answer: You can, and a band such as 600px to 900px sometimes needs it. What causes trouble is a whole stylesheet of max-width queries over a desktop base, because each one is an undo.
  - question: Does mobile-first make the page faster on phones?
    answer: A little, and not for the reason usually given. All the CSS downloads either way; the gain is that a phone applies fewer rules and that the base case needs no overrides.
  - question: What if a component only exists on wide screens?
    answer: Then its styles belong inside the min-width query entirely, rather than being declared in the base and hidden again later.
---

Mobile-first is a claim about *where the base styles go*, not about phones.
The narrow layout is the base, and every query adds to it.

On this page you will learn:

- what mobile-first actually claims, which is not about phones
- why every `max-width` query needs a value in both branches
- what a forgotten declaration costs under each ordering
- what mobile-first does and does not do for performance

:::syntax
```css
/* base: the narrow layout, no query at all */
.card { grid-template-columns: 1fr; gap: 8px; padding: 8px; }

@media (width >= 700px) {        /* each query only ADDS */
  .card { grid-template-columns: 140px 1fr; gap: 24px; padding: 24px; }
}
```

The styles outside any query describe the simplest layout. Every query refines it.
:::

| | Mobile-first (`min-width`) | Desktop-first (`max-width`) |
| --- | --- | --- |
| The base describes | the simplest layout | the most elaborate layout |
| Each query | adds or refines | undoes |
| Declarations per property per breakpoint | one | **two** — neither value is a sensible default |
| A forgotten declaration leaves | the base value, chosen for the simpler case | the **desktop** value, in a narrow layout |
| So forgetting something degrades to | the simple case | the complicated case, on the device least able to show it |
| Reading the file top to bottom tells you | the layout at any width | a thing and its exceptions |

```html index.html
<style>
  body { margin: 0; }
  /* base: the narrow layout, no query at all */
  .card { display: grid; grid-template-columns: 1fr; gap: 8px; padding: 8px; }
  .card > div { height: 20px; }
  @media (width >= 700px) {
    .card { grid-template-columns: 140px 1fr; gap: 24px; padding: 24px; }
  }
</style>
<div class="card" data-label="card at the pinned 1200px viewport" data-measure="grid-template-columns,gap,padding-top">
  <div></div><div></div>
</div>
```

```output
element                            | property              | value
-----------------------------------+-----------------------+------------
card at the pinned 1200px viewport | grid-template-columns | 140px 988px
card at the pinned 1200px viewport | gap                   | 24px
card at the pinned 1200px viewport | padding-top           | 24px
```

Four declarations in the base, three overridden by one query. Nothing is
switched off and nothing is restored: the wide layout is the narrow layout
plus more space and a second column.

## The same layout written the other way round

```html index.html
<style>
  body { margin: 0; }
  /* base: the WIDE layout */
  .card { display: grid; grid-template-columns: 140px 1fr; gap: 24px; padding: 24px; }
  .card > div { height: 20px; }
  @media (width < 700px) {
    .card { grid-template-columns: 1fr; gap: 8px; padding: 8px; }
  }
  /* and now a second component inside the narrow case */
  @media (width < 700px) {
    .card { align-items: start; }
  }
  @media (width >= 700px) {
    .card { align-items: stretch; }
  }
</style>
<div class="card" data-label="desktop-first card at 1200px" data-measure="grid-template-columns,gap,align-items">
  <div></div><div></div>
</div>
```

```output
element                      | property              | value
-----------------------------+-----------------------+------------
desktop-first card at 1200px | grid-template-columns | 140px 988px
desktop-first card at 1200px | gap                   | 24px
desktop-first card at 1200px | align-items           | stretch
```

The same result at this width, reached by a worse route. Count the
declarations: the base sets three, the narrow query undoes all three, and
`align-items` now needs saying **twice** — once for each side — because
neither value is a sensible default.

That is the cost. Every property touched by a `max-width` query needs a value
in both branches, so the stylesheet grows two declarations per property per
breakpoint rather than one, and reading it means tracking what has been
undone.

## Adding rather than undoing, across three sizes

```html index.html
<style>
  body { margin: 0; }
  .grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
  .grid > div { height: 20px; }
  @media (width >= 600px) { .grid { grid-template-columns: repeat(2, 1fr); } }
  @media (width >= 900px) { .grid { grid-template-columns: repeat(3, 1fr); } }
  @media (width >= 1100px) { .grid { gap: 24px; } }
</style>
<div class="grid" data-label="three breakpoints, measured at 1200px" data-measure="grid-template-columns,gap">
  <div></div><div></div><div></div>
</div>
```

```output
element                               | property              | value
--------------------------------------+-----------------------+------------------
three breakpoints, measured at 1200px | grid-template-columns | 384px 384px 384px
three breakpoints, measured at 1200px | gap                   | 24px
```

Three queries, each stating one thing. At 1200px every one of them matches, and
the result is the last value declared for each property: three columns from the
900px query and a 24px gap from the 1100px one.

Note that the 600px query's two columns were replaced rather than undone. A
`min-width` cascade is a series of *refinements*, so reading the stylesheet top
to bottom tells you the layout at any width — take every block whose condition
is true and apply them in order.

:::tip
Choose a breakpoint by narrowing the window until the layout looks wrong, and put
it there. A width named after a device is a guess about hardware that changes
every year; the width at which *this* layout stops working is a fact about this
layout, and it is rarely 768px.
:::

## Why it works

The reason is the cascade rather than the devices. Media queries contribute no
specificity, so matching blocks are resolved by document order, and a
`min-width` sequence is therefore read as a progression: the base, then each
refinement, in the order the widths increase.

A `max-width` sequence inverts that. The base is the most elaborate case and
each query removes something, so the declarations in the file no longer
describe a progression — they describe a thing and its exceptions. The
practical problem is not elegance, it is that **an undo has to be complete**.
A `min-width` query that forgets a property leaves the base value, which was
chosen for the simpler layout and is usually fine. A `max-width` query that
forgets a property leaves the *desktop* value in a narrow layout, which is
usually a horizontal scrollbar.

The asymmetry shows up in what you have to remember. With a mobile-first
sheet, forgetting something degrades to the simple case. With a desktop-first
sheet, forgetting something degrades to the complicated case, on the device
least able to display it.

There is a second-order benefit worth naming, because it is often overstated:
mobile-first does *not* make a phone download less CSS — the whole stylesheet
arrives either way. What it does is let a phone apply the base rules and stop,
rather than applying the desktop rules and then a set of overrides. The effect
is small, and it is real.

The honest limit of this page is the same as on [media
queries](/css/media-queries/): the runner renders at a fixed 1200px viewport,
so what is measured is which branch applied at a known width. The argument for
the ordering is about how the stylesheet reads and how it fails, which is a
property of the file rather than of any one width.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A desktop base with `max-width` queries | Every property touched needs a value in both branches, and a forgotten one leaves the desktop value on a phone — usually a horizontal scrollbar | Put the narrow layout in the base and let each `min-width` query add to it |
| Declaring something in the base and hiding it on small screens | The declaration exists only to be cancelled, and the cancellation has to stay in step with it | If it only exists on wide screens, declare it inside the `min-width` query |
| Overlapping bands | `max-width: 700px` and `min-width: 700px` both match at exactly 700px | The range syntax cannot overlap: `< 700px` and `>= 700px` |
| Breakpoints named after devices | Device sizes change every year; the width at which *this* layout stops working does not | Narrow the window until it looks wrong, and put the breakpoint there |
| Expecting mobile-first to send less CSS | The whole stylesheet downloads either way | The gain is that a phone applies the base and stops, rather than applying the desktop rules and then overriding them — small, and real |
| Forgetting a property in a `max-width` query | Invisible at the width you are developing at, broken on the device you are least likely to be holding | A `min-width` query that forgets a property leaves a value chosen for the simpler layout, which is usually fine |

## Practice

**What happens at 1200px when a `max-width` query forgets a property?**
Predict which value survives.

```html index.html
<style>
  body { margin: 0; }
  .panel { display: flex; gap: 40px; padding: 40px; }
  .panel > div { width: 40px; height: 20px; }
  @media (width < 700px) {
    .panel { flex-direction: column; gap: 8px; }
  }
</style>
<div class="panel" data-label="desktop-first panel at 1200px" data-measure="flex-direction,gap,padding-top">
  <div></div><div></div>
</div>
```

```output
element                       | property       | value
------------------------------+----------------+------
desktop-first panel at 1200px | flex-direction | row
desktop-first panel at 1200px | gap            | 40px
desktop-first panel at 1200px | padding-top    | 40px
```

At this width the query does not match, so the base applies in full: a row,
with 40px of gap and 40px of padding. The interesting case is the one the
runner cannot show — below 700px the query sets the direction and the gap and
says nothing about `padding`, so a narrow phone keeps **40px of padding on
every side**, eating 80px of a 360px screen.

That is the failure mode in one example. The missing declaration is invisible
at the width you are developing at, and the device it breaks on is the one you
are least likely to be holding.

:::keypoints
- Mobile-first is a claim about where the base styles go, not about phones: the simplest layout is the base, and each query adds to it.
- The reason is the cascade — media queries carry no specificity, so matching blocks resolve by document order and a `min-width` sequence reads as a progression.
- A `max-width` sequence describes a thing and its exceptions, and an undo has to be complete to work.
- A forgotten declaration degrades to the simple case under mobile-first and to the desktop case under desktop-first.
- Every property touched by a `max-width` query needs a value in both branches, so the sheet grows twice as fast.
- It does not make a phone download less CSS. It makes a phone apply fewer rules.
:::
