---
title: Transitions, and what they can animate
description: A transition interpolates between two states when a property changes. Which properties can be interpolated, and why some transitions never run at all.
kind: lesson
track: css
block: G · Visual
order: 32
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A transition runs when a property's value changes and the browser knows how to interpolate between the old and new values. Both ends must be definite, which is why a transition to height auto or from display none does nothing at all.
faq:
  - question: Why does my transition to height auto not animate?
    answer: Because auto is not a number the browser can interpolate towards. Transition to a definite height, or use grid-template-rows from 0fr to 1fr, which does interpolate.
  - question: Why does nothing animate when I remove display none?
    answer: The element had no box, so there was no starting value to transition from. Modern CSS can do it with transition-behavior allow-discrete and a starting-style rule.
  - question: What does transition all cost?
    answer: More than it looks. It animates every property that changes, including ones changed by a class you did not expect, and it is a common cause of mysterious lag on hover.
  - question: Which properties are cheapest to animate?
    answer: transform and opacity, because they can be handled by the compositor without laying out or painting the page again.
---

A transition says: when this property changes, do not jump — take this long,
on this curve. The shorthand packs four things into one line, and the
longhands show exactly what it unpacked to.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .t { transition: opacity 300ms ease-in 100ms, transform 500ms; }
</style>
<div class="b t" data-label="transition: opacity 300ms ease-in 100ms, transform 500ms"
     data-measure="transition-property,transition-duration,transition-timing-function,transition-delay"></div>
```

```output
element                                                  | property                   | value
---------------------------------------------------------+----------------------------+-------------------
transition: opacity 300ms ease-in 100ms, transform 500ms | transition-property        | opacity, transform
transition: opacity 300ms ease-in 100ms, transform 500ms | transition-duration        | 0.3s, 0.5s
transition: opacity 300ms ease-in 100ms, transform 500ms | transition-timing-function | ease-in, ease
transition: opacity 300ms ease-in 100ms, transform 500ms | transition-delay           | 0.1s, 0s
```

Two properties, each with its own duration, curve and delay, and the longhands
line up positionally: `opacity` takes the 0.3s, the `ease-in` and the 0.1s
delay; `transform` takes 0.5s and falls back to the defaults, `ease` and no
delay.

That positional pairing is worth knowing, because it is how a list of four
properties and two durations goes wrong — the durations repeat cyclically, so
the third property quietly gets the first duration.

## Both ends have to be definite

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; }
  .to-auto { height: 0; transition: height 300ms; }
  .to-fixed { height: 0; transition: height 300ms; }
  .open-auto { height: auto; }
  .open-fixed { height: 120px; }
  .inner { display: block; height: 120px; }
</style>
<div class="b to-auto open-auto" data-label="height: auto, transition declared" data-measure="height,transition-property">
  <span class="inner"></span>
</div>
<div class="b to-fixed open-fixed" data-label="height: 120px, transition declared" data-measure="height,transition-property">
  <span class="inner"></span>
</div>
```

```output
element                            | property            | value
-----------------------------------+---------------------+-------
height: auto, transition declared  | height              | 120px
height: auto, transition declared  | transition-property | height
height: 120px, transition declared | height              | 120px
height: 120px, transition declared | transition-property | height
```

Both elements end up 120px tall and both declare a transition on `height`.
Only the second can ever animate, and the measurement cannot show that
difference — which is the honest limit here, because a transition is a thing
that happens *over time* in response to a change, and nothing on this page
changes.

What the measurement does give you is the two end states, and that is where
the problem lives: `auto` is not a number. The browser cannot interpolate
between `0` and `auto`, because `auto` has no value until layout runs. The
practical answers are to transition a definite height, to animate
`grid-template-rows` from `0fr` to `1fr` — which *is* interpolable — or to use
`max-height` with a value you know is large enough and accept the uneven
timing it produces.

## What a transition cannot start from

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .hidden { display: none; opacity: 0; transition: opacity 300ms; }
  .modern { display: none; opacity: 0; transition: opacity 300ms, display 300ms allow-discrete; }
</style>
<div class="b hidden" data-label="display: none, plain transition" data-measure="display,transition-property,transition-behavior"></div>
<div class="b modern" data-label="display: none, allow-discrete" data-measure="display,transition-property,transition-behavior"></div>
```

```output
element                         | property            | value
--------------------------------+---------------------+-----------------------
display: none, plain transition | display             | none
display: none, plain transition | transition-property | opacity
display: none, plain transition | transition-behavior | normal
display: none, allow-discrete   | display             | none
display: none, allow-discrete   | transition-property | opacity, display
display: none, allow-discrete   | transition-behavior | normal, allow-discrete
```

The second element declares `transition-behavior: allow-discrete`, which is
what makes a discrete property such as `display` participate in a transition at
all: the browser flips `display` at the appropriate end of the duration instead
of ignoring it, so the opacity has something to fade over.

Paired with `@starting-style`, which supplies the value to start *from* for an
element that has just appeared, this is what finally makes "fade in a newly
shown element" possible in CSS alone. Before it, the only reliable approach
was two frames of JavaScript.

## Why it works

A transition is a response to a *change*, which means the browser needs three
things: an old value, a new value, and a rule for the values in between.
Every behaviour on this page follows from one of those being missing.

**No old value** is the `display: none` case. An element with no box has no
computed `opacity` to start from, so there is nothing to interpolate. That is
what `@starting-style` provides.

**No rule for in-between values** is the `height: auto` case, and also every
discrete property — `display`, `visibility`, `position`. Interpolation needs
the values to be points on a line, and `auto` and `block` are not. Hence
`allow-discrete`, which does not interpolate them but does schedule the flip.

**No change** is the commonest of all, and the dullest: a transition declared
on an element whose property is set once never runs, because nothing ever
changed. A transition declared on the `:hover` rule rather than the base rule
is the usual version — the transition then exists only while hovering, so the
element eases in and snaps back.

The cost side is worth stating plainly. `transition: all` animates every
property that changes, including properties changed by unrelated classes added
later, and including expensive ones. Naming the properties is both faster and
more predictable. And of the properties worth animating, `transform` and
`opacity` are in a different class from the rest, because they can be done by
the compositor without laying out or repainting — which is the subject of
[what triggers layout, paint and composite](/css/layout-paint-composite/).

## Common mistakes

**Putting the transition on `:hover`.** It then only exists during hover, so
the element eases in and jumps back. Declare it on the base rule.

**Transitioning to `height: auto`.** Nothing happens. Use a definite height,
or `grid-template-rows: 0fr` to `1fr`.

**`transition: all`.** It animates things you did not intend, including
expensive properties, whenever any class changes.

**Mismatched list lengths.** Four properties and two durations means the
durations repeat, and the result is not what the line looks like it says.

## Practice

**What happens to a transition when the duration is left out?** Predict
whether it uses a default duration or does not run.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .no-time { transition-property: opacity; }
  .with-time { transition-property: opacity; transition-duration: 300ms; }
</style>
<div class="b no-time" data-label="property named, no duration" data-measure="transition-property,transition-duration"></div>
<div class="b with-time" data-label="property and duration" data-measure="transition-property,transition-duration"></div>
```

```output
element                     | property            | value
----------------------------+---------------------+--------
property named, no duration | transition-property | opacity
property named, no duration | transition-duration | 0s
property and duration       | transition-property | opacity
property and duration       | transition-duration | 0.3s
```

The duration defaults to **0s**, and a transition of zero seconds is a jump.
The property is named, the transition is technically configured, and nothing
will ever appear to animate.

This is why the shorthand is the safer way to write it: `transition: opacity
300ms` cannot forget the duration, while the longhands can and will, usually
when somebody adds `transition-property` to a rule that had the duration
somewhere else.
