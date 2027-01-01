---
title: Pseudo-elements — before, after and marker
description: Generated content takes up real layout space but is not in the document. Measured proof that a ::before changes the height and leaves the text untouched.
kind: lesson
track: css
block: B · Selectors and the cascade
order: 10
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A pseudo-element styles a part of an element that is not in the markup. ::before and ::after need a content property to exist at all, and what they generate occupies real layout space while staying out of the document — it is not a child, and it is not part of the element's text.
faq:
  - question: Why does my ::before not appear?
    answer: It has no content property. Without content, even an empty string, the pseudo-element is not generated at all.
  - question: Is generated content in the DOM?
    answer: No. It is not a child element and it is not part of the element's text, which the measurements on this page show. Never put meaning there.
  - question: One colon or two?
    answer: Two is correct for pseudo-elements and one for pseudo-classes. A single colon still works on the four oldest for compatibility, but write two.
  - question: Can every element have a ::before?
    answer: No. Replaced elements such as img, input and br have no content box to generate into, so nothing appears.
---

A pseudo-element styles part of an element that is not in your markup.

## Generated content is not in the document

```html index.html
<style>
  p { margin: 0; }
  .tagged::before { content: "Note: "; font-weight: 700; }
</style>
<p class="tagged" data-label="with a ::before" data-measure="text,childCount">Keep your receipt.</p>
<p data-label="without one" data-measure="text,childCount">Keep your receipt.</p>
```

```output
element         | property   | value
----------------+------------+-------------------
with a ::before | text       | Keep your receipt.
with a ::before | childCount | 0
without one     | text       | Keep your receipt.
without one     | childCount | 0
```

The preview above shows **Note:** in bold on the first paragraph. The table
shows the two paragraphs are identical.

Same text, no extra child. The word is painted on screen and is not in the
document, so it will not reliably be copied, found by a search, or read out.

Put decoration in `content`. Never put meaning there.

## It still takes up space

```html index.html
<style>
  .bar { width: 200px; }
  .bar::before { content: ""; display: block; height: 30px; background-color: rgb(0, 90, 200); }
</style>
<div class="bar" data-label="div with a block ::before" data-measure="offset.height,childCount"></div>
<div class="bar2" style="width: 200px" data-label="the same div without" data-measure="offset.height,childCount"></div>
```

```output
element                   | property      | value
--------------------------+---------------+------
div with a block ::before | offset.height | 30px
div with a block ::before | childCount    | 0
the same div without      | offset.height | 0px
the same div without      | childCount    | 0
```

One empty div is 30px tall and the other is 0px. Neither has a child.

`content: ""` is enough to bring the pseudo-element into being, and from then on
it lays out like any box — width, height, background, position. That is how
decorative shapes, underline effects and tooltip arrows are built with no extra
markup.

## Markers, and the rest

```html index.html
<style>
  li::marker { color: rgb(180, 0, 0); }
  .custom { list-style-type: "→ "; }
</style>
<ul>
  <li data-label="default marker" data-measure="list-style-type">One</li>
</ul>
<ul class="custom">
  <li data-label="custom marker" data-measure="list-style-type">Two</li>
</ul>
```

```output
element        | property        | value
---------------+-----------------+------
default marker | list-style-type | disc
custom marker  | list-style-type | "→ "
```

`list-style-type` now takes a plain string, so a bullet can be any character
without touching `content` at all. `::marker` styles the bullet itself.

:::syntax
```css
p::first-line   { }  /* the first rendered line          */
p::first-letter { }  /* a drop cap                       */
::selection     { }  /* text the user has highlighted    */
::placeholder   { }  /* an input's placeholder text      */
::marker        { }  /* a list item's bullet or number   */
::backdrop      { }  /* behind a dialog or fullscreen el */
```
:::

## Why it works

A pseudo-element is a box the browser invents during layout. It exists in the
**render tree**, which is what gets measured and painted, and not in the DOM,
which is what scripts and assistive technology read.

That single fact explains both tables. The height changed because the render
tree gained a box; the text and child count did not, because the document
gained nothing.

`content` is the switch. Without it there is nothing to generate, so the
declaration has no effect — which is why a forgotten `content: ""` is the
commonest reason a decorative shape never shows up.

Replaced elements are the exception. An `img` or an `input` has its content
supplied from outside CSS, so there is no content box to generate into and
nothing appears.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `::before` with no `content` | Nothing is generated at all | Add `content: ""` |
| Real text put in `content` | Not copyable, not searchable, unreliably announced | Put it in the HTML |
| `::before` on an `img` or `input` | Nothing appears, silently | Wrap the element and generate on the wrapper |
| `content: "→"` for a meaningful arrow | A screen reader may read it or skip it | Decoration only, or add an accessible label |
| One colon on `::before` | Works, but reads like a pseudo-class | Two colons for pseudo-elements |

:::keypoints
- A pseudo-element is in the render tree, not in the DOM.
- `::before` and `::after` need `content`, even if it is an empty string.
- Generated content takes real layout space — an empty div became 30px tall.
- It is not a child and not part of the text, so it must never carry meaning.
- `list-style-type` accepts a string now; `::marker` styles the bullet.
- Replaced elements such as `img` and `input` cannot generate content.
:::
