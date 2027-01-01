---
title: b vs strong in HTML
description: Both render at font-weight 700, so nothing on screen separates them. The difference is meaning, and it is the only reason to prefer one.
kind: concept
track: html
slug: b-vs-strong
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Both come out at font-weight 700, so the choice never changes a pixel. strong says the content is important and that meaning reaches a screen reader and a search engine; b only draws the letters thicker. Use strong when the words matter and b when you genuinely mean nothing more than bold.
related:
  - div-vs-span
  - disabled-vs-readonly
faq:
  - question: Is b deprecated?
    answer: No. It was redefined rather than removed, and now means a span of text drawn differently with no added importance — a keyword or a product name in running text.
  - question: Does a screen reader really announce strong differently?
    answer: Some do, and the information is in the document either way. A tool that ignores it today can use it tomorrow; a b element has nothing to use.
  - question: What about em and i?
    answer: The same split. em is stress emphasis that changes the sentence's meaning; i is a span set apart, such as a term in another language or a ship's name.
  - question: Should I just use CSS font-weight instead?
    answer: For appearance, yes. If the words are important, you still want strong, because CSS carries no meaning at all.
---

Measure them and there is nothing to choose between.

```html index.html
<p>
  <b data-measure="font-weight,font-style">b</b>
  <strong data-measure="font-weight,font-style">strong</strong>
</p>
```

```output
element | property    | value
--------+-------------+-------
b       | font-weight | 700
b       | font-style  | normal
strong  | font-weight | 700
strong  | font-style  | normal
```

Identical. Both 700, both upright. No browser renders them differently, and
no CSS you write will make them diverge unless you ask it to.

So the choice is never about appearance. It cannot be.

## What differs

`<strong>` says **this content is important**. That claim goes into the
document, where a screen reader can convey it, a search engine can weigh it,
and a summariser can use it.

`<b>` says **draw this differently, for no stated reason**. It is the
typographic effect with the meaning removed.

| | `<strong>` | `<b>` |
| --- | --- | --- |
| Rendered weight | 700 | 700 |
| Claims importance | Yes | No |
| In the accessibility tree | As emphasis | As plain text |
| Reach for it when | A warning, a total, the word that changes the sentence | A product name or keyword in running prose |

## A test that settles it

Read the sentence aloud and lean on the marked words.

If leaning on them is right — "do **not** refresh this page" — it is
`strong`. If leaning on them would be odd, and you only wanted them to
stand out on the page, it is `b`.

The same test sorts `em` from `i`. "I said *he* took it" changes what the
sentence means, so it is `em`. A ship's name set in italics does not, so it
is `i`.

## The common failure

Marking a whole paragraph `strong`.

If everything is important, nothing stands out — and a screen reader that
conveys emphasis now conveys it for the entire passage, which is worse than
no emphasis at all. Mark the few words that carry the weight.

## The rule

Ask whether the words *matter*, not whether they should look heavy.

Matter → `strong`. Only look heavy → `b`, or a class and some CSS, which is
often the more honest answer when the reason is purely visual.

:::keypoints
- `b` and `strong` both render at font-weight 700 — nothing on screen separates them.
- `strong` claims importance and that claim reaches assistive technology; `b` claims nothing.
- The same split applies to `em` (stress that changes meaning) and `i` (set apart).
- Read it aloud: if leaning on the words is right, it is `strong`.
- A whole paragraph in `strong` removes the emphasis it was meant to add.
:::
