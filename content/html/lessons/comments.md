---
title: Comments, and who can read them
description: How to write a note the browser will not draw, how to switch markup off without deleting it, and why a comment is never a private place to put anything.
kind: lesson
track: html
block: A · Write your first page
order: 70
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A comment is written as <!-- your note -->. The browser does not draw it, and markup inside one never becomes elements at all. It is still a node in the document and still in the file every reader downloads, so nothing private belongs in one.
faq:
  - question: Can visitors see my comments?
    answer: Yes. The comment is in the file their browser downloaded, and View Source shows it. Treat every comment as published text, because it is.
  - question: Does a comment slow the page down?
    answer: Only by its own size, which is usually nothing. A build step that strips comments before publishing is the normal way to remove them, not self-censorship while writing.
  - question: Can I put a comment inside a comment?
    answer: No. The first closing marker ends the comment, so the rest of the outer one becomes visible text. Avoid two dashes in a row inside a comment for the same reason.
  - question: Is commenting markup out the same as hiding it?
    answer: No. Commented markup never becomes elements at all, while a hidden element is fully in the document and can be shown again by CSS or JavaScript.
---

A comment is a note in the markup that the browser does not draw.

```html index.html
<div data-measure="children,childCount,dom.text">
  <p>You can see this.</p>
  <!-- <p>You cannot see this.</p> -->
</div>
```

```output
element | property   | value
--------+------------+----------------------------
div     | children   | p
div     | childCount | 1
div     | dom.text   | \n  You can see this.\n  \n
```

One child, not two. The commented paragraph never became an element, and
none of its text reached `dom.text` either. It is not hidden — it was never
built.

## The comment is still in the document

```html index.html
<div data-measure="childCount,prop.childNodes.length"><p>One</p><!-- a note --><p>Two</p></div>
```

```output
element | property               | value
--------+------------------------+------
div     | childCount             | 2
div     | prop.childNodes.length | 3
```

Two element children, three nodes. The comment is the third. It exists in
the tree, it is in the file the reader downloaded, and View Source shows it.

Write comments for the next person reading the markup. Never put a password,
an internal address, an unreleased price or a remark about a colleague in
one.

## Switching markup off

```html index.html
<div data-label="content commented out" data-measure="childCount"><!-- <p>Gone</p> --></div>
<div data-label="content hidden" data-measure="childCount"><p hidden>Still here</p></div>
```

```output
element               | property   | value
----------------------+------------+------
content commented out | childCount | 0
content hidden        | childCount | 1
```

Two ways to make something not appear, and they are not the same thing.

Commenting out removes the elements from the document. `hidden` keeps them,
so CSS and JavaScript can still reach them and show them later. Use a
comment while you are working; use `hidden` when the page needs to hide
something it may show again.

## Why it works

The parser treats `<!--` as an instruction to stop building elements and
start collecting characters, until it meets `-->`. Whatever sits between
them is text to be stored, not markup to be understood — which is why a
complete paragraph inside a comment produces no paragraph.

The comment is kept rather than thrown away because the document is meant to
round-trip: a tool that reads your page and writes it back out should not
silently lose your notes. That design decision is the same reason the reader
gets them too.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving credentials or internal notes in a comment | They ship to every visitor and are one keystroke from view | Keep them out; strip comments in the build if you need to be sure |
| Two dashes inside a comment | The comment can end where you did not intend, spilling the rest onto the page | Write "--" as a word, not as a pair of dashes |
| Trying to nest one comment inside another | The first `-->` closes both, and the remainder becomes visible text | Comment the inner block out separately |
| Commenting out markup and leaving it for months | Dead markup nobody dares delete, and nobody can explain | Delete it — version control already remembers |
| Using a comment to hide something from users | It is visible in the source to anyone who looks | Use `hidden`, or do not send it at all |

## Practice

**Does a comment split the text around it?** Predict the text and the node
count.

```html index.html
<p data-measure="text,prop.childNodes.length">Hello<!-- a note -->World</p>
```

```output
element | property               | value
--------+------------------------+-----------
p       | text                   | HelloWorld
p       | prop.childNodes.length | 3
```

The rendered text is `HelloWorld` with no gap — a comment adds nothing, not
even a space. But there are three nodes: text, comment, text. The comment
divided the text into two nodes without dividing the words.

:::keypoints
- A comment is `<!--` to `-->`, and the browser draws none of it.
- Markup inside a comment never becomes elements, so it has no children and contributes no text.
- The comment is still a node in the document, and still in the file every reader downloads.
- Commenting out deletes the elements; `hidden` keeps them for CSS and JavaScript to find.
- Two dashes in a row, and nesting, both end the comment early.
:::
