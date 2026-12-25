---
title: Custom properties, and how they fail
description: Custom properties inherit, cascade and resolve at computed-value time. What a fallback does, and what an invalid value really leaves behind — measured.
kind: lesson
track: css
block: B · Boxes, units and values
order: 12
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A custom property is a real inherited property whose value is almost any text, substituted into other declarations by var(). Because the substitution happens after parsing, an invalid result does not fall back to the previous rule — it makes the whole declaration unset.
faq:
  - question: Are custom properties the same as Sass variables?
    answer: No. A Sass variable is replaced before the browser sees it. A custom property is live in the browser, inherits, cascades, responds to media queries and can be changed from JavaScript.
  - question: What happens if a var() has no value?
    answer: The declaration using it becomes invalid at computed-value time, which means unset — inherited for an inherited property, initial for everything else. It does not fall back to an earlier rule.
  - question: Can I use a custom property in a media query?
    answer: Not in the condition. A media query is evaluated before computed values exist. @container with style queries is the modern way to branch on a value.
  - question: Why does my custom property not animate?
    answer: Because the browser treats it as text unless you register a type with @property. A registered property with syntax <length> or <color> interpolates properly.
---

A custom property looks like a variable and behaves like a property: it
inherits, it cascades, and it resolves per element.

On this page you will learn:

- why a custom property is a *property*, not a variable, and what that buys
- what `var()`'s fallback covers — and the case it does not
- what a broken `var()` actually leaves behind
- what `@property` adds, and why animation needs it

:::syntax
```css
:root { --space: 16px; }               /* declare, like any property */

.card  { padding: var(--space); }      /* substitute                 */
.card  { padding: var(--space, 8px); } /* with a fallback            */
.tight { --space: 4px; }               /* override for a subtree     */
```

It inherits, it cascades and it resolves per element. That is the whole feature.
:::

| | Sass variable | CSS custom property |
| --- | --- | --- |
| Resolved | before the browser sees the file | in the browser, per element |
| Inherits | no — there are no elements yet | **yes** |
| Cascades, responds to specificity | no | yes |
| Can be changed per subtree | no | yes — this is what theming is |
| Readable from JavaScript | no | yes, via `getComputedStyle` |
| Usable in a media query condition | yes | **no** — see below |
| Can hold arbitrary text (`1px solid red`) | yes | yes |

```html index.html
<style>
  :root { --space: 16px; --brand: rgb(10, 90, 160); }
  .card { padding: var(--space); color: var(--brand); }
  .tight { --space: 4px; }
</style>
<div class="card" data-label="card" data-measure="--space,padding-top,color"></div>
<div class="card tight" data-label="card with --space overridden" data-measure="--space,padding-top"></div>
<div class="tight">
  <div class="card" data-label="card inheriting a smaller --space" data-measure="--space,padding-top"></div>
</div>
```

```output
element                           | property    | value
----------------------------------+-------------+-----------------
card                              | --space     | 16px
card                              | padding-top | 16px
card                              | color       | rgb(10, 90, 160)
card with --space overridden      | --space     | 4px
card with --space overridden      | padding-top | 4px
card inheriting a smaller --space | --space     | 4px
card inheriting a smaller --space | padding-top | 4px
```

Three results from one `.card` rule. The second element redefined `--space` on
itself; the third **inherited** the redefinition from its parent, with no rule
of its own touching it.

That inheritance is the feature. A Sass variable could never do this, because
it is substituted before the browser sees the file — there is no element for
it to be relative to. A custom property is resolved per element, so one
declaration on an ancestor retunes everything beneath it.

## The fallback, and the thing that is not a fallback

```html index.html
<style>
  .has-fallback { margin-top: var(--nothing, 12px); }
  .chained { padding-top: var(--nothing, var(--also-nothing, 8px)); }
  .no-fallback { margin-left: 50px; margin-left: var(--nothing); }
</style>
<div class="has-fallback" data-label="var with a fallback" data-measure="margin-top"></div>
<div class="chained" data-label="chained fallbacks" data-measure="padding-top"></div>
<div class="no-fallback" data-label="var with no fallback, after a valid value" data-measure="margin-left"></div>
```

```output
element                                   | property    | value
------------------------------------------+-------------+------
var with a fallback                       | margin-top  | 12px
chained fallbacks                         | padding-top | 8px
var with no fallback, after a valid value | margin-left | 0px
```

The first two behave as expected. The third is the one to learn.

`margin-left: 50px` is declared, then overridden by `margin-left: var(--nothing)`
with no fallback. An ordinary invalid declaration — `margin-left: banana` —
would have been thrown away at parse time and the 50px would have stood. This
one was *syntactically fine* when parsed, and only failed later when `var()`
was substituted. At that point it is too late to discard it, so the property
becomes **unset**, and the earlier 50px is gone.

## What an invalid substituted value does

```html index.html
<style>
  body { margin: 0; }
  .holder { width: 500px; color: rgb(0, 120, 60); }
  .bad { --w: banana; width: 200px; width: var(--w); }
  .good { --w: 200px; width: var(--w); }
  .inherited { --c: not-a-colour; color: rgb(200, 0, 0); color: var(--c); }
</style>
<div class="holder">
  <div class="bad" data-label="width from an invalid custom property" data-measure="width,--w"></div>
  <div class="good" data-label="width from a valid one" data-measure="width"></div>
  <div class="inherited" data-label="colour from an invalid one" data-measure="color"></div>
</div>
```

```output
element                               | property | value
--------------------------------------+----------+----------------
width from an invalid custom property | width    | 500px
width from an invalid custom property | --w      | banana
width from a valid one                | width    | 200px
colour from an invalid one            | color    | rgb(0, 120, 60)
```

The first element asked for `width: 200px` and then for `width: var(--w)`
where `--w` is `banana`. The result is not 200px and not zero: `width` became
`unset`, which for a non-inherited property means `initial`, which for `width`
is `auto` — so the element filled its 500px container.

The last row shows the other half of `unset`. `color` *is* inherited, so the
invalid substitution did not reset it to black — it took the green from the
container, which is what `unset` means for an inherited property. The red
declared on the line above was discarded exactly as the 200px was.

This is the single most surprising behaviour of custom properties, and the
rule worth memorising is short: **a broken `var()` does not fall back to your
previous rule, it unsets the property.** Write a fallback in the `var()`
itself if a sensible default matters.

**What `var()` does when things go wrong.**

| Situation | Result |
| --- | --- |
| `var(--x)` where `--x` was never declared | the declaration is invalid at computed-value time → **`unset`** |
| `var(--x, 12px)` where `--x` was never declared | `12px` — the fallback applies |
| `var(--x)` where `--x: banana` | `unset`. The property *had* a value; it was just unusable |
| `var(--x, 12px)` where `--x: banana` | **still `unset`** — a fallback covers a missing value, not a bad one |
| An earlier valid declaration of the same property | **discarded**. The cascade chose a winner before substitution ran |
| A registered `@property` with a bad value | rejected at declaration time; the `initial-value` is used instead |

`unset` then means *inherited* for an inherited property such as `color`, and
*initial* for everything else — so `width` becomes `auto` and
`background-color` becomes transparent.

:::warning
This is the single most surprising behaviour of custom properties, and the rule
is short: **a broken `var()` does not fall back to your previous rule, it unsets
the property.** `width: 200px; width: var(--broken);` leaves you with `auto`,
not 200px.
:::

## A registered property has a type

```html index.html
<style>
  @property --shade {
    syntax: "<color>";
    inherits: false;
    initial-value: rgb(100, 100, 100);
  }
  .plain { --tint: nonsense; background-color: var(--tint, rgb(240, 240, 240)); }
  .typed { --shade: nonsense; background-color: var(--shade); }
</style>
<div class="plain" data-label="unregistered, invalid value" data-measure="--tint,background-color"></div>
<div class="typed" data-label="registered as a colour, invalid value" data-measure="--shade,background-color"></div>
```

```output
element                               | property         | value
--------------------------------------+------------------+-------------------
unregistered, invalid value           | --tint           | nonsense
unregistered, invalid value           | background-color | rgba(0, 0, 0, 0)
registered as a colour, invalid value | --shade          | rgb(100, 100, 100)
registered as a colour, invalid value | background-color | rgb(100, 100, 100)
```

The unregistered property happily holds the text `nonsense` — any custom
property will, because to the parser it is just a token stream. Its
`background-color` came out **transparent**, and that is the sharpest detail
on this page: the `var(--tint, rgb(240, 240, 240))` fallback was *not* used.
A fallback applies when the property has no value at all, not when its value
turns out to be unusable — and `--tint` had a value, namely `nonsense`. So
the declaration failed at computed-value time and became `unset`, which for
`background-color` is transparent.

The **registered** property is the fix. `--shade` reports the `initial-value`
declared in `@property`, because a value that does not match the declared
`syntax` is rejected there and then, and the initial value is used instead.

Registering a property buys three things: a type, a real initial value, and —
the reason most people reach for it — the ability to animate, because the
browser now knows how to interpolate between two values instead of treating
them as opaque text.

## Why it works

The name "custom property" is more accurate than "CSS variable", and taking it
literally explains everything above.

A custom property participates in the cascade exactly like `color` or
`margin`: it is declared in rules, selected by specificity, inherited unless
told otherwise, and computed per element. That is what makes
`.dark-theme { --bg: black }` work — it is not a variable being reassigned, it
is a property being set on a subtree.

The failure behaviour follows from *when* `var()` is substituted. CSS parsing
happens first and knows nothing about custom property values; the grammar for
a custom property is "almost any sequence of tokens", so `--w: banana` is a
perfectly valid declaration. Substitution happens later, at computed-value
time, and by then the cascade has already finished choosing a winner. The
losing `width: 200px` was discarded when it lost, not kept as a spare. So when
the winner turns out to be nonsense, there is nothing to fall back *to*, and
the specification's answer is to treat the property as `unset`.

This is sometimes called a design flaw and it is really a consequence of
letting custom properties hold arbitrary text, which is also what makes them
useful — you can store `1px solid red`, a whole `grid-template`, or a
fragment of a shorthand. Allowing that and also validating at parse time are
mutually exclusive. `@property` is the opt-in that restores validation for the
cases that want it.

The one genuine limitation is media queries. `@media (min-width: var(--bp))`
does not work and cannot: a media query is evaluated to decide which rules
apply, which happens before any element has computed values, and a custom
property has no value except on an element. Container style queries are the
modern answer for branching on a value.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a broken `var()` to leave the previous declaration standing | The property becomes `unset`, which is frequently worse than either value — `width` lands on `auto`, not your 200px | Treat `var()` as a one-way door; there is no spare declaration behind it |
| Omitting the fallback in `var()` | A missing property silently unsets the declaration | `var(--space, 8px)` — one extra argument turns a silent `unset` into a sensible default |
| Expecting the fallback to cover a *bad* value | `var(--tint, #eee)` where `--tint: nonsense` still unsets the declaration; the fallback only covers *no value at all* | Register the property with `@property` so a bad value is rejected and the `initial-value` is used |
| Using a custom property in a media query condition | `@media (min-width: var(--bp))` cannot work — media queries are evaluated before any element has computed values | A container style query, or a class on the root |
| Animating an unregistered custom property | It jumps rather than interpolates, because the browser has no type to interpolate between | `@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }` |
| Treating it as a Sass variable | You expect substitution at build time and are surprised when a parent's declaration retunes the subtree | That retuning *is* the feature — a property set on an element, not a name reassigned |

## Practice

**Does a custom property defined on an element apply to that same element's
own declarations?** Predict it — the answer explains why theming works at all.

```html index.html
<style>
  body { margin: 0; }
  .self { --pad: 24px; padding: var(--pad); }
  .parent { --pad: 8px; }
</style>
<div class="self" data-label="defines and uses --pad on itself" data-measure="--pad,padding-top"></div>
<div class="parent">
  <div class="self" data-label="redefines it, ignoring the parent" data-measure="--pad,padding-top"></div>
</div>
```

```output
element                           | property    | value
----------------------------------+-------------+------
defines and uses --pad on itself  | --pad       | 24px
defines and uses --pad on itself  | padding-top | 24px
redefines it, ignoring the parent | --pad       | 24px
redefines it, ignoring the parent | padding-top | 24px
```

Yes. A custom property set on an element is in scope for that element's own
declarations, not only for its descendants — the value is computed before the
properties that reference it. The second element proves the other half: its
own `--pad: 24px` beats the 8px it would otherwise have inherited, because
inheritance is the last resort and an explicit declaration always wins.

:::keypoints
- A custom property is a real inherited property whose value is almost any text, substituted by `var()`.
- Because it resolves per element, setting one on an ancestor retunes everything beneath it — that is what theming is.
- `var()`'s fallback covers a property with **no value**, not a property with a bad one.
- A broken `var()` makes the declaration invalid at computed-value time, so the property becomes `unset` — and any earlier declaration is already gone.
- `unset` means inherited for an inherited property and initial for everything else.
- `@property` adds a type, a real initial value, and the ability to animate.
:::
