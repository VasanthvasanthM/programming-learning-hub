---
title: Specificity, counted properly
description: Specificity is three numbers compared in order, not one score. Which declaration won is measured here, including the case where a class beats an id.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 2
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Specificity is three counts compared left to right — ids, then classes and attributes and pseudo-classes, then elements and pseudo-elements. A higher count in an earlier column wins outright, so one id beats any number of classes and no number of classes ever adds up to an id.
faq:
  - question: Is specificity a single number?
    answer: No, and treating it as one is the usual mistake. It is three counts compared in order, so 0-11-0 loses to 1-0-0 however large the middle number grows.
  - question: Does the order of rules matter?
    answer: Only between rules of equal specificity. When specificity differs the later rule does not win; when it is equal, the last one declared does.
  - question: Where does an inline style sit?
    answer: Above all of them in the same origin, as though it were a fourth column. Only !important beats it, which is why inline styles are so hard to override.
  - question: How do I lower a selector's specificity?
    answer: Wrap part of it in :where(), which always contributes zero. That is the supported way to publish defaults that are easy to override.
---

Specificity decides which declaration wins when two rules set the same
property on the same element. It is **three counts, compared in order**:

| Column | Counts |
|---|---|
| A | id selectors |
| B | classes, attribute selectors, pseudo-classes |
| C | element names, pseudo-elements |

```html index.html
<style>
  p { color: rgb(10, 10, 10); }
  .text { color: rgb(20, 20, 20); }
  p.text.highlight { color: rgb(30, 30, 30); }
  #intro { color: rgb(40, 40, 40); }
</style>
<p id="intro" class="text highlight" data-measure="color">Which rule won?</p>
```

```output
element                | property | value
-----------------------+----------+----------------
p#intro.text.highlight | color    | rgb(40, 40, 40)
```

`rgb(40, 40, 40)` is the id rule. The selector `p.text.highlight` counts
0-2-1 and the id counts 1-0-0, and because column A is compared first, the two
classes and the element name together are worth nothing against it. **No
number of classes adds up to one id.**

## Equal specificity: the last one wins

```html index.html
<style>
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

Both selectors count 0-1-0, so the tie is broken by **document order in the
stylesheet** — `.b` is declared second and wins. The order of the classes in
the `class` attribute is irrelevant, which is worth proving, because almost
everybody assumes it matters at least once.

## !important changes which comparison happens

```html index.html
<style>
  #precise { color: rgb(40, 40, 40); }
  .loud { color: rgb(200, 0, 0) !important; }
</style>
<p id="precise" class="loud" data-label="class with !important against an id" data-measure="color">Red?</p>
```

```output
element                             | property | value
------------------------------------+----------+---------------
class with !important against an id | color    | rgb(200, 0, 0)
```

The class wins. `!important` does not add specificity — it moves the
declaration into a **different origin layer** that is compared before the
normal one. Specificity is then used only to settle ties *within* that layer,
which is why two competing `!important` rules go back to counting columns, and
why the escalation never ends once it starts.

## :where() is the escape hatch

```html index.html
<style>
  :where(#app .card) p { color: rgb(0, 0, 200); }
  p { color: rgb(0, 150, 0); }
</style>
<div id="app"><div class="card">
  <p data-measure="color">Which one?</p>
</div></div>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 150, 0)
```

The first selector would normally count 1-1-1 and win easily. Inside
`:where()` it counts **0-0-1** — only the `p` outside the brackets — so the
plain `p` rule declared afterwards wins on document order. This is how a
framework ships defaults that any author rule can override without a fight.

## Why it works

The three columns exist to express a simple intention: **a more specific
description of an element should beat a more general one**, and an id is the
most specific description there is, because it identifies exactly one element.

Comparing the columns in order rather than adding them is what makes that
intention hold. If the counts were summed, eleven classes would outrank an id,
and a long selector written for a nested component would start overriding
rules that were deliberately targeted at one element. Lexicographic
comparison keeps each column's meaning intact: "this applies to one specific
element" always beats "this applies to things with these features", which
always beats "this applies to every element of this kind".

The useful consequence is practical. If your rule is losing, do not escalate —
*count the columns*. Nearly every specificity problem in a real codebase is
one of three things: an id in the winning selector, an inline style, or an
`!important` somewhere further up the file. Raising your own selector works
once and makes the next person's problem worse, which is how a stylesheet ends
up with `#app .page .card .title.title` in it.

The ordering of origins around all of this is worth knowing, strongest first:
the browser's own `!important` rules, then the reader's `!important` styles,
then the author's `!important`, then normal author rules (with inline styles
above the rest of them), then normal reader styles, then the browser's
defaults. Note that the important origins run in the **opposite** order to the
normal ones. That is deliberate: a reader who needs larger text has to be able
to win against a designer who wants 12px, and the browser has to be able to
protect the few things no page may override.

## Common mistakes

**Treating specificity as one number.** 0-11-0 loses to 1-0-0. Compare the
columns in order.

**Assuming the order of classes in the attribute matters.** It does not. Only
the order in the stylesheet does, and only for equal specificity.

**Reaching for `!important` to win.** It moves the fight to a layer where the
only reply is another `!important`. Fix the selector instead.

**Adding ids to selectors to raise specificity.** Every rule written
afterwards now has to clear the same bar.

## Practice

**Which wins: an attribute selector or a class?** Predict it, then read the
measurement.

```html index.html
<style>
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

`p[data-state]` wins at 0-1-1, because an attribute selector counts in column
B exactly like a class, and the element name adds a point in column C that
neither of the others has. The first two rules both count 0-1-0, so the third
is the most specific — attribute selectors are not a weaker kind of selector,
they are classes by another name.
