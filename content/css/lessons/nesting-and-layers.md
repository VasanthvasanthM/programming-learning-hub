---
title: Native nesting and @layer
description: CSS nesting is in every browser now, and it is not quite the preprocessor version. What & resolves to, the specificity it really carries, and how layers fit.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 5
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Native nesting lets a rule contain another rule, with & standing for the outer selector. It behaves like a preprocessor until specificity is counted: & is defined as :is() over the parent rule's selector list, so an id in the outer selector raises every rule nested inside it.
faq:
  - question: Is native nesting the same as Sass nesting?
    answer: Close, with two differences that matter. & cannot be concatenated into a new name like &__title, and & carries the specificity of the most specific selector in the parent rule's list.
  - question: Do I still need & in front of a nested selector?
    answer: No, not since the relaxed syntax shipped. A nested rule starting with an element name works now, though writing & makes the relationship obvious to a reader.
  - question: How deep should nesting go?
    answer: One level, two at most. Nesting produces descendant selectors, and three levels deep is how a stylesheet accumulates the specificity nobody can override later.
  - question: Should a reset go inside a layer?
    answer: Yes. Unlayered CSS is the strongest layer, so a reset left outside one overrides the components it was meant to sit beneath.
---

Nesting arrived in every browser in 2023 and changed how a stylesheet is
organised. It is mostly what you expect from a preprocessor, with one real
difference.

```html index.html
<style>
  .card {
    color: rgb(50, 50, 50);
    & p { color: rgb(0, 0, 200); }
    & > h3 { color: rgb(0, 150, 0); }
    &:hover { color: rgb(200, 0, 0); }
  }
</style>
<div class="card" data-measure="color">
  <h3 data-label="direct child h3" data-measure="color">Title</h3>
  <blockquote><p data-label="nested p" data-measure="color">Body</p></blockquote>
</div>
```

```output
element         | property | value
----------------+----------+----------------
div.card        | color    | rgb(50, 50, 50)
direct child h3 | color    | rgb(0, 150, 0)
nested p        | color    | rgb(0, 0, 200)
```

`&` stands for the outer selector, so `& p` becomes `.card p` and `& > h3`
becomes `.card > h3`. The nested paragraph is blue even though it is two levels
down, because a descendant combinator was produced — nesting does not add
scoping, it adds combinators.

## The specificity difference

The surprise is not where most articles put it. A nested *selector list* does
not raise its own branches:

```html index.html
<style>
  .widget {
    & p, & #title { color: rgb(0, 0, 200); }
  }
  .widget p { color: rgb(0, 150, 0); }
</style>
<div class="widget">
  <p data-label="p matched through a nested list" data-measure="color">Which colour?</p>
</div>
```

```output
element                         | property | value
--------------------------------+----------+---------------
p matched through a nested list | color    | rgb(0, 150, 0)
```

Green wins. The `& p` branch counts 0-1-1, the same as `.widget p`, so the tie
goes to document order and the later rule takes it. The `#title` in the other
branch changed nothing.

What *does* carry specificity is `&` itself, which takes the weight of the most
specific selector in the **parent** rule's list:

```html index.html
<style>
  .thing, #heavy {
    & em { color: rgb(0, 0, 200); }
  }
  .thing em { color: rgb(0, 150, 0); }
</style>
<div class="thing">
  <em data-label="em, parent list contains an id" data-measure="color">Which colour?</em>
</div>
```

```output
element                        | property | value
-------------------------------+----------+---------------
em, parent list contains an id | color    | rgb(0, 0, 200)
```

Blue, and nothing in the markup has an id at all. `&` stands for
`:is(.thing, #heavy)`, which takes its most specific argument — so `& em`
counts 1-0-1 and beats `.thing em` at 0-1-1, even though the element matched
through the `.thing` half.

That is the rule worth carrying: **an id anywhere in a rule's own selector
list raises the specificity of everything nested inside it.** Keep ids out of
the outer selector, not out of the nested one.

## & is a selector, not a string

```html index.html
<style>
  .block {
    color: rgb(50, 50, 50);
    & .block-title { color: rgb(0, 150, 0); }
  }
</style>
<div class="block">
  <h3 class="block-title" data-label="written in full" data-measure="color">Title</h3>
</div>
```

```output
element         | property | value
----------------+----------+---------------
written in full | color    | rgb(0, 150, 0)
```

This works because the class is written out. What does **not** work is
`&-title` or `&__title`: native `&` is a reference to a selector, not text
that can be glued to another word. A preprocessor rewrote your source before
the browser saw it; nesting happens in the browser, where no such rewriting
step exists. Naming conventions that build class names by concatenation have
to be written in full.

## Nesting and layers together

```html index.html
<style>
  @layer base, components;
  @layer base {
    p { color: rgb(200, 0, 0); margin: 0; }
  }
  @layer components {
    .note {
      & p { color: rgb(0, 150, 0); }
    }
  }
</style>
<div class="note">
  <p data-measure="color,margin-top">Note text</p>
</div>
```

```output
element | property   | value
--------+------------+---------------
p       | color      | rgb(0, 150, 0)
p       | margin-top | 0px
```

The `components` layer wins because it is declared later, and nesting inside a
layer behaves exactly as nesting outside one — the two features are
independent. This is the combination worth adopting: layers decide *priority*,
nesting decides *shape*, and neither has to be expressed through specificity
any more.

## Why it works

Native nesting is implemented as a rewrite at parse time: the browser turns a
nested rule into an ordinary one by substituting the parent selector for `&`.
Everything else about the cascade is unchanged, which is why nesting cannot
create scoping and cannot create a new class name.

The one place the rewrite is not a plain substitution is `&`, and the reason
is that it has to be. A parent rule may select several things at once —
`.thing, #heavy` — and the nested rule becomes a *single* rule, which can only
have one specificity. The specification resolves this by defining `&` as
`:is(<the parent list>)`, taking the most specific branch. Any other choice
would require one rule to have two specificities at the same time.

Note which direction that works in. It is the *parent* list that is collapsed,
not the nested one, which is the opposite of what is usually claimed. The
practical rule is therefore to keep ids out of the outer selector, and to
notice that this is another instance of the same lesson as `:where()`:
specificity is now something you choose, through `:is()`, `:where()` and
`@layer`, rather than something you accumulate by accident.

The depth advice is about the same thing. Every level of nesting adds a
combinator and usually a class, so a three-deep nest produces
`.a .b .c .target` at 0-3-1 — a selector nothing but another long selector can
override. Keeping to one level, and reaching for a layer when something needs
to win, keeps a stylesheet's specificity flat and therefore predictable.

## Common mistakes

**Writing `&__title` or `&-title`.** Native `&` cannot be concatenated. Write
the full class name.

**An id in the outer selector of a nested rule.** `&` takes the weight of the
most specific branch of the parent list, so every rule nested inside inherits
that id's specificity — including the ones that matched through a class.

**Nesting three or four levels deep.** It produces exactly the long, unbeatable
selectors that `@layer` exists to make unnecessary.

**Leaving a reset unlayered.** Unlayered CSS is the strongest layer, so the
reset wins against the components it was meant to support.

## Practice

**What does `&` resolve to inside a media query inside a rule?** Predict
whether the nesting survives.

```html index.html
<style>
  .panel {
    color: rgb(50, 50, 50);
    @media (min-width: 600px) {
      & { color: rgb(0, 150, 0); }
      & p { color: rgb(0, 0, 200); }
    }
  }
</style>
<div class="panel" data-measure="color">
  <p data-measure="color">At a 1200px viewport</p>
</div>
```

```output
element   | property | value
----------+----------+---------------
div.panel | color    | rgb(0, 150, 0)
p         | color    | rgb(0, 0, 200)
```

The media query nests inside the rule and `&` still refers to `.panel`, so at
this 1200px viewport both nested declarations apply. This is the shape worth
adopting: the breakpoint lives beside the thing it modifies instead of in a
separate block at the bottom of the file, where it is far easier to forget
when the component changes.
