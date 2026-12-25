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

On this page you will learn:

- what the browser builds from your file, and why it is not your file
- which elements the parser supplies when you leave them out
- what the default stylesheet contributes before you write any CSS
- why one line of doctype still earns its place

:::syntax
```html
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>A page</title></head>
  <body><p>The content.</p></body>
</html>
```

Four parts in a fixed order: the mode switch, the root, the metadata, the
content. The parser supplies the last three if you do not.
:::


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
The browser supplied all of it from its own default stylesheet. Every browser
has one, and it is the reason an unstyled page is readable at all.

Those defaults apply to the document the browser assembled. So it is worth
knowing what each part of your file turns into.

| Part of the file | What it does | If you leave it out |
| --- | --- | --- |
| `<!doctype html>` | Switches on standards mode | Quirks mode: `width` starts including padding and borders |
| `<html lang="en">` | The root element, and the document's language | The element is inserted; the language is simply unknown, so screen readers guess |
| `<head>` | Holds metadata, not content | Inserted, and filled by whatever metadata the parser meets first |
| `<meta charset="utf-8">` | Decides how bytes become characters | The browser guesses the encoding, and non-English text can arrive mangled |
| `<title>` | Names the document in tabs, history and results | No name anywhere; the URL is shown instead |
| `<body>` | Holds everything the reader sees | Inserted as soon as content appears |

:::note
Only the doctype and the charset really change behaviour when they are
missing. The structural elements are inserted for you. The cost of leaving
them out is that recovery rules decide where your content lands, not you.
:::

## The parser builds elements you did not write

Now the same content with the structural tags removed. This is not a valid
document, and it does not matter: HTML is specified to have no fatal errors.
Ask the document what it ended up containing.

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

The file contains no `<head>` and no `<body>`. The document has both. The
metadata went into the head and the visible content went into the body.
Recovery rules in the HTML specification decided all of that, not your file.

## Why it works

The HTML parser is a state machine with no failure state. That is a deliberate
design decision, and it is the reason the web still renders pages written in
1996.

When the parser meets a token that cannot appear where it is, it does not
stop. It consults a table of insertion modes and makes the most plausible
repair. It opens an element that must exist, closes one that cannot stay
open, or moves content to where that content is allowed.

Watch it happen. A `<meta>` belongs in the head, so meeting one before any
content puts the parser in "in head" mode. An `<h1>` cannot be in the head,
so meeting one closes the head and opens the body.

The consequence is the part that catches people. **There is no error
output.** A missing `</div>`, a block element inside a paragraph, a stray
`<tr>` with no table: each one produces a tree, silently. That tree is what
your selectors run against. So when a CSS rule matches nothing, the element
it describes often does not exist in the shape you believe it does.

That is also why the doctype still earns its line. `<!doctype html>` is not
version information. It is a switch. Without it the browser enters quirks
mode, where it measures boxes by rules nobody has written about for twenty
years.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming the DOM matches the file | A selector written for the source position matches nothing, and no error says why | Read the structure, not the source, whenever behaviour surprises you |
| Leaving out the doctype | The page still renders — in quirks mode, where `width` includes padding and borders | Write `<!doctype html>` as the first line of every document |
| Treating "it renders" as "it is correct" | HTML cannot report an error, so a broken document looks fine and behaves oddly later | Run a validator, and read the tree the browser built |
| Styling an element the parser moved | Content that cannot live where you put it is relocated, so the selector describes a position nothing occupies | Check where the element actually ended up before changing the selector |
| Omitting `<meta charset="utf-8">` | The encoding is guessed, and anything outside plain English can arrive as mangled characters | Put it first in the head, before the title |

:::warning
None of these produce an error message. That is the entire difficulty of
HTML. The feedback a compiler would give you does not exist. The tree is the
only thing that can tell you what you actually wrote.
:::

## Practice

**Which element does the parser put a stray row inside?** A `<tr>` written
straight inside a `<table>` cannot stay there. The table's content model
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

:::keypoints
- A browser displays the tree it built from your file, never the file itself.
- The parser inserts `html`, `head` and `body` when they are missing, and decides where your content lands.
- The default stylesheet supplies margins, sizes and weights before any CSS of yours runs.
- `<!doctype html>` is a mode switch, not version information — without it the browser measures boxes by 1990s rules.
- HTML has no fatal errors, so "it renders" is never evidence that the markup is right.
- When a selector matches nothing, inspect the tree before you change the selector.
:::
