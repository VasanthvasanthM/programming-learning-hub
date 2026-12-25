---
title: The cascade, in the order it is applied
description: Origin, then layer, then specificity, then order. See unlayered CSS beat a layer, and watch !important turn the layer order upside down.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 3
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: When two declarations set the same property, the browser compares them in a fixed order — origin, then layer, then specificity, then where they appear — and stops at the first difference. Specificity is the fourth test, not the first, which is why a more specific rule sometimes loses.
faq:
  - question: Does specificity decide everything?
    answer: No. Origin and layer are checked first, so a browser default always loses to an author rule, and an unlayered rule beats a layered one whatever its selector looks like.
  - question: Does unlayered CSS win or lose against a layer?
    answer: It wins. Anything outside @layer counts as the last layer, so it overrides everything inside one. The first example below measures it.
  - question: Why does !important reverse the layer order?
    answer: So that a base layer can declare something an override layer genuinely cannot take away. Important declarations are ordered the opposite way on purpose.
  - question: What happens when no rule sets a property?
    answer: An inherited property takes the parent value; everything else takes its initial value. That is the last step, and the reason an unstyled page still renders.
---

The cascade is not a vague idea about CSS being messy. It is a fixed list of
comparisons, run for every property on every element, stopping at the first
one that separates two declarations:

1. **Origin** — browser default, then reader, then author
2. **Layer** — in the order the layers were declared, unlayered last
3. **Specificity** — the three columns
4. **Order** — the last one declared

Most CSS confusion comes from expecting one of these in the wrong place. Start
with the one that catches everyone.

On this page you will learn:

- why unlayered CSS beats anything inside an `@layer`
- how layers are ranked, and where that ranking is declared
- why `!important` reverses the layer order instead of raising a number
- what a property is worth when no rule sets it at all

:::syntax
```css
@layer base, theme, overrides;   /* the ranking, declared once, first */

@layer base {
  .box { color: blue; }
}
.box { color: green; }           /* unlayered — the strongest layer of all */
```

The order line sets the ranking. Anything written outside a layer counts as the last one.
:::

:::note
Test 3, specificity, is the one everybody reaches for first. It is only ever
asked **inside** one layer of one origin — so if a layer already separates two
rules, no selector you write will change the outcome.
:::

## Unlayered CSS beats a layer

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  @layer base, theme;
  @layer theme {
    #heading { color: rgb(0, 0, 200); }
  }
  p { color: rgb(0, 150, 0); }
</style>
<p id="heading" data-measure="color">Green, not blue</p>
```

```output
element   | property | value
----------+----------+---------------
p#heading | color    | rgb(0, 150, 0)
```

Green wins. The layered rule uses an **id** (1-0-0) and the unlayered rule
only a tag name (0-0-1) — but specificity is never even looked at, because
the layer test comes first and anything outside a layer counts as the last,
strongest layer.

That is the whole point of `@layer`: it puts low-priority CSS somewhere it
cannot win, however its selectors are written.

## Layers rank where they are declared

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  @layer base, theme, overrides;
  @layer overrides { .box { color: rgb(200, 0, 0); } }
  @layer base { .box { color: rgb(0, 0, 200); } }
  @layer theme { .box { color: rgb(0, 150, 0); } }
</style>
<p class="box" data-measure="color">Red, from the overrides layer</p>
```

```output
element | property | value
--------+----------+---------------
p.box   | color    | rgb(200, 0, 0)
```

All three selectors are identical, so specificity and order cannot separate
them. The blocks even appear in the opposite order to the one that decides.

The `@layer base, theme, overrides;` line at the top sets the ranking, and
writing that line first is exactly what it is for.

## !important flips the layer order

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  @layer base, overrides;
  @layer base { .box { color: rgb(0, 0, 200) !important; } }
  @layer overrides { .box { color: rgb(200, 0, 0); } }
  .unlayered { color: rgb(0, 150, 0); }
</style>
<p class="box unlayered" data-measure="color">Blue, from the weakest layer</p>
```

```output
element         | property | value
----------------+----------+---------------
p.box.unlayered | color    | rgb(0, 0, 200)
```

The **weakest** layer won, beating both a stronger layer and an unlayered
rule.

`!important` does not raise a declaration inside the normal ranking. It moves
it to a separate set of origins whose order runs backwards, so the first layer
becomes the strongest — the exact opposite of the example above.

**The full origin order, strongest first.** `!important` does not move a
declaration up this list by one step; it moves it to the other half of it, where
the order runs backwards.

| Rank | Origin | Note |
| --- | --- | --- |
| 1 | Browser `!important` | a handful of rules the browser will not let you break |
| 2 | Reader `!important` | why someone who needs 24px text beats a designer who wants 12px |
| 3 | Author `!important` | your `!important`, with the layer order **reversed** |
| 4 | Author inline `style=""` | above every other normal author rule |
| 5 | Author normal | your stylesheets, layers ranked in declared order |
| 6 | Reader normal | the reader's own stylesheet |
| 7 | Browser default | `p { margin-block: 1em }` and friends |

:::warning
Inline styles are fourth from the top, not first. One `!important` in an author
stylesheet beats an inline style — which is the only reason overriding a
third-party widget is ever possible.
:::

## With no rules at all, a property still has a value

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .parent { padding: 16px; background-color: #e8eef6; font-size: 18px; color: rgb(0, 100, 150); border-top: 3px solid rgb(0, 0, 0); }
</style>
<div class="parent">
  <span data-label="span with no rules at all" data-measure="color,border-top-width,display">This span has no rules of its own</span>
</div>
```

```output
element                   | property         | value
--------------------------+------------------+-----------------
span with no rules at all | color            | rgb(0, 100, 150)
span with no rules at all | border-top-width | 0px
span with no rules at all | display          | inline
```

Nothing styles the span, and every property still has a value. `color` came
from the parent. `border-top-width` is `0px` — not because its initial value
is zero (it is `medium`) but because a border with no style has no width.

Both of those are covered in [inheritance](/css/inheritance/).

## Why it works

Each test protects a different person's intention, and they run in the order
of whose intention should win.

**Origin** is first because the browser's defaults must never beat your
stylesheet, however they are written. The browser's `p { margin-block: 1em }`
is a suggestion, and one plain author rule has to be able to replace it.

**Layer** is next because it is your own statement about priority inside your
own CSS. Specificity used to be the only tool for that, which pushed everyone
into writing selectors for their weight rather than for what they matched —
that is where `.page .card .title.title` came from. A layer separates "how
strongly does this apply" from "what does this match".

**Specificity** is third, and only inside one layer of one origin.

**Order** is last, because it is the only test that can never tie.

The `!important` inversion makes sense once you ask what it is for. A base
layer saying "this must apply" has to mean something an override layer cannot
undo. If important declarations followed the normal ranking, `!important` in a
low layer would be worthless. Reversing them lets a foundation declare
something genuinely non-negotiable — and it is the same reason a reader's
`!important` beats an author's: somebody who needs 24px text must win over a
designer who wants 12px.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using specificity to fix a priority problem | Nothing changes — origin and layer were already decided before specificity was looked at | Move the rule into a later layer, or out of a layer entirely |
| Writing `@layer` blocks with no order line | The ranking comes from wherever each block happens to appear in the file | Declare `@layer base, theme, overrides;` once, at the top |
| Putting a reset outside a layer | Unlayered CSS is the strongest layer, so the reset overrides the components it was meant to sit under | `@layer reset { ... }`, with `reset` first in the order line |
| Treating `!important` as a bigger number | In a layered stylesheet it runs backwards, so the *weakest* layer wins | Fix the layer or the selector; `!important` changes which contest you are in |
| Assuming an inline style cannot be overridden | An author `!important` beats it every time | Use `!important` sparingly and deliberately, for exactly this |

## Practice

**Does an inline style beat `!important`?** They are in the same origin, so
the question is a real one.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0 0 4px; padding: 16px; background-color: #f1f3f6; font-size: 18px; font-weight: 700; }
  .boxed { color: rgb(0, 150, 0) !important; }
  .plain { color: rgb(0, 0, 200); }
</style>
<p class="boxed" style="color: rgb(200, 0, 0)" data-label="inline against important" data-measure="color">Inline against !important</p>
<p class="plain" style="color: rgb(200, 0, 0)" data-label="inline against a class" data-measure="color">Inline against a class</p>
```

```output
element                  | property | value
-------------------------+----------+---------------
inline against important | color    | rgb(0, 150, 0)
inline against a class   | color    | rgb(200, 0, 0)
```

No. An inline style sits above every normal author rule, which is why the
second one is red. But an `!important` declaration is in a stronger origin
than any normal rule, inline included, so the first one is green.

The full order, strongest first: the browser's `!important`, the reader's
`!important`, the author's `!important`, normal author rules with inline
styles at the top of them, normal reader styles, then the browser's defaults.
Inline is fourth from the top, not first.

:::keypoints
- The cascade is four comparisons in a fixed order: origin, layer, specificity, then order of appearance.
- The browser stops at the first test that separates two declarations, so specificity often never gets asked.
- Unlayered CSS counts as the last and strongest layer — put resets and defaults *inside* a layer.
- `@layer a, b, c;` declared once at the top is what sets the ranking; block order does not.
- `!important` moves a declaration to a separate set of origins whose layer order runs backwards.
- When no rule applies, an inherited property takes the parent value and everything else takes its initial value.
:::
