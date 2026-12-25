---
title: Metadata and the document head
description: What belongs in the head, what the parser throws out of it, why the charset declaration must come first, and how one base element rewrites every link.
kind: lesson
track: html
block: A · The document the browser builds
order: 3
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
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

The head holds information *about* the document. Nothing in it is content, and
nothing in it is drawn. That makes it the one part of a page you cannot check
by looking.

On this page you will learn:

- which four metadata elements actually matter on an ordinary page
- why one misplaced element disables every one that follows it
- what `<base>` really rewrites
- the difference between the URL you typed and the URL a click follows

:::syntax
```html
<head>
  <meta charset="utf-8">
  <title>Orders</title>
  <meta name="description" content="Track an order.">
</head>
```

`charset` first, then the title, then everything else. A `<meta>` carries its
payload in `content`; a `<title>` carries it as text.
:::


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

Four pieces of metadata, in the head, where they belong. The encoding, the
title, the description and the viewport are very nearly the whole list that
matters on an ordinary page. Only `charset` has to be in a particular place.
| Element | What it decides | Position matters? |
| --- | --- | --- |
| `<meta charset="utf-8">` | How bytes become characters | **Yes** — within the first 1024 bytes, so write it first |
| `<title>` | The name in a tab, a bookmark, history and a search result | No, but it is never inserted for you |
| `<meta name="description">` | The summary a search result may show | No |
| `<meta name="viewport">` | How a phone treats the viewport width | No |
| `<link rel="canonical">` | Which URL is the real one when several serve the same page | No |
| `<base href="…">` | What **every** relative URL in the document resolves against | No, but it applies to the whole document |

:::tip
A `<title>` and an `<h1>` are different jobs. The title names the document for
somebody who is not looking at it: a tab, a result list, a bookmark. So it
often carries the site name too. The `<h1>` names the content for somebody
already reading it. A page needs both, and they may differ.
:::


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
*after* it moved too — and a description in the body is not a description, it
is nothing at all. One misplaced element silently disables every metadata
element that follows it.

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

`attr.href` is the text you typed. `prop.href` is the absolute URL the browser
resolved it to, and it is what a click actually follows. A relative link
resolves against the base; a root-relative one keeps only the origin. This is
measured rather than asserted because the difference between those two rows is
where a whole class of broken links comes from.

## Why it works

The head exists because a browser must know several things *before* it can
interpret the content. Which bytes map to which characters. How wide to treat
the viewport. Which stylesheets to fetch.

So the parser runs in an "in head" insertion mode first, and that mode accepts
only metadata elements. The first token that is not metadata proves the head
is over, so the parser closes it and switches to the body.

That is the whole explanation for the eviction above. It is not a special rule
about paragraphs; it is the definition of where the head ends.

The character encoding is the one ordering constraint, and the reason is
mechanical. The parser must decode bytes into characters to read anything at
all. So it starts with a guess, and `<meta charset>` corrects that guess.

A correction is useless once the parser has already decoded most of the
document. The specification therefore requires it within the first 1024
bytes, and a browser that finds it later must restart the parse. Putting it
first costs nothing and removes the question.

`<base>` works at a different level again. It does not change the markup. It
changes URL *resolution* for the whole document. That is what makes it
powerful, and what makes it a bad idea. Every relative URL on the page now
depends on one line in the head, including ones somebody else writes later.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Putting content in the head | The head ends there, so every metadata element after it is evicted to the body and stops counting | Keep the head to metadata only; move stray markup into the body yourself |
| Declaring the encoding late | The browser decoded the first kilobyte on a guess, and may parse the document twice | Make `<meta charset="utf-8">` the first line of the head |
| Using the title as a heading | A tab, a bookmark and a search result show the title; nothing on the page does | Write both a `<title>` and an `<h1>` |
| Adding a `<base>` to fix one link | Every relative URL in the document is rewritten, including ones added later by somebody else | Fix the one link, and leave resolution alone |
| Omitting the viewport meta | A phone renders at a desktop width and scales down, so the text is unreadably small | `<meta name="viewport" content="width=device-width, initial-scale=1">` |

:::warning
The first row is the dangerous one, because the page looks completely normal.
A description, a canonical link or a viewport rule written after a stray
paragraph is in the body, and metadata in the body is not metadata at all.
:::

## Practice

**What is the title of a document that has no title element?** Predict the
answer before reading it. An empty string and a missing element are not the
same thing.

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

The head contains exactly what was written and nothing more. Unlike `<html>`,
`<head>` and `<body>`, a `<title>` is never inserted for you, so the document
is untitled and a browser tab falls back to showing the URL.

:::keypoints
- The head holds information about the document; nothing in it is drawn, so it cannot be checked by looking.
- The head ends at the first element that is not metadata — everything after that is evicted to the body.
- `<meta charset="utf-8">` goes first, because the parser must decode bytes before it can read anything.
- A `<title>` is never inserted for you; without one a tab falls back to the URL.
- `attr.href` is what you typed, `prop.href` is the absolute URL a click follows.
- `<base>` changes URL resolution for the whole document, which is why it is rarely worth it.
:::
