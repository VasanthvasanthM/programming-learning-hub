---
title: Float and clear
description: A float leaves normal flow, so its parent collapses to zero height. Measured here, with the one-line modern fix that replaced every clearfix hack.
kind: lesson
track: css
block: E · Normal flow and flexbox
order: 34
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A floated element is taken out of normal flow, so its parent no longer measures it and can collapse to zero height. display flow-root on the parent contains the float in one declaration, which is what the old clearfix pseudo-element hack existed to fake. Float is now only for wrapping text around an image.
faq:
  - question: Why did my container collapse to nothing?
    answer: Everything inside it is floated. A float leaves normal flow, so the parent has no in-flow content left to measure and its height resolves to zero.
  - question: What replaced the clearfix hack?
    answer: display flow-root on the parent. It creates a new block formatting context, which contains the floats, and needs no pseudo-element and no extra markup.
  - question: Should I still use float for layout?
    answer: No. Use flexbox or grid. Float remains the right tool for one job only — letting text wrap around an image.
  - question: What does clear actually do?
    answer: It moves an element down past any float on the named side, so clear both puts it below every float that came before it.
---

`float` pulls an element out of normal flow and pins it to one side. Text wraps
around it.

## A float makes its parent collapse

```html index.html
<style>
  .box { width: 600px; background-color: rgb(235, 240, 245); }
  .floated { float: left; width: 80px; height: 60px; background-color: rgb(0, 90, 200); }
  .rooted { display: flow-root; }
</style>
<div class="box" data-label="parent of a float" data-measure="offset.height"><div class="floated"></div></div>
<div class="box rooted" data-label="same parent, flow-root" data-measure="offset.height,display"><div class="floated"></div></div>
```

```output
element                | property      | value
-----------------------+---------------+----------
parent of a float      | offset.height | 0px
same parent, flow-root | offset.height | 60px
same parent, flow-root | display       | flow-root
```

Both parents contain the same 60px float. The first is **0px** tall.

A float is not in normal flow, so its parent has nothing in flow left to
measure, and the height resolves to zero. Backgrounds vanish, borders close up,
and whatever comes next slides underneath.

`display: flow-root` on the second parent fixes it in **one declaration**. The
float is contained and the parent is 60px.

:::syntax
```css
.parent { display: flow-root; }   /* contains floats */
.below  { clear: both; }          /* sits under them */
```
:::

`clear` is the other half. `clear: left`, `right` or `both` pushes an element
down past floats on that side instead of letting it wrap.

## What float is still for

Exactly one thing: wrapping text around an image.

```css
figure {
  float: left;
  width: 200px;
  margin: 0 1rem 1rem 0;
}
```

Everything else a float used to do — columns, grids, navigation rows — is now
[flexbox](/css/flexbox-axes/) or [grid](/css/grid-tracks/), which do it without
collapsing anything.

## Why it works

A float is removed from normal flow but not from the page. It still affects
**line boxes**, which is how text knows to wrap around it, and that is the whole
reason floats exist.

Height collapse follows from the removal. A block's automatic height is the
extent of its in-flow children, and a float is not one of them.

`flow-root` works by establishing a new **block formatting context** — a layout
region whose float containment does not leak out. The old `::after { clear:
both }` clearfix faked the same result by adding an in-flow element at the end
for the parent to measure. `overflow: hidden` also worked, as a side effect of
the same mechanism, at the cost of clipping anything that overflowed.
`flow-root` asks for the containment directly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A container of floats with no containment | Collapses to 0px; the background disappears | `display: flow-root` on the parent |
| `overflow: hidden` to clear floats | Works, but silently clips dropdowns and shadows | `display: flow-root` |
| Float used for a column layout | Fragile, and collapses at every level | Flexbox or grid |
| `clear` on the floated element itself | Clears other floats, not its own effect | `clear` goes on the element that must sit below |
| A float with no width | Shrinks to its content, which is rarely what you meant | Give it a width |

:::keypoints
- A float leaves normal flow, so its parent can collapse to `0px`.
- `display: flow-root` contains floats in one declaration.
- The old clearfix and `overflow: hidden` faked the same block formatting context.
- `clear` moves a later element below the floats, it does not contain them.
- Float is for wrapping text around an image; use flex or grid for layout.
:::
