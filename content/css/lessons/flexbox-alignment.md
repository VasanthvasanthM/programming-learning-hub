---
title: Flexbox alignment and gap
description: justify-content, align-items, align-content and gap, with the pixel positions each produces. Why align-content does nothing until the container wraps.
kind: lesson
track: css
block: C · Normal flow and flexbox
order: 16
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: justify-content distributes leftover space along the main axis, align-items positions items across the cross axis, and align-content distributes the lines themselves and only does anything when the container wraps. gap adds space between items without touching the outside edges.
faq:
  - question: Why does align-content do nothing?
    answer: Because the container is not wrapping. With one flex line there is nothing to distribute, so align-content has no effect until flex-wrap is set to wrap and the items actually wrap.
  - question: What is the difference between space-around and space-evenly?
    answer: space-around gives each item a half-size gap at the ends, so the outer gaps are half the inner ones. space-evenly makes every gap the same, which is usually what people meant.
  - question: Should I use gap or margins?
    answer: gap, almost always. It only applies between items, so there is no trailing margin on the last one and nothing to strip with a last-child selector.
  - question: How does margin auto work in flexbox?
    answer: It absorbs free space before justify-content gets any, on either axis. margin-left auto on one item pushes it and everything after it to the end, which is how a navigation bar separates its last link.
---

Four properties place things in a flex container, and three of them are
routinely confused with each other. The positions make the difference plain.

On this page you will learn:

- what each `justify-content` keyword does to the gaps, with the pixel positions
- why `align-content` does nothing until the container wraps
- what `gap` does that a margin does not
- how one `auto` margin splits a navigation bar in two

:::syntax
```css
.container {
  display: flex;
  justify-content: space-between;  /* main axis: distribute free space  */
  align-items: center;             /* cross axis: place items in a line */
  align-content: center;           /* cross axis: place the LINES       */
  gap: 20px;                       /* between items, never at the edges */
}
```

Three alignment properties, each answering a different question. `gap` answers none of them.
:::

| Property | Applies to | Axis | Does nothing when |
| --- | --- | --- | --- |
| `justify-content` | all items at once | main | the items already fill the line |
| `align-items` | each item within its line | cross | — |
| `align-self` | **one** item, overriding `align-items` | cross | — |
| `align-content` | the **lines** within the container | cross | there is only one line, i.e. no `flex-wrap: wrap` |
| `gap` | the space between items | both | — |
| `margin: auto` | one item, before `justify-content` runs | either | there is no free space |

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; height: 40px; }
  .between { justify-content: space-between; }
  .around { justify-content: space-around; }
  .evenly { justify-content: space-evenly; }
  .item { width: 60px; height: 20px; }
</style>
<div class="row between">
  <div class="item" data-label="space-between: first" data-measure="rect.left"></div>
  <div class="item" data-label="space-between: second" data-measure="rect.left"></div>
</div>
<div class="row around">
  <div class="item" data-label="space-around: first" data-measure="rect.left"></div>
  <div class="item" data-label="space-around: second" data-measure="rect.left"></div>
</div>
<div class="row evenly">
  <div class="item" data-label="space-evenly: first" data-measure="rect.left"></div>
  <div class="item" data-label="space-evenly: second" data-measure="rect.left"></div>
</div>
```

```output
element               | property  | value
----------------------+-----------+----------
space-between: first  | rect.left | 0px
space-between: second | rect.left | 340px
space-around: first   | rect.left | 70px
space-around: second  | rect.left | 270px
space-evenly: first   | rect.left | 93.328px
space-evenly: second  | rect.left | 246.656px
```

Two 60px items in a 400px row leave 280px to distribute, and the three
keywords do it differently:

- **space-between** puts all 280px in the middle. First item at 0, second at
  340 — flush against both edges.
- **space-around** gives each item an equal share *around* it, so the outer
  gaps are half the inner one: 70px outside each end, 140px in the middle.
- **space-evenly** makes all three gaps equal: the first item starts at
  93.328px and the second at 246.656px, so each gap is 280 ÷ 3. Chrome lays
  out on a 1/64px grid, which is why it reports 93.328 rather than a
  recurring 93.333 — the leftover sixteenth of a pixel ends up in the last
  gap.

`space-around` is the one that looks wrong in a design and is hard to name. If
you want even spacing, `space-evenly` is the keyword.

**The distribution keywords, with two 60px items in a 400px row.**

| Keyword | First item at | Second item at | Gaps |
| --- | --- | --- | --- |
| `flex-start` (default) | 0px | 60px | all 280px left over at the end |
| `flex-end` | 280px | 340px | all 280px at the start |
| `center` | 140px | 200px | 140px at each end |
| `space-between` | 0px | 340px | all of it in the middle, flush at both edges |
| `space-around` | 70px | 270px | outer gaps are **half** the inner one |
| `space-evenly` | 93.3px | 246.7px | every gap identical — 280 ÷ 3 |

:::tip
`space-around` is the one that looks subtly wrong in a design and is hard to
name afterwards. If you want even spacing, the keyword is `space-evenly`.
:::

## align-content does nothing until the container wraps

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 200px; height: 200px; align-content: center; }
  .wrapping { flex-wrap: wrap; }
  .item { width: 80px; height: 30px; }
</style>
<div class="row" data-label="container A, no wrap" data-measure="rect.top">
  <div class="item" data-label="A: item 1" data-measure="rect.top"></div>
  <div class="item" data-label="A: item 2" data-measure="rect.top"></div>
</div>
<div class="row wrapping" data-label="container B, wrapping" data-measure="rect.top">
  <div class="item" data-label="B: item 1" data-measure="rect.top"></div>
  <div class="item" data-label="B: item 2" data-measure="rect.top"></div>
  <div class="item" data-label="B: item 3" data-measure="rect.top"></div>
</div>
```

```output
element               | property | value
----------------------+----------+------
container A, no wrap  | rect.top | 0px
A: item 1             | rect.top | 0px
A: item 2             | rect.top | 0px
container B, wrapping | rect.top | 200px
B: item 1             | rect.top | 270px
B: item 2             | rect.top | 270px
B: item 3             | rect.top | 300px
```

Every position here is measured from the top of the page, so subtract each
container's own top to read them. Container A starts at 0 and its items are
at 0 — `align-content: center` had **no effect at all**. A non-wrapping flex
container has exactly one line, and distributing one line along the cross axis
is meaningless.

Container B starts at 200 and holds two lines of 30px. Its first two items are
at 270 and its third at 300, which is 70px and 100px inside it: the two lines
together are 60px tall, and (200 − 60) ÷ 2 is exactly that 70px offset. The
same declaration that did nothing above now centres the lines as a group.

This is the most common "why is this property broken" in flexbox, and the
answer is always `flex-wrap`.

## gap applies between items, not around them

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; width: 400px; height: 40px; gap: 20px; }
  .margins { display: flex; width: 400px; height: 40px; }
  .margins > div { margin-right: 20px; }
  .item { width: 60px; height: 20px; }
</style>
<div class="row" data-label="gap: 20px">
  <div class="item" data-label="gap: first" data-measure="rect.left"></div>
  <div class="item" data-label="gap: second" data-measure="rect.left"></div>
  <div class="item" data-label="gap: third" data-measure="rect.left,rect.right,margin-right"></div>
</div>
<div class="margins" data-label="margin-right: 20px">
  <div class="item" data-label="margin: first" data-measure="rect.left"></div>
  <div class="item" data-label="margin: second" data-measure="rect.left"></div>
  <div class="item" data-label="margin: third" data-measure="rect.left,rect.right,margin-right"></div>
</div>
```

```output
element        | property     | value
---------------+--------------+------
gap: first     | rect.left    | 0px
gap: second    | rect.left    | 80px
gap: third     | rect.left    | 160px
gap: third     | rect.right   | 220px
gap: third     | margin-right | 0px
margin: first  | rect.left    | 0px
margin: second | rect.left    | 80px
margin: third  | rect.left    | 160px
margin: third  | rect.right   | 220px
margin: third  | margin-right | 20px
```

Both rows place their items in exactly the same positions — 0, 80, 160, each
ending at 220px. The difference is the last row of each half of the table: the
gap version reports `margin-right: 0px` on its final item, and the margin
version reports **20px**.

That 20px is invisible in this example and is not invisible in a real layout.
It pushes whatever comes after the row, it adds to the scrollable width of the
container, and removing it needs a `:last-child` rule somebody has to remember.
`gap` applies only between items, which is why it exists and why the
`> * + * { margin-left: ... }` pattern can be retired.

## An auto margin eats the free space first

```html index.html
<style>
  body { margin: 0; }
  .bar { display: flex; width: 400px; height: 40px; }
  .push { margin-left: auto; }
  .item { width: 60px; height: 20px; }
</style>
<div class="bar">
  <div class="item" data-label="logo" data-measure="rect.left"></div>
  <div class="item" data-label="link" data-measure="rect.left"></div>
  <div class="item push" data-label="pushed to the end" data-measure="rect.left,margin-left"></div>
</div>
```

```output
element           | property    | value
------------------+-------------+------
logo              | rect.left   | 0px
link              | rect.left   | 60px
pushed to the end | rect.left   | 340px
pushed to the end | margin-left | 220px
```

One declaration on one item, and the layout splits in two: the first two
items stay at the left, the third is at 340px, and its `margin-left` resolved
to 220px. An `auto` margin absorbs all the free space on that side *before*
`justify-content` is consulted, which makes it the simplest way to separate a
navigation bar's last item from the rest.

## Why it works

Flexbox distributes space in a fixed order, and knowing the order explains
every result above.

First, item sizes are resolved — grow and shrink, covered in
[flex-grow, flex-shrink and flex-basis](/css/flex-grow-shrink-basis/). Only
then is there a definite amount of free space.

Second, `auto` margins take what they want. They were given priority
deliberately, because "push this one thing to the far end" is a layout request
that `justify-content` cannot express — `justify-content` applies to all items
at once, and `margin-left: auto` applies to one.

Third, `justify-content` distributes whatever is left along the main axis.
This is why it does nothing when the items already fill the line: there is no
free space, and `space-between` on a full row looks identical to `flex-start`.

Across the other axis there are two properties because there are two things to
align. `align-items` positions each item **within its line**, which is why it
has `stretch` and `baseline` but no `space-between`. `align-content` positions
**the lines within the container**, which is why it has `space-between` and
does nothing when there is only one line. A single-line flex container
genuinely has nothing for `align-content` to do, and the fix is never a
different value — it is `flex-wrap: wrap`.

`gap` was added late, and the reason it matters is that margins answer a
slightly different question. A margin is space the *item* requests around
itself, so the first and last items request it too, at the edges where nobody
wanted it. `gap` is space the *container* puts between its children, which is
what a designer means by "20px between the cards". It does not collapse, it
does not appear at the ends, and it needs no exception for the last child.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `align-content` on a single-line container | Nothing at all — one line cannot be distributed | Add `flex-wrap: wrap`; the fix is never a different value |
| `space-around` for even spacing | The outer gaps come out half the size of the inner ones | `space-evenly` |
| Spacing items with `margin-right` and stripping the last one | A trailing 20px nobody can see that still pushes the next block and widens the scroll area, plus a `:last-child` rule to remember | `gap` applies only between items |
| Expecting `justify-content` to move an item when the row is already full | There is no free space to distribute, so `space-between` looks identical to `flex-start` | Make something shrink first, or set a smaller basis |
| `align-items: baseline` on boxes with no text | A flex item with no text has its baseline at its bottom margin edge, so the bottoms line up and the tops go ragged | It is for aligning the first line of a label with the first line of text beside it |
| Using `justify-content` to push one item to the end | It applies to every item at once | `margin-left: auto` on that one item — auto margins take free space *before* `justify-content` sees it |

## Practice

**What does `align-items: baseline` do to boxes of different heights?**
Predict it, then read the positions.

```html index.html
<style>
  body { margin: 0; font-size: 16px; }
  .row { display: flex; width: 400px; height: 120px; align-items: baseline; line-height: 0; }
  .tall { width: 60px; height: 60px; }
  .short { width: 60px; height: 20px; }
</style>
<div class="row">
  <div class="tall" data-label="60px item" data-measure="rect.top,rect.bottom"></div>
  <div class="short" data-label="20px item" data-measure="rect.top,rect.bottom"></div>
</div>
```

```output
element   | property    | value
----------+-------------+------
60px item | rect.top    | 0px
60px item | rect.bottom | 60px
20px item | rect.top    | 40px
20px item | rect.bottom | 60px
```

Both items have their **bottoms** at 60px: with no text inside them, a flex
item's baseline is its bottom margin edge, so baseline alignment lines up their
bottom edges and leaves their tops ragged. Put text in them and the baselines
become the text baselines instead, which is what the value is really for —
aligning the first line of a label with the first line of a paragraph beside
it, however tall their boxes are.

:::keypoints
- `justify-content` distributes leftover space along the main axis, and does nothing when the items already fill the line.
- `align-items` positions each item within its line; `align-content` positions the lines within the container.
- `align-content` needs `flex-wrap: wrap` and more than one line before it does anything.
- `space-around` gives half-size gaps at the ends; `space-evenly` makes every gap the same.
- `gap` is space the container puts *between* items, so there is no trailing margin and no `:last-child` exception.
- An `auto` margin absorbs free space before `justify-content` is consulted, which is how one item gets pushed to the far end.
:::
