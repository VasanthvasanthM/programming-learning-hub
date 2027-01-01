---
title: Lists, and the indent nobody asked for
description: Why a list is indented by padding rather than margin, how markers change with nesting depth, and what start and value really do to a numbered list.
kind: lesson
track: html
block: C · Structure that means something
order: 170
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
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

Every list starts with somebody trying to remove its indent, and most start
by removing the wrong thing.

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

Margin zero, as asked, and still indented 40px — because the indent was
never a margin. It is `padding-inline-start`, and it exists so the markers
have somewhere to sit.

Note the display: a list item is `list-item`, a block box with a marker
attached. Not a special container.

| List | Use it for | Children allowed | Default marker | Indented by |
| --- | --- | --- | --- | --- |
| `<ul>` | Items whose order does not matter | `li` | `disc` | `padding-inline-start: 40px` on the list |
| `<ol>` | Items whose order is part of the meaning | `li` | `decimal` | `padding-inline-start: 40px` on the list |
| `<dl>` | Terms and their descriptions | `dt`, `dd` | none | `margin-inline-start: 40px` on each `dd` |

:::warning
A `<div>` directly inside a `<ul>` is invalid, and unlike the table case the
parser does **not** move it. Nothing visibly breaks, so only a validator
will ever tell you.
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

Disc, circle, square, with no CSS — the default stylesheet has rules for
nested lists, and the fourth level repeats square. `<ol>` carries the same
40px, which is why numbered and bulleted lists line up with each other.

## start and value are attributes, not styling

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

Read the third row. The first item reports `0`, because it has no `value`
attribute of its own — the property reflects the attribute, not the number
the browser drew. Displayed numbering comes from counting.

So `li.value` is not "the number shown", which matters the moment you script
a list.

| Attribute | Goes on | Does |
| --- | --- | --- |
| `start` | `<ol>` | Sets the number the list begins at |
| `value` | `<li>` | Sets this item's number; later items continue from it |
| `reversed` | `<ol>` | Counts down instead of up |
| `type` | `<ol>` | Marker style `1`, `a`, `A`, `i`, `I` |

Use the attributes when the number is part of the content — a procedure
continued from a previous page, a legal clause. Use CSS when it is only how
the list looks.

## Description lists indent differently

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

The `dd` is indented by **margin** this time — the one place the indent
genuinely is one. And the term is not bold by default; that is a convention
people add in CSS and then misremember as a default.

## Why it works

A list is three separate ideas that arrive together.

**The grouping** is the `ul` or `ol`, and it is what makes the list a list
in the accessibility tree. It lets a screen reader announce "list, 4 items"
before reading them, which is the single most useful thing a list does and
the reason a menu should be one.

**The item** is `display: list-item` — a block that also generates a marker
box, so everything you know about blocks still applies.

**The indent** is padding on the container rather than margin because of
those markers: with the default `list-style-position: outside`, the marker
is drawn in the padding area. Remove the padding and the markers have
nowhere to go, which is why `padding: 0` clips bullets against the edge.

Three separate things is also why the standard reset is three declarations:
`list-style: none; margin: 0; padding: 0`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `margin: 0` to remove the indent | Nothing moves; the indent was never a margin | `padding-inline-start: 0` |
| Removing the padding but keeping markers | The markers live in that padding, so they clip or overlap | Keep some padding, or `list-style-position: inside` |
| A `<div>` directly inside a `<ul>` | Invalid, not repaired, and invisible | Wrap it in an `<li>` |
| `<br>` for a list of things | No count announced, no item boundaries | Use a real list |
| Reading `li.value` as the number shown | It reports `0` for every item with no explicit `value` | The drawn number comes from counting |

## Practice

**Is a list with `list-style: none` still a list?** Predict the display
value first.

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

Still `display: list-item`, simply with no marker to draw. The grouping is
still in the accessibility tree too — with one exception worth knowing:
Safari stops announcing a list as a list when its markers are removed this
way, and the usual fix is `role="list"` on the `ul`.

The structure is in the markup. What tools do with it is a separate
question, and the only honest way to answer that is to test.

:::keypoints
- The 40px indent on `ul` and `ol` is `padding-inline-start`, so `margin: 0` appears to do nothing.
- A `<dd>` is the exception: its indent genuinely is a margin.
- A list item is `display: list-item` — a block with a marker attached.
- Markers change with depth from the default stylesheet: disc, circle, square, repeating.
- `li.value` reflects the attribute, not the number drawn.
- The grouping matters most: a screen reader announces "list, 4 items" before reading them.
:::
