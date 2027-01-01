---
title: CSS comments
description: Comment out a rule, write a note inside a declaration, and see what an unclosed comment and a nested one actually do. Four short examples, measured.
kind: lesson
track: css
block: A · Getting started
order: 2
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A CSS comment opens with a slash-star and closes with a star-slash. It can span any number of lines or sit inside a declaration. There is no single-line comment, and comments do not nest — an inner closing marker ends the whole comment and leaves the rest as live CSS.
faq:
  - question: Is there a single-line comment in CSS?
    answer: No. Slash-star to star-slash is the only form. Two slashes are not valid CSS and cost you the declaration after them as well.
  - question: Can a comment go inside a declaration?
    answer: Yes. A comment is stripped before the value is parsed, so it can sit between the property, the colon and the value without breaking anything.
  - question: Why is my stylesheet suddenly blank?
    answer: Look for a comment you never closed. Everything after an unclosed slash-star is swallowed to the end of the file, with no error reported anywhere.
  - question: Do comments affect specificity?
    answer: No. They are removed before any rule is matched. They do add bytes to the file, which is what a minifier strips before it ships.
---

A comment starts at `/*` and ends at the next `*/`.

## Comment a rule out

```html index.html
<style>
  /* p { color: rgb(180, 0, 0); } */
  p { color: rgb(0, 120, 0); }
</style>
<p data-measure="color">Which rule applied?</p>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 120, 0)
```

The red rule never ran. A comment can cover one line or fifty.

## Write a note inside a declaration

```html index.html
<style>
  p { color: /* this is ignored */ rgb(0, 120, 0); }
</style>
<p data-measure="color">A comment sat mid-declaration.</p>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 120, 0)
```

Comments are removed before anything else is read, so they go almost anywhere a
space can.

## An unclosed comment eats the rest of the file

```html index.html
<style>
  /* the comment below is never closed
  .a { color: rgb(0, 120, 0); }
  .b { color: rgb(0, 90, 200); }
</style>
<p class="a" data-label="rule inside the comment" data-measure="color">First</p>
<p class="b" data-label="rule after it" data-measure="color">Second</p>
```

```output
element                 | property | value
------------------------+----------+-------------
rule inside the comment | color    | rgb(0, 0, 0)
rule after it           | color    | rgb(0, 0, 0)
```

Both are black. One missing `*/` took out every rule below it.

## Comments do not nest

```html index.html
<style>
  /* old card styles
     /* the shadow was here */
     .card { color: rgb(180, 0, 0); }
  */
</style>
<p class="card" data-measure="color">Still commented out?</p>
```

```output
element | property | value
--------+----------+---------------
p.card  | color    | rgb(180, 0, 0)
```

The paragraph is **red**. The comment ended at the inner `*/`, so `.card` went
live again and the last `*/` is leftover nonsense.

## Why it works

The tokeniser strips comments before any rule exists. It scans for `/*`, throws
away everything up to the next `*/`, and hands on what is left.

So a comment can sit inside a declaration, an unclosed one runs to the end of
the input, and nesting cannot work — the scanner stops at the first close it
finds rather than counting openings.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A missing `*/` | Every rule below it is swallowed, silently | Search for an odd number of `/*` |
| Commenting out a block that already has a comment | The inner `*/` ends it early and the rest goes live | Delete the inner markers |
| `//` to comment one line | That line and the declaration after it both go | `/* ... */` |

:::keypoints
- `/*` opens a comment, the next `*/` closes it. There is no other form.
- A comment can span lines, or sit inside a declaration.
- An unclosed comment swallows every rule to the end of the file.
- Comments do not nest: an inner `*/` ends it and what follows goes live.
:::
