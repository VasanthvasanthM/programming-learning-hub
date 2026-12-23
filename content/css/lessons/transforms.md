---
title: Transforms, and why the order matters
description: Every transform resolves to one matrix, and the order of the functions changes it. Measured here, along with transform-origin and the individual properties.
kind: lesson
track: css
block: G · Visual
order: 31
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A transform list is multiplied into a single matrix, applied around transform-origin, and never affects layout — the element's box stays where it was. Because matrices multiply, translate then rotate is a different result from rotate then translate.
faq:
  - question: Does a transform move the surrounding content?
    answer: No. A transform is applied after layout, so the element's box still occupies its original space and its neighbours do not move. That is why transforms are cheap to animate.
  - question: Why is rotate then translate different from translate then rotate?
    answer: Because each function is a matrix and matrices are multiplied in order. A translation after a rotation is applied in the rotated coordinate system, so it moves diagonally.
  - question: Should I use transform or the individual translate and rotate properties?
    answer: The individual properties when you want to animate or override one part without restating the others. They compose in a fixed order regardless of how you write them.
  - question: What else does a transform change?
    answer: More than you want. It creates a stacking context and becomes the containing block for fixed and absolute descendants, which breaks fixed headers in components far away.
---

Every `transform` is compiled into one matrix, and the computed value shows it.
That makes transforms unusually easy to check.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .moved { transform: translateX(50px); }
  .turned { transform: rotate(45deg); }
  .bigger { transform: scale(2); }
</style>
<div class="b moved" data-label="translateX(50px)" data-measure="transform,rect.left"></div>
<div class="b turned" data-label="rotate(45deg)" data-measure="transform"></div>
<div class="b bigger" data-label="scale(2)" data-measure="transform,rect.width"></div>
```

```output
element          | property   | value
-----------------+------------+------------------------------------------------------
translateX(50px) | transform  | matrix(1, 0, 0, 1, 50, 0)
translateX(50px) | rect.left  | 50px
rotate(45deg)    | transform  | matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)
scale(2)         | transform  | matrix(2, 0, 0, 2, 0, 0)
scale(2)         | rect.width | 200px
```

`matrix(a, b, c, d, e, f)` is the whole of 2D transforms: `a` and `d` scale,
`b` and `c` skew and rotate, and `e` and `f` translate. A 45-degree rotation
is `0.707107` in four places, which is the cosine and sine of 45 degrees —
the matrix is not an implementation detail, it is the definition.

Note the `scale(2)` row: the element measures 200px across while its `width` is
still 100px. A transform is applied **after layout**, so the box keeps its
original size and position in flow and only its painting is changed. Nothing
around it moves.

## The order of the functions changes the result

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .a { transform: translateX(50px) rotate(45deg); }
  .z { transform: rotate(45deg) translateX(50px); }
</style>
<div class="b a" data-label="translateX(50px) rotate(45deg)" data-measure="transform"></div>
<div class="b z" data-label="rotate(45deg) translateX(50px)" data-measure="transform"></div>
```

```output
element                        | property  | value
-------------------------------+-----------+------------------------------------------------------------------
translateX(50px) rotate(45deg) | transform | matrix(0.707107, 0.707107, -0.707107, 0.707107, 50, 0)
rotate(45deg) translateX(50px) | transform | matrix(0.707107, 0.707107, -0.707107, 0.707107, 35.3553, 35.3553)
```

The same two functions, written in the other order, and the last two numbers of
the matrix differ: `50, 0` against `35.3553, 35.3553`.

The reason is that the functions are applied left to right, each in the
coordinate system the previous ones established. Translating first moves the
element 50px to the right and then spins it in place. Rotating first turns the
axes 45 degrees, so the subsequent 50px translation runs along the rotated
x-axis — 50 ÷ √2 in each direction, which is 35.3553.

Matrix multiplication is not commutative, and this is what that means in
practice. A transform list is a sequence of instructions, not a set.

## transform-origin decides what it turns around

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .centre { transform: rotate(90deg); }
  .corner { transform: rotate(90deg); transform-origin: top left; }
</style>
<div class="b centre" data-label="rotate 90, default origin" data-measure="transform-origin,rect.left,rect.width"></div>
<div class="b corner" data-label="rotate 90, origin top left" data-measure="transform-origin,rect.left,rect.width"></div>
```

```output
element                    | property         | value
---------------------------+------------------+----------
rotate 90, default origin  | transform-origin | 50px 20px
rotate 90, default origin  | rect.left        | 30px
rotate 90, default origin  | rect.width       | 40px
rotate 90, origin top left | transform-origin | 0px 0px
rotate 90, origin top left | rect.left        | -40px
rotate 90, origin top left | rect.width       | 40px
```

Identical matrices, completely different positions. The default origin is the
element's centre — `50px 20px` for a 100 × 40 box — so it spins in place. With
`transform-origin: top left` the origin is `0px 0px` and the box swings around
its corner, ending up at a negative `rect.left`: it has rotated out of its own
space and to the left of the page.

The matrix is the same in both cases because the origin is not part of it. The
browser translates to the origin, applies the matrix, and translates back.

## The individual properties compose in a fixed order

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .split { translate: 50px; rotate: 45deg; }
  .reordered { rotate: 45deg; translate: 50px; }
</style>
<div class="b split" data-label="translate then rotate, as properties" data-measure="transform,translate,rotate,rect.left"></div>
<div class="b reordered" data-label="rotate then translate, as properties" data-measure="translate,rotate,rect.left"></div>
```

```output
element                              | property  | value
-------------------------------------+-----------+---------
translate then rotate, as properties | transform | none
translate then rotate, as properties | translate | 50px
translate then rotate, as properties | rotate    | 45deg
translate then rotate, as properties | rect.left | 50.503px
rotate then translate, as properties | translate | 50px
rotate then translate, as properties | rotate    | 45deg
rotate then translate, as properties | rect.left | 50.503px
```

Two things to read here. `transform` reports **none** — the individual
`translate`, `rotate` and `scale` properties are not the `transform` property
and do not appear in it. And writing the declarations in the other order
changed nothing: both elements end at the same place.

That is the point of them. The individual properties always compose in the
order **translate, rotate, scale**, whatever order you write them in, so a
hover rule can change the rotation without restating the translation — which
with `transform` means repeating the whole list and getting the order right
again.

## Why it works

A transform is a mapping applied to an element's box *after* layout has
finished. Layout decides where the box is; the transform decides how its
painted pixels are placed. Keeping those separate is what makes transforms
suitable for animation: nothing around the element has to be measured again,
so the browser can hand the work to the compositor — the subject of
[what triggers layout, paint and composite](/css/layout-paint-composite/).

The matrix is how several functions become one operation. Each function is a
matrix, the list is multiplied together, and the result is applied once. That
is efficient, and it is also why the order matters: multiplication composes
coordinate systems, and the second function operates inside whatever the first
one produced.

The price of a transform is the part people forget, and it is paid in two
places covered elsewhere on this track. A transformed element **creates a
stacking context**, so `z-index` inside it is sealed off — measured in
[stacking contexts](/css/stacking-contexts/). And it becomes the **containing
block** for `fixed` and `absolute` descendants, so a `position: fixed` header
inside it stops being fixed to the viewport — measured in
[positioning](/css/positioning/). Both follow from the same cause: a transform
establishes a new coordinate system, and a descendant has to be drawn in some
coordinate system.

That is why `transform: translateZ(0)` as a performance trick is a bad habit.
It does promote the element, and it also re-layers the page and re-parents
every fixed descendant, usually in a file nobody reads again.

## Common mistakes

**Expecting a transform to move neighbours.** It never does. If space should
change, change the layout, not the transform.

**Writing the functions in the convenient order.** `rotate` then `translate`
moves diagonally. Decide the order deliberately.

**Overriding `transform` in a hover rule.** The whole list has to be
restated. Use the individual `translate` and `rotate` properties instead.

**Adding `translateZ(0)` to force a layer.** It creates a stacking context
and a containing block as side effects, both at a distance.

## Practice

**What does the computed `transform` of an element with a `translate`
property and a `transform` property report?** Predict whether they merge.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  .both { translate: 100px; transform: translateX(50px); }
</style>
<div class="b both" data-label="translate: 100px AND transform: translateX(50px)" data-measure="translate,transform,rect.left"></div>
</div>
```

```output
element                                          | property  | value
-------------------------------------------------+-----------+--------------------------
translate: 100px AND transform: translateX(50px) | translate | 100px
translate: 100px AND transform: translateX(50px) | transform | matrix(1, 0, 0, 1, 50, 0)
translate: 100px AND transform: translateX(50px) | rect.left | 150px
```

They do not merge into one value and they do both apply. `translate` reports
100px, `transform` reports its own 50px matrix, and the element ends at
**150px** — the sum.

The order is fixed by the specification: `translate`, then `rotate`, then
`scale`, then `transform` last. So the individual properties are not an
alternative spelling of `transform`; they are separate properties applied
before it, and an element can carry both. That is occasionally useful and much
more often the explanation for an element that has moved twice as far as
anybody intended.
