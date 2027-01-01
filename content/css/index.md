---
title: Learn CSS, in order
description: Learn CSS from zero in a fixed order — 61 lessons where every width, every track size and every winning rule was measured in a real browser, not asserted.
kind: track
nav: CSS
slug: index
reviewed: 2026-12-21
---

Most CSS tutorials describe what a property does and then show a picture of
the result. The trouble with a picture is that you cannot check it, and CSS is
a language where the result is a *number* — this element is 333.328px wide,
that rule won, this track is 1fr of what is left.

Those numbers are what readers predict wrongly. So on this track they are
measured.

## How it works

Every example is rendered in headless Chrome when the page is built, and the
table underneath it is what the browser reported: computed styles, box
geometry, resolved grid tracks, which element is painted on top. The elements
being inspected say so in the markup you can read.

```html index.html
<style>
  .row { display: flex; width: 600px; }
  .a { flex: 1 1 0; }
  .b { flex: 2 1 0; }
</style>
<div class="row">
  <div class="a" data-measure="width"></div>
  <div class="b" data-measure="width"></div>
</div>
```

```output
element | property | value
--------+----------+------
div.a   | width    | 200px
div.b   | width    | 400px
```

Nobody typed 200 and 400 into that table. If a change to Chrome, to the
example, or to the measuring script moved those numbers, this page would stop
building until it was corrected.

The viewport is pinned at 1200 × 800 with the scrollbar hidden, so `vw`,
percentages and `auto-fit` resolve to the same values every time. Font size
and line height are fixed too — but widths that depend on the width of actual
letters are avoided on purpose, because a number that changes with the
installed font is a number this site will not publish.

## Start here

If CSS is new, start at **How CSS reaches the page** and work down. The blocks
assume the ones before them, and the cascade block in particular is what makes
everything after it predictable rather than mysterious.

If you write CSS already, the pages worth jumping to are the ones with a
number in them you have never actually checked: `flex-basis`, `minmax()`,
stacking contexts, and what `1em` resolves to in a given place.
