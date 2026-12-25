---
title: Selectors, and what they really match
description: Read a selector from the right and it stops being a guess. Combinators, :has and :where, each one rendered and measured in the page.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 1
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A selector describes an element by its own features and by what is around it. The last part names the element being styled, and everything to the left is a condition on its ancestors or siblings, so reading a selector backwards is the quickest way to see what it will hit.
faq:
  - question: What is the difference between a space and a greater-than sign?
    answer: A space matches a descendant at any depth. The greater-than sign matches only a direct child, which is stricter and usually what you meant.
  - question: Does :is() behave like :where()?
    answer: They match the same elements. :is() takes the weight of its strongest argument, :where() always counts as zero, which makes :where() the right choice for defaults.
  - question: Can a selector look at a parent?
    answer: Yes, with :has(). It works in every current browser, and it is the only way to style an element because of what is inside it.
  - question: Is a long selector slower?
    answer: Hardly ever enough to notice. Browsers match right to left and drop a non-matching element on the first part. Write for clarity; the real cost is in layout.
---

A selector is a question, and the answer is a set of elements. To predict that
set, read it **from the right**. The last part names the element being styled.
Everything before it is a condition.

On this page you will learn:

- what each combinator matches, and which one breaks when markup is wrapped
- how to style an element because of what is *inside* it, with `:has()`
- why `:where()` matches the same elements as `:is()` but never wins a fight
- why reading right to left predicts the result every time

:::syntax
```css
ancestor descendant { }   /* a descendant at any depth */
parent > child { }        /* a direct child only */
a + b { }                 /* the very next sibling */
a ~ b { }                 /* any later sibling */
```

The rightmost part names the element being styled. Everything to its left is a condition on what surrounds it.
:::

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .card { padding: 14px; background-color: #e8eef6; }
  blockquote { margin: 12px 0 0; padding: 12px; background-color: #ffffff; }
  .card p { color: rgb(200, 0, 0); }
  .card > p { font-weight: 700; }
</style>
<div class="card">
  <p data-label="direct child p" data-measure="color,font-weight">A — a direct child of the card</p>
  <blockquote>
    <p data-label="grandchild p" data-measure="color,font-weight">B — one level deeper</p>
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

Both paragraphs are red, because `.card p` matches a descendant at any depth.
Only the first is bold, because `.card > p` wants a *direct child*.

One character is the whole difference. The deeper paragraph is the one that
breaks later, when somebody wraps the component in another element.

**The combinators, side by side.**

| Written | Name | Matches | Fails when |
| --- | --- | --- | --- |
| `.card p` | descendant | any `p` below `.card`, at any depth | a `p` appears in a nested widget you did not mean to style |
| `.card > p` | child | a `p` whose direct parent is `.card` | somebody wraps the paragraphs in a `<div>` |
| `h2 + p` | next sibling | the one `p` immediately after an `h2` | an element is inserted between them |
| `h2 ~ p` | later sibling | every `p` after an `h2`, same parent | you expected it to reach earlier siblings |

:::tip
Reach for `>` by default and loosen to a space only when you genuinely mean "at
any depth". A child combinator says what you meant, and it keeps saying it after
someone adds a wrapper.
:::

## Siblings only look forwards

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  p { margin: 0 0 6px; padding: 8px; background-color: #eef1f5; }
  h2 { margin: 0 0 6px; padding: 8px; background-color: #37474f; color: #ffffff; font-size: 15px; }
  h2 + p { color: rgb(0, 120, 0); }
  h2 ~ p { font-style: italic; }
</style>
<p data-label="p before the heading" data-measure="color,font-style">Before the heading</p>
<h2>A heading</h2>
<p data-label="p immediately after" data-measure="color,font-style">Right after it</p>
<p data-label="later p" data-measure="color,font-style">Further down</p>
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

`+` means the very next sibling. `~` means any sibling after it. Neither looks
backwards, so the paragraph above the heading matches nothing at all.

## :has() is the one that looks the other way

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .card { width: 220px; margin-bottom: 14px; padding: 12px; border: 3px solid rgb(120, 120, 120); font-size: 13px; }
  .card:has(img) { border-color: rgb(0, 90, 200); }
  .card:not(:has(img)) { border-style: dashed; }
</style>
<div class="card" data-label="card containing an image" data-measure="border-top-color,border-top-style">
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='40'%3E%3Crect width='60' height='40' fill='%231565c0'/%3E%3C/svg%3E" alt="" width="60" height="40">
  <div>This card has an image</div>
</div>
<div class="card" data-label="card with no image" data-measure="border-top-color,border-top-style">
  <div>This one is text only</div>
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

`:has()` asks about what is inside an element and styles the element itself.
One card gets a solid blue border because it contains an image; the other gets
a dashed grey one because it does not.

This used to need a class added by JavaScript. Now it does not.

## :where() matches the same elements and weighs nothing

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; padding: 14px; }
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

The link is pink, so `.content a` won. `:where(.theme) a` counts as just `a`,
because anything inside `:where()` adds no weight.

Use `:where()` for defaults you expect people to override. Use `:is()` when
you want the weight to count.

### The functional pseudo-classes compared

| Selector | Matches | Specificity it contributes | Use it when |
| --- | --- | --- | --- |
| `:is(a, b)` | anything matching `a` or `b` | that of its **strongest** argument | shortening a long list of selectors and you want the weight |
| `:where(a, b)` | the same elements as `:is()` | **always zero** | shipping defaults other people must be able to override |
| `:not(a)` | everything that is not `a` | that of its strongest argument | excluding a case from a broader rule |
| `:has(a)` | an element that **contains** `a` | that of its strongest argument | styling a parent because of its contents |

:::note
`:is()` and `:where()` also forgive invalid arguments: one unknown selector in
the list does not throw the whole rule away, which is not true of a plain comma
separated list.
:::

## Why it works

Browsers match selectors **right to left**, and that one fact explains most of
their behaviour.

Take `.card > p`. Going left to right, the engine would have to find every
`.card` and walk its children. Instead it starts at the `<p>` it is styling
and asks "is my parent a `.card`?". If not, it stops there. The rightmost part
does the rejecting, and the rest is only checked for the few elements that got
past it.

So a long descendant selector is rarely the performance problem people fear,
and the rightmost part is the one worth making specific.

It also explains why siblings only point forwards. Matching backwards would
mean that adding an element could restyle the elements already laid out above
it, and the engine would have to re-check all of them.

`:has()` breaks that rule on purpose, which is why it took so long to ship.
The browser has to re-check an ancestor whenever a descendant changes. Use it
freely — just know it is the one selector that genuinely costs something.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A space where you meant a child — `.nav a` | Reaches into a dropdown three levels down and restyles it | `.nav > ul > li > a`, which says what you meant |
| Expecting `+` or `~` to look backwards | Nothing matches; the element above is never selected | There is no previous-sibling combinator — use `:has()` or change the markup |
| Reaching for `!important` when a rule seems ignored | The next person has to escalate too, and the real cause is still there | Read the selector right to left; usually the rightmost part never matched |
| `:is(#app)` when you wanted no weight | Carries a whole id (1-0-0) into every rule it appears in | `:where(#app)`, which carries nothing |
| `p:first-child` for "the first paragraph" | Matches nothing when a heading comes first | `p:first-of-type` counts per tag |

:::warning
`:has()` is the one selector that genuinely costs something: the browser must
re-check an ancestor whenever a descendant changes. Use it where it saves you a
class toggle in JavaScript, not as a general-purpose combinator.
:::

## Practice

**Which element does `.card > :first-child` match?** Have a guess first —
`:first-child` is about position among siblings, not about the tag.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .card { padding: 14px; background-color: #f1f3f6; }
  .card > * { margin: 0 0 8px; padding: 8px; background-color: #ffffff; }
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
not the first paragraph. `:first-of-type` is the one that counts per tag, and
it matched the first `<p>`.

Writing `p:first-child` here would have matched nothing, which is the most
common selector surprise in CSS.

:::keypoints
- Read a selector from the right. The last part names the element; everything left of it is a condition.
- A space matches any descendant; `>` matches a direct child only. One character, and the loose one breaks first.
- `+` and `~` only look forwards. There is no previous-sibling combinator.
- `:has()` is the only way to style an element because of what it contains.
- `:is()` takes the weight of its strongest argument; `:where()` always counts as zero.
- Browsers match right to left, so the rightmost part is the one that does the rejecting.
:::
