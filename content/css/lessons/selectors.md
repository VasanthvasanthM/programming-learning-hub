---
title: Selectors, from tag name to :has()
description: Start at p and finish at :has(). Every selector kind in a short example, rendered in Chrome, with the values the browser computed printed underneath.
kind: lesson
track: css
block: B · Selectors and the cascade
order: 6
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: The selector is the part before the curly braces, and it names the elements the declarations apply to. A tag name matches every element of that type, a dot matches a class, a hash matches one id, and a comma joins several selectors into one rule. Read any selector from the right — the last part is the element that gets styled.
faq:
  - question: What is the difference between a space and a greater-than sign?
    answer: A space matches a descendant at any depth. The greater-than sign matches only a direct child, which is stricter and usually what you meant.
  - question: Should I style by class or by id?
    answer: By class. An id can only match one element and every later rule has to beat it. A class can be reused and is easy to override.
  - question: Can a selector look at a parent element?
    answer: Yes, with :has(). It works in every current browser, and it is the only way to style an element because of what is inside it.
  - question: Why does my rule do nothing?
    answer: Read it from the right. Usually the last part never matched, or there is a space where you meant a greater-than sign.
---

A CSS rule has two parts. The **selector** says which elements. The
**declarations** inside the braces say what to change.

:::syntax
```css
selector {
  property: value;
  property: value;
}
```
:::

## Pick by tag name

```html index.html
<style>
  p { color: rgb(0, 90, 200); }
</style>
<p data-measure="color">Every paragraph turns blue.</p>
<p data-measure="color">This one too.</p>
<div data-measure="color">This div is not a paragraph, so it is untouched.</div>
```

```output
element | property | value
--------+----------+----------------
p       | color    | rgb(0, 90, 200)
p       | color    | rgb(0, 90, 200)
div     | color    | rgb(0, 0, 0)
```

A tag name matches every element of that type. Both paragraphs came back blue.

The `div` stayed black. It is not a `p`.

## Pick by class

A dot means "has this class".

```html index.html
<style>
  .note { background-color: rgb(255, 235, 160); }
</style>
<p class="note" data-measure="background-color">This paragraph carries the note class.</p>
<p data-measure="background-color">This one carries no class.</p>
```

```output
element | property         | value
--------+------------------+-------------------
p.note  | background-color | rgb(255, 235, 160)
p       | background-color | rgba(0, 0, 0, 0)
```

One paragraph has `class="note"`, so it got the yellow background. The other
reports `rgba(0, 0, 0, 0)`, which is how a browser spells "no background".

A class is the selector you will use most. Put one on anything you style more
than once.

## Pick by id

A hash means "has this id".

```html index.html
<style>
  #total { font-weight: 700; }
</style>
<p id="total" data-measure="font-weight">Total: 42</p>
<p data-measure="font-weight">Subtotal: 40</p>
```

```output
element | property    | value
--------+-------------+------
p#total | font-weight | 700
p       | font-weight | 400
```

`#total` matched one paragraph and made it bold. The other stayed at 400, which
is normal weight.

An id is unique in a page, so this selector can never match two elements. Prefer
a class anyway: an id is hard to override later, as
[Specificity](/css/specificity/) shows.

## One rule, several selectors

A comma joins selectors. The declarations apply to all of them.

```html index.html
<style>
  h2, .lead, #price { color: rgb(0, 110, 90); }
</style>
<h2 data-measure="color">A heading</h2>
<p class="lead" data-measure="color">A lead paragraph</p>
<p id="price" data-measure="color">12.00</p>
<p data-measure="color">An ordinary paragraph</p>
```

```output
element | property | value
--------+----------+----------------
h2      | color    | rgb(0, 110, 90)
p.lead  | color    | rgb(0, 110, 90)
p#price | color    | rgb(0, 110, 90)
p       | color    | rgb(0, 0, 0)
```

A tag, a class and an id in one rule. The last paragraph matches none of them
and stays black.

:::note
`*` matches every element on the page. It is used almost only in resets — see
[Resets](/css/resets/).
:::

## A space means "anywhere inside"

```html index.html
<style>
  .card p { color: rgb(200, 0, 0); }
  .card > p { font-weight: 700; }
</style>
<div class="card">
  <p data-label="direct child" data-measure="color,font-weight">A paragraph in the card</p>
  <blockquote>
    <p data-label="one level deeper" data-measure="color,font-weight">A paragraph inside a quote</p>
  </blockquote>
</div>
```

```output
element          | property    | value
-----------------+-------------+---------------
direct child     | color       | rgb(200, 0, 0)
direct child     | font-weight | 700
one level deeper | color       | rgb(200, 0, 0)
one level deeper | font-weight | 400
```

Both paragraphs are red. `.card p` matches a `p` at any depth below the card.

Only the first is bold. `.card > p` wants a **direct child**, and the second
paragraph has a `blockquote` in between.

One character is the whole difference. Write `>` when you mean it, or the rule
reaches into whatever somebody nests inside your component later.

## Siblings only look forwards

```html index.html
<style>
  h2 + p { color: rgb(0, 120, 0); }
  h2 ~ p { font-style: italic; }
</style>
<p data-label="before the heading" data-measure="color,font-style">Before</p>
<h2>A heading</h2>
<p data-label="straight after" data-measure="color,font-style">Straight after</p>
<p data-label="further down" data-measure="color,font-style">Further down</p>
```

```output
element            | property   | value
-------------------+------------+---------------
before the heading | color      | rgb(0, 0, 0)
before the heading | font-style | normal
straight after     | color      | rgb(0, 120, 0)
straight after     | font-style | italic
further down       | color      | rgb(0, 0, 0)
further down       | font-style | italic
```

`+` is the very next sibling, so only one paragraph turned green. `~` is every
later sibling, so two turned italic.

Neither looks backwards. The paragraph above the heading matched nothing, and
there is no previous-sibling combinator in CSS.

## :has() looks inside

```html index.html
<style>
  label { display: block; padding: 4px; }
  label:has(input:required) { background-color: rgb(255, 220, 220); }
</style>
<label data-label="row with a required field" data-measure="background-color">Email <input type="email" required></label>
<label data-label="row without one" data-measure="background-color">Nickname <input type="text"></label>
```

```output
element                   | property         | value
--------------------------+------------------+-------------------
row with a required field | background-color | rgb(255, 220, 220)
row without one           | background-color | rgba(0, 0, 0, 0)
```

`:has()` asks what an element contains, then styles that element. The row
holding a required input turned pink. The other has no background.

Every other selector here looks down or sideways. This is the one that looks in,
and it replaces a class you used to add with JavaScript.

## Why it works

The browser never goes looking for your selector. It takes one element at a
time and asks whether the selector describes it, starting from the **rightmost**
part.

For `.card > p` it starts at a `<p>` and asks "is my parent a `.card`?" If the
answer is no, it stops there and never reads the left-hand side at all.

So reading a selector from the right predicts the result. The last part names
the element being styled; everything to its left is a condition on what
surrounds it.

It also explains the forward-only siblings. Matching backwards would let a new
element restyle the ones already laid out above it. `:has()` breaks that rule on
purpose.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A space where you meant `>`, as in `.nav a` | Reaches into a dropdown three levels down and restyles it | `.nav > li > a`, which says what you meant |
| Expecting `+` or `~` to look backwards | Nothing matches, and the element above is never selected | Use `:has()`, or change the markup |
| Styling by id out of habit | Every rule written afterwards has to beat it | Use a class |
| Two classes written `.btn .primary` | That reads as "a `.primary` inside a `.btn`" | `.btn.primary`, with no space |

## Practice

:::quiz
A `<p>` sits directly inside `.card`. A second `<p>` sits inside a
`<blockquote>` inside `.card`. Which selector matches only the first one?

- [ ] `.card p`
- [x] `.card > p`
- [ ] `.card + p`
- [ ] `.card ~ p`
> The space in `.card p` matches a paragraph at any depth, so it catches both. `>` restricts the match to a direct child. `+` and `~` look at siblings of `.card` itself, not at anything inside it.
:::

:::quiz
You want to colour a `<label>` that comes immediately **before** a required
`<input>`. Which selector styles the label?

- [ ] `label + input:required`
- [x] `label:has(+ input:required)`
- [ ] `input:required ~ label`
- [ ] `label ~ input:required`
> Two of these select the input rather than the label, because the rightmost part names what gets styled. `input:required ~ label` does select a label, but only one that comes after the input. `:has()` is the one that can ask about a neighbour and still style the label.
:::

:::quiz
An element has `class="btn primary"`. Which selector matches it without also
matching an element that has only one of those two classes?

- [ ] `.btn .primary`
- [x] `.btn.primary`
- [ ] `.btn, .primary`
- [ ] `.btn > .primary`
> A space means "inside", so `.btn .primary` looks for a `.primary` nested in a `.btn`. The comma version matches each class separately, so it hits elements with either one. Joined with no space, the selector means "has both classes at once".
:::

:::keypoints
- The selector comes before the braces and names what gets styled.
- A tag name matches every element of that type, a dot matches a class, a hash matches one id.
- A comma joins selectors into one rule; `*` matches everything.
- A space matches any descendant; `>` matches a direct child only.
- `+` and `~` only look forwards. There is no previous-sibling combinator.
- `:has()` is the only way to style an element because of what it contains.
- Read from the right. The last part is the element; everything left of it is a condition.
:::
