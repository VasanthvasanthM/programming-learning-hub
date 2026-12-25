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
completely silent. The tree you are left with is the one your CSS and your
JavaScript have to work with.

Four repairs account for most of the surprises.

On this page you will learn:

- which elements close themselves before you close them
- what a table does with content that is not a row or a cell
- the one repair that deletes an element outright
- how to predict a repair instead of memorising the list

| What you wrote | What the parser does | What you get in the tree |
| --- | --- | --- |
| `<p>` left open, then another `<p>` | Closes the first one | Sibling paragraphs, not nested ones |
| A block element inside a `<p>` | Closes the paragraph before it | The block is the paragraph's **sibling** |
| `<tr>` directly inside `<table>` | Inserts a `<tbody>` | A row group you never wrote |
| Text or a `<p>` inside `<table>` | Moves it out ("foster parenting") | The content sits **before** the table |
| A `<form>` inside a `<form>` | Deletes the inner element | Its controls are adopted by the outer form |


## A paragraph closes itself
:::syntax
```html
<p>One paragraph
<p>Another paragraph
```

A `<p>` ends when the next one begins. `li`, `tr`, `td`, `th`, `dt` and `dd`
have the same implied end tag, which is why list and table markup written
without closing tags still works.
:::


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
*implied end tag*: another `<p>` cannot nest inside it, so the parser closes
the open one first. The same goes for `<li>`, `<tr>`, `<td>`, `<dt>` and
`<dd>`. That is why list markup written without closing tags still works.

The result is less friendly when the next element is a block.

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

The `<div>` is not inside the paragraph. It is the paragraph's **sibling**.
The text that followed it ended up in a second paragraph nobody wrote. A
selector like `#outer .inner` matches nothing, and no error was reported.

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

The `tbody` was inserted by the parser. Now the harsher rule. A table may
contain only table-related content. Anything else is **foster parented** out
to just before the table.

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
keeps its contents. So `input[name=b]` is adopted by the outer form and
submitted with it. A handler bound to `#inner` binds to nothing, while the
markup sits in the file exactly as written.

The repairs are predictable once you know what each container may hold.

| Container | May contain | Anything else is |
| --- | --- | --- |
| `<p>` | Phrasing content only — text, `span`, `a`, `strong`, `img` | Left outside, after the paragraph is closed early |
| `<ul>`, `<ol>` | `li`, plus `script` and `template` | Left where it is — invalid, but not moved |
| `<table>` | `caption`, `colgroup`, `thead`, `tbody`, `tfoot`, `tr` | Moved to just before the table |
| `<tr>` | `td`, `th` | Moved out of the table entirely |
| `<form>` | Flow content, but never another `<form>` | Deleted, with its children kept |
| `<li>`, `<div>`, `<section>` | Flow content — almost anything | Kept as written |

:::note
`<ul>` is the useful exception. A `<div>` inside a list is invalid, and the
parser leaves it exactly where you put it. Nothing visibly breaks, so only a
validator will ever mention it. Invalid markup and repaired markup are two
different things.
:::

## Why it works

HTML recovers instead of failing because the web is full of markup nobody can
fix any more. A strict parser would mean a blank page for millions of
documents. So the specification defines what the parser does instead of
failing, for every token in every insertion mode. That is why all four repairs
above are identical in Chrome, Firefox and Safari. They are not each browser's
guess. They are the same written algorithm.

Every repair follows from one constraint: **the output must be a tree that
respects each element's content model.**

- A `<p>` may hold only phrasing content, so a `<div>` cannot sit inside it.
  The parser can drop the div or close the paragraph. Closing the paragraph
  loses less.
- A `<table>` may hold only captions, column groups and row groups. So rows
  get a row group inserted. Other content cannot be dropped, because somebody
  wrote it and a reader would see it vanish. It moves to the nearest place it
  is allowed, immediately before the table.
- A form may not hold another form, because a control cannot belong to two
  owners. Once nesting is disallowed the inner element means nothing, so the
  element goes and its controls stay.

Knowing the constraint beats memorising the list. When markup surprises you,
ask what tree it *could* have produced. The repair is usually the one that
keeps the most content.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Wrapping a block element in a `<p>` | The paragraph closes early; the block becomes its sibling and the following text becomes a second paragraph | Use a `<div>` when you need a container |
| Putting text or a `<p>` inside a `<table>` | It is foster parented out to just before the table, so any layout built around it is wrong | Put it in a `<td>`, or outside the table |
| Writing `<tr>` straight inside `<table>` | A `<tbody>` is inserted, so `table > tr` matches nothing | Write the `<tbody>` yourself, or select `table tr` |
| Nesting a `<form>` in a `<form>` | The inner element is deleted, so a handler bound to it never runs | Put the forms side by side and use the `form` attribute on the controls |
| Trusting the source over the tree | The element is visibly on the page and absent from the position your selector describes | Inspect the structure first, then fix the selector |

:::warning
Every repair on this page is silent and identical in every browser. There is no
console message, no validator output at run time, and no visual symptom — the
tree is the only place the evidence exists.
:::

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

:::keypoints
- The HTML parser has no failure state; it repairs impossible markup instead.
- `p`, `li`, `tr`, `td`, `dt` and `dd` close themselves when the next one opens.
- A block element inside a paragraph ends up as the paragraph's sibling, not its child.
- A table gets a `tbody` inserted, and any non-table content is moved to just before the table.
- A nested `form` is deleted outright — the one repair that removes an element.
- Every repair follows from one rule: the result must be a tree that respects each element's content model.
:::
