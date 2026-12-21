---
title: The cascade, in the order it is applied
description: The cascade compares origin first, then layer, then specificity, then order. Measured here: unlayered CSS beating a layer, and where !important inverts it.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 3
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: When two declarations set the same property, the cascade compares them in a fixed order — origin, then layer, then specificity, then document order — and stops at the first difference. Specificity is the fourth test, not the first, which is why a more specific rule sometimes loses.
faq:
  - question: Does specificity decide everything?
    answer: No. Origin and layer are compared before it, so a browser default with high specificity still loses to any author rule, and an unlayered rule beats a layered one whatever its specificity.
  - question: Does unlayered CSS win or lose against a layer?
    answer: It wins. Unlayered styles are treated as the last layer, so anything you write outside @layer overrides everything inside one, which is measured below.
  - question: Why does !important reverse the layer order?
    answer: Because the important origins are ordered the other way around on purpose, so that a base layer can declare something an override layer genuinely cannot take away.
  - question: What happens when nothing sets a property?
    answer: An inherited property takes the parent's value; everything else takes its initial value. That is the fifth step and the reason an unstyled page still renders.
---

"The cascade" is not a vague idea about CSS being messy. It is a defined
sequence of comparisons, applied to every property on every element, and it
stops at the first test that separates two declarations:

1. **Origin** — browser default, then reader, then author
2. **Layer** — in the order layers were declared, with unlayered last
3. **Specificity** — the three columns
4. **Order of appearance** — the last one declared

Most CSS confusion is a test being applied in the wrong position, so start
with the one that catches everyone.

## Unlayered CSS beats a layer

```html index.html
<style>
  @layer base, theme;
  @layer theme {
    #heading { color: rgb(0, 0, 200); }
  }
  p { color: rgb(0, 150, 0); }
</style>
<p id="heading" data-measure="color">Which colour?</p>
```

```output
element   | property | value
----------+----------+---------------
p#heading | color    | rgb(0, 150, 0)
```

Green wins. The layered rule uses an **id** and the unlayered rule uses a bare
element name — a 1-0-0 against a 0-0-1 — and specificity never gets consulted,
because the layer test comes first and anything outside a layer is treated as
the final, strongest layer.

This is the whole design of `@layer`: it lets you put low-priority CSS
somewhere it cannot win, regardless of how its selectors are written.

## Layers are ordered where they are declared

```html index.html
<style>
  @layer base, theme, overrides;
  @layer overrides { .box { color: rgb(200, 0, 0); } }
  @layer base { .box { color: rgb(0, 0, 200); } }
  @layer theme { .box { color: rgb(0, 150, 0); } }
</style>
<p class="box" data-measure="color">Which layer wins?</p>
```

```output
element | property | value
--------+----------+---------------
p.box   | color    | rgb(200, 0, 0)
```

Red, from `overrides`. All three selectors are identical, so specificity and
document order cannot separate them — and the blocks appear in the stylesheet
in the opposite order to the one that decides. The `@layer base, theme,
overrides;` line at the top is what sets the priority, and declaring that line
first is the point of it.

## !important inverts the order it is compared in

```html index.html
<style>
  @layer base, overrides;
  @layer base { .box { color: rgb(0, 0, 200) !important; } }
  @layer overrides { .box { color: rgb(200, 0, 0); } }
  .unlayered { color: rgb(0, 150, 0); }
</style>
<p class="box unlayered" data-measure="color">Which one now?</p>
```

```output
element         | property | value
----------------+----------+---------------
p.box.unlayered | color    | rgb(0, 0, 200)
```

Blue — from the **weakest** layer, beating both a stronger layer and an
unlayered rule. `!important` does not raise a declaration's priority within
the normal ordering; it moves it into a parallel set of origins whose order is
reversed. The earliest layer becomes the strongest, which is exactly inverted
from the normal case above.

## When nothing matches, the property still has a value

```html index.html
<style>
  .parent { color: rgb(0, 100, 150); border-top: 3px solid rgb(0, 0, 0); }
</style>
<div class="parent">
  <span data-label="span with no rules at all" data-measure="color,border-top-width,display"></span>
</div>
```

```output
element                   | property         | value
--------------------------+------------------+-----------------
span with no rules at all | color            | rgb(0, 100, 150)
span with no rules at all | border-top-width | 0px
span with no rules at all | display          | inline
```

The span is styled by nothing, and every property still has a value. `color`
is inherited from the parent; `border-top-width` is not, and computes to
`0px` — not because its initial value is zero (it is `medium`) but because a
border with no style has no width. Both behaviours, and that distinction, are
covered in [inheritance](/css/inheritance/).

## Why it works

Each test exists to protect a different party's intentions, and the order is
the order of whose intention should prevail.

**Origin** comes first because the browser's defaults must never beat the
author's stylesheet, no matter how the defaults are written. The browser's
`p { margin-block: 1em }` is a suggestion, and a one-word author rule has to
be able to replace it.

**Layer** comes next because it is the author's own statement about priority
*within* their stylesheet. Specificity used to be the only mechanism for that,
which forced everybody to write selectors for their weight rather than for
what they matched — and is where `.page .card .title.title` came from. A layer
separates "how strongly should this apply" from "what does this match", and
once those are separate, selectors can be written for clarity.

**Specificity** is third, and only within one layer of one origin: "a more
specific description of an element beats a vaguer one".

**Order** is last, because it is the only test that cannot tie.

The `!important` inversion looks strange until you ask what it is for. A base
layer saying "this must apply" needs to mean something an override layer
cannot undo — otherwise `!important` in a low layer would be worthless, and
the only way to force a value would be to move the rule to the top layer. By
reversing the order for important declarations, the specification lets a
foundation declare something genuinely non-negotiable. That is also why reader
`!important` beats author `!important`: a reader who needs 24px text must win
over a designer who wants 12px.

## Common mistakes

**Reaching for specificity to solve a priority problem.** Specificity is the
third test. If a layer or an origin separates the rules, raising specificity
changes nothing at all.

**Declaring `@layer` blocks without the order line.** Without
`@layer a, b, c;` first, the order comes from where each block appears, which
is usually not what the author intended.

**Putting a reset outside a layer.** Unlayered CSS is the strongest layer, so
a reset outside one overrides the components it was meant to sit underneath.

**Assuming `!important` is a bigger number.** It is a different ordering, and
in a layered stylesheet it runs backwards.

## Practice

**Does an inline style beat `!important`?** Predict it — they are in the same
origin, which makes the question real.

```html index.html
<style>
  .boxed { color: rgb(0, 150, 0) !important; }
  .plain { color: rgb(0, 0, 200); }
</style>
<p class="boxed" style="color: rgb(200, 0, 0)" data-label="inline against important" data-measure="color">One</p>
<p class="plain" style="color: rgb(200, 0, 0)" data-label="inline against a class" data-measure="color">Two</p>
```

```output
element                  | property | value
-------------------------+----------+---------------
inline against important | color    | rgb(0, 150, 0)
inline against a class   | color    | rgb(200, 0, 0)
```

No. An inline style sits above every normal author rule — which is why the
second paragraph is red — but an `!important` declaration is in a stronger
origin than any normal one, inline included, so the first paragraph is green.

The full order, strongest first: the browser's `!important`, the reader's
`!important`, the author's `!important`, then normal author rules with inline
styles at the top of them, then normal reader styles, then browser defaults.
Inline is fourth from the top rather than first, and the important half of the
list runs in the reverse order to the normal half.
