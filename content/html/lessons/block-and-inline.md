---
title: Block and inline, div and span
description: Why width does nothing to a span, how block elements claim the whole line, and what div and span are actually for when every other element means something.
kind: lesson
track: html
block: C · Structure that means something
order: 130
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A block element takes the full width available and starts on a new line; an inline element sits inside the line of text and ignores width and height entirely. div is a block with no meaning and span is an inline with no meaning, so reach for them only when no element describes the thing you are marking up.
faq:
  - question: Why does width do nothing to my span?
    answer: An inline box is sized by the text inside it, so width and height are ignored. Set display to inline-block to keep it in the line while making the size apply.
  - question: When should I use a div?
    answer: When you need a box for layout or styling and no element names the thing. If it is a navigation area, a section, a footer or an article, one of those elements exists and says so.
  - question: What is the difference between inline-block and block?
    answer: Both respect width and height. A block starts a new line and takes the rest of it; an inline-block sits beside other content in the same line.
  - question: Does changing display change what the element means?
    answer: No. Display changes the box the browser draws, and nothing else. A span styled to look like a heading is still a span to a screen reader.
---

Set the same width on two elements. Only one of them takes it.

```html index.html
<style>.sized { width: 300px; height: 80px; background: #ddd; }</style>
<div class="sized" data-label="div" data-measure="display,rect.width"></div>
<span class="sized" data-label="span" data-measure="display,rect.width"></span>
<span class="sized" style="display:inline-block" data-label="span, inline-block" data-measure="display,rect.width"></span>
```

```output
element            | property   | value
-------------------+------------+-------------
div                | display    | block
div                | rect.width | 300px
span               | display    | inline
span               | rect.width | 0px
span, inline-block | display    | inline-block
span, inline-block | rect.width | 300px
```

The middle one asked for 300px and came out **0px wide**. An inline box is
sized by its content, and that span is empty. `width` was not overruled; it
was never consulted.

Switch `display` to `inline-block` and the same span takes the 300px.

## Blocks take the whole line

```html index.html
<style>.b { height: 40px; background: #ddd; }</style>
<div class="b" data-label="first div" data-measure="rect.top,rect.width"></div>
<div class="b" data-label="second div" data-measure="rect.top,rect.width"></div>
```

```output
element    | property   | value
-----------+------------+-------
first div  | rect.top   | 8px
first div  | rect.width | 1184px
second div | rect.top   | 48px
second div | rect.width | 1184px
```

Neither div was given a width, and both filled the line — 1184px, the page
minus the body's default margin. The second sits 40px below the first,
because the first took the whole line and left nothing beside it.

That is the difference in one sentence. A block claims the line. An inline
joins it.

## div and span mean nothing, deliberately

Every other element says what its content is. These two say nothing at all:
`div` is a block with no meaning, `span` is an inline with no meaning.

That makes them the right choice in exactly one situation — you need a box
to hang layout or styling on, and no element describes the thing.

| You are marking up | Use |
| --- | --- |
| A navigation area | `<nav>` |
| A self-contained piece | `<article>` |
| A thematic part of the page | `<section>` |
| Supporting material to one side | `<aside>` |
| The page or section footer | `<footer>` |
| A run of words with a meaning | `<strong>`, `<em>`, `<code>`, `<time>` |
| A box with no meaning, for layout | `<div>` |
| A run of words with no meaning, to style | `<span>` |

## Why it works

Text runs in lines, and a line is built from boxes laid side by side. An
inline box is one of those pieces, so its size comes from what it holds —
giving it a width would make no sense inside a line that is still being
measured.

A block is not part of a line. It interrupts the flow, takes the width it is
given or everything available, and pushes what follows underneath. That is
why `width`, `height` and vertical margins work on one and not the other.

`inline-block` is the deliberate middle: a box that sizes like a block and
queues like an inline.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting `width` on a `span` | Silently ignored — no error, no warning, no change | `display: inline-block`, or use a block element |
| `<div>` for everything | A page of anonymous boxes that no screen reader can navigate | Use the element that names the thing — see [semantic elements](/html/semantic-elements/) |
| Vertical margin on an inline element | Horizontal margins apply, vertical ones do not | Change the display, or put the spacing on the block around it |
| A `<div>` inside a `<p>` | The parser closes the paragraph first — see [what the parser fixes](/html/what-the-parser-fixes/) | Keep blocks out of paragraphs |
| Styling a `span` to look like a heading | It looks like a heading and is not one to anybody navigating by headings | Use a real `h2` and style that |

## Practice

**What is each element's default display?** Two of these six are not what
people expect.

```html index.html
<p data-measure="display">p</p>
<h1 data-measure="display">h1</h1>
<li data-measure="display">li</li>
<a href="/" data-measure="display">a</a>
<strong data-measure="display">strong</strong>
<img src="x.png" alt="" data-measure="display">
```

```output
element | property | value
--------+----------+----------
p       | display  | block
h1      | display  | block
li      | display  | list-item
a       | display  | inline
strong  | display  | inline
img     | display  | inline
```

`li` is neither block nor inline — `list-item` is its own value, and the
marker is what it buys you. And `img` is **inline**, which is why an image
sits on the text baseline and why a gap appears under it in a box.

:::keypoints
- A block takes the full width available and starts a new line; an inline sits inside the line.
- `width` and `height` are ignored on an inline box — the empty span asking for 300px came out 0px wide.
- `inline-block` sizes like a block and queues like an inline.
- `div` and `span` carry no meaning on purpose; use them only when no element names the thing.
- `li` has its own display, `list-item`, and `img` is inline.
:::
