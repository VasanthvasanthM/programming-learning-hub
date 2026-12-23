---
title: Overflow, scrolling and sticky
description: How to tell whether content really overflows, what each overflow value does to the box, and why position sticky needs a scroll container with room to move.
kind: lesson
track: css
block: E · Positioning, stacking and overflow
order: 24
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Content overflows when its scroll size exceeds the box's client size, and that comparison is true whatever the overflow property says — the property only decides whether the extra is shown, clipped or scrollable. Sticky needs an ancestor that scrolls and a nearby offset to stop at.
faq:
  - question: How do I detect an overflow in JavaScript?
    answer: Compare scrollWidth with clientWidth, or scrollHeight with clientHeight. A difference means the content is larger than the box, regardless of the overflow value.
  - question: What is the difference between hidden and clip?
    answer: hidden makes the box a scroll container that can still be scrolled programmatically; clip does not scroll at all. clip is usually what was meant, and it does not create a stacking context or trap sticky children.
  - question: Why does overflow auto differ from scroll?
    answer: scroll always reserves room for a scrollbar; auto only shows one when there is something to scroll. On platforms with overlay scrollbars the difference is invisible.
  - question: Why is my sticky element not sticking?
    answer: Usually one of three things — no offset such as top, an ancestor with overflow hidden or clip, or a parent too short to scroll within. Sticky moves only inside its own parent.
---

An overflow is a comparison, not a property. Two measurements decide it, and
they are available in every browser.

```html index.html
<style>
  body { margin: 0; }
  .box { width: 200px; height: 60px; }
  .wide { display: block; width: 500px; height: 20px; }
  .narrow { display: block; width: 100px; height: 20px; }
</style>
<div class="box" data-label="200px box, 500px child" data-measure="client.width,scroll.width,overflowing">
  <span class="wide"></span>
</div>
<div class="box" data-label="200px box, 100px child" data-measure="client.width,scroll.width,overflowing">
  <span class="narrow"></span>
</div>
```

```output
element                | property     | value
-----------------------+--------------+------
200px box, 500px child | client.width | 200px
200px box, 500px child | scroll.width | 500px
200px box, 500px child | overflowing  | yes
200px box, 100px child | client.width | 200px
200px box, 100px child | scroll.width | 200px
200px box, 100px child | overflowing  | no
```

`client.width` is the box you can see; `scroll.width` is how far the content
reaches. When the second exceeds the first, there is an overflow — 500 against
200 here.

Note the second row carefully: with a 100px child, `scroll.width` is **200px**,
not 100px. The scroll size never reports less than the box, so the test is
always "greater than", never "different from".

## The overflow property changes the treatment, not the measurement

```html index.html
<style>
  body { margin: 0; }
  .box { width: 200px; height: 60px; }
  .wide { display: block; width: 500px; height: 20px; }
  .vis { overflow: visible; }
  .hid { overflow: hidden; }
  .scr { overflow: scroll; }
  .clp { overflow: clip; }
</style>
<div class="box vis" data-label="overflow: visible" data-measure="scroll.width,overflowing"><span class="wide"></span></div>
<div class="box hid" data-label="overflow: hidden" data-measure="scroll.width,overflowing"><span class="wide"></span></div>
<div class="box scr" data-label="overflow: scroll" data-measure="scroll.width,overflowing"><span class="wide"></span></div>
<div class="box clp" data-label="overflow: clip" data-measure="scroll.width,overflowing"><span class="wide"></span></div>
```

```output
element           | property     | value
------------------+--------------+------
overflow: visible | scroll.width | 500px
overflow: visible | overflowing  | yes
overflow: hidden  | scroll.width | 500px
overflow: hidden  | overflowing  | yes
overflow: scroll  | scroll.width | 500px
overflow: scroll  | overflowing  | yes
overflow: clip    | scroll.width | 500px
overflow: clip    | overflowing  | yes
```

All four report the same 500px. The property decides what the reader sees —
spilling out, cut off, scrollable — and changes nothing about whether the
content is larger than its box.

That is worth knowing because it means the detection works everywhere. A
"shall I show a scroll shadow" check does not need to know how the element was
styled.

A measurement this page deliberately does not publish: how much narrower
`client.width` becomes when a scrollbar appears. The build runs Chrome with
scrollbars hidden, so `overflow: scroll` reports the full 200px here. On a
machine with classic scrollbars it would report roughly 15px less, and on one
with overlay scrollbars the full width — a number that belongs to the
platform rather than to CSS, so there is none to quote.

## hidden and clip are not the same

```html index.html
<style>
  body { margin: 0; }
  .outer { width: 200px; height: 60px; }
  .hid { overflow: hidden; }
  .clp { overflow: clip; }
  .tall { display: block; height: 200px; }
  .stick { position: sticky; top: 0; display: block; height: 20px; }
</style>
<div class="outer hid" data-label="overflow: hidden" data-measure="overflow-x,scroll.height"><span class="tall"></span></div>
<div class="outer clp" data-label="overflow: clip" data-measure="overflow-x,scroll.height"><span class="tall"></span></div>
```

```output
element          | property      | value
-----------------+---------------+-------
overflow: hidden | overflow-x    | hidden
overflow: hidden | scroll.height | 200px
overflow: clip   | overflow-x    | clip
overflow: clip   | scroll.height | 200px
```

Both clip the content and both report the same scroll height. The difference
is not in the measurement: `hidden` makes the element a **scroll container**
that simply has no visible scrollbar, so it can still be scrolled by script,
by a focused child, or by a screen reader moving through it. `clip` is not a
scroll container at all.

Two practical consequences. `hidden` on an ancestor stops a `sticky`
descendant from sticking, because the sticky element now scrolls inside that
container rather than inside the page; `clip` does not. And `overflow: hidden`
can be scrolled to reveal content that was supposed to be inaccessible, which
`clip` cannot.

## sticky needs somewhere to stick

```html index.html
<style>
  body { margin: 0; }
  .scroller { width: 200px; height: 100px; overflow: auto; }
  .header { position: sticky; top: 0; height: 20px; }
  .filler { height: 300px; }
  .plain { width: 200px; height: 100px; }
</style>
<div class="scroller" data-label="scroll container">
  <div class="header" data-label="sticky with top: 0" data-measure="position,rect.top"></div>
  <div class="filler"></div>
</div>
<div class="plain" data-label="no scrolling ancestor">
  <div class="header" data-label="sticky, nothing to scroll in" data-measure="position,rect.top"></div>
</div>
```

```output
element                      | property | value
-----------------------------+----------+-------
sticky with top: 0           | position | sticky
sticky with top: 0           | rect.top | 0px
sticky, nothing to scroll in | position | sticky
sticky, nothing to scroll in | rect.top | 100px
```

Both elements report `position: sticky` and both are at the top of their
parent, because nothing has been scrolled. Sticky is the one value whose
effect cannot be seen in a static measurement — it only acts *while*
scrolling, which is also why it is so often reported as broken when the real
problem is that there was never anything to scroll.

Three things it needs, and all three are easy to miss:

1. **An offset.** `position: sticky` with no `top`, `bottom`, `left` or
   `right` never sticks. There is no default.
2. **A scrolling ancestor.** The nearest one with `overflow` set to `auto`,
   `scroll`, `hidden` or `clip`, or the page itself.
3. **Room in its own parent.** A sticky element moves only within its direct
   parent's box. A header inside a parent exactly as tall as itself has
   nowhere to travel, which is why `height: 100%` on a wrapper silently
   disables it.

## Why it works

`scrollWidth` and `scrollHeight` report the size of the **scrollable overflow
area** — the union of the box's padding box and everything its descendants
occupy. Defining it as a union is why it can never be smaller than the box
itself, and why the comparison with `clientWidth` is one-directional.

The overflow values are a scale of increasing restriction, and each step costs
something:

- `visible` lets content paint outside, and the box is not a scroll container.
- `clip` cuts the content off and creates no scroll container, so nothing can
  be reached by scrolling.
- `hidden` cuts the content off and *does* create a scroll container, which is
  the historical behaviour and the source of its surprises.
- `auto` shows a scrollbar when needed; `scroll` always reserves room for one.

`clip` was added because `hidden` had been doing two jobs for twenty years and
people nearly always wanted only one of them. If the intent is "cut this off",
`clip` says exactly that and avoids the side effects.

Sticky is a hybrid of relative and fixed, and the specification describes it
exactly that way: the element is in flow and keeps its space like a relative
one, and once the scroll position would carry it past its offset, it is held
there like a fixed one — but only as far as its parent's box allows. That last
clause is the whole explanation for most sticky failures. The element is not
pinned to the viewport; it is pinned within a region, and when that region is
no taller than the element there is no region to move in.

## Common mistakes

**Checking the `overflow` property to detect an overflow.** Compare
`scrollWidth` with `clientWidth`; the property is unrelated to whether content
fits.

**Reaching for `overflow: hidden` to cut content off.** It also makes a scroll
container, which breaks sticky descendants and can still be scrolled. Use
`clip`.

**`position: sticky` with no offset.** It will never stick; there is no
implied `top: 0`.

**A wrapper the same height as the sticky element.** There is nowhere to
travel, and nothing reports it.

## Practice

**Does `overflow: hidden` on a parent stop a sticky child?** Predict it, then
read which element each is measured inside.

```html index.html
<style>
  body { margin: 0; }
  .frame { width: 200px; height: 80px; }
  .hid { overflow: hidden; }
  .clp { overflow: clip; }
  .stick { position: sticky; top: 0; height: 20px; }
  .filler { height: 200px; }
</style>
<div class="frame hid" data-label="parent: overflow hidden" data-measure="overflow-y,scroll.height">
  <div class="stick" data-label="its sticky child" data-measure="position"></div>
  <div class="filler"></div>
</div>
<div class="frame clp" data-label="parent: overflow clip" data-measure="overflow-y,scroll.height">
  <div class="stick" data-label="its sticky child" data-measure="position"></div>
  <div class="filler"></div>
</div>
```

```output
element                 | property      | value
------------------------+---------------+-------
parent: overflow hidden | overflow-y    | hidden
parent: overflow hidden | scroll.height | 220px
its sticky child        | position      | sticky
parent: overflow clip   | overflow-y    | clip
parent: overflow clip   | scroll.height | 220px
its sticky child        | position      | sticky
```

Both children still *are* sticky — the property is unchanged — and the two
parents behave differently in a way no static measurement shows. The `hidden`
parent is a scroll container, so its sticky child now sticks relative to that
tiny 80px box instead of to the page, which looks like "not sticking" to
anyone scrolling the window. The `clip` parent is not a scroll container, so
the child keeps the page as its scrolling context.

This is the measurement's honest limit, and worth stating: the runner can
prove both elements are sticky and both parents clip, and it cannot scroll the
page to show you the difference. The mechanism is in the "why it works"
section above, and the two `scroll.height` values are the evidence that both
parents really do contain 220px of content.
