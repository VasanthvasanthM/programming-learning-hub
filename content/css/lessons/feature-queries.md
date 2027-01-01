---
title: Feature queries with @supports
description: Ask the browser whether it understands a declaration before you rely on it. A supported query, an unsupported one and a negated one, all three measured.
kind: lesson
track: css
block: I · Visual
order: 60
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: @supports tests whether the browser understands a property and value pair, and applies the rules inside it only if so. It takes not, and or, so you can test combinations or invert a test. Unlike a media query it asks about capability rather than about the screen.
faq:
  - question: How is @supports different from a media query?
    answer: A media query asks about the environment — width, colour scheme, motion preference. A feature query asks whether the browser understands a declaration.
  - question: Do I need @supports for grid or flexbox?
    answer: No. Both are supported everywhere that matters now. Save it for genuinely new things, where the fallback and the enhancement cannot coexist.
  - question: Can I test a selector?
    answer: Yes, with @supports selector(:has(a)). That is how you branch on selector support rather than property support.
  - question: Why does my @supports block never apply?
    answer: Usually a typo in the property or the value. The test is a real parse, so any mistake makes it false and the whole block is skipped in silence.
---

A feature query asks the browser whether it understands a declaration, before
you depend on it.

## Supported, unsupported, negated

```html index.html
<style>
  @supports (display: grid) { .known { color: rgb(0, 120, 0); } }
  @supports (display: wibble) { .unknown { color: rgb(180, 0, 0); } }
  @supports not (display: wibble) { .negated { color: rgb(0, 90, 200); } }
</style>
<p class="known" data-label="inside @supports (display: grid)" data-measure="color">A</p>
<p class="unknown" data-label="inside @supports (display: wibble)" data-measure="color">B</p>
<p class="negated" data-label="inside @supports not (display: wibble)" data-measure="color">C</p>
```

```output
element                                | property | value
---------------------------------------+----------+----------------
inside @supports (display: grid)       | color    | rgb(0, 120, 0)
inside @supports (display: wibble)     | color    | rgb(0, 0, 0)
inside @supports not (display: wibble) | color    | rgb(0, 90, 200)
```

Three blocks, three outcomes.

Chrome understands `display: grid`, so A is green. It does not understand
`display: wibble`, so B's rule never applied and the paragraph is plain black.
Negating the same failing test made C's rule apply.

That is the whole mechanism: the condition is a real parse of a real
declaration.

## The syntax

:::syntax
```css
@supports (gap: 1rem) { }                          /* one declaration   */
@supports not (aspect-ratio: 1) { }                /* inverted          */
@supports (a: b) and (c: d) { }                    /* both              */
@supports (a: b) or (c: d) { }                     /* either            */
@supports selector(:has(a)) { }                    /* selector support  */
```

The brackets around each test are required, and `and` / `or` cannot be mixed at
the same level without more brackets.
:::

## Write the fallback first

```css
.layout {
  display: flex;
  flex-wrap: wrap;
}

@supports (grid-template-rows: masonry) {
  .layout {
    display: grid;
    grid-template-rows: masonry;
  }
}
```

The plain rules go outside, where every browser reads them. The enhancement goes
inside, where only a browser that can do the job sees it.

Doing it the other way round — enhancement outside, fallback in a `not` block —
means every new browser runs two layout rules and you maintain both branches.

## Why it works

The condition is evaluated by the same parser that reads your stylesheet. It
tries the declaration, and the query is true if the declaration would survive.

That has a useful consequence: `@supports` inherits CSS's habit of
[dropping what it cannot read](/css/when-css-fails/). A browser old enough not to
know `@supports` itself skips the whole block as an unknown at-rule — which is
exactly the right behaviour, because such a browser also cannot do whatever you
were testing for.

It also explains why a typo makes a block vanish. `@supports (colour: red)` is
false in every browser ever made, and nothing reports it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Missing brackets — `@supports display: grid` | The whole block is skipped | Brackets around each test |
| A typo in the test property | Always false, silently | Check it in developer tools first |
| Enhancement outside, fallback in `not` | Two branches to maintain forever | Fallback outside, enhancement inside |
| `@supports` for flexbox or grid | Dead weight; they are universally supported | Use it for genuinely new features |
| Mixing `and` and `or` flat | A parse error, so nothing applies | Add brackets to group them |

:::keypoints
- `@supports` tests whether the browser understands a declaration.
- A media query asks about the environment; a feature query asks about capability.
- Brackets around each test are required.
- `not`, `and` and `or` all work; `and` and `or` need grouping brackets.
- Put the fallback outside the block and the enhancement inside.
- A typo makes the test false and the block disappears with no error.
:::
