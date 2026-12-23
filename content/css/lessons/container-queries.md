---
title: Container queries
description: A component that adapts to the space it was given rather than to the window. What container-type costs, why a parent must opt in, and the units that come with it.
kind: lesson
track: css
block: F · Responsive
order: 26
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A container query styles an element according to the size of an ancestor that has opted in with container-type, so the same component can be narrow in a sidebar and wide in a main column with no knowledge of the window. It is the question media queries could never ask.
faq:
  - question: Why does my container query do nothing?
    answer: Almost always a missing container-type on the ancestor. A container query only sees elements that have opted in, and it can never match the element it styles — only an ancestor.
  - question: What does container-type inline-size cost?
    answer: It makes the element a size containment boundary on the inline axis, so its width can no longer be determined by its contents. In practice that is what you want for a layout container and is wrong for one meant to shrink-wrap.
  - question: Can I query the container an element is in from that element?
    answer: No. The container must be an ancestor, which is why a component usually gets a wrapper whose only job is to be the container.
  - question: What are cqw and cqi units?
    answer: Percentages of the query container rather than the viewport. 50cqi is half the container's inline size, which is what vw was always being used to approximate.
---

A media query asks about the window. A container query asks about **the space
this component was actually given**, which is almost always the question that
was meant.

```html index.html
<style>
  body { margin: 0; }
  .holder { container-type: inline-size; }
  .wide { width: 500px; }
  .narrow { width: 250px; }
  .card { display: grid; grid-template-columns: 1fr; gap: 4px; padding: 4px; }
  .card > div { height: 20px; }
  @container (min-width: 400px) {
    .card { grid-template-columns: 120px 1fr; gap: 16px; padding: 16px; }
  }
</style>
<div class="holder wide" data-label="holder at 500px">
  <div class="card" data-label="the same card, wide" data-measure="grid-template-columns,padding-top"></div>
</div>
<div class="holder narrow" data-label="holder at 250px">
  <div class="card" data-label="the same card, narrow" data-measure="grid-template-columns,padding-top"></div>
</div>
```

```output
element               | property              | value
----------------------+-----------------------+------------
the same card, wide   | grid-template-columns | 120px 332px
the same card, wide   | padding-top           | 16px
the same card, narrow | grid-template-columns | 242px
the same card, narrow | padding-top           | 4px
```

One `.card` rule, two completely different layouts: a two-column card with
16px padding inside the 500px holder, a single stacked column with 4px padding
inside the 250px one.

Nothing here knows the window's width, and nothing needs to. That is why this
page can measure the behaviour and the [media queries](/css/media-queries/)
page cannot — the condition is a container this example controls, not a
viewport the runner has pinned.

## The parent has to opt in

```html index.html
<style>
  body { margin: 0; }
  .opted { container-type: inline-size; width: 500px; }
  .plain { width: 500px; }
  .card { padding: 4px; }
  @container (min-width: 400px) { .card { padding: 30px; } }
</style>
<div class="opted" data-label="ancestor with container-type" data-measure="container-type">
  <div class="card" data-label="its card" data-measure="padding-top"></div>
</div>
<div class="plain" data-label="ancestor without container-type" data-measure="container-type">
  <div class="card" data-label="its card" data-measure="padding-top"></div>
</div>
```

```output
element                         | property       | value
--------------------------------+----------------+------------
ancestor with container-type    | container-type | inline-size
its card                        | padding-top    | 30px
ancestor without container-type | container-type | normal
its card                        | padding-top    | 4px
```

Same width, same rule, two answers. The second ancestor has
`container-type: normal` — the default — so it is not a query container, the
`@container` block finds nothing to measure against, and the card keeps its
4px.

This is the one piece of setup container queries require, and the usual reason
they appear not to work. A query can only ever match an **ancestor**, never
the element it styles, so a component that wants to respond to its own width
needs a wrapper whose only job is to be the container.

## Named containers pick which ancestor to ask

```html index.html
<style>
  body { margin: 0; }
  .page { container: layout / inline-size; width: 900px; }
  .panel { container: panel / inline-size; width: 300px; }
  .widget { padding: 4px; outline-width: 1px; outline-style: solid; }
  @container layout (min-width: 800px) { .widget { padding: 24px; } }
  @container panel (min-width: 800px) { .widget { outline-width: 9px; } }
</style>
<div class="page">
  <div class="panel">
    <div class="widget" data-label="widget inside a 300px panel inside a 900px page" data-measure="padding-top,outline-width"></div>
  </div>
</div>
```

```output
element                                         | property      | value
------------------------------------------------+---------------+------
widget inside a 300px panel inside a 900px page | padding-top   | 24px
widget inside a 300px panel inside a 900px page | outline-width | 1px
```

The widget has two containers above it. The query named `layout` asked the
900px page and matched, giving 24px of padding. The query named `panel` asked
the 300px panel and did not match, so the outline stayed 1px.

Without names, `@container` always addresses the **nearest** eligible
ancestor, which here would be the panel. Naming is how a component reaches
past its immediate wrapper to the page-level container, and it is worth doing
as soon as containers nest.

## Container units

```html index.html
<style>
  body { margin: 0; }
  .holder { container-type: inline-size; width: 400px; }
  .half { width: 50cqi; height: 20px; }
  .padded { padding: 5cqi; }
</style>
<div class="holder">
  <div class="half" data-label="width: 50cqi of a 400px container" data-measure="width"></div>
  <div class="padded" data-label="padding: 5cqi" data-measure="padding-top"></div>
</div>
```

```output
element                           | property    | value
----------------------------------+-------------+------
width: 50cqi of a 400px container | width       | 200px
padding: 5cqi                     | padding-top | 20px
```

`50cqi` is half the container's inline size: 200px of 400px. `5cqi` is 20px.

These are the units `vw` was always being used to fake. A heading sized in
`vw` inside a sidebar is sized by the window and comes out absurd; the same
heading in `cqi` is sized by the sidebar. The family is `cqw`, `cqh`, `cqi`,
`cqb`, `cqmin` and `cqmax`, and `cqi` — inline size — is the one to reach for
by default, because it follows the writing direction.

## Why it works

A container query needs a guarantee that a media query does not: that the
container's size can be known **before** its contents are laid out. Otherwise
the reasoning is circular — the children's styles depend on the container's
width, which depends on the children.

`container-type: inline-size` provides that guarantee by applying size
containment on the inline axis. The element's width is now determined entirely
from the outside, and its contents cannot influence it. That is precisely why
the opt-in exists and cannot be made the default: it would change the sizing
of every shrink-to-fit box on the web.

The same reasoning explains why a query can never match the element it styles.
If `.card` could query itself, its own styles would feed back into its own
size. Requiring an ancestor breaks the loop, and the wrapper-plus-component
pattern is the shape that falls out of it.

The practical consequence is the big one. A component written with container
queries is genuinely portable: it behaves correctly in a sidebar, a modal, a
grid cell and a full-width page, with no knowledge of where it was placed and
no breakpoints agreed with anybody. That is a real change in how component CSS
is written, and it removes most of the reason breakpoint conventions existed.

## Common mistakes

**No `container-type` on the ancestor.** The query silently matches nothing.

**Querying the element that is styled.** A container must be an ancestor; add
a wrapper.

**`container-type: size` when `inline-size` was meant.** The full `size`
containment requires a known height too, so the element collapses unless you
give it one.

**`vw` for type inside a component.** Use `cqi` and the component works
wherever it is placed.

## Practice

**Which container does an unnamed `@container` query ask when containers are
nested?** Predict whether it is the nearest or the outermost.

```html index.html
<style>
  body { margin: 0; }
  .outer { container-type: inline-size; width: 900px; }
  .inner { container-type: inline-size; width: 200px; }
  .thing { padding: 4px; }
  @container (min-width: 500px) { .thing { padding: 40px; } }
</style>
<div class="outer" data-label="outer container, 900px">
  <div class="inner" data-label="inner container, 200px">
    <div class="thing" data-label="the queried element" data-measure="padding-top"></div>
  </div>
</div>
```

```output
element             | property    | value
--------------------+-------------+------
the queried element | padding-top | 4px
```

The **nearest** one. The padding stayed at 4px, because the unnamed query
resolved against the 200px inner container and 200 is not at least 500 — the
900px outer container was never consulted.

That default is the safe one for a component, since the nearest container is
the space it actually occupies. It is also why an unnamed query can start
behaving differently when somebody adds a `container-type` to an element
between your component and the container you had in mind, and why naming
containers is cheap insurance.
