---
title: Inheritance, and the properties that do not
description: Some properties pass down to children and most do not. Which are which, what inherit, initial, unset and revert each do, and why a border never inherits.
kind: lesson
track: css
block: A · Selectors and the cascade
order: 4
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Properties about text — colour, font, line height, text alignment — inherit from parent to child. Properties about boxes — margin, padding, border, width, background — do not, because a box's size is its own. Four keywords let you override either behaviour on any property.
faq:
  - question: Which properties inherit?
    answer: Broadly, the ones describing text and the ones describing how a reader interacts, such as cursor and visibility. Box properties never do. When unsure, measure it on a child with no rules.
  - question: What is the difference between unset and revert?
    answer: unset goes to inherited or initial depending on the property. revert goes back to what the previous origin said, which for an author stylesheet means the browser's default.
  - question: Why does a form control not inherit the page font?
    answer: Because the browser's own stylesheet sets a font on it, and an explicit value always beats an inherited one. font: inherit puts it back.
  - question: Can I make every property inherit?
    answer: all: inherit does exactly that, and it is almost never what you want — it inherits background, border and padding too, which breaks the box.
---

Inheritance is the reason you can set a font once on `<body>` and have the
whole page use it. It applies to some properties and not others, and the split
is not arbitrary.

```html index.html
<style>
  .parent {
    color: rgb(0, 100, 150);
    font-style: italic;
    line-height: 2;
    text-align: right;
    border: 3px solid rgb(0, 0, 0);
    padding: 20px;
    background-color: rgb(240, 240, 240);
  }
</style>
<div class="parent">
  <p data-label="child with no rules at all" data-measure="color,font-style,line-height,text-align,border-top-width,padding-top,background-color">Inherited or not?</p>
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

Four of the parent's seven declarations reached the child and three did not.
Colour, font style, line height and text alignment came through; the border,
the padding and the background did not. The pattern is the useful part:
**properties about text inherit, properties about the box do not.**

## The four keywords

```html index.html
<style>
  .parent { color: rgb(0, 100, 150); }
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

Four different answers from four keywords on the same property:

- **`inherit`** takes the parent's computed value, whatever it is.
- **`initial`** takes the property's own specified default — for `color` that
  is black, and notably *not* "what the browser's stylesheet says".
- **`unset`** behaves as `inherit` for an inherited property and as `initial`
  for a non-inherited one. For `color` it is `inherit`.
- **`revert`** rolls back to what the previous origin said, which for an author
  stylesheet means the browser's default — so the link goes back to being
  link-blue.

`revert` is the one worth remembering, because it is the only one that means
"undo my rule" rather than "replace it with a fixed value".

## A non-inherited property behaves differently under unset

```html index.html
<style>
  .parent { border-top: 7px solid rgb(0, 0, 0); }
  .child { border-top: 10px solid rgb(0, 0, 0); }
  .unset-border { border-top-width: unset; }
  .inherit-border { border-top-width: inherit; }
  .no-style { border-top-style: none; border-top-width: unset; }
</style>
<div class="parent">
  <p class="child unset-border" data-label="unset, with a border style" data-measure="border-top-width">one</p>
  <p class="child inherit-border" data-label="inherit" data-measure="border-top-width">two</p>
  <p class="child no-style" data-label="unset, with border-style: none" data-measure="border-top-width">three</p>
</div>
```

```output
element                        | property         | value
-------------------------------+------------------+------
unset, with a border style     | border-top-width | 3px
inherit                        | border-top-width | 7px
unset, with border-style: none | border-top-width | 0px
```

Three results from one property, and the first is the one nobody predicts.
`unset` on a border width gave **3px**, not zero: borders do not inherit, so
`unset` means `initial`, and the initial value of `border-width` is the keyword
`medium`, which computes to 3px. Zero was never the default.

`inherit` forced the parent's 7px through a property that would never have
taken it on its own — any property can be made to inherit; the default
behaviour is simply what happens when you say nothing.

The third row is where the familiar zero comes from. `border-width` computes
to `0px` whenever `border-style` is `none`, which is the real default, so a
border you never declared has no width because it has no style. That is a
different mechanism from the initial value, and confusing the two is why
`border-width: medium` looks like it does nothing.

## Inheritance passes the computed value, not the declaration

```html index.html
<style>
  .outer { font-size: 20px; line-height: 1.5; }
  .middle { font-size: 40px; }
</style>
<div class="outer" data-label="outer, 20px" data-measure="font-size,line-height">
  <div class="middle" data-label="middle, 40px" data-measure="font-size,line-height">
    Text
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

This is the single most useful fact about `line-height`. The outer element has
`line-height: 1.5`, and the child's line height is `60px` — 1.5 × its own
40px — not 30px. A **unitless** line height inherits the *number* and each
element multiplies by its own font size. Had the parent said `line-height:
30px`, the child would have inherited 30px literally and its 40px text would
have overlapped.

## Why it works

Inheritance exists because text is a hierarchy and boxes are not.

A paragraph inside a section inside an article is, as far as a reader is
concerned, one continuous piece of prose. The font, the colour, the line
spacing and the alignment are properties of *that prose*, so they have to flow
down through every element that happens to wrap part of it. Writing
`color: inherit` on every `<em>`, `<strong>` and `<span>` in a document would
be absurd, which is exactly what not inheriting would require.

A box is the opposite. If `padding: 20px` inherited, every nested element
would add another 20px and a four-level component would be indented 80px from
each edge. Worse, `width: 300px` would make every descendant 300px wide. The
properties that describe a box describe *that* box, and inheriting them would
make nesting unusable. This is the whole reason the split exists, and why you
can predict it reliably: ask whether the property describes the text flowing
through the element or the frame around it.

Two consequences follow that explain most of the surprises.

First, inheritance is the **last** step of the cascade, not part of it. A
property only inherits when no declaration applies to the element at all. This
is why a `<button>` does not take the page font even though `font-family` is
an inherited property: the browser's own stylesheet sets a font on it, and an
explicit value — from any origin — beats an inherited one. `font: inherit`
wins the fight by making the inheritance explicit.

Second, what is inherited is the **computed value**, after relative units have
been resolved — with the deliberate exception of a unitless `line-height`,
which stays a number precisely so that nested text at different sizes still
gets proportional spacing. That exception is the reason to write
`line-height: 1.5` and essentially never `line-height: 24px`.

## Common mistakes

**Expecting padding or border to inherit.** They never do. A nested component
needs its own rule, which is the behaviour that makes nesting possible at all.

**Using `line-height` with a unit on a container.** Every descendant inherits
that exact length regardless of its own font size, and large text overlaps.

**Using `initial` to mean "back to normal".** `initial` is the property's
specification default, not the browser's. `color: initial` is black, and
`display: initial` is `inline` — even on a `<div>`.

**Setting `all: inherit` to fix a scoping problem.** It inherits background,
border, padding and width too.

## Practice

**Does a child inherit `font-size: 80%` as a percentage or as a length?**
Predict it before reading — the answer is why percentages compound.

```html index.html
<style>
  .a { font-size: 20px; }
  .b { font-size: 80%; }
</style>
<div class="a" data-label="20px" data-measure="font-size">
  <div class="b" data-label="80% of 20px" data-measure="font-size">
    <div class="b" data-label="80% again" data-measure="font-size">
      <div data-label="child of that, no rule" data-measure="font-size">Text</div>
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

Each `80%` resolved against its own parent and the result compounds: 20, then
16, then 12.8. The innermost element has no rule at all and inherits 12.8px as
a **length**, not as another 80%, because what inherits is the computed value.
Percentages are resolved where they are written, which is why three nested
components each shrinking the text by a fifth end up with text nobody can read.
