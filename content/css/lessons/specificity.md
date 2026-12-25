---
title: Specificity, counted properly
description: Specificity is three numbers compared in order, not one score. See which declaration won, including the case where a class beats an id.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 2
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Specificity is three counts compared from the left — ids, then classes and attributes and pseudo-classes, then element names. A higher count in an earlier column wins outright, so one id beats any number of classes, and no pile of classes ever adds up to an id.
faq:
  - question: Is specificity a single number?
    answer: No, and treating it as one is the usual mistake. It is three counts compared in order, so 0-11-0 still loses to 1-0-0 however big the middle number gets.
  - question: Does the order of the rules matter?
    answer: Only between rules of equal specificity. When specificity differs the later rule does not win; when it is equal, the last one declared does.
  - question: Where does an inline style sit?
    answer: Above all of them in the same origin, like a fourth column. Only !important beats it, which is why inline styles are so hard to override.
  - question: How do I lower a selector's specificity?
    answer: Wrap part of it in :where(), which always counts as zero. That is the supported way to ship defaults other people can override easily.
---

Specificity decides which rule wins when two of them set the same property on
the same element. It is **three counts, compared in order**:

| Column | Counts |
|---|---|
| A | id selectors |
| B | classes, attribute selectors, pseudo-classes |
| C | element names, pseudo-elements |

On this page you will learn:

- how to count the three columns, and why they are compared rather than summed
- which selectors land in which column
- what `!important` actually does, since it is not extra specificity
- how `:where()` lets you ship a rule that is easy to override

:::syntax
```css
/*          A  B  C  */
#intro          /* 1-0-0 */
.card.open      /* 0-2-0 */
a[href^="/"]    /* 0-1-1 */
ul > li::marker /* 0-0-3 */
:where(#app) p  /* 0-0-1 — the :where() part weighs nothing */
```

Compare column A first. Only if it ties does column B matter, then C.
:::

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  p { color: rgb(10, 10, 10); }
  .text { color: rgb(20, 20, 20); }
  p.text.highlight { color: rgb(30, 30, 30); }
  #intro { color: rgb(40, 40, 40); }
</style>
<p id="intro" class="text highlight" data-measure="color">Four rules, one colour</p>
```

```output
element                | property | value
-----------------------+----------+----------------
p#intro.text.highlight | color    | rgb(40, 40, 40)
```

The id rule won. `p.text.highlight` counts 0-2-1 and `#intro` counts 1-0-0,
and column A is compared first — so two classes and a tag name are worth
nothing against it.

**No number of classes adds up to one id.**

Nothing else counts at all: the universal selector `*`, every combinator
(` `, `>`, `+`, `~`) and anything inside `:where()` contribute zero.

**Worked counts, weakest first.**

| Selector | A-B-C | Beats |
| --- | --- | --- |
| `*` | 0-0-0 | nothing |
| `p` | 0-0-1 | `*` |
| `p::before` | 0-0-2 | `p` |
| `.text` | 0-1-0 | any number of tag names |
| `[data-state]` | 0-1-0 | exactly as much as a class |
| `a[href^="/"]` | 0-1-1 | `.text` and `[data-state]` |
| `p.text.highlight` | 0-2-1 | everything above it |
| `#intro` | 1-0-0 | any number of classes |
| `style="…"` | above all of them | every normal author rule |

:::warning
`:is()` and `:not()` take the specificity of their **strongest** argument, so
`:is(p, #intro)` counts 1-0-0 even when it matched a plain `<p>`. `:where()` is
the only one that always counts zero.
:::

## Equal specificity: the last one wins

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  .a { color: rgb(0, 0, 200); }
  .b { color: rgb(0, 150, 0); }
</style>
<p class="b a" data-label="class order in the markup" data-measure="color">Green or blue?</p>
```

```output
element                   | property | value
--------------------------+----------+---------------
class order in the markup | color    | rgb(0, 150, 0)
```

Both selectors count 0-1-0, so the tie goes to **whichever came last in the
stylesheet** — that is `.b`, and the text is green.

The order of the names in the `class` attribute makes no difference at all.
Worth proving, because nearly everyone assumes it does once.

## !important changes which fight you are in

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  #precise { color: rgb(40, 40, 40); }
  .loud { color: rgb(200, 0, 0) !important; }
</style>
<p id="precise" class="loud" data-label="class with !important against an id" data-measure="color">A class beat an id</p>
```

```output
element                             | property | value
------------------------------------+----------+---------------
class with !important against an id | color    | rgb(200, 0, 0)
```

The class won. `!important` does not add specificity — it moves the
declaration into a **separate layer** that is checked before the normal one.

Specificity then only settles ties inside that layer. That is why two
competing `!important` rules go back to counting columns, and why the
escalation never stops once it starts.

## :where() is the escape hatch

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  :where(#app .card) p { color: rgb(0, 0, 200); }
  p { color: rgb(0, 150, 0); }
</style>
<div id="app"><div class="card">
  <p data-measure="color">The plain p rule won</p>
</div></div>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 150, 0)
```

That first selector would normally count 1-1-1 and win easily. Inside
`:where()` it counts **0-0-1** — only the `p` outside the brackets — so the
plain `p` rule after it wins on order.

This is how a framework ships defaults that your own rules can override
without a fight.

## Why it works

The three columns say one thing: **a more specific description of an element
should beat a vaguer one**. An id is the most specific description there is,
because it names a single element.

Comparing the columns in order, instead of adding them up, is what keeps that
true. If they were summed, eleven classes would outrank an id, and a long
selector written for some nested component would start overriding rules aimed
at one element on purpose.

So when your rule is losing, do not escalate — *count the columns*. Almost
every specificity problem in a real codebase is one of three things: an id in
the winning selector, an inline style, or an `!important` higher up the file.
Raising your own selector works once and makes the next person's job worse.
That is how a stylesheet ends up containing `#app .page .card .title.title`.

The full order of origins is worth knowing, strongest first: the browser's own
`!important` rules, the reader's `!important` styles, the author's
`!important`, normal author rules (with inline styles above the rest), normal
reader styles, then the browser's defaults. The important ones run in the
**opposite** order to the normal ones, deliberately: a reader who needs bigger
text has to be able to beat a designer who wants 12px.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Treating specificity as one number | 0-11-0 loses to 1-0-0, and the result looks arbitrary | Compare the columns in order, left first; no pile of classes ever reaches an id |
| Thinking the order of classes in the `class` attribute matters | You swap them, nothing changes, and you conclude CSS is broken | Only the order in the **stylesheet** matters, and only to break a tie |
| Reaching for `!important` to win | The fight moves to a layer where the only reply is another `!important` | Count the columns and find what is actually winning — usually an id, an inline style, or an `!important` higher up |
| Adding ids to raise specificity | Every rule written afterwards has to clear the same bar, and you get `#app .page .card .title.title` | Lower the winning rule instead, or wrap part of it in `:where()` |
| Using `:is()` where you wanted no weight | It inherits the weight of its strongest argument | `:where()` always counts zero |

## Practice

**Which wins — an attribute selector or a class?** Guess, then read the
measurement.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0; padding: 18px; background-color: #f1f3f6; font-size: 20px; font-weight: 700; }
  [data-state="open"] { color: rgb(0, 0, 200); }
  .panel { color: rgb(0, 150, 0); }
  p[data-state] { color: rgb(200, 0, 0); }
</style>
<p class="panel" data-state="open" data-measure="color">Which colour?</p>
```

```output
element | property | value
--------+----------+---------------
p.panel | color    | rgb(200, 0, 0)
```

`p[data-state]` wins at 0-1-1. An attribute selector counts in column B
exactly like a class, and the tag name adds a point in column C that the
other two do not have. The first two both count 0-1-0.

Attribute selectors are not a weaker kind of selector. They are classes by
another name.

:::keypoints
- Specificity is three counts — ids, then classes/attributes/pseudo-classes, then element names — compared from the left.
- A higher count in an earlier column wins outright. No number of classes ever adds up to one id.
- Equal specificity is settled by which rule comes last in the stylesheet, never by the order of names in the `class` attribute.
- Attribute selectors count exactly like classes; they are not a weaker kind of selector.
- `!important` adds no specificity — it moves the declaration to a separate, stronger set of origins.
- `:where()` always counts as zero, which is how a framework ships defaults you can override without a fight.
:::
