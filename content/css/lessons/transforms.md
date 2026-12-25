---
title: Transforms — move, rotate and scale a box
description: A transform moves, turns or resizes a box after layout, so nothing around it shifts. Every example here is rendered in the page and measured.
kind: lesson
track: css
block: G · Visual
order: 31
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A transform moves, rotates, scales or skews a box after the page has been laid out. The box keeps its original space, so nothing around it moves. The functions run left to right, which is why translate then rotate lands somewhere different from rotate then translate.
faq:
  - question: Does a transform push the other content around?
    answer: No. The transform happens after layout, so the box still takes up its old space and its neighbours stay put. That is why transforms are smooth to animate.
  - question: Why is rotate then translate different from translate then rotate?
    answer: Each function turns or shifts the axes for the ones after it. Rotate first and the translate then runs along the tilted axis, so the box moves diagonally instead of sideways.
  - question: Should I use transform, or the separate translate and rotate properties?
    answer: Use the separate properties when you want to change one part on hover without rewriting the others. They always apply in the same order, whatever order you type them in.
  - question: What else does a transform change?
    answer: Two things that surprise people. It starts a new stacking context, and it becomes the reference box for any fixed or absolute child, which breaks fixed headers inside it.
---

A transform moves, turns or resizes a box after the page is laid out. The box
keeps its old spot in the flow, so nothing around it moves.

On this page you will learn:

- why a transform moves the pixels and never the layout
- why the order of the functions changes where the box lands
- what `transform-origin` does, and why it is not in the matrix
- the two side effects a transform has that nothing reports

:::syntax
```css
.box { transform: translateX(50px) rotate(45deg) scale(1.2); }
.box { transform-origin: top left; }   /* the pivot — default is the centre */

.box { translate: 50px; rotate: 45deg; scale: 1.2; }  /* as separate properties */
```

Functions run left to right, each tilting the axes for the next. The separate properties always apply translate, then rotate, then scale.
:::

| Function | Does | Note |
| --- | --- | --- |
| `translateX/Y/Z(len)`, `translate(x, y)` | moves the box | a percentage here is of the **element's own** size |
| `rotate(deg)` | turns it around the origin | `rotateX`/`rotateY`/`rotateZ` for 3D |
| `scale(n)`, `scaleX/Y(n)` | resizes the painting | the layout size is unchanged |
| `skew(deg)`, `skewX/Y(deg)` | shears it | rarely what you want |
| `matrix(a, b, c, d, e, f)` | all of the above at once | what every transform computes to |
| `perspective(len)` | sets the depth of field | must come **first** in the list |

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 100px;
    height: 40px;
    margin: 40px 0 40px 60px;
    background-color: #1565c0;
    color: #ffffff;
    font-size: 13px;
    line-height: 40px;
    text-align: center;
  }
  .moved { background-color: #00897b; transform: translateX(50px); }
  .turned { background-color: #ef6c00; transform: rotate(45deg); }
  .bigger { background-color: #6a1b9a; transform: scale(2); }
</style>
<div class="box" data-label="no transform" data-measure="transform,rect.left">plain</div>
<div class="box moved" data-label="translateX(50px)" data-measure="transform,rect.left">moved</div>
<div class="box turned" data-label="rotate(45deg)" data-measure="transform">turned</div>
<div class="box bigger" data-label="scale(2)" data-measure="transform,rect.width">bigger</div>
```

```output
element          | property   | value
-----------------+------------+------------------------------------------------------
no transform     | transform  | none
no transform     | rect.left  | 60px
translateX(50px) | transform  | matrix(1, 0, 0, 1, 50, 0)
translateX(50px) | rect.left  | 110px
rotate(45deg)    | transform  | matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)
scale(2)         | transform  | matrix(2, 0, 0, 2, 0, 0)
scale(2)         | rect.width | 200px
```

Four boxes, same size, same margin. The green one is 50px further right. The
orange one is tilted. The purple one is drawn twice as big.

Two things to notice in the numbers:

- The browser rewrites every transform as `matrix(a, b, c, d, e, f)`. The first
  and fourth numbers scale, the middle two rotate and skew, the last two move.
- The purple box is 200px wide on screen while its `width` is still 100px. The
  transform changed the painting, not the layout.

## Order changes the result

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 100px;
    height: 40px;
    margin: 50px 0 50px 80px;
    color: #ffffff;
    font-size: 13px;
    line-height: 40px;
    text-align: center;
  }
  .first { background-color: #1565c0; transform: translateX(50px) rotate(45deg); }
  .second { background-color: #c2185b; transform: rotate(45deg) translateX(50px); }
</style>
<div class="box first" data-label="translateX(50px) rotate(45deg)" data-measure="transform,rect.left">move, then turn</div>
<div class="box second" data-label="rotate(45deg) translateX(50px)" data-measure="transform,rect.left">turn, then move</div>
```

```output
element                        | property  | value
-------------------------------+-----------+------------------------------------------------------------------
translateX(50px) rotate(45deg) | transform | matrix(0.707107, 0.707107, -0.707107, 0.707107, 50, 0)
translateX(50px) rotate(45deg) | rect.left | 130.503px
rotate(45deg) translateX(50px) | transform | matrix(0.707107, 0.707107, -0.707107, 0.707107, 35.3553, 35.3553)
rotate(45deg) translateX(50px) | rect.left | 115.858px
```

Same two functions, swapped, and the boxes end up in different places.

Functions run left to right, and each one tilts the axes for the next. Move
first and the box slides 50px right, then spins where it is. Rotate first and
the 50px now runs along the tilted axis, so the box drifts down and right
instead of straight across.

## transform-origin picks the pivot

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 100px;
    height: 40px;
    margin: 60px 0 80px 120px;
    color: #ffffff;
    font-size: 13px;
    line-height: 40px;
    text-align: center;
  }
  .centre { background-color: #1565c0; transform: rotate(90deg); }
  .corner { background-color: #ef6c00; transform: rotate(90deg); transform-origin: top left; }
</style>
<div class="box centre" data-label="rotate 90, default origin" data-measure="transform-origin,rect.left">centre</div>
<div class="box corner" data-label="rotate 90, origin top left" data-measure="transform-origin,rect.left">top left</div>
```

```output
element                    | property         | value
---------------------------+------------------+----------
rotate 90, default origin  | transform-origin | 50px 20px
rotate 90, default origin  | rect.left        | 150px
rotate 90, origin top left | transform-origin | 0px 0px
rotate 90, origin top left | rect.left        | 80px
```

Both boxes turn 90 degrees. The blue one spins on the spot, because the pivot
starts at the centre. The orange one swings around its top-left corner and
lands somewhere else entirely.

The matrix is identical in both. The origin is not part of it — the browser
shifts to the pivot, applies the matrix, and shifts back.

## translate, rotate and scale as their own properties

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 100px;
    height: 40px;
    margin: 45px 0 45px 40px;
    color: #ffffff;
    font-size: 13px;
    line-height: 40px;
    text-align: center;
  }
  .one { background-color: #00897b; translate: 50px; rotate: 45deg; }
  .two { background-color: #6a1b9a; rotate: 45deg; translate: 50px; }
</style>
<div class="box one" data-label="translate then rotate, as properties" data-measure="transform,translate,rotate,rect.left">written one way</div>
<div class="box two" data-label="rotate then translate, as properties" data-measure="translate,rotate,rect.left">and the other way</div>
```

```output
element                              | property  | value
-------------------------------------+-----------+---------
translate then rotate, as properties | transform | none
translate then rotate, as properties | translate | 50px
translate then rotate, as properties | rotate    | 45deg
translate then rotate, as properties | rect.left | 90.503px
rotate then translate, as properties | translate | 50px
rotate then translate, as properties | rotate    | 45deg
rotate then translate, as properties | rect.left | 90.503px
```

`translate`, `rotate` and `scale` are also properties on their own. Here the
two boxes declare them in opposite orders and land in exactly the same place,
because these always apply as translate, then rotate, then scale.

Notice `transform` reports `none`. These are separate properties, so they do
not show up there. The payoff is that a hover rule can change the rotation
without repeating the translation.

## Why it works

Layout runs first and decides where every box sits. The transform is applied
afterwards, to the pixels. That split is the whole idea: because the box keeps
its place, the browser can redraw it without measuring the page again, which
is what makes transforms cheap to animate — see
[what triggers layout, paint and composite](/css/layout-paint-composite/).

Several functions become one `matrix`. Each function is a matrix, the list is
multiplied together, and the result is applied once. Multiplying is also why
order counts: the second function works inside the coordinates the first one
left behind.

Transforms have a price, paid in two places on this track. A transformed
element starts a **stacking context**, so `z-index` inside it is sealed off —
see [stacking contexts](/css/stacking-contexts/). It also becomes the
reference box for `fixed` and `absolute` children, so a `position: fixed`
header inside it stops sticking to the viewport — see
[positioning](/css/positioning/).

That is why `transform: translateZ(0)` as a speed trick is a bad habit. It
does promote the element, and it also re-layers the page and re-parents every
fixed child, usually from a file nobody opens again.

**What else a transform does.** Neither of these is reported anywhere:

| Side effect | Consequence | Covered in |
| --- | --- | --- |
| Starts a **stacking context** | `z-index` inside it is sealed off — a child at 999 can lose to an outside element at 2 | [stacking contexts](/css/stacking-contexts/) |
| Becomes the **containing block** for `fixed` and `absolute` children | a `position: fixed` header inside it stops sticking to the viewport | [positioning](/css/positioning/) |

:::warning
This is why `transform: translateZ(0)` as a speed trick is a bad habit. It does
promote the element to its own layer, and it also re-layers the page and
re-parents every fixed child — usually from a file nobody opens again.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting the neighbours to move | They never do: the transform is applied after layout, to the pixels, so the box keeps its old space | If the space has to change, change the layout — a width, a margin, a grid track |
| Typing the functions in whatever order | `rotate` then `translate` moves the box diagonally, because the rotation tilted the axes first | Pick the order deliberately; left to right is the order they apply |
| Overriding `transform` on hover | You have to restate the whole list, and forgetting one function silently removes it | Use the separate `translate` and `rotate` properties, which can be changed independently |
| `transform: translateZ(0)` to force a layer | It quietly adds a stacking context and a containing block for fixed children too | If you want a layer, measure whether you need one; if you want a stacking context, say `isolation: isolate` |
| Expecting `scale(2)` to change the measured width | `rect.width` doubles; `width` does not — the transform changed the painting | Read `getBoundingClientRect()` for what is on screen and `width` for what was laid out |
| Assuming `translate` and `transform` are two spellings of one thing | They **add up** — `translate: 100px` plus `transform: translateX(50px)` puts the box 150px across | The order is fixed: translate, rotate, scale, then `transform` last |

## Practice

**An element has both `translate: 100px` and `transform: translateX(50px)`.
Does one win, or do they add up?**

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .box {
    width: 100px;
    height: 40px;
    margin: 30px 0;
    background-color: #c2185b;
    color: #ffffff;
    font-size: 13px;
    line-height: 40px;
    text-align: center;
  }
  .both { translate: 100px; transform: translateX(50px); }
</style>
<div class="box both" data-label="translate: 100px and transform: translateX(50px)" data-measure="translate,transform,rect.left">both apply</div>
```

```output
element                                          | property  | value
-------------------------------------------------+-----------+--------------------------
translate: 100px and transform: translateX(50px) | translate | 100px
translate: 100px and transform: translateX(50px) | transform | matrix(1, 0, 0, 1, 50, 0)
translate: 100px and transform: translateX(50px) | rect.left | 150px
```

They add up. `translate` keeps its 100px, `transform` keeps its own 50px
matrix, and the box lands 150px across.

The order is fixed: `translate`, then `rotate`, then `scale`, then `transform`
last. So the separate properties are not another way of writing `transform` —
they are extra properties applied before it. Useful now and then, and the
usual reason a box has moved twice as far as anyone meant it to.

:::keypoints
- A transform is applied after layout, to the pixels, so the box keeps its original space and nothing around it moves.
- That split is what makes transforms cheap to animate: the browser redraws without measuring the page again.
- Several functions are multiplied into one `matrix()`, which is also why order matters — each works inside the coordinates the last one left.
- `transform-origin` is not part of the matrix: the browser shifts to the pivot, applies the matrix, and shifts back.
- `translate`, `rotate` and `scale` are separate properties that always apply in that order, and they apply *before* `transform` rather than instead of it.
- A transform starts a stacking context and becomes the containing block for fixed and absolute children. Nothing reports either.
:::
