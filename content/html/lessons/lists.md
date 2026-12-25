---
title: Lists, and the indent nobody asked for
description: Why a list is indented by padding rather than margin, how markers change with nesting depth, and what start and value really do to a numbered list.
kind: lesson
track: html
block: B · Structure that means something
order: 7
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A list is indented by 40px of padding on the list itself, not by a margin, which is why setting margin to zero appears to do nothing. Markers change by nesting depth automatically, and a list item is a block with a marker attached rather than a special kind of box.
faq:
  - question: Why does margin 0 not remove the list indent?
    answer: Because the indent is padding-inline-start on the list, not a margin. Set padding to zero as well, or set list-style-position to inside.
  - question: Can a list contain anything other than list items?
    answer: Only li, plus script and template. A div inside a ul is invalid, though the parser leaves it there — invalid markup rather than repaired markup.
  - question: How do I continue numbering across two lists?
    answer: Put start on the second list, or value on a specific item. Both are real attributes with DOM properties, not styling.
  - question: Should navigation be a list?
    answer: Usually yes. A screen reader announces the number of items, which tells a listener how long the menu is before they start through it.
---

Every list on the web starts with somebody trying to remove its indent, and
most of them start by removing the wrong thing.

On this page you will learn:

- why the indent is padding, and why `margin: 0` appears to do nothing
- how markers change with nesting depth on their own
- what `start` and `value` really report
- which of the three list types indents with a margin instead

:::syntax
```html
<ul>
  <li>An item</li>
</ul>
<ol start="3">
  <li>The third thing</li>
</ol>
```

A list element holds `li` children and nothing else. `ul` for items whose order
does not matter, `ol` for items whose order does.
:::


```html index.html
<style>
  body { margin: 0; }
  ul { margin: 0; }
</style>
<ul data-measure="margin-inline-start,padding-inline-start,list-style-type">
  <li data-measure="display,rect.left">First</li>
</ul>
```

```output
element | property             | value
--------+----------------------+----------
ul      | margin-inline-start  | 0px
ul      | padding-inline-start | 40px
ul      | list-style-type      | disc
li      | display              | list-item
li      | rect.left            | 40px
```

The margin is zero, as asked, and the list is still indented 40px — because
the indent was never a margin. It is `padding-inline-start` on the `<ul>`, and
it exists so the markers have somewhere to sit inside the box.

Note the `display` value: a list item is `list-item`, which is a block box
with a marker attached to it. It is not a special container.

| List | Use it for | Children allowed | Default marker | Indented by |
| --- | --- | --- | --- | --- |
| `<ul>` | Items whose order does not matter | `li` (plus `script`, `template`) | `disc` | `padding-inline-start: 40px` on the list |
| `<ol>` | Items whose order is part of the meaning | `li` (plus `script`, `template`) | `decimal` | `padding-inline-start: 40px` on the list |
| `<dl>` | Terms and their descriptions | `dt`, `dd` (optionally wrapped in `div`) | none | `margin-inline-start: 40px` on each `dd` |

:::warning
A `<div>` placed directly inside a `<ul>` is invalid, and unlike the table case
the parser does **not** move it. Nothing visibly breaks, so a validator is the
only thing that will ever tell you.
:::

## Markers change with depth on their own

```html index.html
<ul data-label="depth 1" data-measure="list-style-type">
  <li>One
    <ul data-label="depth 2" data-measure="list-style-type">
      <li>Two
        <ul data-label="depth 3" data-measure="list-style-type">
          <li>Three</li>
        </ul>
      </li>
    </ul>
  </li>
</ul>
<ol data-measure="list-style-type,padding-inline-start"><li>Numbered</li></ol>
```

```output
element | property             | value
--------+----------------------+--------
depth 1 | list-style-type      | disc
depth 2 | list-style-type      | circle
depth 3 | list-style-type      | square
ol      | list-style-type      | decimal
ol      | padding-inline-start | 40px
```

Disc, then circle, then square, with no CSS at all: the default stylesheet
contains rules for nested lists. The fourth level repeats square, so the
pattern is three deep.

`<ol>` has exactly the same 40px padding, which is why a numbered list and a
bulleted list line up with each other.

## start and value are attributes with real DOM properties

```html index.html
<ol start="5" data-measure="attr.start,prop.start">
  <li data-measure="prop.value">Five</li>
  <li value="12" data-measure="attr.value,prop.value">Twelve</li>
  <li data-measure="prop.value">Thirteen</li>
</ol>
```

```output
element | property   | value
--------+------------+------
ol      | attr.start | 5
ol      | prop.start | 5
li      | prop.value | 0
li      | attr.value | 12
li      | prop.value | 12
li      | prop.value | 0
```

`start` sets where the list begins. `value` sets one item, and everything
after it continues from there.

Read the third row. The first item reports a value of `0` because it has no
`value` attribute of its own. The property reflects the attribute, not the
number the browser drew. Displayed numbering comes from counting; only an
explicit `value` shows up here.

That distinction matters whenever you script a list: `li.value` is not "the
number shown".

| Attribute | Goes on | Does | Note |
| --- | --- | --- | --- |
| `start` | `<ol>` | Sets the number the list begins at | A real attribute with a DOM property, not styling |
| `value` | `<li>` | Sets this item's number; later items continue from it | `li.value` reports the attribute, not the number drawn |
| `reversed` | `<ol>` | Counts down instead of up | Boolean — its presence is the value |
| `type` | `<ol>` | Marker style: `1`, `a`, `A`, `i`, `I` | Prefer `list-style-type` in CSS unless the character carries meaning |

:::tip
Use the attributes when the number is part of the content — a procedure
continued from a previous page, a legal clause. Use CSS when the number is
merely how the list looks.
:::

## Description lists have their own indent

```html index.html
<style>
  body { margin: 0; }
  dl { margin: 0; }
</style>
<dl>
  <dt data-measure="display,margin-inline-start,font-weight">Idempotent</dt>
  <dd data-measure="display,margin-inline-start">Repeating the request has the same effect as making it once.</dd>
</dl>
```

```output
element | property            | value
--------+---------------------+------
dt      | display             | block
dt      | margin-inline-start | 0px
dt      | font-weight         | 400
dd      | display             | block
dd      | margin-inline-start | 40px
```

A `<dt>` is flush and a `<dd>` is indented 40px, again by margin this time
rather than padding — the one place the indent genuinely is a margin. The term
is not bold by default; that is a convention people add with CSS and then
misremember as a default.

## Why it works

A list is three separate ideas that happen to arrive together, and keeping them
apart explains every behaviour above.

**The grouping** is the `<ul>` or `<ol>` element. It is what makes the list a
list in the accessibility tree. It is also what lets a screen reader announce
"list, 4 items" before reading them. That is the single most useful thing a
list does, and the reason a navigation menu should be one.

**The item** is `display: list-item`, a block box that generates a marker box
alongside it. Because it is a block, everything you know about blocks applies:
margins collapse, widths work, a list item can contain paragraphs and
headings.

**The indent** is just padding on the container. It is padding rather than
margin because of the markers. With `list-style-position: outside`, the
default, the marker is drawn in the *padding* area, outside the item's content
box.

Remove the padding and the markers have nowhere to go. That is why `padding:
0` on a list you still want bullets on clips them against the edge of the
page.

That is the whole mechanism. It is also why the standard reset is three
declarations rather than one: there are three separate things to switch off.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting `margin: 0` to remove the indent | Nothing moves, because the indent was never a margin | Set `padding-inline-start: 0` — or use the full reset |
| Removing the padding while keeping the markers | With `list-style-position: outside` the markers live in that padding, so they clip or overlap the content | Keep some padding, or set `list-style-position: inside` |
| Putting a `<div>` directly inside a `<ul>` | Invalid, not repaired, and invisible — only a validator reports it | Wrap it in an `<li>` |
| Using `<br>` for a list of things | No count is announced and no item boundary exists | Use a real list; the announced item count is the point |
| Reading `li.value` as the number shown | It reports `0` for every item without an explicit `value` attribute | The drawn number comes from counting; only `value` is reflected |
| Removing markers and assuming the list is still announced | Safari stops announcing a marker-less list as a list | Add `role="list"` to the `<ul>` when you set `list-style: none` |

:::note
The standard reset is `list-style: none; margin: 0; padding: 0`. Three
declarations, for three separate things: the marker, the margin, and the
padding that is doing the indenting.
:::

## Practice

**What happens to a list with `list-style: none` — is it still a list?**
Predict the display value before reading the measurement.

```html index.html
<style>
  body { margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
</style>
<ul data-measure="list-style-type,padding-inline-start">
  <li data-measure="display,rect.left">Flush left</li>
</ul>
```

```output
element | property             | value
--------+----------------------+----------
ul      | list-style-type      | none
ul      | padding-inline-start | 0px
li      | display              | list-item
li      | rect.left            | 0px
```

The element is still `display: list-item`. It simply has no marker to draw.
The grouping is still in the accessibility tree too, with one exception worth
knowing. Safari stops announcing a list as a list when its markers are removed
this way. The usual fix is `role="list"` on the `<ul>`.

The structure is in the markup. What tools do with it is a separate question,
and the only honest way to answer that is to test.

:::keypoints
- The 40px indent on `ul` and `ol` is `padding-inline-start`, which is why `margin: 0` appears to do nothing.
- A `<dd>` is the exception: its indent genuinely is a margin.
- A list item is `display: list-item` — a block box with a marker attached, not a special container.
- Markers change with depth from the default stylesheet: disc, circle, square, then repeating.
- `start` and `value` are real attributes, but `li.value` reflects the attribute rather than the number drawn.
- The grouping is what matters most: a screen reader announces "list, 4 items" before reading them.
:::
