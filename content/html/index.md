---
title: Learn HTML, in order
description: Learn HTML from zero in a fixed order — 34 lessons from your first page to forms, with every structure and default measured in a real browser.
kind: track
nav: HTML
slug: index
reviewed: 2027-01-02
---

HTML looks like the easiest thing on this site. It is a list of tags, the tags
have names that mean roughly what they say, and a page with mistakes in it
still renders. That last part is the problem: HTML never tells you that you
got it wrong.

So this track is not a tag list. It is about **the document the browser builds
from your file**, which is not the same thing as your file. The parser adds
elements you never wrote, drops ones you did, moves content out of places it
cannot go, and decides what every element means to a screen reader. None of
that shows up as an error. It shows up as a page that works for you and fails
for somebody else.

## How it works

Every claim on these pages is **measured in a real browser**. Each example is
rendered in headless Chrome when the page is built, and the structure, the
computed styles and the box sizes you see printed underneath are what Chrome
reported. If a page says the parser inserted a `tbody`, a browser inserted a
`tbody` while this page was being built.

The elements being inspected are marked in the markup you can read:

```html
<table data-measure="children"></table>
```

```output
element | property | value
--------+----------+-------
table   | children | (none)
```

That `data-measure` attribute is not part of HTML. It is how the example tells
the build which element to inspect and what to report, and it is left in the
code so you can see exactly what was asked.

## Start here

If HTML is new to you, start at **Your first HTML page** and work down. It
gets you from an empty file to a rendered page, and each block assumes the
one before it.

If you write HTML already and came for one thing — why your label is not
clickable, what `alt=""` means, which elements the parser silently moves —
go straight to it. Every page says what it assumes.
