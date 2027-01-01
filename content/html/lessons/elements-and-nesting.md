---
title: Tags, elements and nesting
description: An element is a start tag, some content and an end tag. Which elements break that rule, why capitals make no difference, and how nesting builds a tree.
kind: lesson
track: html
block: A · Write your first page
order: 20
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An element is a start tag, its content, and an end tag, written as <p>text</p>. A few elements hold no content and take no end tag at all, such as img, br and hr. Tag names are not case sensitive, and elements sit inside other elements to build the tree the browser draws.
faq:
  - question: Do I have to close every tag?
    answer: Almost every one. The exceptions are the void elements — img, br, hr, input, meta and link — which hold no content, so there is nothing to close and no end tag exists for them.
  - question: Is writing a slash in br the same as leaving it out?
    answer: Yes. The slash is permitted and changes nothing at all; the browser builds the same element either way. Pick one spelling and keep to it across the file.
  - question: Does it matter if I type my tags in capitals?
    answer: Not to the browser, which lowercases tag names and attribute names as it parses. Lower case is the convention everywhere, so capitals only make your file look unlike every example you will read.
  - question: What exactly counts as being inside an element?
    answer: Everything between its start tag and its end tag, whether that is text, other elements, or both. That containment is what turns a flat file into a tree.
---

Nearly every element is three parts: a start tag, some content, an end tag.

```html index.html
<p data-measure="tag,text,children">A paragraph with <strong>bold</strong> inside.</p>
```

```output
element | property | value
--------+----------+------------------------------
p       | tag      | p
p       | text     | A paragraph with bold inside.
p       | children | strong
```

The content is everything between the two tags. Here that is some text and a
whole other element, which is why `children` reports a `strong`.

## Some elements hold nothing

```html index.html
<img src="cat.jpg" alt="A sleeping cat" data-measure="tag,childCount">
<br data-measure="tag,childCount">
<hr data-measure="tag,childCount">
```

```output
element | property   | value
--------+------------+------
img     | tag        | img
img     | childCount | 0
br      | tag        | br
br      | childCount | 0
hr      | tag        | hr
hr      | childCount | 0
```

These are **void elements**. They have no content, so they have no end tag —
there is nothing to close. The whole element is the one tag. `img`, `br`,
`hr`, `input`, `meta` and `link` are the ones you will meet.

Whatever they need comes from attributes instead, which is the next page.

## Capitals make no difference

```html index.html
<P data-measure="tag">Typed in capitals</P>
<DIV DATA-MEASURE="tag">So is this one</DIV>
```

```output
element | property | value
--------+----------+------
p       | tag      | p
div     | tag      | div
```

Both came back lower case. The parser lowercases tag names, and it lowercased
`DATA-MEASURE` too — otherwise the second element would not have been found
at all. Write lower case anyway: it is what every example and every tool uses.

## Why it works

The tags are not decoration around your text. They are instructions to a
parser that is building a tree, and a tree needs to know where each branch
starts and stops. That is the whole job of an end tag.

Void elements need no end tag because they can never have a branch below
them. An image is a leaf. So the start tag carries everything, and the
element is complete the moment it is read.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Typing tags in capitals | Nothing to the browser, but your file now looks unlike every example and tool | Lower case, always |
| Using `<br>` to separate paragraphs | A line break is not a paragraph, so nothing can style it or read it as one | One `<p>` per paragraph |
| Closing tags in the wrong order | The browser repairs it, and what it builds may not be what you meant — see [what the parser fixes](/html/what-the-parser-fixes/) | Close the innermost element first |
| Reaching for `<div>` before anything else | A div names nothing, so the page becomes a pile of anonymous boxes | Use the element that names the thing — see [semantic elements](/html/semantic-elements/) |

## Practice

**Name the parent of every element below.** Work it out from the indentation
before you read the output.

```html index.html
<article data-measure="children">
  <h2 data-measure="parent">A heading</h2>
  <p data-measure="parent,children">Text with <em data-measure="parent">emphasis</em> in it.</p>
</article>
```

```output
element | property | value
--------+----------+--------
article | children | h2 p
h2      | parent   | article
p       | parent   | article
p       | children | em
em      | parent   | p
```

The `em` is inside the `p`, and the `p` is inside the `article`. Nesting is
how depth is written down, and the indentation is only a hint to you — the
browser reads the tags.

:::keypoints
- An element is a start tag, its content and an end tag; the content can be text, other elements, or both.
- Void elements — `img`, `br`, `hr`, `input`, `meta`, `link` — hold nothing and have no end tag.
- Tag and attribute names are lowercased by the parser, so capitals change nothing. Write lower case anyway.
- An element inside another element is a branch of the tree, and that nesting is what the browser walks.
- Indentation is for you. Only the tags tell the browser what contains what.
:::
