---
title: calc, min, max and clamp
description: Four functions that do arithmetic in CSS. The same 400px container resolves each one to a different width, with the arithmetic you can check.
kind: lesson
track: css
block: C · Boxes, units and values
order: 28
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: calc does arithmetic and can mix units, so calc(100% - 40px) is a percentage minus a fixed amount. min() takes the smallest of its arguments and max() the largest, which makes min a maximum width and max a minimum one. clamp(low, preferred, high) is a min and a max in one function.
faq:
  - question: Why does min() behave like a maximum?
    answer: Because it picks the smallest value available. min(300px, 50%) never exceeds 300px, so it acts as a cap even though the function is called min.
  - question: Do I need spaces around the operators in calc?
    answer: Around plus and minus, yes — without them the sign is read as part of the number and the whole declaration is dropped. Times and divide do not need them.
  - question: What is clamp short for?
    answer: clamp(a, b, c) is the same as max(a, min(b, c)). The middle value is what you want, and the outer two are the floor and the ceiling.
  - question: Can calc mix units?
    answer: Yes, that is the point. Percentages, px, rem, em, vw and ch can all appear in one expression, and the browser resolves them at used-value time.
---

These four do arithmetic the browser resolves at layout time, when it knows what
a percentage means.

## One container, four answers

```html index.html
<style>
  .frame { width: 400px; }
  .frame div { height: 20px; background-color: rgb(0, 90, 200); margin-bottom: 4px; }
  .calc  { width: calc(100% - 40px); }
  .mn    { width: min(300px, 50%); }
  .mx    { width: max(150px, 25%); }
  .cl    { width: clamp(120px, 50%, 180px); }
</style>
<div class="frame">
  <div class="calc" data-label="calc(100% - 40px)" data-measure="width"></div>
  <div class="mn" data-label="min(300px, 50%)" data-measure="width"></div>
  <div class="mx" data-label="max(150px, 25%)" data-measure="width"></div>
  <div class="cl" data-label="clamp(120px, 50%, 180px)" data-measure="width"></div>
</div>
```

```output
element                  | property | value
-------------------------+----------+------
calc(100% - 40px)        | width    | 360px
min(300px, 50%)          | width    | 200px
max(150px, 25%)          | width    | 150px
clamp(120px, 50%, 180px) | width    | 180px
```

Check each one against the 400px container:

- `calc(100% - 40px)` → 400 − 40 = **360px**
- `min(300px, 50%)` → 50% is 200, which is smaller → **200px**
- `max(150px, 25%)` → 25% is 100, so 150 is larger → **150px**
- `clamp(120px, 50%, 180px)` → 50% is 200, above the ceiling → **180px**

## min is a maximum, and max is a minimum

That sounds wrong and it is the thing to remember.

`min()` returns the **smallest** of its arguments, so the result can never exceed
the smallest one — it behaves as a cap. `max()` returns the largest, so the
result can never fall below it, which is a floor.

```css
.card {
  width: min(600px, 100%);   /* never wider than 600px or the container */
  padding: max(1rem, 3vw);   /* never less than 1rem */
}
```

`min(600px, 100%)` is the responsive container in one declaration — no media
query, and nothing to overflow on a narrow screen.

## Why it works

These are resolved at **used-value time**, after layout knows the containing
block. That is why a percentage can appear inside them at all, and why the
results above could not have been worked out from the stylesheet alone.

`clamp(a, b, c)` is defined as `max(a, min(b, c))`. Reading it that way explains
the fourth row: `min(50%, 180px)` gives 180, and `max(120px, 180px)` gives 180.

The space rule around `+` and `-` exists because CSS already allows a signed
number. Without spaces, `calc(100%-40px)` parses `-40px` as a single negative
value sitting next to a percentage, which is not an expression — so the
declaration is dropped in silence, like any other
[unreadable declaration](/css/when-css-fails/).

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `calc(100%-40px)` with no spaces | The declaration is dropped silently | Spaces around `+` and `-` |
| Expecting `min()` to set a minimum | It caps the value instead | `max()` sets a floor |
| `clamp()` with the arguments reordered | The preferred value is ignored | Order is low, preferred, high |
| `calc()` dividing by a length | Invalid; you can only divide by a number | `calc(100% / 3)`, not `calc(100% / 3px)` |
| Nesting `calc()` inside `calc()` | Works, but unreadable | The inner `calc` is unnecessary — just use parentheses |

:::keypoints
- `calc()` mixes units and is resolved once the container is known.
- `min()` returns the smallest argument, so it behaves as a **maximum**.
- `max()` returns the largest, so it behaves as a **minimum**.
- `clamp(a, b, c)` is `max(a, min(b, c))` — floor, preferred, ceiling.
- `width: min(600px, 100%)` is a responsive container with no media query.
- `+` and `-` need spaces around them or the declaration is dropped.
:::
