---
title: div vs span in HTML
description: Both carry no meaning, so the only difference is the box. A div takes the whole line and obeys width; a span joins the line and ignores it entirely.
kind: concept
track: html
slug: div-vs-span
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A div is a block with no meaning and a span is an inline with no meaning. The div takes the full width available and starts a new line; the span sits inside a line of text and ignores width and height completely. Neither tells anything about your content, which is why both are a last resort.
related:
  - b-vs-strong
  - disabled-vs-readonly
faq:
  - question: Can I put a div inside a span?
    answer: The parser keeps it, unlike a div inside a paragraph, but it is invalid and nothing will warn you. If you need a block, use a block-level container.
  - question: Why does width do nothing to my span?
    answer: An inline box is sized by its content. Set display to inline-block and the width applies while the element stays in the line.
  - question: Which should I use for styling a few words?
    answer: A span, if no element describes the words. If they are important use strong, if they are code use code, if they are a time use time.
  - question: Is a div ever the right answer?
    answer: Yes — when you need a box purely for layout and no element names the thing. A grid wrapper is a div. A navigation area is a nav.
---

Both elements mean nothing. The only difference is the box they make.

```html index.html
<style>
  body { margin: 0; }
  .sized { width: 300px; height: 80px; background: #ddd; }
</style>
<div class="sized" data-label="div" data-measure="display,rect.width,rect.height"></div>
<span class="sized" data-label="span" data-measure="display,rect.width,rect.height"></span>
```

```output
element | property    | value
--------+-------------+-------
div     | display     | block
div     | rect.width  | 300px
div     | rect.height | 80px
span    | display     | inline
span    | rect.width  | 0px
span    | rect.height | 0px
```

Identical CSS, on two empty elements. The div is 300 × 80. The span is
**0 × 0**.

Nothing overruled the span's width — it was never consulted. An inline box
takes its size from its content, and that span has none.

## Side by side

| | `<div>` | `<span>` |
| --- | --- | --- |
| Default display | `block` | `inline` |
| Takes the whole line | Yes | No |
| `width` / `height` | Applied | **Ignored** |
| Vertical margin | Applied | Ignored |
| Horizontal margin | Applied | Applied |
| May contain blocks | Yes | No (invalid, though kept) |
| Meaning | None | None |

## The decision is not div or span

Because neither carries meaning, picking between them is the *second*
question. The first is whether an element already describes your content.

| The content is | Use |
| --- | --- |
| A navigation area | `<nav>` |
| A self-contained piece | `<article>` |
| A named region with a heading | `<section>` |
| The page or section footer | `<footer>` |
| Important words | `<strong>` |
| Source code | `<code>` |
| A date or time | `<time>` |
| A box for layout, nothing more | `<div>` |
| Words to style, nothing more | `<span>` |

A page built from divs renders correctly and has no landmarks for anyone
navigating by region. That is the cost, and it is invisible to you.

## When a span needs a size

Change the display, and the same element obeys the same CSS:

```html
<span style="display: inline-block; width: 300px">Now 300px wide</span>
```

`inline-block` sizes like a block and queues like an inline, which is
exactly what people usually wanted from the span in the first place.

## The rule

Reach for a real element first. If nothing fits and you need a box, a
`div`. If nothing fits and you need to mark a run of words, a `span`.

Then remember which one obeys width — and that the one that does not will
tell you nothing when you try.

:::keypoints
- `div` is a block with no meaning; `span` is an inline with no meaning.
- An empty span given `width: 300px` measures 0px — inline boxes ignore width and height.
- Both also differ on vertical margins, which inline boxes ignore too.
- Neither should be the first choice: pick the element that names the content.
- `display: inline-block` gives a span the sizing of a block while keeping it in the line.
:::
