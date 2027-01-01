---
title: Styling lists
description: Change the bullet, move it inside the box, or remove it entirely. The list-style properties measured, and why removing a marker needs two declarations.
kind: lesson
track: css
block: D · Text and fonts
order: 31
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: list-style-type sets the marker — disc, square, a numbering scheme, or any string. list-style-position decides whether the marker sits outside the content box or inside it, and outside is the default. Setting the type to none leaves the browser's indent behind, so a plain list needs the padding removed too.
faq:
  - question: How do I remove list bullets?
    answer: list-style-type none removes the marker, but the browser's left padding stays. Set padding-left to zero as well, or the list is still indented.
  - question: What is the difference between outside and inside?
    answer: Outside hangs the marker in the margin so wrapped lines align under the text. Inside puts it in the content box, so wrapped lines tuck under the marker.
  - question: Can a bullet be any character?
    answer: Yes. list-style-type takes a quoted string, so a dash or an arrow needs no pseudo-element at all.
  - question: Should I remove markers from a navigation list?
    answer: Yes, visually. Keep the ul in the markup so the structure and item count are still announced, and remove the marker in CSS.
---

A list marker is styled by three properties, or by the `list-style` shorthand.

## The marker, its position, and none

```html index.html
<style>
  ul { padding-left: 24px; }
  .inside { list-style-position: inside; }
  .none { list-style-type: none; padding-left: 0; }
  .sq { list-style-type: square; }
  ol.alpha { list-style-type: lower-alpha; }
</style>
<ul><li data-label="default ul" data-measure="list-style-type,list-style-position">One</li></ul>
<ul class="sq"><li data-label="square" data-measure="list-style-type">Two</li></ul>
<ul class="inside"><li data-label="marker inside" data-measure="list-style-position">Three</li></ul>
<ul class="none"><li data-label="no marker" data-measure="list-style-type,padding-left">Four</li></ul>
<ol class="alpha"><li data-label="lower-alpha" data-measure="list-style-type">Five</li></ol>
```

```output
element       | property            | value
--------------+---------------------+------------
default ul    | list-style-type     | disc
default ul    | list-style-position | outside
square        | list-style-type     | square
marker inside | list-style-position | inside
no marker     | list-style-type     | none
no marker     | padding-left        | 0px
lower-alpha   | list-style-type     | lower-alpha
```

A `ul` starts at `disc` and `outside`. An `ol` starts at `decimal`, and
`lower-alpha`, `upper-roman` and a dozen others are available.

Look at the last list: **two** declarations. `list-style-type: none` removes the
marker and leaves the indent, so `padding-left: 0` is what actually flattens the
list.

:::syntax
```css
ul {
  list-style: square inside;   /* type, position, image */
}

ul { list-style-type: "— "; }  /* any string as a marker */
```
:::

## Why it works

The marker is not part of the content box. With `outside` it hangs to the left
of it, which is why a wrapped line aligns neatly under the text rather than
under the bullet. With `inside` the marker joins the content box and the wrapped
line tucks in under it.

The leftover indent after `list-style-type: none` is the other half of that. The
browser's own stylesheet gives a `ul` around 40px of `padding-left` so the
outside marker has somewhere to sit. Removing the marker does not remove the
padding, because the padding belongs to the list, not the bullet.

A navigation bar is the usual reason to flatten a list. Keep the `ul` in the
markup — the structure and the item count are announced to a screen reader from
the element, not from the visible bullet.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `list-style: none` alone for a navbar | The items are still indented ~40px | Add `padding-left: 0` |
| `<div>` instead of `<ul>` to avoid bullets | The list structure is lost to assistive tech | Keep the `ul`, remove the marker in CSS |
| `list-style-type` set on the `li` in a reset | Wins over later rules set on the `ul` | Set it on the list, not the item |
| `::before` for a custom bullet | Extra work; breaks alignment | `list-style-type: "→ "` takes a string |
| `margin-left: 0` to flatten a list | Chrome indents with padding, not margin | `padding-left: 0` |

:::keypoints
- A `ul` starts at `disc` and `outside`; an `ol` starts at `decimal`.
- `list-style-type` accepts a quoted string, so any character works as a bullet.
- `outside` hangs the marker beside the content box; `inside` puts it in.
- Removing the marker leaves the browser's indent — clear `padding-left` too.
- Keep the `ul` for structure even when the markers are gone.
:::
