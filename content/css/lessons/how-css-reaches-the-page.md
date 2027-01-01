---
title: How CSS reaches the page
description: The three ways to attach CSS to HTML — a style block, a linked file, or a style attribute — each shown in a short example and measured in Chrome.
kind: lesson
track: css
block: A · Getting started
order: 1
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: CSS reaches a page in three ways. A style block in the head holds rules for that page, a linked stylesheet holds rules every page can share, and a style attribute holds declarations for one element with no selector and no braces. A real site uses the linked file.
faq:
  - question: Which of the three should I use?
    answer: A linked stylesheet for a real site. One file is downloaded once and shared by every page that links it.
  - question: Does a style block have to be in the head?
    answer: It works anywhere, but put it in the head. A block that comes after the content can let the page paint unstyled first.
  - question: When is a style attribute the right choice?
    answer: When a program works the value out per element, such as a progress bar's width. It cannot be reused and is the hardest thing to override.
  - question: Why does my stylesheet do nothing?
    answer: Usually the href path is wrong or rel="stylesheet" is missing. A stylesheet that never loaded is not reported anywhere on the page.
---

A stylesheet does nothing until the browser finds it. There are three ways to
connect one.

## A style block in the page

```html index.html
<style>
  h1 { color: rgb(0, 90, 200); font-size: 28px; }
</style>
<h1 data-measure="color,font-size">Styled from a style block</h1>
```

```output
element | property  | value
--------+-----------+----------------
h1      | color     | rgb(0, 90, 200)
h1      | font-size | 28px
```

`<style>` holds CSS inside the HTML file. The rules apply to that one page.

Handy for a quick test, and for styles no other page needs.

## A linked stylesheet

```css styles.css
h1 {
  color: rgb(0, 90, 200);
  font-size: 28px;
}
```

```xml index.html
<head>
  <link rel="stylesheet" href="styles.css">
</head>
```

Every page that links the same file gets the same styles, and the browser
downloads it once. This is what a real site uses.

See [External stylesheets](/css/external-stylesheets/) for paths and for using
more than one.

## A style attribute on one tag

```html index.html
<p style="color: rgb(180, 0, 0)" data-measure="color">This tag carries a style attribute.</p>
<p data-measure="color">This one does not.</p>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(180, 0, 0)
p       | color    | rgb(0, 0, 0)
```

The `style` attribute holds declarations for that one element. No selector, no
braces.

It cannot be reused and is the hardest thing to override, so keep it for values
a program works out. When all three disagree, see
[Which CSS wins](/css/which-css-wins/).

## Why it works

All three end up in the same place. The browser collects every declaration that
applies to an element — from each linked file, each `<style>` block and the
element's own attribute — and sorts them before picking a winner.

So the choice between them is about **reuse**, not about power. A linked file is
one download shared by a thousand pages; an attribute is one element, once.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `<link>` with no `rel="stylesheet"` | The file is fetched and never applied | Add `rel="stylesheet"` |
| A wrong path in `href` | The page renders unstyled and says nothing | Check the path against where the file sits |
| Braces inside a `style` attribute | The attribute is ignored | Declarations only: `style="color: red"` |
| A `style` attribute used to win a fight | Nothing in a stylesheet can override it later | Fix the selector instead |

:::keypoints
- Three ways in: a `<style>` block, a linked file, or a `style` attribute.
- A linked stylesheet is the one a real site uses — downloaded once, shared by every page.
- A `style` attribute takes declarations only, for one element, with no selector.
- All three land in the same cascade; the difference is reuse, not power.
:::
