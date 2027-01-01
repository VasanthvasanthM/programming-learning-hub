# CSS track — rewrite and expansion plan

The CSS track was accurate and unreadable. Every page explained at length before
it demonstrated anything, and the syllabus skipped most of what a beginner
actually needs first. This file records the target shape and what is left to do.

Owner's words: *"currently our content and teaching style is worst"*.

## The standard: thin pages, one topic each

W3Schools has roughly 200 narrow chapter pages for CSS. We had 41 broad ones.
The fix is **granularity**, not more words: one topic per page, each page the
size of a W3Schools chapter, many more pages.

**Target: 200–320 words of visible prose per page.** Block A is the worked
example — five chapters of 227–316 words each, where there used to be one page
of 1,523.

The recipe that hits that inside the page contract:

- Front matter carries the `answer` (renders as a box) and 3–4 `faq` entries.
  **FAQ renders as `<details>`, collapsed**, so it costs no reading length.
- Body: three or four sections. Heading, small example, measured output, one or
  two short sentences. Nothing explained before it is shown.
- `## Why it works`: two short paragraphs, never an essay.
- `## Common mistakes`: three or four rows.
- **No quiz on a thin page.** `check-content.js` allows none or at least three,
  and three questions add ~250 visible words — a third of the budget. Keep them
  for the broad conceptual pages.

### The writing rules

- Short sentences. One idea per paragraph.
- Example first, explanation under it.
- Cut every sentence that does not change what the reader does.
- No deliberately wrong example to correct later.
- No claimed measurement that was not printed by the runner.
- Reference tables earn their place only where a reader will come back to scan
  them. Two big ones on the old selectors page were cut.

### The floor the build imposes

`check-content.js` requires, for every `kind: lesson`: an `answer`, a
`## Why it works` section, a `## Common mistakes` section and at least three FAQ
entries. That sets a hard floor of roughly 200 words — thinner than that is not
buildable without changing the checker, which guards all 17 tracks. A W3Schools
chapter of 150 words with no "why" and no mistakes list is *below* our floor by
design: "incumbents are thin" is the stated product gap (BUILD-PLAN §1.3).

### Drop `tested: yes` when nothing ran

The badge says "✓ code tested". `/css/external-stylesheets/` teaches a `<link>`
to a second file, which the one-file runner cannot execute, so it carries no
`tested` or `version` key and accepts the build's "no captured output" warning.
That warning is correct and should stay.

### Two mechanics worth knowing before writing a page

**Any ```html fence renders a live preview iframe**, including one inside a
`:::quiz`. A CSS question whose markup sits in an `html` fence therefore shows
the reader the answer in colour before they guess. Write questions that need no
markup fence, or the quiz is decorative.

**A fence tagged ```xml with a filename tag** renders with that filename as its
label, highlights as markup, and produces no preview. That is how
`/css/how-css-reaches-the-page/` shows a `<link rel="stylesheet">` without the
preview rendering a deliberately unstyled page.

## Gaps against a full CSS syllabus

Measured by grepping the track, not assumed. These had **no** coverage:

`link rel="stylesheet"` · `@font-face` · `text-decoration` · `object-fit` ·
`counter-reset` · `@supports` · `column-count` · attribute selectors

These were mentioned in passing but had no lesson of their own: backgrounds,
borders and radius, text styling, fonts, links, lists, tables, float and clear,
inline-block, opacity and visibility, pseudo-classes, pseudo-elements, centring
recipes, forms, buttons, navigation bars.

## Target structure

Blocks A–I exist today, **61 lessons**. Lessons in **bold** are not written yet.

| Block | Lessons |
| --- | --- |
| A · Getting started | how CSS reaches the page ✅ · CSS comments ✅ · CSS errors ✅ · which CSS wins ✅ · external stylesheets ✅ |
| B · Selectors and the cascade | selectors ✅ · attribute selectors ✅ · structural pseudo-classes ✅ · state pseudo-classes ✅ · pseudo-elements ✅ · specificity · the cascade · inheritance · nesting and layers · resets |
| C · Boxes, units and values | the box model · margins ✅ · padding ✅ · height and width ✅ · box-sizing · display types · units · colours · custom properties · backgrounds ✅ · borders and radius ✅ · hiding elements ✅ · math functions ✅ |
| D · Text and fonts | fonts ✅ · text styling ✅ · styling lists ✅ · styling tables ✅ · **styling links** |
| E · Normal flow and flexbox | normal flow · float and clear ✅ · inline-block ✅ · flexbox axes · flex-grow/shrink/basis · flexbox alignment · flexbox patterns · **centring** |
| F · Grid | grid tracks · auto-fit and minmax · grid placement · grid areas |
| G · Positioning, stacking and overflow | positioning · stacking contexts · overflow and scrolling |
| H · Responsive | media queries · container queries · fluid type with clamp · responsive images · mobile-first · testing without a device |
| I · Visual | transforms · 3D transforms and perspective ✅ · transitions · animations · animation properties ✅ · shadows and filters · gradients · **object-fit and object-position** · **multiple columns** (see below) · feature queries ✅ · layout, paint and composite |
| J · Putting it together | **forms and inputs** · **buttons** · **navigation bars** · **accessibility** · **website layout** |

## Done

- `/css/selectors/` — rewritten to the standard above. 1,934 → 1,699 words.
  Four sections added that never existed (tag name, class, id, comma), two
  reference tables cut, and the `:is()`/`:where()` section cut as a duplicate of
  `/css/specificity/`.
- `/css/how-css-reaches-the-page/` — new, order 1. The three ways to attach CSS,
  which one wins, silent failure of an unreadable declaration, and comments.
  Measured: `//` costs you the declaration after it as well.
- `/css/backgrounds/` — new. Colour, image, tiling, `cover`, and the shorthand
  setting four longhands from one line.
- `/css/borders-and-radius/` — new. Measured: a border with no `border-style`
  computes to `0px`, and an outline adds nothing to `offset.width`.
- `/css/fonts/` — new. Stacks, weight as a number, `@font-face`, and measured
  proof that a unitless `line-height` is inherited as a factor (48px) where a
  pixel value is inherited as pixels (24px).
- `/css/text-styling/` — new. Alignment, case, decoration, spacing, shadow.
  Measured: the runner reports the *rendered* text, so `text-transform` is
  provable — the document says `quiet words here`, the browser says
  `QUIET WORDS HERE`.
- `content/css/lessons/box-sizing.md` — five `output` blocks committed unfilled
  in `da3f943` (their contents read `filled by html-fill.js`) refilled with
  `scripts/html-fill.js` from real renders. They were the only failures in the
  track.

- `/css/margins/`, `/css/padding/`, `/css/height-and-width/` — new thin chapters.
  Measured: two 20px margins collapse to a 20px gap; a child's margin moves its
  parent until one pixel of padding stops it; `margin: 0 auto` resolves to a real
  `margin-left: 200px`; a 10% padding resolves to **118.391px on the top**, from
  the width; `height: 100%` in an auto-height parent is **0px**.
- `/css/animation-properties/`, `/css/transform-3d/` — new thin chapters.
  Measured with `data-at`: `alternate` gives 0.25 a quarter into run one and
  **0.75** a quarter into run two, and an even iteration count ends back at 0;
  `linear` is at 100px where `ease` is at **160.481px** at the same instant; and
  `rotateY(60deg)` produces an **identical transform matrix** with and without
  perspective while the rendered width differs (71.601px against 60px).

### Ordering is now one list

`order` and `block` for every CSS lesson come from the `PLAN` array in the
renumbering script. It refuses to run if a lesson file is missing from the list
or a listed slug has no file, so inserting a chapter is a one-line edit rather
than a shift-and-relabel across 50 files. Two earlier passes needed a separate
relabel step after a letter collision — `D · Text and fonts` landed beside
`D · Normal flow and flexbox`. One list prevents that.

- `/css/attribute-selectors/`, `/css/pseudo-classes-structural/`,
  `/css/pseudo-classes-state/`, `/css/pseudo-elements/` — new thin chapters
  finishing the selector family. Measured: the three substring operators each
  hitting a different link; `:focus` against an identical unfocused input via
  `data-focus`; and the pseudo-element pair below.

`node scripts/verify-examples.js css` → **223 examples executed and matched
across 54 pages**, no failures.

## Two measurement traps found the hard way

**A pair that cannot differ.** The first draft of `/css/attribute-selectors/`
compared `input[type="email"]` with `input[type="text"]` by measuring
`border-top-width` — both returned `2px`, because that is Chrome's UA default
for an input. The rule worked and the table proved nothing. Give such a pair an
explicit baseline (`border: 1px solid grey`) and measure the property the rule
actually changes.

**A UA default that reads like a leak.** An input that is *not* focused still
reports `outline-width: 3px`, from the UA focus-ring declaration. Measuring
`outline-width` on a `:focus` demo therefore looks as though the rule applied to
both. Measure `border-color` instead.

## Pseudo-elements are measurable without pseudo-element access

`html-run.js` cannot pass a pseudo-element to `getComputedStyle`, but their
*effects* are measurable, and the pair is better teaching than a computed value
would be:

- `text` and `childCount` are **identical** with and without a `::before` that
  renders visible text — it is in the render tree, not the document.
- `offset.height` is `30px` against `0px` for the same empty div with and
  without a block `::before` — it occupies real layout space.

## Deferred on purpose: multiple columns

`column-count` and `column-gap` are easy to echo back as computed values, but a
page that only echoes declarations proves nothing. The obvious stronger demo —
measuring where a child lands once content flows into the second column —
produced a table I could not explain: with `column-count: 2` and three 40px
blocks, block 1 and block 2 both reported `rect.left: 0px, rect.top: 0px`, and
block 3 reported `rect.left: 310px, rect.top: 20px`.

Either `getBoundingClientRect` does not report what I assumed for multicol
children, or the fragmentation is doing something other than I predicted.
**Do not publish that table until the numbers are understood.** Work out what
Chrome is actually reporting for a fragmented box first, then write the page.

## A measurement to avoid

`text-align` is tempting to prove by measuring `rect.left` of a span inside
centred and right-aligned boxes. Don't: that position depends on the text's
advance width, which comes from the installed font, and `html-run.js` warns such
a number is only as stable as that font. `/css/text-styling/` measures the
computed `text-align` and lets the preview iframe carry the visual proof.

## Order of work

1. **Split the fat pages into thin chapters**, block by block, the way block A
   was split. The five pages written before the thin standard landed are next in
   line — each is 477–603 words of visible prose and covers three to five
   W3Schools chapters:

   | Page | Splits into |
   | --- | --- |
   | `selectors` | element / class / id selectors · grouping · combinators · `:has()` |
   | `backgrounds` | colour · image · repeat · position and size · shorthand |
   | `borders-and-radius` | border style, width, colour · sides · radius · outline |
   | `fonts` | family and stacks · weight and style · line height · `@font-face` |
   | `text-styling` | align · transform · decoration · spacing · shadow |

2. The rest of the selector family: attribute selectors, pseudo-classes,
   pseudo-elements.
3. Block D finishers: styling links, lists, tables.
4. Rewrite and split the remaining 35 in reader order.
5. Block J, which is where the other topics become a page somebody can build.

At W3Schools' granularity this track is roughly 150–200 pages. It is 45 today.
