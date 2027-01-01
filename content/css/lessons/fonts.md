---
title: Fonts, stacks and line height
description: Pick a typeface with a fallback stack, set weight and slant, and see measured proof of why line-height should have no unit on it.
kind: lesson
track: css
block: D · Text and fonts
order: 29
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: font-family takes a list and the browser uses the first one it has, so always end the list with a generic family. font-weight accepts keywords or numbers from 100 to 900, and bold computes to 700. Give line-height a number with no unit, because a unitless value is inherited as a factor and recalculated per element instead of being frozen in pixels.
faq:
  - question: Why does a font-family need several names?
    answer: The browser walks the list and uses the first font it actually has. Ending with a generic family such as serif or sans-serif guarantees something readable.
  - question: Should line-height have a unit?
    answer: No. A unitless value is inherited as a multiplier and recalculated from each element's own font size. A pixel value is inherited as that exact number and will crowd larger text.
  - question: What number is bold?
    answer: 700. The keyword bold computes to 700 and normal computes to 400, which is why the browser reports a number rather than the word you typed.
  - question: Why did my font-weight disappear?
    answer: Probably the font shorthand. Writing font resets every property it covers, so a weight set on an earlier line goes back to 400.
---

`font-family` takes a list, not a name. The browser uses the first font on the
list that it actually has.

## A stack, not a font

```html index.html
<style>
  .serif { font-family: Georgia, "Times New Roman", serif; }
  .sans  { font-family: Verdana, Geneva, sans-serif; }
  .mono  { font-family: "Courier New", monospace; }
</style>
<p class="serif" data-measure="font-family">Georgia first, then a generic serif.</p>
<p class="sans" data-measure="font-family">Verdana first, then a generic sans-serif.</p>
<p class="mono" data-measure="font-family">Courier New, then a generic monospace.</p>
```

```output
element | property    | value
--------+-------------+----------------------------------
p.serif | font-family | Georgia, "Times New Roman", serif
p.sans  | font-family | Verdana, Geneva, sans-serif
p.mono  | font-family | "Courier New", monospace
```

Each list ends with a **generic family** — `serif`, `sans-serif`, `monospace`,
`cursive` or `fantasy`. That last entry is the guarantee: whatever the device
has, it has one of those.

Names with a space need quotes. Generic families never do.

## Weight and slant

```html index.html
<style>
  .bold { font-weight: bold; }
  .semi { font-weight: 600; }
  .ital { font-style: italic; }
</style>
<p data-measure="font-weight,font-style">Plain text</p>
<p class="bold" data-measure="font-weight">font-weight: bold</p>
<p class="semi" data-measure="font-weight">font-weight: 600</p>
<p class="ital" data-measure="font-style">font-style: italic</p>
```

```output
element | property    | value
--------+-------------+-------
p       | font-weight | 400
p       | font-style  | normal
p.bold  | font-weight | 700
p.semi  | font-weight | 600
p.ital  | font-style  | italic
```

`bold` came back as **700** and plain text as **400**. The keywords are names
for two of the numbers, and the numbers run from 100 to 900 in hundreds.

A weight only appears if the font has that weight, or the browser can fake it.
`600` on a family that ships 400 and 700 gets you one of those two.

## Give line-height no unit

```html index.html
<style>
  .factor { line-height: 1.5; }
  .fixed  { line-height: 24px; }
  .big    { font-size: 32px; margin: 0; }
</style>
<div class="factor"><p class="big" data-label="inherited 1.5" data-measure="font-size,line-height">Heading-sized text</p></div>
<div class="fixed"><p class="big" data-label="inherited 24px" data-measure="font-size,line-height">Heading-sized text</p></div>
```

```output
element        | property    | value
---------------+-------------+------
inherited 1.5  | font-size   | 32px
inherited 1.5  | line-height | 48px
inherited 24px | font-size   | 32px
inherited 24px | line-height | 24px
```

Two identical paragraphs at 32px. One has 48px of line height, the other 24px.

The parent with `line-height: 1.5` passed down the **number**, and the child
worked out 32 × 1.5 for itself. The parent with `24px` passed down the
**pixels**, so 32px text is crammed into a 24px line and the rows touch.

Set `line-height` once, near the top, with no unit on it.

## Loading a font you ship yourself

:::syntax
```css
@font-face {
  font-family: "Inter";
  src: url("inter-variable.woff2") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}

body {
  font-family: "Inter", system-ui, sans-serif;
}
```

`@font-face` gives a file a name. Everything else uses that name as if it were
installed.
:::

`font-display: swap` shows the fallback font immediately and swaps when the file
arrives, so the text is never invisible while a download runs.

## The font shorthand resets things

```html index.html
<style>
  .reset {
    font-weight: 700;
    font-style: italic;
    line-height: 2;
    font: 20px Georgia, serif;
  }
</style>
<p class="reset" data-measure="font-size,font-family,font-weight,font-style,line-height">What survived the shorthand?</p>
```

```output
element | property    | value
--------+-------------+---------------
p.reset | font-size   | 20px
p.reset | font-family | Georgia, serif
p.reset | font-weight | 400
p.reset | font-style  | normal
p.reset | line-height | normal
```

Three declarations above it were thrown away. The weight went back to 400, the
slant to normal, the line height to `normal`.

`font` is a shorthand, so it sets everything it covers — including the parts you
did not write. The size and the family are the only two it requires.

If you want the shorthand, write it **first** and the longhands after it.

## Why it works

`font-size` and `line-height` are both inherited, but they are stored
differently.

A unitless `line-height` is inherited as the **number itself**. Every descendant
multiplies that number by its own `font-size`, so a heading and a paragraph each
get spacing in proportion to their own text.

A `line-height` in pixels — or in `em`, which resolves to pixels at the point it
is written — is computed once on the element that declares it, and descendants
inherit that finished pixel value. Larger text inherits spacing that was
calculated for smaller text.

That is the whole reason for the rule. It is not a style preference; it is which
of two values gets passed down. [Inheritance](/css/inheritance/) covers the
general case.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A single font name with no fallback | A device without that font picks its own, often a serif | End every stack with a generic family |
| `line-height: 24px` on `body` | Headings inherit 24px and their rows overlap | `line-height: 1.5`, no unit |
| `font-family: Times New Roman` unquoted | The multi-word name is not matched | Quote names containing spaces |
| `font:` written after `font-weight:` | The weight is reset to 400 | Shorthand first, longhands after |
| `font-weight: 600` on a two-weight font | You get 400 or 700, not 600 | Check which weights the file actually ships |

## Practice

:::quiz
`body` has `line-height: 20px`. An `h1` inside it has `font-size: 40px` and no
line-height of its own. What is the h1's line height?

- [ ] 60px, scaled to the heading
- [x] 20px, which is less than the text is tall
- [ ] `normal`, because the heading overrides it
- [ ] 40px, matching the font size
> A line-height with a unit is computed where it is written and inherited as that finished value, so the heading receives 20px exactly. The text is 40px tall inside a 20px line, so consecutive rows overlap. A unitless 1.25 would have been inherited as the number and given the heading 50px.
:::

:::quiz
You write `font-family: Helvetica` and the device has no Helvetica installed.
What does the browser use?

- [ ] Nothing; the text does not render
- [ ] The nearest match it can find to Helvetica
- [x] Its own default font, which you did not choose
- [ ] Arial, as the standard substitute
> With no fallback listed there is nothing to fall back to, so the browser uses its default — often a serif, on a page designed for sans-serif. Listing `Helvetica, Arial, sans-serif` names your own substitutes instead of accepting theirs.
:::

:::quiz
A rule sets `font-style: italic` and then, two lines later,
`font: 16px/1.4 Georgia, serif`. Is the text italic?

- [ ] Yes; the shorthand does not mention style
- [x] No; the shorthand reset it to normal
- [ ] Yes, because the longhand is more specific
- [ ] Only if Georgia ships an italic face
> A shorthand sets every property in its group, and the ones you leave out go back to their starting values rather than being left alone. font-style returns to normal. Writing the shorthand first and font-style after it would have kept the italic.
:::

:::keypoints
- `font-family` is a list. End it with a generic family such as `sans-serif`.
- Quote font names that contain a space.
- `bold` is 700 and `normal` is 400; the scale runs 100 to 900.
- Write `line-height` with no unit, so each element recalculates it from its own font size.
- A `line-height` in pixels is inherited as those pixels and crowds larger text.
- `@font-face` names a font file; `font-display: swap` stops invisible text while it loads.
- The `font` shorthand resets every property it covers, so write it before the longhands.
:::
