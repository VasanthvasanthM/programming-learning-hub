---
title: What the browser does with a document
description: A browser does not display your HTML file. It builds a document from it, inserting elements you never wrote, and that document is what you style.
kind: lesson
track: html
block: B · The document the browser builds
order: 80
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A browser parses your file into a tree of elements called the DOM, repairing anything missing or impossible as it goes, and then lays that tree out. Your CSS, your JavaScript and a screen reader all read the repaired tree, never the file you wrote.
faq:
  - question: Do I still need to write html, head and body tags?
    answer: Yes. The parser inserts them when they are absent, but leaving them out means the structure depends on recovery rules rather than on your file, and anything you put in the wrong place moves.
  - question: Is the DOM the same as my HTML file?
    answer: No. The file is text; the DOM is the tree built from it. Elements are added, implied and sometimes relocated, so the two can differ a great deal.
  - question: Why does a page with a mistake in it still render?
    answer: HTML has no fatal errors by design. The parser is specified to recover from anything, so a broken document becomes a valid tree instead of an error message.
  - question: Does the doctype still matter?
    answer: Yes, one line of it. Without it the browser uses quirks mode, where several CSS rules behave as they did in the 1990s, including how widths are measured.
---

A browser never displays your file. It reads the bytes, builds a tree from
them, and displays the tree.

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

Nothing in that file asked for an 8px margin, a 32px heading or bold text.
The browser's own stylesheet supplied all of it, which is why an unstyled
page is readable at all.

## The parser builds elements you did not write

Here is the same content with the structural tags removed. Ask the document
what it ended up containing.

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

The file has no `<head>` and no `<body>`. The document has both. The
metadata went into one and the visible content into the other, and the
specification decided that, not your file.

## Why it works

The HTML parser is a state machine with no failure state. Meeting something
that cannot appear where it is, it does not stop — it opens an element that
must exist, closes one that cannot stay open, or moves content somewhere it
is allowed.

**There is nothing printed when it does.** A missing `</div>`, a block
inside a paragraph, a stray `<tr>`: each one quietly produces a tree, and
that tree is what your selectors run against. So when a rule matches
nothing, the element it describes often does not exist in the shape you
think it does.

The doctype is the one line that changes behaviour rather than structure.
It is a switch, not version information, and without it the browser
measures boxes by rules from the 1990s.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming the DOM matches the file | A selector written for the source position matches nothing, and nothing says why | Read the tree, not the source, whenever behaviour surprises you |
| Leaving out the doctype | The page renders in quirks mode, where `width` swallows padding and borders | `<!doctype html>` as the first line, always |
| Reading "it renders" as "it is correct" | HTML cannot report an error, so broken markup looks fine and misbehaves later | Run a validator, and look at the tree |
| Styling an element the parser moved | The selector describes a position nothing occupies | Check where the element actually landed first |

:::warning
None of these produce an error message. The feedback a compiler would give
you does not exist here. The tree is the only thing that can tell you what
you actually wrote.
:::

## Practice

**Where does a stray row end up?** A `<tr>` written straight inside a
`<table>` cannot stay there. Ask the table what it contains.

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

A `tbody` that is in the tree and nowhere in the file. It is the most common
surprise in HTML, and it is why the selector `table > tr` matches nothing.

:::keypoints
- A browser displays the tree it built from your file, never the file itself.
- The parser inserts `html`, `head` and `body` when they are missing, and decides where your content lands.
- The default stylesheet supplies margins, sizes and weights before any CSS of yours runs.
- `<!doctype html>` is a mode switch — without it the browser measures boxes by 1990s rules.
- HTML has no fatal errors, so "it renders" is never evidence that the markup is right.
- When a selector matches nothing, inspect the tree before you change the selector.
:::
