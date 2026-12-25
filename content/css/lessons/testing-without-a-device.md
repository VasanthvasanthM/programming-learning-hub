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

Most responsive bugs are not subtle. Nearly all of them are found by putting
the layout in a condition the developer never sits in.

Four conditions cover the majority, and the first is mechanical enough to
automate.

On this page you will learn:

- the four conditions that find most responsive breakage, none needing a device
- the one check worth wiring into a build, and the exact comparison it makes
- why page zoom is the wrong way to test text scaling
- what `overflow-x: hidden` conceals rather than fixes

:::syntax
```js
// The one check a machine can run, on the document and on each container
const overflowing = el.scrollWidth > el.clientWidth;
```

The scroll size never reports less than the box, so the test is always "greater
than".
:::

| Check | What it finds | Can a machine run it? |
| --- | --- | --- |
| Squeeze to about **320px** | fixed minimums that no longer fit — a 360px grid track, a six-column table, an icon beside a long label | **yes** — compare `scrollWidth` with `clientWidth` |
| Paste a **long unbroken word** | a 40-character email address or a compound noun setting the minimum content width of its box | partly — the element case, yes; the text case needs a real font |
| Raise the **default font size** to 200% | fixed-height buttons whose text no longer fits, and `vw`-only headings that refuse to grow | no |
| Turn on **reduced motion** | anything that still slides across the screen | no |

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
measurement says so. A `client.width` of 320px against a `scroll.width` of
408px — the 400px of tracks plus their 8px of padding — and `overflowing: yes`.

That comparison is the whole check. Any element whose `scrollWidth` exceeds its
`clientWidth` is producing a sideways scrollbar — the most common responsive
defect there is.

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

Both still overflow, and that is the point. `overflow-wrap: break-word` breaks
**text**, and nothing else. A fixed-width child is not text and will not break.

The real long-word case is text: a 40-character support email, a German compound
noun. `overflow-wrap` does fix those.

The element case is measured here instead, because how far a *word* overflows
depends on the installed font.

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

A track minimum larger than the screen is the single most common cause of a
sideways scrollbar on a phone. It is also invisible on a desktop.

At 320px the first grid still wants its 360px track and overflows. The
`min(360px, 100%)` version drops to 320px and does not.

The number in the minimum is the whole story. A 300px minimum would have fitted
inside 320px; 360px does not.

## The two checks a machine cannot do for you

**Text zoom.** Raise the browser's *default font size* to around 200% and read
the page. Not page zoom — that hides the bug, for the reason below.

What this exposes is a fixed-height button whose text no longer fits. Or a
`vw`-only heading that refuses to grow at all.

**Reduced motion.** Turn on the operating system's reduce-motion setting and
reload. Every transition and animation should stop or become instantaneous.
Anything still sliding is a bug for readers who get motion sickness from it. The
gate is `@media (prefers-reduced-motion: reduce)`, measured in [keyframe
animations](/css/animations/).

## Why it works

Each of these conditions is a *boundary*, and bugs live at boundaries.

| Condition | The boundary it probes |
| --- | --- |
| ~**320px** | the narrowest screen still in use. A fixed minimum — a 300px track, a 44px icon beside a 280px label, a six-column table — stops fitting here first. Testing at 1440px finds none of it |
| A **long unbroken word** | real content. Readers paste URLs, names run to 30 characters, and a translated string is reliably longer than the English it replaced |
| **200% text** | the reader. A design is built at the developer's font size, and a meaningful share of readers have raised theirs |
| **Reduced motion** | the vestibular boundary — the only one of the four where getting it wrong can make somebody physically unwell |

An unbreakable string sets the minimum content width of its box. That minimum
propagates outwards through every `auto` and `min-content` size until something
overflows.

Page zoom is the wrong test for a mechanical reason. It multiplies the `px` and
the `rem` together, so their ratio never changes. A larger default font size
changes only the `rem`. Any layout mixing fixed and relative units breaks on the
second and survives the first.

None of the four needs a device, a lab or a service. Each needs you to leave the
comfortable case on purpose.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Testing at 375px and stopping | The defects appear at about 320px, which is where fixed minimums first stop fitting | Squeeze to ~320px of usable width — a small phone with the browser chrome taken off |
| Using page zoom to test text scaling | It scales `px` and `rem` together, so their ratio never changes and the bug is hidden | Raise the browser's default font size instead — that is what a reader with low vision actually sets |
| Assuming `overflow-wrap: break-word` fixes every overflow | It breaks **text**, and nothing else. A fixed-width child is not text and will not break | Find the element that is too wide; `overflow-wrap` is for the long-URL case only |
| `overflow-x: hidden` to stop a sideways scrollbar | It conceals, it does not fix: the content is still laid out beyond the edge, still focusable, still read aloud — and the element is now a scroll container, so sticky descendants stop sticking | Find the element whose `scrollWidth` exceeds its `clientWidth` |
| Treating a device simulator as the device | It is a layout tool. Touch targets, real fonts, scrollbars and performance are not in it | Trust it about layout; verify the rest on hardware |
| A `minmax()` minimum larger than the narrowest screen | Invisible on a desktop, and the single most common cause of a sideways scrollbar on a phone | `minmax(min(360px, 100%), 1fr)` |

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

Concealed, not fixed, and the measurements say so twice.

The wrapper still reports a `scroll.width` of 400px against a `client.width` of
320px. Hiding the scrollbar did not make the content any narrower.

And the content has not moved. The second cell runs from 200px to **400px**,
eighty pixels past the wrapper, still laid out and still focusable. A reader can
land on something they cannot see and cannot scroll to.

There is a third cost. `overflow-x: hidden` makes the element a scroll
container, so any `position: sticky` descendant stops sticking. That is
measured in [overflow and scrolling](/css/overflow-and-scrolling/).

:::keypoints
- Four conditions find most responsive breakage, and none of them needs a device: 320px, a long word, 200% text, reduced motion.
- `scrollWidth > clientWidth` is the one check worth automating — run it on the document and on every container.
- Bugs live at boundaries. 320px is the narrow boundary, a long unbroken word is the content boundary, text zoom is the reader boundary, reduced motion is the vestibular one.
- Page zoom is the wrong test: it preserves the ratio between `px` and `rem`, which is the ratio that breaks.
- `overflow-wrap: break-word` breaks text only. A wide element is not text.
- `overflow-x: hidden` hides the scrollbar, not the overflow — the content is still there, still focusable, still announced.
:::
