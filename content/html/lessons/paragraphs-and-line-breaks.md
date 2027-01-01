---
title: Paragraphs, line breaks and pre
description: Where the gap between two paragraphs comes from, what a line break is for, and the one element that keeps every space and newline you typed.
kind: lesson
track: html
block: A · Write your first page
order: 40
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Each block of prose goes in its own p element. The gap you see between two paragraphs is a 16px margin the browser applies, not a blank line in your file. Use br only for a break inside one paragraph, such as an address, and use pre when every space and newline you typed has to survive.
faq:
  - question: Why is there a gap between my paragraphs when I wrote none?
    answer: The browser's own stylesheet gives every paragraph a margin above and below it. You did not write the gap and you can change it with CSS, but it is there before you write any.
  - question: When should I use br?
    answer: Only when a break belongs inside one paragraph, such as the lines of a postal address or a verse. If the two halves are separate thoughts, they are separate paragraphs.
  - question: Why does my indented code lose its layout?
    answer: Ordinary elements collapse every run of spaces and newlines into one space. Put the text in a pre element, which keeps the whitespace exactly as you typed it.
  - question: What is hr for?
    answer: A change of topic within a page, such as a scene break. It is a thematic break that happens to draw a line, so do not reach for it just to get a horizontal rule.
---

Each paragraph of prose goes in its own `<p>`.

```html index.html
<p data-measure="display,margin-top,margin-bottom">First paragraph.</p>
<p data-measure="display,margin-top,margin-bottom">Second paragraph.</p>
```

```output
element | property      | value
--------+---------------+------
p       | display       | block
p       | margin-top    | 16px
p       | margin-bottom | 16px
p       | display       | block
p       | margin-top    | 16px
p       | margin-bottom | 16px
```

That 16px above and below is where the gap between paragraphs comes from.
You did not write it. The browser's stylesheet did, and CSS can change it.

## A line break inside one paragraph

```html index.html
<p data-label="one line" data-measure="rect.height">Baker Street, London</p>
<p data-label="with a br" data-measure="rect.height">Baker Street<br>London</p>
```

```output
element   | property    | value
----------+-------------+------
one line  | rect.height | 24px
with a br | rect.height | 48px
```

One line became two, and the paragraph grew from 24px to 48px. That is all
`<br>` does: break the line, stay in the same paragraph.

Use it where the break is part of the text — a postal address, a verse, a
line of dialogue. An address is one thing, not four paragraphs.

## pre keeps what you typed

```html index.html
<p data-measure="white-space,text">one   two
three</p>
<pre data-measure="white-space,font-family,text">one   two
three</pre>
```

```output
element | property    | value
--------+-------------+-----------------
p       | white-space | normal
p       | text        | one two three
pre     | white-space | pre
pre     | font-family | monospace
pre     | text        | one   two\nthree
```

Same characters, two results. The paragraph collapsed three spaces into one
and threw the newline away. The `<pre>` kept all of it, and switched to a
monospace font as well.

`<pre>` is for text whose layout is the content: code, ASCII tables, terminal
output.

| Element | Use it for |
| --- | --- |
| `<p>` | A paragraph of prose |
| `<br>` | A break inside one paragraph, where the break is part of the text |
| `<hr>` | A change of topic, drawn as a line |
| `<pre>` | Text whose spaces and newlines must survive |

## Why it works

The browser collapses whitespace because your file's layout is for you, not
for the reader. You indent tags to see the structure; none of that should
reach the page. One rule — runs of whitespace become one space — makes the
output depend on your words instead of your formatting.

`<pre>` exists because that rule is wrong exactly when the spacing *is* the
content. Switching off the collapsing is a deliberate act on one element,
rather than something you have to guard against everywhere else.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Two `<br>` tags to start a new paragraph | You get vertical space and nothing else — no paragraph for CSS or a screen reader to find | Write a second `<p>` |
| Pressing Enter twice in the file | Nothing. Both newlines collapse to a single space | Write a second `<p>` |
| `<hr>` used because you want a line | It announces a change of topic to a screen reader that is not there | Draw the line with a CSS border |
| Indenting code inside a `<p>` | Every run of spaces collapses and the layout is gone | Use `<pre>`, usually wrapping a `<code>` |
| A paragraph inside a paragraph | The parser refuses it and closes the first — see [what the parser fixes](/html/what-the-parser-fixes/) | Keep paragraphs as siblings |

## Practice

**Which of these two is a second paragraph?** Both look similar on screen.
Predict the heights before reading.

```html index.html
<p data-label="real paragraph" data-measure="margin-top,rect.height">A second paragraph.</p>
<p data-label="faked with br" data-measure="margin-top,rect.height">A line<br><br>and another.</p>
```

```output
element        | property    | value
---------------+-------------+------
real paragraph | margin-top  | 16px
real paragraph | rect.height | 24px
faked with br  | margin-top  | 16px
faked with br  | rect.height | 72px
```

The faked one is a single 72px paragraph holding three lines, two of them
empty. It looks close enough, and it is one element where there should be
two. Nothing can style, count or read out a paragraph that was never written.

:::keypoints
- One `<p>` per paragraph; the 16px gap between them comes from the browser's stylesheet, not from your file.
- `<br>` breaks a line inside one paragraph. It does not make a new one.
- Runs of spaces and newlines collapse to a single space, so your file's formatting never reaches the page.
- `<pre>` switches that off and keeps every space and newline, in a monospace font.
- `<hr>` means a change of topic. If you only want a line, use a CSS border.
:::
