---
title: Adding CSS and JavaScript to a page
description: Three ways to attach CSS and two places to put a script. Which one wins, why a script in the head sees an empty page, and what defer actually changes.
kind: lesson
track: html
block: B · The document the browser builds
order: 110
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: CSS arrives three ways — a link element naming an external file, a style element in the head, or a style attribute on one element — and the attribute beats both of the others. A script placed in the head runs before the body exists and finds nothing, which is what the defer attribute is for.
faq:
  - question: Where should the stylesheet link go?
    answer: In the head. The browser needs it before it can paint, and a stylesheet found later means the page is drawn once without it and again with it.
  - question: Why does my script say the element is null?
    answer: Because it ran before the element was parsed. A script in the head sees an empty document. Add defer, or move the script to the end of the body.
  - question: What is the difference between defer and async?
    answer: Both download without blocking the parser. defer waits until the document is parsed and keeps script order; async runs the moment it arrives, in whatever order the downloads finish.
  - question: Is the style attribute ever the right answer?
    answer: Rarely. It applies to one element, cannot be reused, and outranks your stylesheet, so overriding it later needs a more specific selector or an exclamation mark you will regret.
---

CSS can reach an element three ways. Two of them are rules; one is not.

```html index.html
<style>
  p { color: rgb(0, 0, 200); }
</style>
<p data-label="from the style element" data-measure="color">Styled by a rule</p>
<p style="color: rgb(200, 0, 0)" data-label="inline style attribute" data-measure="color,attr.style">Styled inline</p>
```

```output
element                | property   | value
-----------------------+------------+----------------------
from the style element | color      | rgb(0, 0, 200)
inline style attribute | color      | rgb(200, 0, 0)
inline style attribute | attr.style | color: rgb(200, 0, 0)
```

The `p` rule applies to both paragraphs. The second one is red anyway,
because a `style` attribute outranks any rule in a stylesheet.

| Where the CSS lives | Written as | Use it for |
| --- | --- | --- |
| An external file | `<link rel="stylesheet" href="/style.css">` in the head | Everything — one file, cached across pages |
| A `<style>` element | `<style>` in the head | A small page that must not wait for a second file |
| A `style` attribute | `style="color: red"` on one element | Almost nothing; it beats your stylesheet |

The stylesheet link belongs in the head, because the browser needs it before
it can paint. Found later, the page is drawn once without it and again with
it.

## A script in the head sees an empty page

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>When a script runs</title>
  <script>window.seenByHead = document.querySelectorAll('p').length;</script>
</head>
<body>
  <p>One</p>
  <p>Two</p>
  <p id="out" data-measure="text"></p>
  <script>
    document.getElementById('out').textContent =
      'paragraphs the head script could see: ' + window.seenByHead;
  </script>
</body>
</html>
```

```output
element | property | value
--------+----------+----------------------------------------
p#out   | text     | paragraphs the head script could see: 0
```

Zero. There are two paragraphs in the file, and the script in the head found
none of them, because the parser had not reached them yet.

This is the "cannot read property of null" that every beginner meets. The
element is in your file; it was not in the document when the script ran.

## Why it works

The parser builds the document top to bottom, and a `<script>` with no
attributes **stops it**. The browser fetches the file, runs it to completion,
and only then carries on parsing. So a script placed in the head genuinely
runs against a half-built document, and a script at the end of the body runs
against a complete one.

That blocking is also why a script in the head delays the first paint of the
page. Every byte below it waits.

`defer` fixes both at once: the file downloads alongside parsing, and runs
only once the document is complete. `async` fixes the blocking and not the
timing — it runs the moment its download finishes, which may be before or
after the parser gets anywhere, and in whatever order the downloads land.

So `defer` is nearly always the one you want. `async` suits a script that
touches nothing else on the page, such as analytics.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A script in the head with no `defer` | It runs against an empty document and every lookup returns null | Add `defer`, or move it to the end of the body |
| A plain `<script>` high in the page | Parsing stops until it downloads and runs, delaying the first paint | `defer` |
| `async` on a script that needs the page | It may run before the element exists, sometimes | `defer`, which guarantees the order |
| `defer` on an inline script | It is ignored; `defer` only applies to a script with a `src` | Move the inline script, or put it in a file |
| The stylesheet link at the bottom | The page is painted once unstyled and again styled | `<link rel="stylesheet">` in the head |
| Reaching for the `style` attribute | It outranks the stylesheet, so the next override has to be heavier | A class, and a rule |

## Practice

**What do `defer` and `async` report?** Predict both properties for all
three before reading.

```html index.html
<script src="missing.js" data-label="plain" data-measure="prop.defer,prop.async"></script>
<script defer src="missing.js" data-label="defer" data-measure="prop.defer,prop.async"></script>
<script async src="missing.js" data-label="async" data-measure="prop.defer,prop.async"></script>
```

```output
element | property   | value
--------+------------+------
plain   | prop.defer | false
plain   | prop.async | false
defer   | prop.defer | true
defer   | prop.async | false
async   | prop.defer | false
async   | prop.async | true
```

Both are booleans, and both are false by default — which is the blocking
behaviour above. They are independent properties rather than two values of
one setting, so a script can carry both attributes; `async` wins where a
browser supports it.

| | Blocks parsing | Runs when |
| --- | --- | --- |
| Plain `<script src>` | **Yes** | Immediately, before parsing continues |
| `defer` | No | After the document is parsed, in document order |
| `async` | No | The moment its download finishes, in any order |

:::keypoints
- CSS arrives from a `<link>`, a `<style>` element, or a `style` attribute — and the attribute beats both rules.
- The stylesheet link goes in the head, or the page is painted twice.
- A plain `<script>` stops the parser, so one in the head runs against an empty document.
- `defer` downloads alongside parsing and runs after it, keeping document order.
- `async` also avoids blocking but runs whenever its download lands, in no guaranteed order.
- `defer` only applies to a script with a `src`; on an inline script it is ignored.
:::
