---
title: CSS errors
description: CSS never reports an error. A bad declaration costs one line, a missing semicolon costs two, and a bad selector costs the whole rule. All three measured.
kind: lesson
track: css
block: A · Getting started
order: 3
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: CSS never raises an error. A property or value the browser cannot read is dropped on its own and the rest of the rule still applies, but one invalid selector throws away the entire rule including its valid selectors. A missing semicolon costs two declarations, because recovery skips to the next one it finds.
faq:
  - question: Why does CSS not report errors?
    answer: So that newer syntax degrades instead of breaking. A browser that does not know a property ignores it and keeps going, which is what lets you ship a new feature safely.
  - question: Does one bad declaration break the whole rule?
    answer: No. Declarations are discarded one at a time. One bad selector is different — that invalidates the rule and every selector listed beside it.
  - question: How do I find a dropped declaration?
    answer: Open developer tools and look at the element's styles. Declarations the browser discarded are shown struck through, which is the only place they appear.
  - question: What makes a selector list forgiving?
    answer: Wrapping it in :is() or :where(). An unknown selector inside either of those is skipped and the rest of the list still matches.
---

CSS has no errors. Anything it cannot read is thrown away in silence. What
differs is **how much** goes.

## A bad declaration costs one line

```html index.html
<style>
  p {
    colour: rgb(180, 0, 0);
    color: rgb(0, 120, 0);
    font-size: 300;
  }
</style>
<p data-measure="color,font-size">Three declarations went in.</p>
```

```output
element | property  | value
--------+-----------+---------------
p       | color     | rgb(0, 120, 0)
p       | font-size | 16px
```

`colour` is not a property. `font-size: 300` has no unit. Both were dropped on
their own, and the valid declaration beside them still applied.

## A missing semicolon costs two

```html index.html
<style>
  .a {
    color: rgb(0, 120, 0)
    font-size: 22px;
    font-weight: 700;
  }
</style>
<p class="a" data-measure="color,font-size,font-weight">Missing semicolon above</p>
```

```output
element | property    | value
--------+-------------+-------------
p.a     | color       | rgb(0, 0, 0)
p.a     | font-size   | 16px
p.a     | font-weight | 700
```

The colour is gone **and so is the font size**. With no semicolon the parser
reads both lines as one declaration, discards it, and recovers at the next
semicolon in time for `font-weight`.

## A bad selector costs the whole rule

```html index.html
<style>
  .a, ::nonsense { color: rgb(0, 120, 0); }
  .b:is(::nonsense, .b) { color: rgb(0, 90, 200); }
  .c:where(::nonsense, .c) { color: rgb(180, 0, 0); }
</style>
<p class="a" data-label="plain list" data-measure="color">A</p>
<p class="b" data-label="inside :is()" data-measure="color">B</p>
<p class="c" data-label="inside :where()" data-measure="color">C</p>
```

```output
element         | property | value
----------------+----------+----------------
plain list      | color    | rgb(0, 0, 0)
inside :is()    | color    | rgb(0, 90, 200)
inside :where() | color    | rgb(180, 0, 0)
```

`.a` is a good selector and was thrown away because `::nonsense` sat beside it.

B and C are styled. `:is()` and `:where()` are **forgiving** — an unknown
selector inside them is skipped and the rest of the list still matches.

## Why it works

Discarding keeps CSS forward compatible: a property invented next year means
nothing today, so the page renders with less styling instead of none.

The blast radius depends on what the mistake made ambiguous. A bad declaration
says nothing about its neighbours, so the parser skips to the next semicolon. A
bad **selector** leaves the browser with no idea which elements the rule was
for, so the rule goes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A missing semicolon | That declaration and the next are both dropped | End every declaration with `;` |
| One new selector in a long list | The entire rule is discarded | Wrap the list in `:is()` or `:where()` |
| A prefixed selector in a shared list | The whole rule goes in every other browser | Give each prefixed selector its own rule |
| Assuming a blank page means a syntax error | CSS never reports one | Check for an unclosed comment or brace |

:::keypoints
- CSS never reports an error. Unreadable things are discarded in silence.
- A bad property or value costs one declaration; the rest of the rule applies.
- A missing semicolon costs two, because recovery skips to the next one.
- A bad selector costs the whole rule, valid selectors included.
- `:is()` and `:where()` skip an unknown selector instead of failing.
- Developer tools show dropped declarations struck through. The page never will.
:::
