---
title: Overflow, scrolling and sticky
description: How to tell whether content really overflows, what each overflow value does to the box, and why position sticky needs a scroll container with room to move.
kind: lesson
track: css
block: G · Positioning, stacking and overflow
order: 46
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

On this page you will learn:

- how to tell whether content really overflows, in any browser
- what each `overflow` value does to the box, and what it costs
- why `hidden` and `clip` are not the same thing
- the three things `position: sticky` needs before it will stick

:::syntax
```css
.box { overflow: auto; }    /* a scrollbar only when there is something to scroll */
.box { overflow: clip; }    /* cut off, and NOT a scroll container */
.head { position: sticky; top: 0; }   /* the offset is required — there is no default */
```

An overflow is a comparison — `scrollWidth` against `clientWidth` — not a
property.
:::

| Value | Content outside the box | Is it a scroll container? | Scrollbar | Starts a stacking context |
| --- | --- | --- | --- | --- |
| `visible` (default) | painted, spilling out | no | none | no |
| `hidden` | cut off | **yes** — can still be scrolled by script or a focused child | none visible | yes |
| `clip` | cut off | **no** | none, ever | no |
| `auto` | scrollable | yes | only when needed | yes |
| `scroll` | scrollable | yes | always, with room reserved | yes |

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

`client.width` is the box you can see. `scroll.width` is how far the content
reaches. When the second exceeds the first there is an overflow — 500 against
200 here.

Read the second row carefully. With a 100px child, `scroll.width` is **200px**,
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

All four report the same 500px. The property decides what the reader sees:
spilling out, cut off, scrollable. It changes nothing about whether the content
is larger than its box.

So the detection works everywhere. A "shall I show a scroll shadow" check does
not need to know how the element was styled.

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

Both clip the content and both report the same scroll height. The difference is
not in the measurement.

`hidden` makes the element a **scroll container** that simply has no visible
scrollbar. It can still be scrolled by script, by a focused child, or by a
screen reader moving through it. `clip` is not a scroll container at all.

Two consequences follow. `hidden` on an ancestor stops a `sticky` descendant
from sticking: that descendant now scrolls inside the container, not the page.
And `hidden` can be scrolled to reveal content meant to be inaccessible.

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

Both elements report `position: sticky`. Both sit at the top of their parent,
because nothing has been scrolled.

Sticky is the one value whose effect cannot be seen in a static measurement: it
acts only *while* scrolling. That is why it is so often reported as broken when
nothing was ever scrollable.

**Why a sticky element is not sticking.** It needs all three:

| Requirement | Missing it looks like | Check |
| --- | --- | --- |
| An **offset** — `top`, `bottom`, `left` or `right` | nothing happens at all; there is no implied `top: 0` | is an offset declared? |
| A **scrolling ancestor** — the nearest with `overflow` set to `auto`, `scroll`, `hidden` or `clip`, or the page | it sticks to a tiny box instead of the window | walk up the tree looking for `overflow: hidden` |
| **Room in its own parent** | it sticks and immediately unsticks | is the parent taller than the sticky element? |

## Why it works

`scrollWidth` and `scrollHeight` report the **scrollable overflow area**. That
is the union of the padding box and everything the descendants occupy.

A union can never be smaller than the box itself. That is why the comparison
with `clientWidth` is one-directional.

`hidden` has done two jobs for twenty years, and people nearly always want only
one of them. `clip` was added for that. If the intent is "cut this off", `clip`
says exactly that.

Sticky is a hybrid of relative and fixed, and the specification describes it
that way. The element is in flow and keeps its space like a relative one. Once
the scroll position would carry it past its offset, it is held there like a
fixed one.

But only as far as its parent's box allows, and that clause explains most sticky
failures. The element is not pinned to the viewport; it is pinned within a
region. When that region is no taller than the element, there is no region to
move in.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Checking the `overflow` property to detect an overflow | The property is unrelated to whether content fits — all five values report the same scroll size | Compare `scrollWidth` with `clientWidth`, or `scrollHeight` with `clientHeight` |
| Testing for "different from" rather than "greater than" | The scroll size never reports less than the box, so a 100px child in a 200px box still reports 200px | The test is always `scrollWidth > clientWidth` |
| `overflow: hidden` to cut content off | It also makes a scroll container, which breaks sticky descendants and can still be scrolled to reach the hidden content | `overflow: clip` |
| `position: sticky` with no offset | It never sticks, and nothing reports why | Declare `top`, `bottom`, `left` or `right` |
| A wrapper exactly as tall as the sticky element | There is nowhere to travel, and nothing reports it | Let the parent be the region the element should move through |
| `overflow: hidden` on an ancestor of a sticky header | The header now sticks inside that box rather than inside the page | `clip`, or move the overflow somewhere else |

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

Both children still *are* sticky; the property is unchanged. The two parents
behave differently in a way no static measurement shows.

The `hidden` parent is a scroll container. Its sticky child now sticks relative
to that tiny 80px box instead of the page, which to anyone scrolling the window
looks like "not sticking".

The `clip` parent is not a scroll container, so the child keeps the page as its
scrolling context.

The runner can prove both elements are sticky and both parents clip. It cannot
scroll the page to show the difference. The two `scroll.height` values only
prove that both parents really contain 220px of content.

:::keypoints
- Content overflows when `scrollWidth` exceeds `clientWidth` — a comparison that holds whatever the `overflow` property says.
- The scroll size is the union of the padding box and everything inside it, so it can never be smaller than the box.
- `overflow` decides the treatment — spilling, clipped, or scrollable — and never the measurement.
- `hidden` makes the element a scroll container with no visible scrollbar; `clip` makes no scroll container at all.
- `clip` is almost always what "cut this off" meant, and it does not trap sticky descendants.
- Sticky needs an offset, a scrolling ancestor, and room inside its own parent. Missing any one of them is silent.
:::
