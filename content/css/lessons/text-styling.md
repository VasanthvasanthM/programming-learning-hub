---
title: Styling text — align, case, underline, spacing
description: Align text, change its case without touching the HTML, control underlines, and add a shadow. Each property measured, including the text the browser rendered.
kind: lesson
track: css
block: D · Text and fonts
order: 30
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: text-align moves text within its box and defaults to start rather than left, so it follows the writing direction. text-transform changes the case the browser renders without changing the text in your HTML. text-decoration controls underlines and strikethrough, and since it has its own colour, style and thickness you can restyle a link's underline rather than removing it.
faq:
  - question: Does text-transform change my HTML?
    answer: No. The text in the document stays exactly as you wrote it, and only the rendering changes. Copying the text gives you the original, and a screen reader may read the original too.
  - question: Why does text-align default to start instead of left?
    answer: Because start follows the writing direction. In a right-to-left language start is the right-hand edge, so one value works for both without a separate rule.
  - question: How do I style a link's underline instead of removing it?
    answer: Use text-decoration-color, text-decoration-thickness and text-underline-offset. Removing the underline entirely takes away the only non-colour signal that the text is a link.
  - question: Should I use letter-spacing on body text?
    answer: Rarely. It is meant for short uppercase runs such as a label or a small heading. On paragraphs it slows reading down.
---

Text sits inside a box. These properties decide where it sits and how it looks.

## Alignment

```html index.html
<style>
  div { width: 300px; padding: 4px; background-color: rgb(240, 242, 245); }
  .centre { text-align: center; }
  .right  { text-align: right; }
</style>
<div data-label="no text-align" data-measure="text-align">Left is where text starts</div>
<div class="centre" data-measure="text-align">Centred</div>
<div class="right" data-measure="text-align">Pushed right</div>
```

```output
element       | property   | value
--------------+------------+-------
no text-align | text-align | start
div.centre    | text-align | center
div.right     | text-align | right
```

The box with no rule reports **`start`**, not `left`. `start` means the edge the
writing begins at, so it is the right-hand side in a right-to-left language. One
value, both directions.

`text-align` moves the text inside its box. It does not move the box —
[centring a box](/css/flexbox-alignment/) is a different job.

## Change the case without touching the HTML

```html index.html
<style>
  .up  { text-transform: uppercase; }
  .cap { text-transform: capitalize; }
  .low { text-transform: lowercase; }
</style>
<p class="up" data-label="uppercase" data-measure="text">quiet words here</p>
<p class="cap" data-label="capitalize" data-measure="text">quiet words here</p>
<p class="low" data-label="lowercase" data-measure="text">LOUD WORDS HERE</p>
```

```output
element    | property | value
-----------+----------+-----------------
uppercase  | text     | QUIET WORDS HERE
capitalize | text     | Quiet Words Here
lowercase  | text     | loud words here
```

Look at the HTML and then at the output. The document says `quiet words here`
and the browser rendered `QUIET WORDS HERE`.

Nothing in the document changed. Only the rendering did, which is the point —
copy the text and you get the original back, and the markup stays readable.

Use it for labels and buttons, so a design change never means re-typing content.

## Underlines and strikethrough

```html index.html
<style>
  .plain { text-decoration: none; }
  .under { text-decoration: underline; }
  .fancy { text-decoration: underline wavy rgb(200, 0, 0) 2px; }
  .gone  { text-decoration: line-through; }
</style>
<p class="under" data-measure="text-decoration-line">Underlined</p>
<p class="fancy" data-measure="text-decoration-line,text-decoration-style,text-decoration-color,text-decoration-thickness">Wavy and red</p>
<p class="gone" data-measure="text-decoration-line">Struck through</p>
<a class="plain" href="/css/selectors/" data-measure="text-decoration-line">A link with the underline removed</a>
```

```output
element | property                  | value
--------+---------------------------+---------------
p.under | text-decoration-line      | underline
p.fancy | text-decoration-line      | underline
p.fancy | text-decoration-style     | wavy
p.fancy | text-decoration-color     | rgb(200, 0, 0)
p.fancy | text-decoration-thickness | 2px
p.gone  | text-decoration-line      | line-through
a.plain | text-decoration-line      | none
```

A decoration has four parts: the **line**, its **style**, its **colour** and its
**thickness**. The shorthand takes them in any order.

Because the colour and thickness are yours to set, you can make a link's
underline quieter instead of deleting it. `text-decoration: none` on a link
removes the only signal that is not colour, and colour alone fails for anyone
who cannot see the difference.

## Spacing between letters and words

```html index.html
<style>
  .tracked { letter-spacing: 3px; }
  .worded  { word-spacing: 12px; }
</style>
<p data-label="normal" data-measure="letter-spacing,word-spacing">Three short words</p>
<p class="tracked" data-measure="letter-spacing">Three short words</p>
<p class="worded" data-measure="word-spacing">Three short words</p>
```

```output
element   | property       | value
----------+----------------+-------
normal    | letter-spacing | normal
normal    | word-spacing   | 0px
p.tracked | letter-spacing | 3px
p.worded  | word-spacing   | 12px
```

The two starting values are not the same. `letter-spacing` starts at `normal`,
which lets the font's own kerning decide; `word-spacing` starts at a flat `0px`.

Both add to the font's spacing rather than replacing it. Keep `letter-spacing`
for short uppercase runs — on a paragraph it makes reading slower.

## A shadow behind the text

```html index.html
<style>
  .lifted {
    font-size: 26px;
    color: rgb(255, 255, 255);
    background-color: rgb(0, 90, 200);
    padding: 8px;
    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.6);
  }
</style>
<p class="lifted" data-measure="text-shadow">Readable over colour</p>
```

```output
element  | property    | value
---------+-------------+-------------------------------
p.lifted | text-shadow | rgba(0, 0, 0, 0.6) 2px 2px 4px
```

The values are across, down, blur, then colour. The browser reports them with
the colour first, which is the computed spelling rather than a correction.

One soft shadow is what keeps white text legible over a photo. Two or three are
what make it look like 2009.

## Why it works

`text-transform` is a **rendering** instruction, not an edit. The characters in
the document are untouched, so the browser has both: the original for copying
and searching, the transformed version for painting.

That separation is why it beats typing capitals into the HTML. Shouty markup
cannot be turned down by a stylesheet, and screen readers handle a run of
capitals inconsistently — some spell it out letter by letter.

`text-align: start` works the same way at a different level. It is a
**logical** value: it names the role of an edge rather than a side of the screen,
so the same rule works when `direction` flips. `left` and `right` are physical
and do not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `text-decoration: none` on links | The only non-colour signal of a link is gone | Restyle the underline with colour, thickness and offset |
| `text-align: center` to centre a box | Centres the text inside it, box stays put | Use flexbox, grid, or `margin-inline: auto` |
| Capitals typed into the HTML | Cannot be undone by CSS, and reads badly aloud | Write normal case and use `text-transform: uppercase` |
| `letter-spacing` on paragraphs | Reading speed drops | Keep it for short uppercase labels |
| `text-align: justify` in a narrow column | Rivers of white space between words | Leave it at `start`, or widen the column |

## Practice

:::quiz
A heading's HTML reads `<h2>annual report</h2>` and its CSS sets
`text-transform: uppercase`. A user selects the heading and copies it. What is
on their clipboard?

- [ ] `ANNUAL REPORT`
- [x] `annual report`
- [ ] `Annual Report`
- [ ] Nothing, because transformed text cannot be copied
> text-transform changes how the text is painted, not what the document contains. The characters stay exactly as written, so copying, searching and the accessibility tree all see the original lowercase text.
:::

:::quiz
Why does `text-align` compute to `start` rather than `left` when you have not
set it?

- [ ] `start` is an older spelling kept for compatibility
- [x] `start` follows the writing direction, so it is the right edge in a right-to-left language
- [ ] The browser has not decided yet and resolves it during layout
- [ ] `start` means the same as `justify` for the first line
> Logical values name an edge by its role instead of its position on screen. One rule using `start` works in both directions, where `left` would need a second rule for right-to-left pages.
:::

:::quiz
Which is the better way to quieten a link's underline?

- [ ] `text-decoration: none`
- [ ] `border-bottom: 1px solid` after removing the decoration
- [x] `text-decoration-color` and `text-decoration-thickness`
- [ ] `color` set to a lighter shade
> The decoration has its own colour and thickness, so it can be made subtle while still being there. Removing it leaves colour as the only signal, which fails for readers who cannot distinguish it, and a border sits in a different place and does not skip descenders.
:::

:::keypoints
- `text-align` defaults to `start`, which follows the writing direction.
- `text-align` moves text inside its box, never the box itself.
- `text-transform` changes what is painted, not what the document says.
- A decoration has a line, a style, a colour and a thickness — restyle a link's underline instead of removing it.
- `letter-spacing` starts at `normal`, `word-spacing` at `0px`.
- `text-shadow` takes across, down, blur, colour; one soft shadow is usually enough.
:::
