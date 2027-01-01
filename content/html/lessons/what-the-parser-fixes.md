---
title: What the HTML parser silently fixes
description: The parser repairs impossible markup without telling you — closing paragraphs, inserting row groups, moving content out of tables and deleting nested forms.
kind: lesson
track: html
block: B · The document the browser builds
order: 90
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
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

The parser has no error state. Markup that cannot become a tree gets
repaired — silently, and identically in every browser.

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

Three opening tags, no closing tags, three sibling paragraphs. A `<p>` ends
when the next one begins. `li`, `tr`, `td`, `th`, `dt` and `dd` do the same,
which is why list and table markup written without closing tags still works.

## A block inside a paragraph escapes it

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

The `div` is not inside the paragraph. It is the paragraph's **sibling**,
and the text after it became a second paragraph nobody wrote. A selector
like `#outer .inner` matches nothing.

## A table rejects anything that is not a table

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

Two repairs at once. The paragraph was **foster parented** out of the table
and became its previous sibling, and the `tbody` that holds the row was
inserted for you.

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

No `form#inner` in the tree at all. The parser drops the element and keeps
its contents, so the second input is adopted by the outer form and submitted
with it. A handler bound to `#inner` binds to nothing.

| Container | May contain | Anything else is |
| --- | --- | --- |
| `<p>` | Text and inline elements only | Left outside, after the paragraph closes early |
| `<table>` | `caption`, `colgroup`, `thead`, `tbody`, `tfoot`, `tr` | Moved to just before the table |
| `<tr>` | `td`, `th` | Moved out of the table entirely |
| `<form>` | Almost anything, but never another `<form>` | Deleted, with its children kept |
| `<ul>`, `<ol>` | `li` | Left where it is — invalid, but not moved |
| `<li>`, `<div>`, `<section>` | Almost anything | Kept as written |

## Why it works

Every repair follows from one constraint: the output must be a tree that
respects each element's content model.

A `<p>` may hold only inline content, so the parser closes it rather than
drop your `div` — closing loses less. A `<table>` may hold only row groups,
so rows get one inserted, and other content moves to the nearest place it is
allowed rather than vanishing in front of a reader. A form may not hold
another form because a control cannot have two owners, and once nesting is
disallowed the inner element means nothing, so it goes and its controls stay.

Knowing that constraint beats memorising the list. When markup surprises
you, ask what tree it *could* have produced.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Wrapping a block in a `<p>` | The paragraph closes early and the block becomes its sibling | Use a `<div>` when you need a container |
| Text or a `<p>` inside a `<table>` | Moved out to just before the table, so the layout around it is wrong | Put it in a `<td>`, or outside the table |
| `<tr>` straight inside `<table>` | A `<tbody>` appears, so `table > tr` matches nothing | Write the `<tbody>`, or select `table tr` |
| A `<form>` inside a `<form>` | The inner element is deleted and its handler never runs | Side by side, with the `form` attribute on the controls |
| Trusting the source over the tree | The element is on the page and absent from where your selector looks | Inspect the structure, then fix the selector |

:::warning
Every repair here is silent. No console message, no visual symptom — the
tree is the only place the evidence exists.
:::

## Practice

**Where does a `<div>` inside an `<li>` end up?** Predict the children
before reading.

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

Nothing moved. The rule is not "blocks always escape" — an `li` may hold a
block, so there was nothing to repair. Only a violation of the content model
triggers one.

:::keypoints
- The HTML parser has no failure state; it repairs impossible markup instead.
- `p`, `li`, `tr`, `td`, `dt` and `dd` close themselves when the next one opens.
- A block inside a paragraph becomes the paragraph's sibling, not its child.
- A table gets a `tbody` inserted, and non-table content is moved to just before the table.
- A nested `form` is deleted outright — the one repair that removes an element.
- Every repair follows from one rule: the result must respect each element's content model.
:::
