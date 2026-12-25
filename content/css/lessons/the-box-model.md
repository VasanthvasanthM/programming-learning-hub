---
title: The box model, measured
description: Content, padding, border and margin with the real numbers. Why percentage padding uses the width even vertically, and where a child's margin escapes to.
kind: lesson
track: css
block: B · Boxes, units and values
order: 7
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Every element is a content box wrapped in padding, then a border, then margin. Padding and border add to the space the element takes up unless box-sizing says otherwise, and margin sits outside the element entirely — which is why margins collapse and padding never does.
faq:
  - question: Why is percentage padding so big on the top and bottom?
    answer: Because a percentage padding or margin always resolves against the container's width, in every direction. That is what made the old padding-top aspect-ratio trick work.
  - question: Why does my child's top margin push the parent down?
    answer: The margins collapsed. With nothing in between — no padding, no border, no new formatting context — the child's top margin becomes the parent's.
  - question: Do margins collapse in flexbox and grid?
    answer: No. Collapsing only happens in normal flow, which is one of the quieter reasons modern layouts feel more predictable.
  - question: Do two touching margins add up?
    answer: No, the bigger one wins. 30px below one element and 20px above the next gives a 30px gap, not 50px.
---

Four boxes, one inside the next: content, padding, border, margin. Here they
are with real numbers.

On this page you will learn:

- which of the five widths an element reports answers which question
- why a percentage padding uses the width even on the top and bottom
- when two touching margins collapse into one, and when they do not
- how a child's margin escapes its parent, and the one pixel that stops it

:::syntax
```css
.box {
  width: 300px;                    /* the content box, by default */
  padding: 20px;                   /* inside the background */
  border: 5px solid black;         /* at the edge of the background */
  margin: 10px;                    /* outside the element, belonging to nobody */
}
```

Four boxes, one inside the next. Only the outer one is not part of the element's size.
:::

| What you want to know | Read | On the example below |
| --- | --- | --- |
| What did I declare? | `width` | 300px |
| How wide is the content plus padding? | `clientWidth` | 340px |
| How much room does it take up? | `offsetWidth` | 350px |
| Where is its border box on screen? | `getBoundingClientRect()` | 350px wide, left edge at 10px |
| Does margin count towards any of these? | — | **No.** Never. |

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 300px;
    height: 100px;
    padding: 20px;
    border: 5px solid rgb(0, 0, 0);
    margin: 10px;
    background-color: #90caf9;
  }
  .content {
    height: 100%;
    background-color: #1565c0;
    color: #ffffff;
    font-size: 13px;
    text-align: center;
    line-height: 100px;
  }
</style>
<div class="box" data-measure="width,client.width,offset.width,rect.width,box-sizing,rect.left">
  <div class="content">content box, 300 × 100</div>
</div>
```

```output
element | property     | value
--------+--------------+------------
div.box | width        | 300px
div.box | client.width | 340px
div.box | offset.width | 350px
div.box | rect.width   | 350px
div.box | box-sizing   | content-box
div.box | rect.left    | 10px
```

Dark blue is the content box. Pale blue around it is the 20px padding. The
black ring is the border, and the white strip outside that is the margin.

Five widths for one element, each answering a different question:

- **`width: 300px`** — the content box, which is what you declared.
- **`client.width: 340px`** — content plus padding (300 + 20 + 20).
- **`offset.width: 350px`** — plus the borders. This is the room it takes up.
- **`rect.left: 10px`** — the margin sits outside all of it and pushes the
  border box across.

Margin is never part of the element's size. That one fact explains why
`width: 100%` plus a margin overflows its container, and why padding and
border do not.

## Percentage padding always uses the width

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .outer { width: 400px; background-color: #ef6c00; }
  .inner { padding: 10%; }
  .fill { background-color: #ffffff; color: #333333; font-size: 13px; text-align: center; padding: 10px 0; }
</style>
<div class="outer">
  <div class="inner" data-measure="padding-top,padding-right,padding-bottom,padding-left">
    <div class="fill">10% padding on all four sides</div>
  </div>
</div>
```

```output
element   | property       | value
----------+----------------+------
div.inner | padding-top    | 40px
div.inner | padding-right  | 40px
div.inner | padding-bottom | 40px
div.inner | padding-left   | 40px
```

All four are 40px — top and bottom included, and those are 10% of the
**width**, not of any height. You can see it: the orange band above the white
strip is as thick as the bands at the sides.

That is the specified behaviour, and it is what made the old
`padding-top: 56.25%` trick produce a 16/9 box before `aspect-ratio` existed.

The reason is circularity. A parent's height usually depends on its children,
so resolving a child's vertical padding against the parent's height would
define it in terms of itself. Width is settled first in normal flow, so width
is what gets used.

## Margins collapse, padding does not

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box { height: 40px; color: #ffffff; font-size: 13px; line-height: 40px; text-align: center; width: 260px; }
  .first { margin-bottom: 30px; background-color: #1565c0; }
  .second { margin-top: 20px; background-color: #00897b; }
</style>
<div class="box first" data-label="first box, margin-bottom 30" data-measure="rect.bottom">margin-bottom: 30px</div>
<div class="box second" data-label="second box, margin-top 20" data-measure="rect.top">margin-top: 20px</div>
```

```output
element                     | property    | value
----------------------------+-------------+------
first box, margin-bottom 30 | rect.bottom | 40px
second box, margin-top 20   | rect.top    | 70px
```

The first box ends at 40px and the second starts at 70px, so the gap is
**30px** — the bigger of the two margins, not 50px.

Touching vertical margins in normal flow collapse into one.

**When margins collapse, and when they do not.**

| Situation | Collapse? | Result |
| --- | --- | --- |
| Two touching vertical margins in normal flow | Yes | the larger wins — 30px and 20px give 30px, not 50px |
| Two touching **horizontal** margins | No | they add up, always |
| Parent and first child's top margins, nothing between | Yes | the child's margin becomes the parent's and pushes the parent down |
| The same, with 1px of padding or a border between | No | the margin stays inside, as you expected |
| Inside a flex container | No | margins add up, in both directions |
| Inside a grid container | No | same — this is why `gap` exists |
| An element with `overflow: hidden` or `auto` | No | a new block formatting context stops it |
| An absolutely positioned or floated element | No | it is out of flow |

:::tip
Every "no" row is a way to stop a collapse, but the one worth reaching for is
none of them: set child margins to zero and let the container own the spacing
with `gap`. Space the container owns never collapses, never doubles and never
escapes.
:::

## A child's margin can escape its parent

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .parent { background-color: #ef6c00; width: 300px; }
  .kid { height: 40px; margin-top: 30px; background-color: #1565c0; color: #ffffff; font-size: 13px; line-height: 40px; text-align: center; }
  .padded { padding-top: 1px; }
  .flexed { display: flex; flex-direction: column; }
</style>
<div class="parent" data-label="plain parent" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top">child, margin-top 30</div>
</div>
<div class="parent padded" data-label="parent with 1px of padding" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top">child, margin-top 30</div>
</div>
<div class="parent flexed" data-label="flex parent" data-measure="rect.top,rect.height">
  <div class="kid" data-label="its child" data-measure="rect.top">child, margin-top 30</div>
</div>
```

```output
element                    | property    | value
---------------------------+-------------+------
plain parent               | rect.top    | 30px
plain parent               | rect.height | 40px
its child                  | rect.top    | 30px
parent with 1px of padding | rect.top    | 70px
parent with 1px of padding | rect.height | 71px
its child                  | rect.top    | 101px
flex parent                | rect.top    | 141px
flex parent                | rect.height | 70px
its child                  | rect.top    | 171px
```

Three orange parents, each with the same blue child inside.

The **first** shows no orange above the child at all, and it is 40px tall —
the child's height alone. The child's 30px top margin collapsed *through* the
parent and became the parent's own margin, pushing the parent down instead of
the child in.

The **second** has a one-pixel strip of padding, and suddenly there is 30px of
orange above the child. That single pixel stopped the collapse, because now
something sits between the two top edges.

The **third** is a flex container, and the child is 30px inside it. Margins
never collapse in flex layout.

## Why it works

Four boxes because the four jobs are genuinely different. Content is the
element. Padding is space *inside* the background. Border sits at the edge of
the background. Margin is space *outside* the element, belonging to nobody.

That last point is the whole of margin collapsing. A margin is not part of any
element, so when two of them meet there is no way to say whose it is. The
choice is between adding them — so a 30px separation becomes 60px as soon as
both sides ask for it — or taking the bigger. Taking the bigger is what makes
a document of headings and paragraphs look evenly spaced.

Collapsing *through* a parent is the same logic. If nothing separates the
parent's top edge from the child's, the two edges are in the same place, and a
margin there cannot belong to one and not the other. A pixel of padding
separates them and the question disappears.

Flex and grid containers lay their children out themselves, so there is
nothing for a margin to collapse with. That is why `gap` is such a relief: it
is space the *container* owns, so it never collapses, never doubles and never
escapes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `width: 100%` plus padding | The element is wider than its container and overflows | `box-sizing: border-box` pulls the padding inside the declared width |
| `width: 100%` plus a margin | Still overflows, by exactly the margin — `border-box` cannot help, because margin is outside the element | Drop the width, put the padding on the parent and let the child be `width: auto` |
| Expecting percentage vertical padding to use the height | `padding: 10%` on a 400px-wide parent gives 40px top and bottom, however tall it is | It uses the **width**, always; that is what made the old `padding-top: 56.25%` aspect-ratio trick work |
| Fighting a collapsing margin with more margin | The bigger one still wins, so nothing changes until you double it | Add padding, a border or a new formatting context — or use `gap` and leave child margins at zero |
| Assuming touching margins add up | 30px below one element and 20px above the next gives a 30px gap | The larger wins in normal flow; they do add up in flex and grid |
| Putting margins on children inside a flex column | They add to `gap` instead of collapsing, so the spacing is the sum | Pick one mechanism — `gap` on the container is the one that scales |

## Practice

**Two boxes with 30px and 20px margins, inside a flex column with no gap —
how big is the gap?** Guess first; flex changes the answer.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .col { display: flex; flex-direction: column; background-color: #f1f3f6; width: 260px; }
  .box { height: 40px; color: #ffffff; font-size: 13px; line-height: 40px; text-align: center; }
  .first { margin-bottom: 30px; background-color: #1565c0; }
  .second { margin-top: 20px; background-color: #00897b; }
</style>
<div class="col">
  <div class="box first" data-label="first box" data-measure="rect.bottom">margin-bottom: 30px</div>
  <div class="box second" data-label="second box" data-measure="rect.top">margin-top: 20px</div>
</div>
```

```output
element    | property    | value
-----------+-------------+------
first box  | rect.bottom | 40px
second box | rect.top    | 90px
```

50px, not 30px. The margins did not collapse, because collapsing only happens
in normal flow. Inside a flex container they add up exactly as a beginner
would expect — and exactly unlike the same markup in flow.

Both results are correct. The difference is which layout mode the parent is
in, and it is the best argument there is for using `gap` and leaving child
margins at zero.

:::keypoints
- Four boxes, one inside the next: content, padding, border, margin.
- Padding and border add to the space an element takes up, unless `box-sizing: border-box` says otherwise.
- Margin sits outside the element entirely and is never part of its size — which is the whole of margin collapsing.
- A percentage padding or margin resolves against the containing block's **width**, in every direction.
- Touching vertical margins in normal flow collapse to the larger of the two; in flex and grid they never collapse.
- A child's top margin escapes a parent that has no padding, border or new formatting context between them.
:::
