---
title: State pseudo-classes — hover, focus, checked
description: Style an element by what is happening to it rather than where it sits. Focus, disabled and checked measured in a real browser, plus the link order that matters.
kind: lesson
track: css
block: B · Selectors and the cascade
order: 9
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A state pseudo-class matches an element by what is currently true of it — the pointer is over it, it has focus, it is disabled, a box is checked. They carry the weight of a class, and the link states must be written in the order link, visited, focus, hover, active or a later one will hide an earlier one.
faq:
  - question: Why does my hover rule not work on links?
    answer: Order. If :hover is written before :visited, the visited rule wins on any link the user has been to, because the two have equal weight and the later one applies.
  - question: What is the difference between :focus and :focus-visible?
    answer: :focus matches whenever the element has focus, including a mouse click. :focus-visible matches only when the browser thinks a ring should be shown, which is usually keyboard navigation.
  - question: Can CSS tell whether a checkbox is ticked?
    answer: Yes. :checked matches it, and a sibling combinator lets you style a label or a panel next to it with no JavaScript.
  - question: Should I style :hover on touch devices?
    answer: Treat it as an enhancement. A tap can leave a hover state stuck, so never hide anything behind hover alone.
---

These match on what is **happening** to an element, not on where it sits.

## Focus, disabled and checked

```html index.html
<style>
  input { border: 1px solid rgb(150, 150, 150); }
  input:focus { border-color: rgb(0, 90, 200); }
  input:disabled { background-color: rgb(235, 235, 235); }
  input:checked + span { font-weight: 700; }
</style>
<input data-focus data-label="focused" data-measure="border-top-color">
<input data-label="not focused" data-measure="border-top-color">
<input disabled data-label="disabled" data-measure="background-color">
<input type="checkbox" checked><span data-label="span after a checked box" data-measure="font-weight">checked</span>
<input type="checkbox"><span data-label="span after an unchecked box" data-measure="font-weight">unchecked</span>
```

```output
element                     | property         | value
----------------------------+------------------+-------------------
focused                     | border-top-color | rgb(0, 90, 200)
not focused                 | border-top-color | rgb(150, 150, 150)
disabled                    | background-color | rgb(235, 235, 235)
span after a checked box    | font-weight      | 700
span after an unchecked box | font-weight      | 400
```

Two identical inputs, two different borders — the first one has focus.

`:checked + span` is the useful pattern here. CSS can see the tick and style the
text beside it, with no script at all.

## The link order that matters

:::syntax
```css
a:link    { color: rgb(0, 90, 200); }   /* never visited */
a:visited { color: rgb(120, 60, 180); } /* been there    */
a:focus   { outline: 2px solid; }       /* keyboard      */
a:hover   { color: rgb(0, 60, 140); }   /* pointer over  */
a:active  { color: rgb(180, 0, 0); }    /* being pressed */
```

Link, visited, focus, hover, active. Out of order, a later rule silently hides
an earlier one.
:::

All five weigh the same as a class, so none of them can out-rank another.
Whichever is written last wins — which is why `:hover` above `:visited` means a
visited link never highlights.

## :focus-visible, not :focus

```html index.html
<style>
  button { outline: 3px solid rgb(0, 150, 0); }
  button:focus-visible { outline-color: rgb(0, 90, 200); }
</style>
<button data-focus data-label="focused by script" data-measure="outline-color">One</button>
<button data-label="not focused" data-measure="outline-color">Two</button>
```

```output
element           | property      | value
------------------+---------------+----------------
focused by script | outline-color | rgb(0, 90, 200)
not focused       | outline-color | rgb(0, 150, 0)
```

`:focus-visible` matched the focused button here, because focus arrived
programmatically rather than from a mouse press.

That is the distinction: `:focus` is true whenever the element has focus,
including a plain click. `:focus-visible` is true only when the browser judges
that a ring should be shown — keyboard navigation, in practice.

Style `:focus-visible` and a mouse user gets no ring while a keyboard user keeps
one.

## Why it works

Every pseudo-class on this page weighs **0-1-0**, the same as a class. There is
no hierarchy between them, so order in the stylesheet is the only tie-breaker —
and that is the whole explanation for the link-order rule.

The states are not mutually exclusive either. A link being pressed with the
pointer over it is `:link`, `:hover` and `:active` at once, so all three rules
apply and the later declarations win property by property.

`:disabled` and `:checked` are different in kind: they reflect the DOM's own
state rather than the user's pointer. That is what makes `:checked` reliable
enough to build a toggle on, where `:hover` is only ever an enhancement.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `:hover` written before `:visited` | Visited links never highlight | Keep the order: link, visited, focus, hover, active |
| `outline: none` on `:focus` | Keyboard users lose all position feedback | Restyle it, or target `:focus-visible` |
| Content revealed only on `:hover` | Unreachable on a touch screen | Also reveal it on `:focus-within` |
| `:focus` for a ring on every click | A mouse click leaves a ring nobody wanted | `:focus-visible` |
| Styling `[disabled]` and `:disabled` differently | Two rules drift apart | Pick one; they match the same elements |

:::keypoints
- These match what is true now: hovered, focused, disabled, checked.
- All of them weigh the same as a class, so source order decides.
- Link order is link, visited, focus, hover, active.
- `:focus-visible` shows a ring for keyboard users and not for mouse clicks.
- `:checked` plus a sibling combinator builds a toggle with no JavaScript.
:::
