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

`start` sets where the list begins; `value` sets one item and everything after
it continues from there. Read the third row: the first item reports a value of
`0` because it has no `value` attribute of its own — the property reflects the
attribute, not the number the browser drew. The displayed numbering comes from
counting, and only an explicit `value` appears here.

That distinction matters whenever you script a list: `li.value` is not "the
number shown".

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
list in the accessibility tree, and it is what lets a screen reader announce
"list, 4 items" before reading them — the single most useful thing a list does
and the reason a navigation menu should be one.

**The item** is `display: list-item`, a block box that generates a marker box
alongside it. Because it is a block, everything you know about blocks applies:
margins collapse, widths work, a list item can contain paragraphs and
headings.

**The indent** is just padding on the container, and the reason it is padding
rather than margin is the markers. With `list-style-position: outside` (the
default) the marker is drawn in the *padding* area, outside the item's content
box. Remove the padding and the markers have nowhere to go, which is why
`padding: 0` on a list you still want bullets on will clip them against the
edge of the page.

That is the whole mechanism, and it is why the standard reset is
`list-style: none; margin: 0; padding: 0` — three declarations because there
are three things to switch off.

## Common mistakes

**Setting `margin: 0` to remove the indent.** The indent is padding. Set both,
or neither, but know which one you are changing.

**Removing the padding while keeping the markers.** With
`list-style-position: outside`, markers live in that padding and will be
clipped or overlap the content beside the list.

**Putting a `<div>` directly inside a `<ul>`.** It is invalid, and unlike the
table case the parser does not move it, so nothing visibly breaks and a
validator is the only thing that will tell you.

**Using `<br>` for a list of things.** A screen reader cannot announce how
many items there are, and a reader cannot tell where one ends.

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

The element is still `display: list-item` — it simply has no marker to draw.
The grouping is also still in the accessibility tree, with one exception worth
knowing: Safari stops announcing a list as a list when its markers are removed
this way, and the usual fix is `role="list"` on the `<ul>`. The structure is
in the markup; what tools do with it is a separate question, and the only
honest way to answer it is to test.
