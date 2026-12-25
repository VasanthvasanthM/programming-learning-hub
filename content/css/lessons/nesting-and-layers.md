---
title: Native nesting and @layer
description: Nesting works in every browser now, and it is not quite the preprocessor version. What & resolves to, the weight it carries, and how layers fit.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 5
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Native nesting lets one rule sit inside another, with & standing for the outer selector. It behaves like a preprocessor until weight is counted: & means :is() over the whole outer selector list, so an id out there raises every rule nested inside.
faq:
  - question: Is native nesting the same as Sass nesting?
    answer: Close, with two differences that bite. & cannot be glued into a new name like &__title, and & carries the weight of the strongest selector in the outer rule's list.
  - question: Do I still need & in front of a nested selector?
    answer: No. A nested rule can start with an element name now. Writing & anyway makes the relationship obvious to whoever reads it next.
  - question: How deep should nesting go?
    answer: One level, two at the most. Nesting makes descendant selectors, and three levels deep is how a stylesheet ends up with weight nobody can override.
  - question: Should a reset go inside a layer?
    answer: Yes. Unlayered CSS is the strongest layer, so a reset left outside one overrides the components it was meant to sit under.
---

Nesting lets a rule contain another rule. It is mostly what you expect from a
preprocessor, with one real difference.

On this page you will learn:

- what `&` resolves to, and the weight it drags in with it
- why a nested selector *list* does not raise its own branches
- why `&__title` cannot work in the browser
- how nesting and `@layer` divide the job between them

:::syntax
```css
.card {
  padding: 16px;

  & p        { color: blue; }   /* .card p      — a descendant */
  & > h3     { margin: 0; }     /* .card > h3   — a direct child */
  &:hover    { color: red; }    /* .card:hover  — the same element */
  @media (min-width: 600px) { & { color: green; } }
}
```

`&` stands for the outer selector. Nesting produces combinators, not scoping.
:::

| Written inside `.card` | Becomes | Matches |
| --- | --- | --- |
| `& p` | `.card p` | a `p` at any depth inside the card |
| `& > p` | `.card > p` | a `p` that is a direct child |
| `&:hover` | `.card:hover` | the card itself, hovered |
| `& .title` | `.card .title` | a descendant with that class |
| `&.active` | `.card.active` | the card, when it also has `.active` |
| `&-title` | — | **nothing**. `&` is a selector, not text to glue onto |

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .card {
    padding: 16px;
    background-color: #eef1f5;
    color: rgb(50, 50, 50);
    & p { color: rgb(0, 0, 200); }
    & > h3 { margin: 0 0 10px; color: rgb(0, 150, 0); }
    &:hover { color: rgb(200, 0, 0); }
  }
  blockquote { margin: 0; padding: 10px; background-color: #ffffff; }
</style>
<div class="card" data-measure="color">
  <h3 data-label="direct child h3" data-measure="color">Title, green</h3>
  Card text, grey
  <blockquote><p data-label="nested p" data-measure="color">Paragraph, blue, two levels down</p></blockquote>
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
becomes `.card > h3`.

The paragraph is blue even though it sits two levels down, because `& p`
produced a descendant selector. Nesting does not create scoping — it creates
combinators.

## Where the weight comes from

Not where most articles put it. A nested *list* does not raise its own
branches:

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .widget { padding: 16px; background-color: #eef1f5; }
  .widget p { margin: 0; font-size: 18px; font-weight: 700; }
  .widget {
    & p, & #title { color: rgb(0, 0, 200); }
  }
  .widget p { color: rgb(0, 150, 0); }
</style>
<div class="widget">
  <p data-label="p matched through a nested list" data-measure="color">Green wins</p>
</div>
```

```output
element                         | property | value
--------------------------------+----------+---------------
p matched through a nested list | color    | rgb(0, 150, 0)
```

The `& p` branch counts 0-1-1, exactly like `.widget p`, so the tie goes to
whichever came last. The `#title` in the other branch changed nothing.

What *does* carry weight is `&` itself. It takes the strongest selector in the
**outer** rule's list:

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .thing { padding: 16px; background-color: #eef1f5; font-size: 18px; font-weight: 700; }
  .thing, #heavy {
    & em { color: rgb(0, 0, 200); }
  }
  .thing em { color: rgb(0, 150, 0); }
</style>
<div class="thing">
  <em data-label="em, parent list contains an id" data-measure="color">Blue, and nothing here has an id</em>
</div>
```

```output
element                        | property | value
-------------------------------+----------+---------------
em, parent list contains an id | color    | rgb(0, 0, 200)
```

Blue wins, and there is no id anywhere in the markup. `&` stands for
`:is(.thing, #heavy)`, which takes its strongest argument — so `& em` counts
1-0-1 and beats `.thing em` at 0-1-1, even though the element matched through
the `.thing` half.

**An id anywhere in the outer list raises everything nested inside it.** Keep
ids out of the outer selector, not out of the nested one.

## & is a selector, not a piece of text

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .block {
    padding: 16px;
    background-color: #eef1f5;
    color: rgb(50, 50, 50);
    & .block-title { margin: 0; color: rgb(0, 150, 0); }
  }
</style>
<div class="block">
  <h3 class="block-title" data-label="written in full" data-measure="color">The class name is written out in full</h3>
</div>
```

```output
element         | property | value
----------------+----------+---------------
written in full | color    | rgb(0, 150, 0)
```

This works because the class name is written out. `&-title` and `&__title` do
**not** work: `&` points at a selector, it is not text you can glue a word
onto.

A preprocessor rewrote your source before the browser ever saw it. Nesting
happens in the browser, where there is no such step, so naming schemes built
by joining strings have to be spelled out.

## Nesting and layers together

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .note { padding: 16px; background-color: #eef1f5; font-size: 18px; font-weight: 700; }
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
  <p data-measure="color,margin-top">The components layer wins</p>
</div>
```

```output
element | property   | value
--------+------------+---------------
p       | color      | rgb(0, 150, 0)
p       | margin-top | 0px
```

`components` wins because it is declared after `base`, and nesting inside a
layer behaves exactly like nesting outside one. The two features do not
interact.

That is the combination worth adopting: layers decide *priority*, nesting
decides *shape*, and neither has to be faked with specificity any more.

## Why it works

The browser turns a nested rule into an ordinary one at parse time, by putting
the outer selector where `&` is. Everything else about the cascade is
unchanged — which is why nesting cannot create scoping and cannot invent a
class name.

The one place it is more than a swap is `&`, and it has to be. An outer rule
can select several things at once — `.thing, #heavy` — but the nested rule
becomes a *single* rule, and a rule can only have one weight. The
specification settles it by defining `&` as `:is(<the outer list>)`, which
takes the strongest branch. Anything else would need one rule to have two
weights at once.

Notice which way round that goes: the *outer* list is collapsed, not the
nested one. That is the opposite of what is usually claimed.

The depth advice is the same idea. Every level adds a combinator and usually a
class, so three levels deep produces `.a .b .c .target` at 0-3-1 — a selector
nothing but another long selector can beat. Stay at one level and reach for a
layer when something needs to win.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing `&__title` or `&-title` | Silently invalid — the rule never applies, and there is no build step to warn you | Write the full class name: `& .block__title` |
| An id in the **outer** selector list | `&` means `:is(...)` and takes the strongest branch, so every nested rule picks up 1-0-0 — even ones that matched through a class | Keep ids out of the outer selector; the nested one was never the problem |
| Nesting three or four levels deep | Produces `.a .b .c .target` at 0-3-1, which nothing but another long selector can beat | Stay at one level, two at the most, and use a layer when something needs to win |
| Expecting nesting to scope styles | `& p` is a descendant selector, so it reaches into every nested widget | Use `& > p` where you meant a child; nesting creates combinators, not boundaries |
| Leaving a reset unlayered | Unlayered CSS is the strongest layer, so the reset beats the components it was meant to support | `@layer reset { ... }`, with `reset` first in the order line |

:::note
The collapsing goes the way round most articles get wrong: the **outer** list
is what `:is()` wraps, not the nested one. A nested list such as
`& p, & #title { }` splits into independent branches, each counted on its own.
:::

## Practice

**What does `&` mean inside a media query inside a rule?** Guess whether the
nesting survives.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .panel {
    padding: 16px;
    background-color: #eef1f5;
    font-size: 18px;
    color: rgb(50, 50, 50);
    @media (min-width: 600px) {
      & { color: rgb(0, 150, 0); }
      & p { color: rgb(0, 0, 200); }
    }
  }
  .panel p { margin: 10px 0 0; }
</style>
<div class="panel" data-measure="color">
  The panel itself
  <p data-measure="color">A paragraph inside it</p>
</div>
```

```output
element   | property | value
----------+----------+---------------
div.panel | color    | rgb(0, 150, 0)
p         | color    | rgb(0, 0, 200)
```

The media query nests inside the rule and `&` still means `.panel`, so at this
1200px viewport both nested declarations apply.

This is the shape worth copying: the breakpoint lives next to the thing it
changes, instead of in a block at the bottom of the file that everyone forgets
to update.

:::keypoints
- `&` stands for the outer selector, and a nested rule is turned into an ordinary one at parse time.
- Nesting creates combinators, not scoping — `& p` reaches any descendant, however deep.
- `&` means `:is(<the outer list>)`, so it takes the weight of the strongest selector out there, ids included.
- `&-title` and `&__title` do not work: there is no build step to join strings for you.
- One level of nesting, two at the most. Each level adds a combinator and usually a class.
- Layers decide priority, nesting decides shape. Neither has to be faked with specificity any more.
:::
