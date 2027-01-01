---
title: HTML cheat sheet
description: The tags, attributes and browser defaults you look up most often, on one page — with every default measured in Chrome rather than remembered.
kind: reference
track: html
slug: html-cheat-sheet
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: One page of the HTML you reach for weekly — the skeleton, the text elements, links, images, tables and forms. Every number on it was measured in Chrome 159 while this page was built, so the defaults below are what the browser really does rather than what a reference says it ought to.
faq:
  - question: Is this every HTML element?
    answer: No, deliberately. It is the set you use weekly. Anything you touch once a year is better looked up in the specification than half-remembered from a sheet.
  - question: Why does a cheat sheet show measured output?
    answer: Because the defaults are the part people get wrong. A sheet that lists a tag and no behaviour lets you keep believing that h4 is large or that margin removes a list indent.
  - question: Can I print this?
    answer: Yes. The page has a print stylesheet, so code blocks keep their line breaks and nothing is cut off at the right margin.
  - question: Where do I start if HTML is new?
    answer: Begin at Your first HTML page and work down the track in order. This sheet is for looking things up once you already know roughly what you want.
---

Everything here was measured in Chrome 159 while this page was built. The
defaults are what the browser really did, not what a reference says.

## The skeleton

```html index.html
<!doctype html>
<html lang="en" data-measure="children">
<head data-measure="children">
  <meta charset="utf-8">
  <title>Skeleton</title>
</head>
<body data-measure="children">
  <h1>Heading</h1>
  <p>Paragraph.</p>
</body>
</html>
```

```output
element | property | value
--------+----------+-----------
html    | children | head body
head    | children | meta title
body    | children | h1 p
```

| Line | Does |
| --- | --- |
| `<!doctype html>` | Standards mode. Without it, widths are measured by 1990s rules |
| `<html lang="en">` | The root, and the document's language |
| `<meta charset="utf-8">` | First in the head, always |
| `<title>` | Tab, bookmark, search result. Never inserted for you |
| `<meta name="viewport" content="width=device-width, initial-scale=1">` | Or a phone renders at desktop width |
| `<link rel="stylesheet" href="/style.css">` | In the head, or the page paints twice |
| `<script src="/app.js" defer></script>` | `defer`, or it runs against an empty document |

## The defaults people get wrong

```html index.html
<style>body { margin: 0; }</style>
<h1 data-measure="font-size,margin-top">h1</h1>
<h2 data-measure="font-size">h2</h2>
<h3 data-measure="font-size">h3</h3>
<p data-measure="font-size,margin-top">p</p>
<a href="/" data-measure="color,text-decoration-line">a</a>
<ul data-measure="padding-inline-start"><li data-measure="display">li</li></ul>
<blockquote data-measure="margin-inline-start">quote</blockquote>
<figure data-measure="margin-inline-start">figure</figure>
<pre data-measure="white-space,font-family">pre</pre>
<button data-measure="font-size,display">button</button>
```

```output
element    | property             | value
-----------+----------------------+---------------
h1         | font-size            | 32px
h1         | margin-top           | 21.44px
h2         | font-size            | 24px
h3         | font-size            | 18.72px
p          | font-size            | 16px
p          | margin-top           | 16px
a          | color                | rgb(0, 0, 238)
a          | text-decoration-line | underline
ul         | padding-inline-start | 40px
li         | display              | list-item
blockquote | margin-inline-start  | 40px
figure     | margin-inline-start  | 40px
pre        | white-space          | pre
pre        | font-family          | monospace
button     | font-size            | 13.3333px
button     | display              | inline-block
```

Read four of those rows twice.

The list indent is **padding**, so `margin: 0` does not remove it.
`blockquote` and `figure` are indented by **margin**, so padding does not.
A `button` is **13.3333px**, not your 16px, because a rule beats
inheritance — hence `font: inherit` in every reset. And `h4`, not shown
here, is 16px: exactly body size, which is why people pick `h3` when they
mean `h4`.

## Text

| Element | Means | Not |
| --- | --- | --- |
| `<p>` | A paragraph | `<br><br>` |
| `<br>` | A line break inside one paragraph | A paragraph separator |
| `<strong>` | Important | `<b>`, which is only bold |
| `<em>` | Stress emphasis | `<i>`, which is only slanted |
| `<mark>` | Relevant right now | A highlighter pen |
| `<small>` | Side comment, small print | Smaller text |
| `<del>` / `<ins>` | Removed from / added to the document | `<s>`, which is "no longer accurate" |
| `<code>` / `<kbd>` / `<samp>` | Source / keys to press / program output | Any monospace text |
| `<sub>` / `<sup>` | Below / above the line | |
| `<abbr title="…">` | An abbreviation and its expansion | |
| `<blockquote>` / `<q>` | A standalone quote / an inline one | An indent |
| `<pre>` | Whitespace is the content | |

## Lists

```html
<ul><li>Order does not matter</li></ul>
<ol start="3"><li>Order is the meaning</li></ol>
<dl><dt>Term</dt><dd>Its description</dd></dl>
```

| Want | Write |
| --- | --- |
| Remove the indent | `padding-inline-start: 0` — not `margin` |
| Remove the markers | `list-style: none` (add `role="list"` for Safari) |
| Start numbering elsewhere | `start` on the `<ol>` |
| Set one item's number | `value` on that `<li>` |
| Count down | `reversed` on the `<ol>` |

## Links and images

```html
<a href="/help">Describe the destination</a>
<a href="/file.pdf" download>Save instead of navigate</a>
<img src="/cat.jpg" alt="A sleeping cat" width="800" height="400">
<img src="/decorative.svg" alt="">
```

| Attribute | Worth knowing |
| --- | --- |
| `href` | Without it an anchor is not a link: no focus, no role |
| `target="_blank"` | Removes the back button; say so in the link text |
| `rel="noopener"` | Implied since 2021 |
| `alt="…"` | Replaces the image — write what the reader would lose |
| `alt=""` | "Skip this." A **missing** alt instead reads the file name aloud |
| `width` + `height` | A ratio, so space is reserved before the file lands |
| `loading="lazy"` | Never above the fold |
| `srcset` + `sizes` | Offer files; the browser picks |

## Tables

```html index.html
<table data-label="table with a loose row" data-measure="children,border-collapse,border-spacing">
  <tr><th scope="col" data-measure="font-weight,text-align">Head</th><td>Cell</td></tr>
</table>
```

```output
element                | property        | value
-----------------------+-----------------+---------
table with a loose row | children        | tbody
table with a loose row | border-collapse | separate
table with a loose row | border-spacing  | 2px
th                     | font-weight     | 700
th                     | text-align      | center
```

A `<tbody>` appears around a loose row, which is why `table > tr` matches
nothing. The 2px gap is `border-spacing`; `border-collapse: collapse`
removes it, and cells can never take a margin.

| Part | For |
| --- | --- |
| `<caption>` | Names the table; announced first |
| `<thead>` / `<tbody>` / `<tfoot>` | Row groups; `tbody` is inserted for you |
| `<th scope="col">` / `<th scope="row">` | What makes a table readable without sight |
| `colspan` / `rowspan` | Remove one cell from every row the span reaches |

## Forms

```html index.html
<form>
  <input data-label="input, no type" data-measure="prop.type">
  <button data-label="button, no type" data-measure="prop.type">Send</button>
  <input type="checkbox" data-label="checkbox, no value" data-measure="prop.value">
  <select data-label="select, nothing selected" data-measure="prop.selectedIndex"><option>One</option></select>
</form>
```

```output
element                  | property           | value
-------------------------+--------------------+-------
input, no type           | prop.type          | text
button, no type          | prop.type          | submit
checkbox, no value       | prop.value         | on
select, nothing selected | prop.selectedIndex | 0
```

Four defaults, three of which cause bugs. A button with no `type`
**submits**. A checkbox with no `value` submits the word `on`. A select is
already answered before anyone touches it.

```html
<label for="email">Email</label>
<input type="email" id="email" name="email" required>
```

| Rule | |
| --- | --- |
| No `name` | Not submitted. An `id` is for labels, never for data |
| `disabled` | Not submitted, not validated |
| `readonly` | **Submitted**, not validated |
| Unchecked checkbox | Sends nothing — pair it with a hidden input |
| `for` | Holds the `id`. Click the label to test it |
| `method` | `get`, `post`, `dialog`. Anything else falls back to `get` |

## Things that bite

| You expect | What happens |
| --- | --- |
| `margin: 0` removes the list indent | It is padding |
| `table > tr` matches a row | A `tbody` was inserted between them |
| `<div>` inside `<p>` stays inside | The paragraph closes; the div becomes its sibling |
| A nested `<form>` works | The inner element is deleted outright |
| `disabled="false"` enables | Presence is the value; it is still disabled |
| `type="nubmer"` errors | It silently becomes a text box |
| `aria-disabled` disables | It only changes what is announced |
| Width applies to a `<span>` | Inline boxes ignore it |
| A head `<script>` sees the page | It runs before the body exists |
| `img src` covers a failed `<source>` | The source already won; you get a broken image |
| `&copy` without a semicolon is text | It becomes © — escape `&` as `&amp;` |
| A heading level is a size | It is a position in the outline |

:::keypoints
- The skeleton is doctype, `html`, `head`, `body` — and the parser inserts the last three if you forget.
- List indents are padding; `blockquote` and `figure` indents are margin.
- Form controls do not inherit your font, which is why resets carry `font: inherit`.
- A button with no `type` submits, and a checkbox with no `value` submits `on`.
- A `tbody` is inserted around loose rows, so `table > tr` never matches.
- `alt=""` means "skip this"; a missing `alt` means nobody decided.
:::
