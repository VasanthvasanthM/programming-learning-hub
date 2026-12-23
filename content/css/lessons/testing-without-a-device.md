---
title: Testing responsive layouts without a device
description: The checks that find real breakage — the narrowest width, long unbroken words, text zoom and reduced motion — and which of them a machine can run for you.
kind: lesson
track: css
block: F · Responsive
order: 30
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Most responsive breakage is found by four checks that need no device: squeeze the layout to about 320px, put a long unbroken word in it, raise the text size to 200%, and turn on reduced motion. Each one is a condition a real reader arrives in, and each can be reproduced on a desktop.
faq:
  - question: What is the narrowest width worth testing?
    answer: Around 320px of usable width. That is a small phone with the browser chrome taken off, and it is the width at which fixed minimums and long words first overflow.
  - question: How do I test text zoom properly?
    answer: Increase the browser's default font size rather than using page zoom. Page zoom scales everything together and hides the bug; a larger default font size is what a reader with low vision actually sets.
  - question: Can overflow be detected automatically?
    answer: Yes, and it is the one check worth automating. Compare scrollWidth with clientWidth on the document and on each container; a difference is a horizontal scrollbar nobody wanted.
  - question: Does the device simulator in a browser tell the truth?
    answer: About layout, largely yes. About touch targets, fonts, scrollbars and performance, no — those depend on the real device, and the simulator is a layout tool rather than a substitute.
---

Most responsive bugs are not subtle, and nearly all of them are found by
putting the layout in a condition the developer never sits in. Four conditions
cover the majority, and the first one is mechanical enough to automate.

## The narrow test, which a machine can run

```html index.html
<style>
  body { margin: 0; }
  .phone { width: 320px; }
  .fine { padding: 8px; }
  .fine > div { height: 20px; }
  .broken { padding: 8px; display: grid; grid-template-columns: 200px 200px; }
  .broken > div { height: 20px; }
</style>
<div class="phone">
  <div class="fine" data-label="a layout that fits 320px" data-measure="client.width,scroll.width,overflowing">
    <div></div>
  </div>
</div>
<div class="phone">
  <div class="broken" data-label="two 200px columns in 320px" data-measure="client.width,scroll.width,overflowing">
    <div></div><div></div>
  </div>
</div>
```

```output
element                    | property     | value
---------------------------+--------------+------
a layout that fits 320px   | client.width | 320px
a layout that fits 320px   | scroll.width | 320px
a layout that fits 320px   | overflowing  | no
two 200px columns in 320px | client.width | 320px
two 200px columns in 320px | scroll.width | 408px
two 200px columns in 320px | overflowing  | yes
```

The second layout asks for 400px of columns inside a 320px box, and the
measurement says so: a `client.width` of 320px against a `scroll.width` of
408px — the 400px of tracks plus the 8px of padding they start after — and
`overflowing: yes`.

That comparison is the whole check, and it is worth wiring into a build. Any
element whose `scrollWidth` exceeds its `clientWidth` is producing a sideways
scrollbar, and a page that scrolls sideways on a phone is the most common
responsive defect there is.

## The long word test

```html index.html
<style>
  body { margin: 0; font-family: Arial; font-size: 16px; }
  .phone { width: 320px; }
  .card { padding: 8px; }
  .wrapped { overflow-wrap: break-word; }
  .block { display: block; width: 400px; height: 20px; }
</style>
<div class="phone">
  <div class="card" data-label="a 400px child, nothing to break" data-measure="scroll.width,overflowing">
    <span class="block"></span>
  </div>
</div>
<div class="phone">
  <div class="card wrapped" data-label="the same, with overflow-wrap" data-measure="scroll.width,overflowing">
    <span class="block"></span>
  </div>
</div>
```

```output
element                         | property     | value
--------------------------------+--------------+------
a 400px child, nothing to break | scroll.width | 408px
a 400px child, nothing to break | overflowing  | yes
the same, with overflow-wrap    | scroll.width | 408px
the same, with overflow-wrap    | overflowing  | yes
```

Both still overflow, which is the point worth making precisely:
`overflow-wrap: break-word` breaks **text**, and nothing else. A fixed-width
child is not text and will not break, so the declaration that fixes a long URL
does nothing for a wide element.

The real long-word case — a 40-character support email address, a German
compound noun, a minified token pasted into a comment — is text, and
`overflow-wrap: break-word` does fix it. This page measures the element case
rather than the text case on purpose: how far a word overflows depends on the
width of its glyphs, so the number would describe the installed font rather
than the CSS. The honest test for the text case is to paste a long word into
the real page and look.

## What a fixed minimum does at 320px

```html index.html
<style>
  body { margin: 0; }
  .phone { width: 320px; }
  .cards { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); }
  .safe { grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr)); }
  .cards > div { height: 20px; }
</style>
<div class="phone">
  <div class="cards" data-label="minmax(360px, 1fr) at 320px" data-measure="grid-template-columns,scroll.width,overflowing">
    <div></div><div></div>
  </div>
</div>
<div class="phone">
  <div class="cards safe" data-label="minmax(min(360px, 100%), 1fr)" data-measure="grid-template-columns,scroll.width,overflowing">
    <div></div><div></div>
  </div>
</div>
```

```output
element                       | property              | value
------------------------------+-----------------------+------
minmax(360px, 1fr) at 320px   | grid-template-columns | 360px
minmax(360px, 1fr) at 320px   | scroll.width          | 360px
minmax(360px, 1fr) at 320px   | overflowing           | yes
minmax(min(360px, 100%), 1fr) | grid-template-columns | 320px
minmax(min(360px, 100%), 1fr) | scroll.width          | 320px
minmax(min(360px, 100%), 1fr) | overflowing           | no
```

This is the single most common cause of a sideways scrollbar on a phone, and it
is invisible on a desktop: a grid whose track minimum is larger than a narrow
screen. At 320px the first grid still wants its 360px track and overflows; the
`min(360px, 100%)` version drops to 320px and does not.

The number in the minimum is the whole story, and it has to be compared against
the narrowest screen rather than guessed at. A 300px minimum would have been
fine here — it fits inside 320px — and 360px is not, which is exactly the kind
of boundary nobody finds by reasoning about it on a desktop.

## The two checks a machine cannot do for you

**Text zoom.** Raise the browser's *default font size* — not page zoom — to
around 200% and read the page. Page zoom scales everything proportionally and
hides the bug; a larger default font size changes `rem` and `em` while leaving
`px` alone, which is what exposes a fixed-height button with text that no
longer fits inside it, or a `vw`-only heading that refuses to grow at all.
This is a stated accessibility requirement rather than a nicety.

**Reduced motion.** Turn on the operating system's reduce-motion setting and
reload. Every transition and animation should either stop or become
instantaneous, and anything that still slides across the screen is a bug for
readers who get motion sickness from it. The gate is
`@media (prefers-reduced-motion: reduce)`, and it is measured in
[keyframe animations](/css/animations/).

Neither can be measured by this runner, and saying so is more useful than
pretending otherwise: a build check that silently does not test the thing is
worse than no check at all.

## Why it works

Each of these conditions is a *boundary*, and bugs live at boundaries.

320px is the narrow boundary. It is roughly the usable width of the smallest
phones still in use, and nearly every width-related defect appears there first,
because that is where a fixed minimum — a 300px grid track, a 44px icon beside
a 280px label, a table with six columns — stops fitting. Testing at 375px or
414px finds fewer of them, and testing at 1440px finds none.

The long word is the content boundary. Layout is usually built with
cooperative content, and real content is not cooperative: readers paste URLs,
names have 30 characters, and a translated string is reliably longer than the
English it replaced. An unbreakable string sets the minimum content width of
its box, which propagates outwards through every `auto` and `min-content` size
until something overflows.

Text zoom is the reader boundary. A design is built at the developer's font
size, and a meaningful share of readers have raised theirs. The reason page
zoom is the wrong test is mechanical: page zoom multiplies the `px` and the
`rem` together so their ratio never changes, while a larger default font size
changes only the `rem`. Any layout mixing fixed and relative units breaks on
the second and survives the first.

Reduced motion is the vestibular boundary, and the only one of the four where
getting it wrong can make somebody physically unwell.

The pattern worth taking away is that none of these requires a device, a lab
or a service. They require deliberately leaving the comfortable case — which
is also the argument for measuring layouts rather than looking at them, since
the comfortable case is the one you are looking at.

## Common mistakes

**Testing at 375px and stopping.** The defects appear at about 320px, where
fixed minimums stop fitting.

**Using page zoom to test text scaling.** It scales everything together and
hides exactly the bug you were looking for.

**Assuming `overflow-wrap` fixes every overflow.** It breaks text. A wide
element is not text.

**Treating a device simulator as the device.** It is a layout tool. Touch
targets, real fonts, scrollbars and performance are not in it.

## Practice

**Does `overflow-x: hidden` fix a sideways scrollbar?** Predict both what the
reader sees and what the scrollWidth check reports afterwards.

```html index.html
<style>
  body { margin: 0; }
  .phone { width: 320px; overflow-x: hidden; }
  .inner { display: grid; grid-template-columns: 200px 200px; }
  .inner > div { height: 20px; }
</style>
<div class="phone" data-label="wrapper with overflow-x: hidden" data-measure="client.width,scroll.width,overflowing">
  <div class="inner" data-label="the 400px grid inside it" data-measure="rect.width">
    <div data-label="its first cell" data-measure="rect.left,rect.right"></div>
    <div data-label="its second cell" data-measure="rect.left,rect.right"></div>
  </div>
</div>
```

```output
element                         | property     | value
--------------------------------+--------------+------
wrapper with overflow-x: hidden | client.width | 320px
wrapper with overflow-x: hidden | scroll.width | 400px
wrapper with overflow-x: hidden | overflowing  | yes
the 400px grid inside it        | rect.width   | 320px
its first cell                  | rect.left    | 0px
its first cell                  | rect.right   | 200px
its second cell                 | rect.left    | 200px
its second cell                 | rect.right   | 400px
```

Concealed, not fixed, and the measurements say so in two ways.

The wrapper still reports a `scroll.width` of 400px against a `client.width` of
320px, and `overflowing: yes`. Hiding the scrollbar did not make the content
narrower — the check from the top of this page still finds it, which is exactly
why that check is worth running even on a page that looks fine.

And the content has not moved. Read the two cells: the second runs from 200px
to **400px**, eighty pixels beyond the wrapper. It is still laid out, still
focusable by keyboard and still read by a screen reader, so a reader can land
on something they cannot see and cannot scroll to.

There is a third cost. `overflow-x: hidden` makes the element a scroll
container, which stops any `position: sticky` descendant from sticking to the
page — the behaviour measured in
[overflow and scrolling](/css/overflow-and-scrolling/). It is a way of not
seeing the bug rather than a way of not having it, and the right fix is always
to find the element that is too wide.
