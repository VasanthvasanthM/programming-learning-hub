---
title: Which CSS wins
description: Two rules of equal weight, a style attribute against a stylesheet, and the one declaration that beats the attribute. Three short examples, measured in Chrome.
kind: lesson
track: css
block: A · Getting started
order: 4
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Between two rules of equal weight the later one wins, so source order decides. A style attribute beats every rule in every stylesheet, whatever its selector, because it sits higher in the cascade rather than being more specific. The one thing that beats the attribute is an important declaration.
faq:
  - question: Does a style attribute beat an id selector?
    answer: Yes, and a class and anything else. It is sorted above all of them in the cascade, so no selector can out-rank it.
  - question: What beats a style attribute?
    answer: An important declaration in a stylesheet. That is the only ordinary way, and it is why inline styles are hard to undo.
  - question: If two rules are equal, which one applies?
    answer: The one written later. That is why a reset goes at the top of a stylesheet and your own rules after it.
  - question: Is a longer selector always stronger?
    answer: No. Length is not weight — specificity counts ids, classes and tags in separate columns, which the specificity lesson sets out.
---

When two declarations both apply to an element, one of them has to go.

## Equal weight, later wins

```html index.html
<style>
  p { color: rgb(0, 90, 200); }
  p { color: rgb(0, 120, 0); }
</style>
<p data-measure="color">Two rules, same selector, same weight.</p>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 120, 0)
```

Identical selectors, so source order decides and the second one wins.

This is why a reset goes at the top of a stylesheet and your own rules go after
it.

## A style attribute beats any selector

```html index.html
<style>
  p { color: rgb(0, 90, 200); }
  .highlight { color: rgb(0, 120, 0); }
</style>
<p class="highlight" style="color: rgb(180, 0, 0)" data-label="with a style attribute" data-measure="color">One</p>
<p class="highlight" data-label="class and tag only" data-measure="color">Two</p>
```

```output
element                | property | value
-----------------------+----------+---------------
with a style attribute | color    | rgb(180, 0, 0)
class and tag only     | color    | rgb(0, 120, 0)
```

The second paragraph shows the ordinary contest: `.highlight` beats `p`, because
a class outweighs a tag.

The first shows that the contest does not apply. The attribute won, and it would
have won against an id too.

## One thing beats the attribute

```html index.html
<style>
  p { color: rgb(0, 120, 0) !important; }
</style>
<p style="color: rgb(180, 0, 0)" data-measure="color">Attribute versus !important</p>
```

```output
element | property | value
--------+----------+---------------
p       | color    | rgb(0, 120, 0)
```

`!important` in the stylesheet took it. That is the only ordinary way to
override a `style` attribute, which is why inline styles are hard to undo.

## Why it works

The cascade sorts declarations in steps, and only moves to the next step when
the current one ties.

Importance comes first, then where the declaration came from, and a `style`
attribute is its own source ranked above every stylesheet. Specificity is
checked **after** all of that, and source order last of all.

So a style attribute is not "very specific". It never enters the specificity
contest at all, which is why adding selectors to beat it never works.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding selectors to beat an inline style | No number of classes can reach it | Remove the attribute, or use `!important` |
| `!important` to win an ordinary fight | The next person can only reply with another one | Find what is actually winning and lower it |
| Assuming a longer selector wins | Length is not weight | Count specificity properly |
| Putting a reset after your own rules | The reset undoes your work | Reset first, rules after |

:::keypoints
- Equal weight: the later declaration wins, so source order matters.
- A `style` attribute beats every selector in every stylesheet.
- It wins by rank, not specificity, so more selectors never beat it.
- An `!important` declaration is the one ordinary thing that does.
- Importance, then origin, then specificity, then order.
:::
