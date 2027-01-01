---
title: Metadata and the document head
description: What belongs in the head, what the parser throws out of it, why the charset declaration must come first, and how one base element rewrites every link.
kind: lesson
track: html
block: B · The document the browser builds
order: 100
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: The head holds information about the document rather than content of it — character encoding, title, description, viewport and stylesheet links. Anything that is not metadata cannot stay there: the parser closes the head and moves it into the body, silently.
faq:
  - question: Does the order of elements in the head matter?
    answer: For most of them, no. For the character encoding it matters a great deal — it must appear in the first 1024 bytes, which in practice means first.
  - question: Do meta keywords do anything?
    answer: No. No major search engine has used them for over a decade. The description is still read, usually as the snippet, so write it for a reader.
  - question: What happens if I put a div in the head?
    answer: The parser closes the head and starts the body, putting the div there. Everything after it that was meant to be metadata is then in the body too, where most of it does nothing.
  - question: Is the title element the same as an h1?
    answer: No. The title names the document in a tab, a bookmark and a search result; the h1 names the content on the page. They often differ on purpose.
---

The head holds information *about* the document. None of it is drawn, which
makes it the one part of a page you cannot check by looking.

```html index.html
<!doctype html>
<html lang="en">
<head data-measure="children">
  <meta charset="utf-8">
  <title data-measure="text">Orders · Example Shop</title>
  <meta name="description" content="Track an order.">
  <meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body data-measure="children">
  <h1>Orders</h1>
</body>
</html>
```

```output
element | property | value
--------+----------+----------------------
head    | children | meta title meta meta
title   | text     | Orders · Example Shop
body    | children | h1
```

The encoding, the title, the description and the viewport are very nearly
the whole list that matters on an ordinary page.

| Element | What it decides | Position matters? |
| --- | --- | --- |
| `<meta charset="utf-8">` | How bytes become characters | **Yes** — within the first 1024 bytes, so write it first |
| `<title>` | The name in a tab, a bookmark, history and a search result | No, but it is never inserted for you |
| `<meta name="description">` | The summary a search result may show | No |
| `<meta name="viewport">` | How a phone treats the viewport width | No |
| `<link rel="canonical">` | Which URL is the real one when several serve the same page | No |
| `<base href="…">` | What **every** relative URL in the document resolves against | Applies to the whole document |

A `<title>` and an `<h1>` are different jobs: the title names the document
for somebody who is not looking at it, so it often carries the site name
too, while the `h1` names the content for somebody already reading.

## Anything that is not metadata is evicted

```html index.html
<!doctype html>
<html lang="en">
<head data-measure="children">
  <meta charset="utf-8">
  <title>Still fine</title>
  <p data-measure="parent">This is content.</p>
  <meta name="description" content="Written after the paragraph.">
</head>
<body data-measure="children">
</body>
</html>
```

```output
element | property | value
--------+----------+-----------
head    | children | meta title
body    | children | p meta
p       | parent   | body
```

The paragraph moved to the body, which is reasonable. The `<meta>` written
*after* it moved too — and a description in the body is nothing at all.

One misplaced element silently disables every metadata element below it.

## One base element rewrites every relative link

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Resolving links</title>
  <base href="https://example.com/docs/guides/">
</head>
<body>
  <a href="forms.html" data-measure="attr.href,prop.href">Forms</a>
  <a href="/index.html" data-measure="attr.href,prop.href">Home</a>
</body>
</html>
```

```output
element | property  | value
--------+-----------+-------------------------------------------
a       | attr.href | forms.html
a       | prop.href | https://example.com/docs/guides/forms.html
a       | attr.href | /index.html
a       | prop.href | https://example.com/index.html
```

`attr.href` is the text you typed; `prop.href` is where a click actually
goes. The relative link resolved against the base, the root-relative one
kept only the origin. [File paths](/html/file-paths/) covers the rules in
full.

## Why it works

A browser must know several things *before* it can interpret the content:
which bytes map to which characters, how wide to treat the viewport, which
stylesheets to fetch. So the parser starts in an "in head" mode that accepts
metadata only, and the first token that is not metadata proves the head is
over. The eviction above is not a rule about paragraphs — it is the
definition of where the head ends.

The encoding is the one ordering constraint, for a mechanical reason: the
parser has to decode bytes to read anything, so it starts on a guess and
`<meta charset>` corrects it. A correction is useless once most of the
document is already decoded, which is why the specification demands it
early and a browser that finds it late must parse again.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Putting content in the head | The head ends there, and every metadata element after it stops counting | Keep the head to metadata only |
| Declaring the encoding late | The first kilobyte was decoded on a guess, and the document may be parsed twice | `<meta charset="utf-8">` first in the head |
| Using the title as a heading | Nothing on the page shows the title | Write both a `<title>` and an `<h1>` |
| Adding a `<base>` to fix one link | Every relative URL in the document is rewritten, including later ones | Fix the one link |
| Omitting the viewport meta | A phone renders at desktop width and scales down, so the text is unreadable | `<meta name="viewport" content="width=device-width, initial-scale=1">` |

:::warning
The first row is the dangerous one, because the page looks completely
normal. A description or canonical link written after a stray paragraph is
in the body, and metadata in the body is not metadata.
:::

## Practice

**What is the title of a document with no title element?** An empty string
and a missing element are not the same thing.

```html index.html
<!doctype html>
<html lang="en">
<head data-measure="children,childCount"><meta charset="utf-8"></head>
<body data-measure="children">
  <h1>No title here</h1>
</body>
</html>
```

```output
element | property   | value
--------+------------+------
head    | children   | meta
head    | childCount | 1
body    | children   | h1
```

The head contains exactly what was written. Unlike `html`, `head` and
`body`, a `<title>` is never inserted for you, so the document is untitled
and the tab falls back to showing the URL.

:::keypoints
- The head holds information about the document; nothing in it is drawn, so looking cannot check it.
- The head ends at the first element that is not metadata, and everything after that is evicted.
- `<meta charset="utf-8">` goes first, because the parser must decode bytes before it can read anything.
- A `<title>` is never inserted for you; without one a tab falls back to the URL.
- `attr.href` is what you typed, `prop.href` is the absolute URL a click follows.
- `<base>` changes URL resolution for the whole document, which is why it is rarely worth it.
:::
