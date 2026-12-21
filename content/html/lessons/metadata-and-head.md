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

Four pieces of metadata, in the head, where they belong. Those four — the
encoding, the title, the description and the viewport — are very nearly the
whole list that matters on an ordinary page, and `charset` is the only one
whose *position* matters as well as its presence.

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

The head exists because a browser needs to know several things *before* it can
interpret the content: which bytes map to which characters, how wide the
viewport should be treated as, which stylesheets to fetch. The parser
therefore runs in an "in head" insertion mode first, and that mode accepts
only metadata elements. The first token that is not metadata is proof that the
head is over, so the parser closes it and switches to the body.

That is the whole explanation for the eviction above. It is not a special rule
about paragraphs; it is the definition of where the head ends.

The character encoding is the one ordering constraint, and the reason is
mechanical. The parser must decode bytes into characters to read anything at
all, so it starts with a guess, and `<meta charset>` is a correction to that
guess. A correction that arrives after the parser has already decoded a large
part of the document is useless, so the specification requires it within the
first 1024 bytes — and a browser that finds it later must restart the parse.
Putting it first costs nothing and removes the question.

`<base>` works at a different level again: it does not change the markup, it
changes URL *resolution* for the whole document. That is why it is powerful
and why it is rarely a good idea — every relative URL on the page, including
ones written much later by somebody else, now depends on one line in the head.

## Common mistakes

**Putting content in the head.** Everything after it stops being metadata.
This is the mistake that silently removes a description, a viewport rule or a
canonical link from a page that otherwise looks fine.

**Declaring the encoding late.** A `<meta charset>` after a kilobyte of
content means the browser decoded that kilobyte with the wrong guess, and may
have to parse the document twice.

**Using the title as a heading.** A tab, a bookmark and a search result all
show the title; nothing on the page does. A page needs both.

**Adding a `<base>` to fix one link.** It rewrites every relative URL in the
document, including the ones in markup nobody is looking at.

## Practice

**What is the title of a document that has no title element?** Predict the
answer before reading it — an empty string and a missing element are not the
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
