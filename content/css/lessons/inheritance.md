---
title: Inheritance, and the properties that do not
description: Text properties pass down to children, box properties do not. What inherit, initial, unset and revert each do, and why a border never inherits.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 4
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Properties about text — colour, font, line height, text alignment — pass from a parent to its children. Properties about boxes — margin, padding, border, width, background — do not, because a box belongs to one element. Four keywords let you override either behaviour on any property.
faq:
  - question: Which properties inherit?
    answer: Broadly the ones that describe text, plus a few about interaction such as cursor and visibility. Box properties never do. When in doubt, measure one on a child with no rules.
  - question: What is the difference between unset and revert?
    answer: unset means inherited or initial, depending on the property. revert goes back to what the previous origin said, which from an author stylesheet means the browser default.
  - question: Why does a form control ignore the page font?
    answer: Because the browser's own stylesheet sets a font on it, and an explicit value always beats an inherited one. font: inherit puts it back.
  - question: Can I make every property inherit?
    answer: all: inherit does exactly that, and it is almost never what you want — background, border and padding come with it and the box falls apart.
---

Inheritance is why you can set a font once on `<body>` and the whole page
follows. It applies to some properties and not others, and the split makes
sense once you see it.

On this page you will learn:

- which properties pass down to children and which never do
- what `inherit`, `initial`, `unset` and `revert` each resolve to
- why `unset` on a border width gives you 3px rather than zero
- why a unitless `line-height` is the only sane way to write one

:::syntax
```css
.child {
  color: inherit;    /* take the parent's value */
  color: initial;    /* the property's own specified default */
  color: unset;      /* inherit if inheritable, else initial */
  color: revert;     /* undo my rule — fall back to the browser's */
}
```

Any property can be forced either way. The usual behaviour is only what happens when you say nothing.
:::

**What inherits, and what does not.**

| Group | Examples | Inherits? |
| --- | --- | --- |
| Text | `color`, `font-family`, `font-size`, `font-style`, `font-weight`, `line-height`, `letter-spacing`, `text-align`, `text-indent`, `white-space` | Yes |
| Lists and tables | `list-style`, `border-collapse`, `border-spacing` | Yes |
| Interaction | `cursor`, `visibility`, `pointer-events` | Yes |
| Box | `margin`, `padding`, `border`, `width`, `height`, `display`, `position`, `overflow` | No |
| Paint | `background`, `box-shadow`, `opacity`, `filter`, `transform` | No |
| Custom properties | `--anything` | Yes — which is what makes them a theming tool |

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .parent {
    color: rgb(0, 100, 150);
    font-style: italic;
    line-height: 2;
    text-align: right;
    border: 3px solid rgb(0, 0, 0);
    padding: 20px;
    background-color: rgb(240, 240, 240);
  }
  .parent p { margin: 0; }
</style>
<div class="parent">
  Text in the parent
  <p data-label="child with no rules at all" data-measure="color,font-style,line-height,text-align,border-top-width,padding-top,background-color">The child has no rules of its own</p>
</div>
```

```output
element                    | property         | value
---------------------------+------------------+-----------------
child with no rules at all | color            | rgb(0, 100, 150)
child with no rules at all | font-style       | italic
child with no rules at all | line-height      | 32px
child with no rules at all | text-align       | right
child with no rules at all | border-top-width | 0px
child with no rules at all | padding-top      | 0px
child with no rules at all | background-color | rgba(0, 0, 0, 0)
```

Look at the picture first: the child is italic, the same teal, right-aligned
and spaced out just like its parent — but it draws no border of its own, adds
no padding, and has no background. The grey behind it belongs to the parent.

Four of the parent's declarations reached it and three did not. The rule is
easy to remember: **text properties inherit, box properties do not.**

## The four keywords

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .parent { padding: 16px; background-color: #eef1f5; font-size: 20px; color: rgb(0, 100, 150); }
  .parent a { margin-right: 14px; }
  a.reset-colour { color: inherit; }
  a.to-initial { color: initial; }
  a.to-unset { color: unset; }
  a.to-revert { color: revert; }
</style>
<div class="parent">
  <a href="/css/" class="reset-colour" data-label="color: inherit" data-measure="color">inherit</a>
  <a href="/css/" class="to-initial" data-label="color: initial" data-measure="color">initial</a>
  <a href="/css/" class="to-unset" data-label="color: unset" data-measure="color">unset</a>
  <a href="/css/" class="to-revert" data-label="color: revert" data-measure="color">revert</a>
</div>
```

```output
element        | property | value
---------------+----------+-----------------
color: inherit | color    | rgb(0, 100, 150)
color: initial | color    | rgb(0, 0, 0)
color: unset   | color    | rgb(0, 100, 150)
color: revert  | color    | rgb(0, 0, 238)
```

Four links, four different colours, one property:

- **`inherit`** takes the parent value, whatever it is.
- **`initial`** takes the property's own default — for `color` that is black,
  and *not* "whatever the browser stylesheet says".
- **`unset`** means `inherit` on an inherited property and `initial` on the
  rest. Here it acts as `inherit`.
- **`revert`** rolls back to the previous origin, which from your stylesheet
  means the browser default — so that link goes back to link-blue.

`revert` is the one worth remembering. It is the only one that means "undo my
rule" instead of "replace it with a fixed value".

**The four keywords at a glance.**

| Keyword | On an inherited property | On a non-inherited property | Reach for it when |
| --- | --- | --- | --- |
| `inherit` | the parent's computed value | the parent's computed value | you want a child to track its parent on a property that would not normally follow |
| `initial` | the specification's default (`color` → black) | the specification's default (`display` → `inline`) | you want the specified default and know what it is |
| `unset` | same as `inherit` | same as `initial` | writing `all: unset` on a component you are rebuilding from scratch |
| `revert` | the previous origin's value — from your stylesheet, the browser's | the previous origin's value | you want to **undo your own rule**, not replace it with a fixed value |

:::tip
`revert` is the one worth remembering. The other three replace your declaration
with a value; `revert` removes it from the contest and lets whatever was
underneath apply.
:::

## unset on a box property is not zero

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .parent { padding: 14px; background-color: #eef1f5; border-top: 7px solid rgb(0, 0, 0); }
  .child { margin: 0 0 10px; padding: 8px; background-color: #ffffff; border-top: 10px solid rgb(0, 0, 0); }
  .unset-border { border-top-width: unset; }
  .inherit-border { border-top-width: inherit; }
  .no-style { border-top-style: none; border-top-width: unset; }
</style>
<div class="parent">
  <p class="child unset-border" data-label="unset, with a border style" data-measure="border-top-width">unset</p>
  <p class="child inherit-border" data-label="inherit" data-measure="border-top-width">inherit</p>
  <p class="child no-style" data-label="unset, with border-style: none" data-measure="border-top-width">unset, no border-style</p>
</div>
```

```output
element                        | property         | value
-------------------------------+------------------+------
unset, with a border style     | border-top-width | 3px
inherit                        | border-top-width | 7px
unset, with border-style: none | border-top-width | 0px
```

Three results from one property, and the first surprises everybody. `unset`
on a border width gave **3px**, not zero. Borders do not inherit, so `unset`
means `initial`, and the initial value of `border-width` is the keyword
`medium` — which is 3px. Zero was never the default.

`inherit` pushed the parent's 7px through a property that would never have
taken it by itself. Any property can be made to inherit; the usual behaviour
is just what happens when you say nothing.

The last row is where the familiar zero comes from: a border width computes to
`0px` whenever `border-style` is `none`. A border you never declared has no
width because it has no style — a different mechanism entirely.

## What inherits is the computed value

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .outer { padding: 12px; background-color: #e8eef6; font-size: 20px; line-height: 1.5; }
  .middle { padding: 10px; background-color: #ffffff; font-size: 40px; }
</style>
<div class="outer" data-label="outer, 20px" data-measure="font-size,line-height">
  Outer text at 20px
  <div class="middle" data-label="middle, 40px" data-measure="font-size,line-height">
    Inner text at 40px
  </div>
</div>
```

```output
element      | property    | value
-------------+-------------+------
outer, 20px  | font-size   | 20px
outer, 20px  | line-height | 30px
middle, 40px | font-size   | 40px
middle, 40px | line-height | 60px
```

This is the most useful fact about `line-height`. The parent says
`line-height: 1.5`, and the child's line height is 1.5 × **its own** 40px, not
the parent's 30px.

A **unitless** line height inherits as a number, and each element multiplies
by its own font size. Had the parent written `line-height: 30px`, the child
would have inherited 30px exactly and its 40px text would have collided.

## Why it works

Text is a hierarchy. Boxes are not.

A paragraph inside a section inside an article is, to a reader, one continuous
piece of prose. The font, colour, spacing and alignment belong to *the prose*,
so they have to flow down through every element that wraps a part of it. The
alternative is writing `color: inherit` on every `<em>` and `<span>` you ever
use.

A box is the opposite. If `padding: 20px` inherited, four levels of nesting
would indent 80px from each edge, and `width: 300px` would make every
descendant 300px wide. Box properties describe *that* box.

So the test is simple: does the property describe the text flowing through the
element, or the frame around it?

Two consequences explain most of the surprises.

**Inheritance is the last step, not part of the cascade.** A property only
inherits when no declaration applies at all. That is why a `<button>` ignores
your page font: the browser's stylesheet sets a font on it, and an explicit
value beats an inherited one. `font: inherit` settles it.

**What travels is the computed value**, after relative units are resolved —
with the deliberate exception of a unitless `line-height`, which stays a
number so nested text at different sizes still gets proportional spacing. That
exception is why you write `line-height: 1.5` and almost never
`line-height: 24px`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `padding` or `border` to inherit | They never do — a nested component draws nothing of its own | Give the component its own rule; this is the behaviour that makes nesting workable at all |
| A unit on a container's `line-height` | Every descendant inherits that exact length, so 40px text inside a `line-height: 24px` parent overlaps | Write it unitless — `line-height: 1.5` inherits as a *number* and each element multiplies by its own size |
| Using `initial` to mean "back to normal" | `color: initial` is black, and `display: initial` is `inline` even on a `<div>` | `revert` is "back to the browser's normal"; `initial` is the specification's default |
| `all: inherit` to make a component follow its parent | Background, border, padding and width come along and the box falls apart | Name the few properties you actually meant |
| Expecting `unset` on a border width to mean zero | Borders do not inherit, so `unset` means `initial`, and `border-width: initial` is `medium` — 3px | A border has no width because it has no `border-style`, not because the width is zero |
| A form control ignoring the page font | The browser's own stylesheet sets a font on it, and an explicit value always beats an inherited one | `button, input, select, textarea { font: inherit; }` |

## Practice

**Does a child inherit `font-size: 80%` as a percentage or as a length?**
Guess first — the answer is why percentages compound.

```html index.html
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  div { padding: 10px; }
  .a { font-size: 20px; background-color: #d7e3f4; }
  .b { background-color: #e9eff8; font-size: 80%; }
</style>
<div class="a" data-label="20px" data-measure="font-size">
  20px
  <div class="b" data-label="80% of 20px" data-measure="font-size">
    80% of that
    <div class="b" data-label="80% again" data-measure="font-size">
      80% again
      <div data-label="child of that, no rule" data-measure="font-size">no rule at all</div>
    </div>
  </div>
</div>
```

```output
element                | property  | value
-----------------------+-----------+-------
20px                   | font-size | 20px
80% of 20px            | font-size | 16px
80% again              | font-size | 12.8px
child of that, no rule | font-size | 12.8px
```

Each `80%` resolves against its own parent, so the sizes compound: 20, then
16, then 12.8. The innermost box has no rule and inherits 12.8px as a
**length**, not as another 80%.

Percentages are worked out where they are written. That is why three nested
components, each shrinking text by a fifth, end up with text nobody can read.

:::keypoints
- Text properties inherit; box and paint properties do not. Text is a hierarchy, a box belongs to one element.
- Inheritance is the last step, not part of the cascade — a property only inherits when no declaration applies at all.
- `inherit` takes the parent value, `initial` the specification default, `unset` whichever of those fits the property, and `revert` the previous origin.
- `initial` is not "the browser default". `color: initial` is black and `display: initial` is `inline`.
- What travels is the *computed* value — with the deliberate exception of a unitless `line-height`, which stays a number.
- Custom properties inherit, which is the whole mechanism behind theming with them.
:::
