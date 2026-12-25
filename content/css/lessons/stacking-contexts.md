---
title: Stacking contexts and z-index
description: Why z-index 999 loses to z-index 2, measured by asking the browser which element is painted on top. The properties that trap a layer without mentioning z-index.
kind: lesson
track: css
block: E · Positioning, stacking and overflow
order: 23
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: z-index only orders elements inside the same stacking context. An ancestor with opacity, a transform or a filter starts a new context, and every z-index inside it is then compared only with its siblings, so a child at 999 can lose to an outside element at 2.
faq:
  - question: Why does z-index 999 not put my modal on top?
    answer: Because an ancestor created a stacking context. The 999 only competes inside that context, and the whole context is placed by its own z-index. Raising the number cannot help; the ancestor has to be fixed.
  - question: Does z-index work without position?
    answer: Not on an ordinary block. It does work on flex and grid items, which is a genuine exception, and the computed value is reported either way — so reading the style tells you nothing about whether it applies.
  - question: Which properties create a stacking context?
    answer: opacity below 1, any transform, filter, backdrop-filter, mix-blend-mode, isolation isolate, contain paint, will-change naming any of those, and a positioned element with a z-index other than auto.
  - question: How do I deliberately create one?
    answer: isolation isolate. It makes a stacking context and does nothing else, which is the honest way to contain a component's z-indexes instead of using opacity 0.99.
---

Every "z-index does not work" report is one of three situations, and all three
can be measured directly: the browser will say which element is painted at a
given point.

On this page you will learn:

- the three reasons a `z-index` appears not to work
- which properties start a stacking context without mentioning z-index
- why `opacity`, `transform` and `filter` *have* to contain their subtrees
- the honest way to create a context on purpose

:::syntax
```css
.thing { position: relative; z-index: 2; }  /* orders it among its SIBLINGS */
.thing { isolation: isolate; }              /* start a context, change nothing else */
```

`z-index` is a position among siblings in one stacking context, never a global depth.
:::

| Declaration | Starts a stacking context? | Usually added for |
| --- | --- | --- |
| `position: relative/absolute/fixed/sticky` with `z-index` other than `auto` | yes | layering, deliberately |
| `opacity` below 1 — `0.99` included | **yes** | a fade |
| `transform` — `translateZ(0)` included | **yes** | an animation, or a GPU hint |
| `filter`, `backdrop-filter` — `blur(0px)` included | **yes** | an effect |
| `mix-blend-mode` other than `normal` | yes | a blend |
| `isolation: isolate` | yes, and nothing else | containing a component's z-indexes |
| `contain: paint` / `contain: strict` | yes | a performance optimisation |
| `will-change` naming any of the above | **yes** | making an animation smoother |
| `z-index` on a `position: static` block | **no** — and the computed style still reports your number | a bug |
| `z-index` on a flex or grid item | yes, even with no `position` | the one genuine exception |

```html index.html
<style>
  body { margin: 0; }
  .stage { position: relative; width: 300px; height: 80px; }
  .layer { position: absolute; top: 0; left: 0; width: 300px; height: 80px; }
  .high-but-static { position: static; z-index: 99; }
</style>
<div class="stage">
  <div class="layer high-but-static" data-label="static, z-index 99" data-measure="z-index,topmost"></div>
  <div class="layer" data-label="positioned sibling, no z-index" data-measure="topmost"></div>
</div>
```

```output
element                        | property | value
-------------------------------+----------+-------------------------------
static, z-index 99             | z-index  | 99
static, z-index 99             | topmost  | positioned sibling, no z-index
positioned sibling, no z-index | topmost  | positioned sibling, no z-index
```

The first element declares `z-index: 99`, the computed style **reports 99**,
and the element painted on top is the other one. `z-index` has no effect on a
`position: static` element, and nothing about the computed value says so —
which is why reading the styles in a debugger is not enough to diagnose this.

## The one that wastes afternoons

```html index.html
<style>
  body { margin: 0; }
  .stage { position: relative; width: 300px; height: 80px; }
  .layer { position: absolute; top: 0; left: 0; width: 300px; height: 80px; }
  .faded { opacity: 0.99; position: relative; z-index: 1; }
  .modal { position: absolute; top: 0; left: 0; width: 300px; height: 80px; z-index: 999; }
  .sibling { position: relative; z-index: 2; }
</style>
<div class="stage">
  <div class="faded" data-label="parent with opacity 0.99 and z-index 1">
    <div class="modal" data-label="child with z-index 999" data-measure="z-index,topmost"></div>
  </div>
  <div class="layer sibling" data-label="plain sibling with z-index 2" data-measure="topmost"></div>
</div>
```

```output
element                      | property | value
-----------------------------+----------+-----------------------------
child with z-index 999       | z-index  | 999
child with z-index 999       | topmost  | plain sibling with z-index 2
plain sibling with z-index 2 | topmost  | plain sibling with z-index 2
```

A child at `z-index: 999` is underneath a sibling at `z-index: 2`.

`opacity: 0.99` — a value chosen so there is nothing to see — made its element
a **stacking context**. The 999 is now compared only against other children of
that context, and the context as a whole competes at its own `z-index: 1`,
which loses to 2. No value of 999 can win, because 999 is not in the
competition.

## transform does it too, and so does filter

```html index.html
<style>
  body { margin: 0; }
  .stage { position: relative; width: 300px; height: 80px; }
  .layer { position: absolute; top: 0; left: 0; width: 300px; height: 80px; }
  .moved { transform: translateZ(0); position: relative; z-index: 1; }
  .blurred { filter: blur(0px); position: relative; z-index: 1; }
  .modal { position: absolute; top: 0; left: 0; width: 300px; height: 80px; z-index: 999; }
  .sibling { position: relative; z-index: 2; }
</style>
<div class="stage">
  <div class="moved" data-label="transform: translateZ(0)">
    <div class="modal" data-label="its child at 999" data-measure="topmost"></div>
  </div>
  <div class="layer sibling" data-label="sibling at 2" data-measure="topmost"></div>
</div>
<div class="stage">
  <div class="blurred" data-label="filter: blur(0px)">
    <div class="modal" data-label="its child at 999" data-measure="topmost"></div>
  </div>
  <div class="layer sibling" data-label="sibling at 2" data-measure="topmost"></div>
</div>
```

```output
element          | property | value
-----------------+----------+-------------
its child at 999 | topmost  | sibling at 2
sibling at 2     | topmost  | sibling at 2
its child at 999 | topmost  | sibling at 2
sibling at 2     | topmost  | sibling at 2
```

`translateZ(0)` moves nothing. `blur(0px)` blurs nothing. Both create a
stacking context and both trap the child exactly as `opacity` did.

These are the three declarations most often added for *performance* — to
promote an element to its own layer — which makes this the classic
action-at-a-distance bug: an optimisation in one component breaks the layering
of another, and neither file mentions the other.

## isolation is the honest way to do it on purpose

```html index.html
<style>
  body { margin: 0; }
  .stage { position: relative; width: 300px; height: 80px; }
  .layer { position: absolute; top: 0; left: 0; width: 300px; height: 80px; }
  .isolated { isolation: isolate; position: relative; z-index: 1; }
  .modal { position: absolute; top: 0; left: 0; width: 300px; height: 80px; z-index: 999; }
  .sibling { position: relative; z-index: 2; }
</style>
<div class="stage">
  <div class="isolated" data-label="isolation: isolate" data-measure="isolation">
    <div class="modal" data-label="its child at 999" data-measure="topmost"></div>
  </div>
  <div class="layer sibling" data-label="sibling at 2" data-measure="topmost"></div>
</div>
```

```output
element            | property  | value
-------------------+-----------+-------------
isolation: isolate | isolation | isolate
its child at 999   | topmost   | sibling at 2
sibling at 2       | topmost   | sibling at 2
```

The same containment, with a property that says what it means and changes
nothing else. `isolation: isolate` is what to reach for when a component should
keep its `z-index` values to itself — rather than `opacity: 0.99`, which is the
same thing said by accident.

## Why it works

Painting is a tree walk, not a sort. The browser builds a hierarchy of
stacking contexts, and within each one it paints in a defined order:
backgrounds first, then negative z-indexes, then in-flow blocks, then floats,
then inline content, then z-index 0 and `auto`, then positive z-indexes in
numerical order.

The crucial part is that this ordering happens **per context**. A child's
z-index is a position among its siblings in the same context, never a global
depth. Once an ancestor is a context, everything inside it is painted as a
single unit at the ancestor's own level — so the whole subtree moves together
and no descendant can escape it.

This has to work this way. `opacity: 0.5` means "render this element and its
descendants, then composite the result at 50%", and that is only definable if
the subtree is rendered as one image. If a descendant could be lifted out and
painted above an uncle, there would be no coherent "result" to make
semi-transparent. The same argument applies to a transform (the subtree is
drawn and then mapped), a filter (drawn and then processed) and a blend mode
(drawn and then blended). Each one needs a finished picture of the subtree, so
each one must contain it.

The practical lesson is to stop treating z-index as a number line. A value
like 9999 is a claim about a competition it may not even be entered in, and the
useful question is never "how high should this be" but "which context is this
element in". Keeping the number of contexts small and deliberate — with
`isolation: isolate` where one is wanted — is what makes layering predictable,
and a short scale of 1, 10, 100 is sufficient once contexts are under control.

**Painting order inside one stacking context**, back to front:

| Order | What is painted |
| --- | --- |
| 1 | the context root's background and borders |
| 2 | descendants with a **negative** `z-index` |
| 3 | in-flow, non-positioned block boxes |
| 4 | floats |
| 5 | in-flow inline content |
| 6 | positioned descendants with `z-index: 0` or `auto` |
| 7 | positioned descendants with a **positive** `z-index`, in numerical order |

The whole of a nested stacking context is painted as a **single unit** at its
own level in this list — which is why no descendant can escape it, however
large its number.

:::tip
Stop treating `z-index` as a number line. A value like 9999 is a claim about a
competition it may not even be entered in. The useful question is never "how
high should this be" but "which context is this element in" — and a scale of
1, 10, 100 is plenty once contexts are deliberate.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Raising `z-index` to fix a layering bug | If an ancestor created a context, no value can win — 999 loses to 2 because 999 is not in that competition | Find the context first; the ancestor is what has to change |
| `z-index` on a `position: static` element | Completely ignored in painting, and the computed style still reports your number — so reading the styles in a debugger tells you nothing | Add `position: relative`, or note that flex and grid items are the exception |
| `opacity: 0.99` or `translateZ(0)` for performance | Both create stacking contexts and silently re-layer everything beneath them, from a file that never mentions the component it broke | If you want a context, say `isolation: isolate`; if you want a layer, measure whether you need one |
| `will-change: transform` to smooth an animation | Same effect — a new stacking context, action at a distance | Add it to the element being animated, not to a wrapper |
| A z-index scale with four digits | A symptom, not a solution: the real problem is an unnoticed stacking context | Contain components with `isolation: isolate` and shorten the scale |
| Expecting a descendant to paint above an uncle | A stacking context is rendered as one finished picture, so the subtree moves together | Move the element out of the context, or raise the context itself |

## Practice

**Is a flex item's z-index honoured without `position`?** Predict it — this is
the exception to the rule above.

```html index.html
<style>
  body { margin: 0; }
  .row { display: flex; position: relative; width: 300px; height: 60px; }
  .row > div { width: 300px; height: 60px; margin-right: -300px; }
  .under { z-index: 5; }
  .over { z-index: 1; }
</style>
<div class="row">
  <div class="under" data-label="flex item, z-index 5, no position" data-measure="position,z-index,topmost"></div>
  <div class="over" data-label="flex item, z-index 1, no position" data-measure="z-index"></div>
</div>
```

```output
element                           | property | value
----------------------------------+----------+----------------------------------
flex item, z-index 5, no position | position | static
flex item, z-index 5, no position | z-index  | 5
flex item, z-index 5, no position | topmost  | flex item, z-index 5, no position
flex item, z-index 1, no position | z-index  | 1
```

Yes. Both items are `position: static` and the one with `z-index: 5` is
painted on top of the later sibling with `z-index: 1`, which would not happen
to ordinary blocks. Flex and grid items are explicitly allowed to use
`z-index` without being positioned, because the container is already
controlling their layout and an author ordering overlapping items needs some
way to say so.

It is a small exception and it matters in practice: a card grid where the
hovered card should rise above its neighbours needs no `position: relative`
at all.

:::keypoints
- `z-index` orders elements only within the same stacking context — it is never a global depth.
- A whole nested context is painted as one unit at its own level, so no descendant can escape it.
- `opacity` below 1, any `transform`, `filter`, `backdrop-filter`, `mix-blend-mode`, `isolation: isolate`, `contain: paint` and `will-change` naming any of those all start one.
- `opacity`, `transform` and `filter` *must* contain their subtrees, because each needs a finished picture of the subtree to work on.
- `z-index` does nothing on a `position: static` block, and the computed value still reports the number you wrote.
- Flex and grid items are the exception: their `z-index` applies with no `position` at all.
:::
