---
title: 3D transforms and perspective
description: Rotate a box in three dimensions. Measured proof that perspective lives on the parent and changes the rendered size while the transform value stays identical.
kind: lesson
track: css
block: I · Visual
order: 54
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: rotateX, rotateY and translateZ move a box in three dimensions, but without perspective the result is a flat scale. perspective goes on the parent and sets how far the viewer is from the scene, which is what makes a rotation look like depth. preserve-3d keeps children in the same space, and backface-visibility hides a face turned away.
faq:
  - question: Why does my rotateY look flat?
    answer: There is no perspective. Without it the projection has no vanishing point, so a rotation just squashes the box evenly instead of bringing one edge closer.
  - question: Does perspective go on the element or its parent?
    answer: On the parent, as the perspective property. The perspective() function inside a transform applies to that one element only and does not share a vanishing point with its siblings.
  - question: What does transform-style preserve-3d do?
    answer: It keeps children in the parent's 3D space instead of flattening them. Without it a rotated child of a rotated parent collapses to a flat image.
  - question: How is a card flip built?
    answer: Two faces stacked with backface-visibility hidden, one pre-rotated 180 degrees, inside a preserve-3d container that rotates on hover.
---

`rotateY` turns a box around its vertical axis. Whether that looks like depth is
a separate question.

## Perspective lives on the parent

```html index.html
<style>
  .scene { width: 200px; perspective: 400px; }
  .flat { width: 120px; height: 80px; background-color: rgb(0, 90, 200); transform: rotateY(60deg); }
</style>
<div class="scene" data-measure="perspective">
  <div class="flat" data-label="rotateY(60deg) with perspective" data-measure="transform,rect.width"></div>
</div>
<div class="flat" data-label="rotateY(60deg), no perspective" data-measure="transform,rect.width"></div>
```

```output
element                         | property    | value
--------------------------------+-------------+----------------------------------------------------------------------------
div.scene                       | perspective | 400px
rotateY(60deg) with perspective | transform   | matrix3d(0.5, 0, -0.866025, 0, 0, 1, 0, 0, 0.866025, 0, 0.5, 0, 0, 0, 0, 1)
rotateY(60deg) with perspective | rect.width  | 71.601px
rotateY(60deg), no perspective  | transform   | matrix3d(0.5, 0, -0.866025, 0, 0, 1, 0, 0, 0.866025, 0, 0.5, 0, 0, 0, 0, 1)
rotateY(60deg), no perspective  | rect.width  | 60px
```

Read the two `transform` values: they are **identical**. Same rotation, same
matrix.

The rendered widths are not. With perspective the box occupies 71.601px; without
it, 60px — a flat 50% squash, which is exactly `cos(60°) × 120`.

`perspective` is how far the viewer is from the scene. A smaller number is a
closer viewer and a stronger effect.

## preserve-3d and the hidden back

```html index.html
<style>
  .card { width: 120px; height: 80px; transform-style: preserve-3d; }
  .face { width: 120px; height: 80px; backface-visibility: hidden; }
</style>
<div class="card" data-measure="transform-style">
  <div class="face" data-label="a face" data-measure="backface-visibility"></div>
</div>
```

```output
element  | property            | value
---------+---------------------+------------
div.card | transform-style     | preserve-3d
a face   | backface-visibility | hidden
```

These two properties build every card flip.

`transform-style: preserve-3d` keeps children in the parent's 3D space. Without
it, a rotated child of a rotated parent is flattened into a picture first.

`backface-visibility: hidden` makes a face disappear once it turns past 90
degrees, so the front and back of a card never show at once.

:::syntax
```css
.scene  { perspective: 800px; }
.card   { transform-style: preserve-3d; transition: transform 600ms; }
.card:hover { transform: rotateY(180deg); }
.face   { position: absolute; inset: 0; backface-visibility: hidden; }
.back   { transform: rotateY(180deg); }
```

A flip is four rules: a scene with perspective, a card that rotates, two faces
that hide their backs, and a back face pre-rotated.
:::

## Why it works

A 3D transform produces a 4×4 matrix. Getting that onto a flat screen needs a
**projection**, and the projection is what `perspective` supplies.

With no perspective the projection is parallel: every point is dropped straight
onto the screen, so a 60-degree turn scales the box by `cos(60°)` and nothing
gets nearer. With perspective the projection has a vanishing point, so the edge
rotating towards the viewer is drawn larger than the edge rotating away.

That is also why it belongs on the parent. Siblings in one scene must share a
vanishing point or they will not look like they are in the same room — and the
`perspective()` function inside an element's own `transform` gives each element
a vanishing point of its own.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `perspective` on the rotating element | Each element gets its own vanishing point | Put it on the parent |
| No `transform-style: preserve-3d` | Nested 3D is flattened before it rotates | Set it on the container |
| Both faces visible through each other | The back face shows through the front | `backface-visibility: hidden` on both |
| A very small `perspective` | Extreme distortion, like a fish-eye lens | 600–1200px reads as natural |
| 3D on a large element behind text | Text is rasterised and looks blurry | Keep 3D to small, self-contained pieces |

:::keypoints
- `perspective` goes on the **parent** and sets the viewer's distance.
- Without it, `rotateY` is a flat `cos(angle)` squash — the transform value is identical either way.
- `transform-style: preserve-3d` stops children being flattened.
- `backface-visibility: hidden` hides a face turned away from the viewer.
- 600–1200px of perspective looks natural; smaller numbers distort.
:::
