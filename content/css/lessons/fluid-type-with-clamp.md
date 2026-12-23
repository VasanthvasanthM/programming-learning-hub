---
title: Fluid type with clamp
description: One declaration replaces a type scale and its breakpoints. Which of clamp's three arguments wins is measured here, including the case that silently breaks zoom.
kind: lesson
track: css
block: F · Responsive
order: 27
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: clamp takes a minimum, a preferred value and a maximum, and returns the preferred value limited to that range. With a viewport or container unit in the middle it gives type that scales smoothly between two bounds, which replaces a set of breakpoints with one line.
faq:
  - question: Which argument does clamp return?
    answer: The middle one, unless it falls outside the range, in which case the nearest bound. It is exactly max(minimum, min(preferred, maximum)).
  - question: Why does a pure vw font size break zoom?
    answer: Because the viewport width does not change when a reader zooms text, so the size never responds. Always include a rem term in the preferred value so the result scales with the reader's font size.
  - question: Can clamp be used on anything other than font-size?
    answer: Yes, on any length. A fluid gap, a fluid padding and a fluid max-width all work the same way, and the max-width case is the most useful after type.
  - question: Should every heading be fluid?
    answer: No. Fluid type between a sensible floor and ceiling is good for headings; body text is better left at a fixed, readable size, because a reader chose their default for a reason.
---

`clamp(min, preferred, max)` returns the preferred value, limited to the range.
Which argument actually comes out is the part worth measuring, so here are all
three cases at a pinned 1200px viewport.

```html index.html
<style>
  body { margin: 0; }
  .below { font-size: clamp(16px, 1vw, 40px); }
  .inside { font-size: clamp(16px, 2.5vw, 40px); }
  .above { font-size: clamp(16px, 5vw, 40px); }
</style>
<p class="below" data-label="clamp(16px, 1vw, 40px)" data-measure="font-size"></p>
<p class="inside" data-label="clamp(16px, 2.5vw, 40px)" data-measure="font-size"></p>
<p class="above" data-label="clamp(16px, 5vw, 40px)" data-measure="font-size"></p>
```

```output
element                  | property  | value
-------------------------+-----------+------
clamp(16px, 1vw, 40px)   | font-size | 16px
clamp(16px, 2.5vw, 40px) | font-size | 30px
clamp(16px, 5vw, 40px)   | font-size | 40px
```

At 1200px, `1vw` is 12px — below the 16px floor, so the **minimum** came out.
`2.5vw` is 30px, inside the range, so the **preferred** value came out
untouched. `5vw` is 60px, above the ceiling, so the **maximum** came out.

That is the whole function: `clamp(a, b, c)` is `max(a, min(b, c))`. Nothing
about it is specific to type or to viewports.

## It works on any length

```html index.html
<style>
  body { margin: 0; }
  .holder { width: 500px; }
  .fluid { width: clamp(200px, 50%, 400px); height: 20px; }
  .capped { width: clamp(200px, 90%, 400px); height: 20px; }
  .floored { width: clamp(300px, 10%, 400px); height: 20px; }
</style>
<div class="holder">
  <div class="fluid" data-label="clamp(200px, 50%, 400px)" data-measure="width"></div>
  <div class="capped" data-label="clamp(200px, 90%, 400px)" data-measure="width"></div>
  <div class="floored" data-label="clamp(300px, 10%, 400px)" data-measure="width"></div>
</div>
```

```output
element                  | property | value
-------------------------+----------+------
clamp(200px, 50%, 400px) | width    | 250px
clamp(200px, 90%, 400px) | width    | 400px
clamp(300px, 10%, 400px) | width    | 300px
```

Inside a 500px parent: 50% is 250px and sits in the range; 90% is 450px and is
capped at 400; 10% is 50px and is floored at 300. A fluid `max-width` written
this way — `clamp(45ch, 60%, 75ch)` — is the most useful application after
type, because it keeps a line length readable without any breakpoints.

## The version that breaks zoom, and the version that does not

```html index.html
<style>
  html { font-size: 16px; }
  body { margin: 0; }
  .vw-only { font-size: clamp(20px, 4vw, 48px); }
  .with-rem { font-size: clamp(1.25rem, 1rem + 2vw, 3rem); }
</style>
<p class="vw-only" data-label="clamp(20px, 4vw, 48px)" data-measure="font-size"></p>
<p class="with-rem" data-label="clamp(1.25rem, 1rem + 2vw, 3rem)" data-measure="font-size"></p>
```

```output
element                          | property  | value
---------------------------------+-----------+------
clamp(20px, 4vw, 48px)           | font-size | 48px
clamp(1.25rem, 1rem + 2vw, 3rem) | font-size | 40px
```

Both land at a sensible size on this 1200px viewport — 48px and 40px — and
only one of them is safe.

A preferred value of pure `4vw` depends on the viewport alone. When a reader
increases their browser's default font size, the viewport does not change, so
the heading does not either: the text they asked to be larger stays exactly
where it was. A `vw`-only font size silently ignores a reader's stated
preference, and it is the single most common defect in fluid type.

Adding a `rem` term fixes it. `1rem + 2vw` still scales with the window
through the `vw` part, and now also scales with the reader's font size through
the `rem` part. The rule is simple: **the preferred value must contain a
relative-to-font unit.** The bounds in `rem` are good practice for the same
reason.

## Why it works

`clamp()` is a *math function*, resolved at computed-value time like `calc()`,
and that is what makes it composable: the arguments can mix units freely
because each is resolved before the comparison, and the result is a plain
length that any property can use.

The reason it replaces breakpoints is geometric. A breakpoint-based type scale
is a step function — 24px below 600px, 32px above it — so the heading jumps at
one width and is wrong on both sides of it, being slightly too large just
under the breakpoint and slightly too small just over. `clamp` with a `vw`
term is a *linear* function between two bounds, so there is a correct size at
every width and no jump anywhere. Three or four breakpoints collapse into one
declaration that is better at all of them.

The accessibility trap follows from what `vw` is. Viewport units are
percentages of the window, and the window is not affected by the reader's font
preference — that is the whole point of them. So any size expressed purely in
`vw` is immune to text zoom, which fails WCAG's requirement that text can be
resized to 200%. Mixing in a `rem` term restores the response: the function is
now partly a function of the root font size, which *is* what the reader's
setting controls.

One last practical note. The slope matters more than it looks. `1rem + 2vw`
grows by 2px for every 100px of window, which is gentle; `6vw` grows three
times as fast and will hit its ceiling almost immediately on a desktop while
being tiny on a phone. The bounds are the part a reader notices, so choose
those first and let the middle term be the gentle line between them.

## Common mistakes

**A preferred value of pure `vw`.** Text zoom stops working. Always include a
`rem` term.

**Fluid body text.** The reader chose a default size; a heading can scale, but
the paragraph they are reading should respect it.

**Bounds that never engage.** `clamp(16px, 2vw, 400px)` has a ceiling nothing
will reach, so it is really just a minimum. Check that both bounds are
plausible at the widths your readers use.

**Using `clamp` where `min` or `max` would do.** If there is only one bound,
`min()` or `max()` says so more clearly.

## Practice

**What does `clamp()` return when the minimum is larger than the maximum?**
Predict whether it is an error, the minimum or the maximum.

```html index.html
<style>
  body { margin: 0; }
  .backwards { font-size: clamp(40px, 2vw, 20px); }
  .sane { font-size: clamp(20px, 2vw, 40px); }
</style>
<p class="backwards" data-label="clamp(40px, 2vw, 20px) - bounds reversed" data-measure="font-size"></p>
<p class="sane" data-label="clamp(20px, 2vw, 40px)" data-measure="font-size"></p>
```

```output
element                                  | property  | value
-----------------------------------------+-----------+------
clamp(40px, 2vw, 20px) - bounds reversed | font-size | 40px
clamp(20px, 2vw, 40px)                   | font-size | 24px
```

Not an error: the **minimum wins**, and the result is 40px even though the
maximum says 20px. `clamp(a, b, c)` is defined as `max(a, min(b, c))`, so the
inner `min` yields 20px and the outer `max` then raises it back to 40px. The
minimum always takes precedence when the bounds are reversed.

This is worth knowing because reversed bounds are easy to produce with custom
properties and the result looks deliberate. Nothing warns you; the type is
simply always at the floor.
