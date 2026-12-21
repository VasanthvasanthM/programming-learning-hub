---
title: What the browser does with a document
description: A browser does not display your HTML file. It builds a document from it, inserting elements you never wrote, and that document is what you style.
kind: lesson
track: html
block: A · The document the browser builds
order: 1
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A browser parses your file into a tree of elements called the DOM, repairing anything missing or impossible as it goes, and then lays that tree out. Your CSS, your JavaScript and a screen reader all read the repaired tree, never the file you wrote.
faq:
  - question: Do I still need to write html, head and body tags?
    answer: Yes. The parser inserts them when they are absent, but leaving them out means the structure depends on recovery rules rather than on your file, and anything you put in the wrong place moves.
  - question: Is the DOM the same as my HTML file?
    answer: No. The file is text; the DOM is the tree built from it. Elements are added, implied and sometimes relocated, so the two can differ a great deal.
  - question: Why does a page with a mistake in it still render?
    answer: HTML has no fatal errors by design. The parser is specified to recover from anything, so a broken document becomes a valid tree instead of an error message.
  - question: Does the doctype still matter in 2026?
    answer: Yes, one line of it. Without it the browser uses quirks mode, where several CSS rules behave as they did in the 1990s, including how widths are measured.
---

A browser never displays your HTML file. It reads the bytes, builds a tree of
objects from them, and displays the tree. Everything downstream — your CSS,
your JavaScript, a search crawler, a screen reader — looks at that tree.

Here is a small, complete document, with the structure the browser built from
it printed underneath.

```html page.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>A very small page</title>
</head>
<body data-measure="children,margin-top">
  <h1 data-measure="font-size,font-weight,margin-top">A heading</h1>
  <p data-measure="display,margin-top">A paragraph.</p>
</body>
</html>
```

```output
element | property    | value
--------+-------------+--------
body    | children    | h1 p
body    | margin-top  | 8px
h1      | font-size   | 32px
h1      | font-weight | 700
h1      | margin-top  | 21.44px
p       | display     | block
p       | margin-top  | 16px
```

Nothing in that file asked for an 8px margin, a 32px heading or bold text. The
browser supplied all of it from its own default stylesheet, which exists in
every browser and is the reason an unstyled page is readable at all.

## The parser builds elements you did not write

Now the same content with the structural tags removed. This is not a valid
document — and it does not matter, because HTML is specified to have no fatal
errors. Ask the document what it ended up containing:

```html
<!doctype html>
<html lang="en" data-measure="children,childCount">
<meta charset="utf-8">
<title>No structure at all</title>
<h1 data-measure="parent">A heading</h1>
<p data-measure="parent">A paragraph.</p>
</html>
```

```output
element | property   | value
--------+------------+----------
html    | children   | head body
html    | childCount | 2
h1      | parent     | body
p       | parent     | body
```

The file contains no `<head>` and no `<body>`. The document has both, the
metadata went into the head, and the visible content went into the body —
decided entirely by recovery rules in the HTML specification, not by anything
in the file.

## Why it works

The HTML parser is a state machine with no failure state. That is a deliberate
design decision, and it is the reason the web still renders pages written in
1996.

When the parser meets a token that cannot appear where it is, it does not stop.
It consults a table of insertion modes and does the most plausible repair:
opening an element that must exist, closing one that cannot stay open,
or moving content to where that content is allowed. A `<meta>` belongs in the
head, so meeting one before any content puts the parser in "in head" mode. An
`<h1>` cannot be in the head, so meeting one closes the head and opens the body.

The practical consequence is the one that catches people. **There is no error
output.** A missing `</div>`, a block element inside a paragraph, a stray
`<tr>` with no table — each produces a tree, silently, and the tree is what
your selectors run against. When a CSS rule mysteriously matches nothing, the
element it describes frequently does not exist in the shape you believe it
does.

That is also why the doctype still earns its line. `<!doctype html>` is not
version information; it is a switch. Without it the browser enters quirks mode
and changes how it measures boxes, among other things, so a page can be laid
out by rules nobody has written about for twenty years.

## Common mistakes

**Assuming the DOM matches the file.** Read the structure, not the source,
whenever behaviour surprises you. Every example on this track prints the
structure for exactly that reason.

**Leaving out the doctype.** The page still renders, which is the trap. In
quirks mode `width` includes padding and borders, so a layout that is correct
everywhere else quietly shifts.

**Treating "it renders" as "it is correct".** HTML cannot report an error to
you. A validator can, and a screen reader will behave as if the repaired tree
is what you meant, because it is.

**Styling an element the parser moved.** Content that cannot live where you
put it does not stay there, and a selector written for the original position
matches nothing.

## Practice

**Which element does the parser put a stray row inside?** A `<tr>` written
directly inside a `<table>` cannot stay there: the table's content model
requires a row group. Ask the table what it contains.

```html
<table data-measure="children">
  <tr><td>one</td></tr>
</table>
```

```output
element | property | value
--------+----------+------
table   | children | tbody
```

The `tbody` is in the tree and nowhere in the file. This is the most common
surprise in HTML, and it is why a selector like `table > tr` matches nothing.
