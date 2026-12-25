---
title: Media queries, and what they can ask
description: A media query asks about the window, not the element. The range syntax, the features worth using, and why the viewport meta tag is required before any of it works.
kind: lesson
track: css
block: F · Responsive
order: 25
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A media query applies a block of CSS only when a condition about the output device is true, most often the viewport width. It knows nothing about the element it styles, which is why a component cannot adapt to the space it was given with a media query alone.
faq:
  - question: Why does my mobile layout not appear on a phone?
    answer: Almost always a missing viewport meta tag. Without it a phone reports a virtual viewport around 980px wide, so every min-width query for a desktop layout matches.
  - question: Should I use min-width or max-width?
    answer: min-width, as a rule. It pairs with a mobile-first base, so each query only ever adds to what is already there instead of undoing it.
  - question: Is the range syntax safe to use?
    answer: Yes, it is supported everywhere now. width >= 600px means the same as min-width 600px and reads far better, especially for a band such as 600px <= width < 900px.
  - question: What can a media query not do?
    answer: Anything about an element. It only ever describes the window or the device, so a card that should change at 400px of its own width needs a container query instead.
---

A media query guards a block of CSS with a question about the output device.
The common case is width, and the modern way to write it is a comparison.

On this page you will learn:

- the range syntax, and the off-by-one the old form invites
- which media features are worth reaching for beyond width
- the one line of HTML that has to come before any of it works
- why a media query takes no part in deciding which rule wins

:::syntax
```css
@media (width >= 600px) { }            /* same as (min-width: 600px) */
@media (600px <= width < 1400px) { }   /* a band, in the order the numbers run */
@media (pointer: coarse) { }           /* the input, not the size */
@media (prefers-reduced-motion: reduce) { }
@media print { }
```

A yes-or-no question about the window or the device, guarding a block of rules.
:::

| Feature | Asks | Reach for it when |
| --- | --- | --- |
| `width`, `min-width`, `max-width` | the viewport's width | page-level layout, and only that |
| `height` | the viewport's height | rarely — mobile browser bars make it unstable |
| `pointer: fine` / `coarse` | the primary input's precision | you need larger hit targets for touch |
| `any-hover: hover` | whether **any** input can hover | deciding whether a hover-only affordance is reachable |
| `prefers-reduced-motion: reduce` | a stated accessibility preference | gating any animation — this is the only correct gate |
| `prefers-color-scheme: dark` | the system theme | a dark theme that follows the system |
| `prefers-contrast: more` | a stated contrast preference | strengthening borders and text |
| `orientation` | portrait or landscape | almost never; width is usually the real question |
| `print` | a different medium entirely | a stylesheet that has never been printed prints badly |

```html index.html
<style>
  body { margin: 0; }
  .box { padding: 4px; }
  @media (width >= 600px) { .box { padding: 20px; } }
  @media (width >= 1000px) { .box { padding: 40px; } }
  @media (width < 600px) { .box { padding: 99px; } }
</style>
<div class="box" data-label="box at the pinned 1200px viewport" data-measure="padding-top"></div>
```

```output
element                           | property    | value
----------------------------------+-------------+------
box at the pinned 1200px viewport | padding-top | 40px
```

Three queries, one result. This page is rendered at a **fixed 1200px
viewport**, so both `>= 600px` and `>= 1000px` matched and the later one won on
document order, while `< 600px` never applied at all.

That pinning is worth stating plainly, because it is the honest limit of these
measurements: the runner cannot resize the window, so what a page can show is
*which branch applied at a known width*, not the behaviour across widths. The
[container queries](/css/container-queries/) page has no such limit, which is
one more reason to prefer them.

## The range syntax says what it means

```html index.html
<style>
  body { margin: 0; }
  .old { padding: 4px; }
  .new { padding: 4px; }
  @media (min-width: 600px) and (max-width: 1399px) { .old { padding: 20px; } }
  @media (600px <= width < 1400px) { .new { padding: 20px; } }
</style>
<div class="old" data-label="min-width and max-width" data-measure="padding-top"></div>
<div class="new" data-label="600px <= width < 1400px" data-measure="padding-top"></div>
```

```output
element                 | property    | value
------------------------+-------------+------
min-width and max-width | padding-top | 20px
600px <= width < 1400px | padding-top | 20px
```

Identical results from two spellings of one band. The range form is shorter,
reads in the direction the numbers run, and removes the off-by-one that the
old form invites: `max-width: 1399px` is written that way because
`max-width: 1400px` would overlap a `min-width: 1400px` query at exactly
1400px. `< 1400px` has no such problem, because it says what it means.

:::warning
The viewport meta tag has to come first, and it is HTML rather than CSS. Without
it a mobile browser lays the page out in a *virtual* viewport around 980px wide
and scales the result down — so every `min-width: 768px` query matches on a
390px screen, the desktop layout is rendered and shrunk, and the text is
unreadably small. No amount of CSS compensates for a missing
`<meta name="viewport" content="width=device-width, initial-scale=1">`.
:::

## Features other than width

```html index.html
<style>
  body { margin: 0; }
  .probe { outline-width: 1px; outline-style: solid; }
  @media (pointer: fine) { .probe { outline-width: 5px; } }
  @media (any-hover: hover) { .probe { outline-style: dashed; } }
  @media print { .probe { outline-width: 99px; } }
</style>
<div class="probe" data-label="probe under a mouse-like pointer" data-measure="outline-width,outline-style"></div>
```

```output
element                          | property      | value
---------------------------------+---------------+-------
probe under a mouse-like pointer | outline-width | 5px
probe under a mouse-like pointer | outline-style | dashed
```

Headless Chrome reports a fine pointer and hover capability, so both of those
matched and the print block did not. These are the features worth reaching for
beyond width:

- **`pointer`** and **`any-hover`** describe the input, which is the honest
  way to ask "is this a touch device" — a question `max-width` only
  approximates, and wrongly, since a touchscreen laptop is wide *and* coarse.
- **`prefers-reduced-motion`** is a stated accessibility preference and the
  only correct gate for an animation. It appears again in
  [keyframe animations](/css/animations/).
- **`prefers-color-scheme`** is how a dark theme follows the system.
- **`print`** is a different medium entirely, and a stylesheet that has never
  been printed usually prints badly.

## Why it works

A media query is evaluated against the **viewport and the device**, and the
result is a straight yes or no that decides whether a block of rules
participates in the cascade at all. It is not a selector: it adds no
specificity, so two matching queries are separated by document order like any
other equal-specificity rules — which is exactly what the first example shows.

The viewport meta tag is the piece that has to come first, and it is HTML
rather than CSS:

```html page.html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

Without it, a mobile browser lays the page out in a *virtual* viewport around
980px wide and then scales the result down, because that is what makes
desktop-era pages readable on a phone. Every `min-width: 768px` query then
matches on a 390px screen, the desktop layout is rendered and shrunk, and the
text is unreadably small. This single missing line is the most common cause of
"my responsive CSS does not work on my phone", and no amount of CSS can
compensate for it.

The deeper limitation is the one this whole block is about. A media query
describes the *window*, and a component lives in whatever space its parent
gave it — a sidebar, a modal, a grid cell. The window width is a proxy for
that space and frequently a bad one: the same card at 300px wide needs the same
narrow layout whether the window is 400px or 1600px. Media queries could not
express that for twenty years, which is why the ecosystem filled up with
breakpoint conventions that were really guesses about where components would
be placed.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No viewport meta tag | A phone reports a ~980px virtual viewport, so the desktop layout matches and is then scaled down to illegibility | Add `<meta name="viewport" content="width=device-width, initial-scale=1">` — the most common responsive bug is not in the CSS at all |
| `max-width` queries on top of a desktop base | Each one undoes earlier rules instead of adding to them, and the undoing accumulates | A mobile-first base with `min-width` queries that only ever add |
| Using width to detect touch | A touchscreen laptop is wide *and* coarse; a narrow mouse-driven window is the reverse | `pointer: coarse` and `any-hover` ask the real question |
| Breakpoints chosen from device names | Device sizes change every year; the width at which *your* layout breaks does not | Resize until the layout looks wrong, and put the breakpoint there |
| `max-width: 1400px` next to `min-width: 1400px` | Both match at exactly 1400px | The range form has no such overlap: `< 1400px` says what it means |
| Expecting a media query to carry weight | It adds no specificity at all, so an id inside an earlier query still beats a class inside a later one | Queries decide *whether* rules are in the cascade, never which one wins |

## Practice

**Which padding applies when two matching queries set the same property?**
Predict whether specificity or order decides.

```html index.html
<style>
  body { margin: 0; }
  @media (width >= 500px) { #target { padding: 10px; } }
  @media (width >= 700px) { .target { padding: 30px; } }
</style>
<div id="target" class="target" data-label="id in the first query, class in the second" data-measure="padding-top"></div>
```

```output
element                                    | property    | value
-------------------------------------------+-------------+------
id in the first query, class in the second | padding-top | 10px
```

10px — the **id** rule won, even though the class rule is in a later block and
its query also matched. A media query contributes no specificity of its own, so
once both blocks apply their rules compete exactly as if the queries were not
there: 1-0-0 against 0-1-0, and the id takes it.

This is the useful mental model. Media queries decide *whether* rules are in
the cascade; they take no part in deciding which one wins.

:::keypoints
- A media query asks about the viewport or the device, and the answer decides whether a block of rules joins the cascade at all.
- It contributes no specificity, so two matching blocks are separated by ordinary specificity and order.
- The range syntax — `width >= 600px`, `600px <= width < 1400px` — reads in the direction the numbers run and removes the off-by-one.
- `pointer` and `any-hover` describe the input; width only approximates it, and wrongly.
- `prefers-reduced-motion` is a stated preference and the only correct gate for an animation.
- A media query can never ask about an element. A component that must adapt to the space it was given needs a container query.
:::
