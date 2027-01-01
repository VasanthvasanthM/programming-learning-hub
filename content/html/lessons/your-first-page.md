---
title: Your first HTML page
description: An HTML file is text that a browser draws. Build the skeleton, add a heading and a paragraph, save it as .html, and open it with no server.
kind: lesson
track: html
block: A · Write your first page
order: 10
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An HTML page is a plain text file whose name ends in .html. Write a doctype line, then html, then head holding a title, then body holding your heading and paragraph. Save it and double-click it. The browser draws it with no server, no install and no build step.
faq:
  - question: Do I need to install anything to write HTML?
    answer: No. Any text editor writes it and any browser opens it. A code editor gives you colours and closes your tags for you, but nothing about HTML requires one.
  - question: Does the file have to be called index.html?
    answer: Only for the front page of a site, where servers look for that name. A file you open from your own computer works under any name ending in .html.
  - question: Why does my page show the tags as writing?
    answer: The file was saved as text, so the browser prints it instead of drawing it. Make the name end in .html, and check that the editor did not add a second ending after it.
  - question: Can I leave out the head and the body tags?
    answer: The page still renders, because the parser supplies both. Writing them means your structure comes from your file rather than from the browser's recovery rules.
---

An HTML file is a plain text file. A browser opens it and draws what is
inside. No install, no server, no build step.

Here is a whole one. The heading and the paragraph are yours; everything
around them is the same on every page you will ever write.

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>My first page</title>
</head>
<body>
  <h1 data-measure="text,font-size">Hello</h1>
  <p data-measure="text,font-size">I wrote this myself.</p>
</body>
</html>
```

```output
element | property  | value
--------+-----------+---------------------
h1      | text      | Hello
h1      | font-size | 32px
p       | text      | I wrote this myself.
p       | font-size | 16px
```

The heading came out twice the size of the paragraph. You wrote no CSS. Every
browser ships a stylesheet of its own, and that is what you are seeing.

## Save it and open it

1. Paste the lines into any text editor.
2. Save the file as `page.html`.
3. Double-click the file.

It opens in your browser. The address bar says `file:///` rather than
`https://`, because the page came off your disk.

## What each line is for

| Line | What it does |
| --- | --- |
| `<!doctype html>` | Asks for modern rules instead of the browser's 1990s fallback |
| `<html lang="en">` | Wraps the document and names the language it is written in |
| `<head>` | Holds facts about the page, none of which are drawn |
| `<meta charset="utf-8">` | Says how the letters are encoded, so symbols survive |
| `<title>` | Names the page in the tab, the bookmark and the search result |
| `<body>` | Holds everything the reader sees |

## Headings come in six sizes

```html index.html
<h1 data-measure="font-size">Heading one</h1>
<h2 data-measure="font-size">Heading two</h2>
<h3 data-measure="font-size">Heading three</h3>
<h4 data-measure="font-size">Heading four</h4>
<h5 data-measure="font-size">Heading five</h5>
<h6 data-measure="font-size">Heading six</h6>
<p data-measure="font-size">A paragraph.</p>
```

```output
element | property  | value
--------+-----------+--------
h1      | font-size | 32px
h2      | font-size | 24px
h3      | font-size | 18.72px
h4      | font-size | 16px
h5      | font-size | 13.28px
h6      | font-size | 10.72px
p       | font-size | 16px
```

`h4` is the size of a paragraph, and `h5` and `h6` are smaller than one. So
the number is not a size control. It is the rank of the heading: `h1` for the
page, `h2` for its sections, `h3` for parts of a section.

## Pressing Enter does not start a new line

```html index.html
<p data-measure="text,dom.text">A paragraph can be
typed across


several lines.</p>
```

```output
element | property | value
--------+----------+-----------------------------------------------------
p       | text     | A paragraph can be typed across several lines.
p       | dom.text | A paragraph can be\ntyped across\n\n\nseveral lines.
```

Your newlines are in the file. They are not on the page. The browser keeps
them, then collapses each run into a single space while drawing, so you can
break lines in your source wherever you like.

To get a second paragraph, write a second `<p>`.

## Why it works

A browser reads your text, finds the tags, and builds a tree of elements from
them. Then it draws the tree. Nothing in that chain needs a server: a server
is only a way to hand a file to a browser on another machine, and this file is
already on yours.

The `.html` ending carries real weight. It is how your computer picks the
program that opens the file, and how the browser decides whether to draw your
tags or print them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Saving as `page.txt` | The browser prints your tags instead of drawing them | Make the name end in `.html` |
| An editor adding `page.html.txt` | Same result — it is still a text file | Pick "All files" in the save dialog, then type the whole name |
| Writing in a word processor | It saves a document format, not text, and curly quotes break attributes | Use a plain text editor or a code editor |
| Choosing `<h3>` because it looked the right size | Your headings stop describing the page, which is the job they have | Choose the rank, then set the size in CSS |
| Leaving out `<meta charset="utf-8">` | Accents, dashes and symbols can arrive as the wrong characters | Put it first inside the head — see [entities and encoding](/html/entities-and-encoding/) |

## Practice

**Which of your elements end up in the head, and which in the body?** Predict
both lists before you read the output.

```html index.html
<!doctype html>
<html lang="en">
<head data-measure="children">
  <meta charset="utf-8">
  <title>Shown in the tab</title>
</head>
<body data-measure="children">
  <h1>Shown on the page</h1>
  <p>And this.</p>
</body>
</html>
```

```output
element | property | value
--------+----------+-----------
head    | children | meta title
body    | children | h1 p
```

The split is the whole point of the skeleton. The head describes the page and
is never drawn. The body is the page.

:::keypoints
- An HTML file is plain text; the browser builds a page from it and draws that.
- The skeleton is doctype, `html`, `head`, `body`, and it is the same every time.
- Save it with a name ending in `.html` and double-click it — no server is involved.
- Headings are ranks, not sizes: `h4` is already paragraph-sized and `h6` is smaller.
- Newlines in your file collapse to one space on the page, so a new paragraph needs a new `<p>`.
- The head describes the page and the body is the page.
:::
