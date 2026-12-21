---
title: What the HTML parser silently fixes
description: The parser repairs impossible markup without telling you — closing paragraphs, inserting row groups, moving content out of tables and deleting nested forms.
kind: lesson
track: html
block: A · The document the browser builds
order: 2
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: When markup cannot be represented as a tree, the parser repairs it instead of failing: it closes elements early, inserts elements you never wrote, moves content out of places it cannot live, and in one case deletes an element entirely. None of this is reported, so the only way to know is to read the resulting tree.
faq:
  - question: Why does my CSS selector match nothing when the element is clearly there?
    answer: Because it is frequently not where you wrote it. Content inside a table that is not a cell is moved before the table, and a block element inside a paragraph ends up as the paragraph's sibling.
  - question: Does a validator catch all of this?
    answer: It catches the invalid markup, yes. It does not show you the repaired tree, which is the part that breaks your selectors, so read both.
  - question: Can a nested form ever work?
    answer: No. The parser drops the inner form element outright and adopts its controls into the outer form. If you need two independent submissions, put them side by side and use the form attribute on the controls.
  - question: Is this behaviour the same in every browser?
    answer: Yes, for these cases. HTML parsing and error recovery are specified in detail precisely so that every browser repairs broken markup the same way.
---

An HTML parser has no error state. When it meets markup that cannot become a
tree, it repairs it. The repair is specified, identical in every browser, and
completely silent — and the tree you get is the one your CSS and your
JavaScript have to work with.

Four repairs account for most of the surprises.

## A paragraph closes itself

```html index.html
<div data-measure="children,childCount">
  <p>One
  <p>Two
  <p>Three
</div>
```

```output
element | property   | value
--------+------------+------
div     | children   | p p p
div     | childCount | 3
```

Three opening tags, no closing tags, three sibling paragraphs. `<p>` has an
*implied end tag*: another `<p>` cannot be nested inside it, so the parser
closes the open one first. The same applies to `<li>`, `<tr>`, `<td>`, `<dt>`
and `<dd>`, which is why list markup written without closing tags still works.

The consequence is less friendly when the next element is a block:

```html index.html
<section data-measure="children,childCount">
  <p id="outer">
    Text before
    <div id="inner" data-measure="parent">A block</div>
    Text after
  </p>
</section>
```

```output
element   | property   | value
----------+------------+--------
section   | children   | p div p
section   | childCount | 3
div#inner | parent     | section
```

The `<div>` is not inside the paragraph; it is the paragraph's **sibling**,
and the text that followed it ended up in a second paragraph the author never
wrote. A selector like `#outer .inner` matches nothing, and no error was
reported anywhere.

## Tables get a row group, and reject everything else

```html index.html
<table data-measure="children">
  <tr><td data-measure="parent">one</td></tr>
</table>
```

```output
element | property | value
--------+----------+------
table   | children | tbody
td      | parent   | tr
```

The `tbody` was inserted by the parser. Now the harsher rule — a table may
contain only table-related content, and anything else is **foster parented**
out to just before the table:

```html index.html
<section data-measure="children">
  <table data-measure="children">
    <p data-measure="parent">Stray text</p>
    <tr><td>one</td></tr>
  </table>
</section>
```

```output
element | property | value
--------+----------+--------
section | children | p table
p       | parent   | section
table   | children | tbody
```

The paragraph left the table completely and became the table's previous
sibling. Nothing about the source suggests that would happen.

## A nested form disappears

```html index.html
<form id="outer" data-measure="children,prop.elements.length">
  <input name="a">
  <form id="inner">
    <input name="b">
  </form>
</form>
```

```output
element    | property             | value
-----------+----------------------+------------
form#outer | children             | input input
form#outer | prop.elements.length | 2
```

There is no `form#inner` in the tree at all. The parser drops the element and
keeps its contents, so `input[name=b]` is adopted by the outer form and will
be submitted with it. A handler bound to `#inner` binds to nothing, and the
markup is in the file exactly as written.

## Why it works

HTML is specified as a *recovering* parser because the web is full of markup
nobody can fix any more. A strict parser would mean a blank page for millions
of documents, so the specification defines, for every token in every insertion
mode, what the parser does instead of failing. That is why all four repairs
above are identical in Chrome, Firefox and Safari: they are not each browser's
guess, they are the same written algorithm.

Each repair follows from one constraint — **the output must be a tree that
respects each element's content model**:

- A `<p>` may contain only phrasing content, so a `<div>` cannot be inside it.
  The parser's only options are to drop the div or close the paragraph, and
  closing the paragraph loses less.
- A `<table>` may contain only captions, column groups and row groups. Rows
  therefore get a row group inserted; non-table content cannot be dropped
  (it is visible text somebody wrote), so it is moved to the nearest place it
  is allowed — immediately before the table.
- A form may not contain another form, because submission would be ambiguous:
  a control cannot belong to two owners. Here the element itself is
  meaningless once nesting is disallowed, so the element goes and the controls
  stay.

Knowing the constraint is more useful than memorising the list. When markup
surprises you, ask what tree it *could* have produced, and the repair is
usually the one that keeps the most content.

## Common mistakes

**Wrapping block elements in a `<p>`.** The paragraph closes before the block
and the rest of the content becomes a new paragraph. Use a `<div>` when you
need a container.

**Putting anything but rows and cells inside a table.** It is moved out of the
table, above it, and any layout built around it is now wrong.

**Nesting a form inside a form.** The inner element is deleted. This is the
one repair that removes an element entirely, so a handler attached to it never
runs — the markup is in the file and not in the DOM.

**Trusting the source over the tree.** When a selector fails and the element
is visibly on the page, inspect the structure before changing the selector.

## Practice

**Where does a `<div>` inside a `<li>` end up?** Unlike `<p>`, a list item
may contain flow content, so nothing is repaired at all. Predict the children
of the list item, then read the measurement.

```html index.html
<ul>
  <li data-measure="children,childCount">
    Text
    <div>A block</div>
  </li>
</ul>
```

```output
element | property   | value
--------+------------+------
li      | children   | div
li      | childCount | 1
```

Nothing moved. The lesson is not "blocks always escape" — it is that each
element has a content model, and only a violation of that model triggers a
repair.
