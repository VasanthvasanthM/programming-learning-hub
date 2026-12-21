---
title: Selectors, and what they actually match
description: Every selector is a question about an element and its ancestors. The combinators, the ones that read right to left, and why :where costs nothing.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 1
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A selector describes an element by its own features and by the elements around it. The rightmost part names the element being styled and everything to the left is a condition on its ancestors or siblings, which is why reading a selector backwards is the only way to see what it targets.
faq:
  - question: What is the difference between a space and a greater-than sign?
    answer: A space matches any descendant at any depth; the greater-than sign matches only a direct child. The child combinator is the stricter and usually the one you mean.
  - question: Does :is() behave like :where()?
    answer: They match the same elements. :is() takes the specificity of its most specific argument, :where() always contributes zero, which makes :where() the right tool for defaults.
  - question: Can a selector look at a parent?
    answer: Yes, with :has(). It is supported everywhere now, and it is the only selector that lets a condition about a descendant style the ancestor.
  - question: Is a long selector slower?
    answer: Almost never enough to matter. Browsers match right to left and reject non-matching elements on the first part. Write for clarity; the measurable cost is in layout, not in matching.
---

A selector is a question. The answer is a set of elements, and the only
reliable way to predict that set is to read the selector **from the right**:
the last part names the element being styled, and everything before it is a
condition.

```html index.html
<style>
  body { margin: 0; }
  .card p { color: rgb(200, 0, 0); }
  .card > p { font-weight: 700; }
</style>
<div class="card">
  <p data-label="direct child p" data-measure="color,font-weight">A</p>
  <blockquote>
    <p data-label="grandchild p" data-measure="color,font-weight">B</p>
  </blockquote>
</div>
```

```output
element        | property    | value
---------------+-------------+---------------
direct child p | color       | rgb(200, 0, 0)
direct child p | font-weight | 700
grandchild p   | color       | rgb(200, 0, 0)
grandchild p   | font-weight | 400
```

Both paragraphs are red because `.card p` matches a descendant at any depth.
Only the first is bold, because `.card > p` requires the paragraph to be a
*direct child*. One character is the whole difference, and the deeper
paragraph is the one that catches people out when a component is later wrapped
in something.

## Siblings move forwards only

```html index.html
<style>
  h2 + p { color: rgb(0, 120, 0); }
  h2 ~ p { font-style: italic; }
</style>
<p data-label="p before the heading" data-measure="color,font-style">Before</p>
<h2>A heading</h2>
<p data-label="p immediately after" data-measure="color,font-style">First after</p>
<p data-label="later p" data-measure="color,font-style">Second after</p>
```

```output
element              | property   | value
---------------------+------------+---------------
p before the heading | color      | rgb(0, 0, 0)
p before the heading | font-style | normal
p immediately after  | color      | rgb(0, 120, 0)
p immediately after  | font-style | italic
later p              | color      | rgb(0, 0, 0)
later p              | font-style | italic
```

`+` is the next sibling, `~` is any following sibling. Neither looks
backwards: the paragraph *before* the heading matches nothing, because CSS
sibling combinators only ever point forwards.

## :has() is the one that looks the other way

```html index.html
<style>
  .card { border: 2px solid rgb(120, 120, 120); }
  .card:has(img) { border-color: rgb(0, 90, 200); }
  .card:not(:has(img)) { border-style: dashed; }
</style>
<div class="card" data-label="card containing an image" data-measure="border-top-color,border-top-style">
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E" alt="">
</div>
<div class="card" data-label="card with no image" data-measure="border-top-color,border-top-style">
  <p>Text only</p>
</div>
```

```output
element                  | property         | value
-------------------------+------------------+-------------------
card containing an image | border-top-color | rgb(0, 90, 200)
card containing an image | border-top-style | solid
card with no image       | border-top-color | rgb(120, 120, 120)
card with no image       | border-top-style | dashed
```

`:has()` tests a condition about descendants and styles the *ancestor*. It is
the one thing CSS could not do for twenty years, and it removes a very large
category of "add a class in JavaScript" workarounds.

## :where() matches the same elements and costs nothing

```html index.html
<style>
  :where(.theme) a { color: rgb(0, 0, 200); }
  .content a { color: rgb(200, 0, 100); }
</style>
<div class="theme content">
  <a href="/css/specificity/" data-measure="color">Which rule won?</a>
</div>
```

```output
element | property | value
--------+----------+-----------------
a       | color    | rgb(200, 0, 100)
```

`:where(.theme) a` has the specificity of `a` alone — the class inside
`:where()` contributes nothing — so the single class in `.content a` wins. Use
`:where()` for defaults you expect to be overridden, and `:is()` when you want
the specificity to count.

## Why it works

Browsers match selectors **right to left**, and understanding that explains
both the behaviour and the performance.

Consider `.card > p`. A left-to-right engine would have to find every
`.card`, then walk all of its children. Instead the engine starts from the
element it is styling — a `<p>` — and asks "is my parent a `.card`?". If not,
it stops immediately. The rightmost part, called the *key selector*, is
therefore the filter that rejects almost everything, and the rest is only
evaluated for the few elements that get past it.

This is why a long descendant selector is not the performance problem people
fear, and why the rightmost part is the one worth making specific. It is also
why the sibling combinators point forwards: matching backwards would mean that
inserting an element could change the styling of elements already laid out
above it, and the engine would have to re-check everything before it.

`:has()` breaks that rule deliberately, which is why it took so long to
arrive. The browser must now re-evaluate an ancestor when a descendant
changes, and the whole implementation effort was about making that
invalidation cheap enough to allow. It is fine to use; it is simply the one
selector that genuinely costs something.

## Common mistakes

**Using a descendant space when you mean a child.** `.nav a` will reach into
a dropdown nested three levels down. `.nav > ul > li > a` says what you meant.

**Expecting `~` or `+` to look backwards.** There is no previous-sibling
combinator. Reach for `:has()` or reorder the markup.

**Reaching for `!important` when a selector does not apply.** Read the
selector right to left first; the usual cause is that the key selector never
matched at all.

**Using `:is()` where you wanted no specificity.** `:is(#app)` carries an id's
weight into every rule it appears in. `:where(#app)` carries nothing.

## Practice

**Which paragraph does `.card > :first-child` match?** Predict it before
reading — `:first-child` is about position among siblings, not about type.

```html index.html
<style>
  .card > :first-child { color: rgb(0, 100, 0); }
  .card > p:first-of-type { font-weight: 700; }
</style>
<div class="card">
  <h3 data-label="the h3, first child" data-measure="color,font-weight">Title</h3>
  <p data-label="the first p" data-measure="color,font-weight">First paragraph</p>
  <p data-label="the second p" data-measure="color,font-weight">Second paragraph</p>
</div>
```

```output
element             | property    | value
--------------------+-------------+---------------
the h3, first child | color       | rgb(0, 100, 0)
the h3, first child | font-weight | 700
the first p         | color       | rgb(0, 0, 0)
the first p         | font-weight | 700
the second p        | color       | rgb(0, 0, 0)
the second p        | font-weight | 400
```

`:first-child` matched the `<h3>`, because the heading is the first child —
not the first paragraph. `:first-of-type` is the one that counts per element
type, and it matched the first `<p>`. Writing `p:first-child` here would have
matched nothing at all, which is the single most common selector surprise in
CSS.
