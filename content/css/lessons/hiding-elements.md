---
title: Three ways to hide an element
description: display none, visibility hidden and opacity zero look the same and behave differently. The box each one leaves behind, measured side by side.
kind: lesson
track: css
block: C · Boxes, units and values
order: 27
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: display none removes the box entirely, so it takes no space and is not in the accessibility tree. visibility hidden and opacity zero both keep the box and its space — the difference is that an element at opacity zero still receives clicks, while a hidden one does not.
faq:
  - question: Which should I use to hide something?
    answer: display none for something that should not exist yet, visibility hidden to hold its space, and opacity zero only when you need to animate the fade.
  - question: Is display none read by a screen reader?
    answer: No. It is removed from the accessibility tree along with the box, which is why it is the right choice for content that is genuinely not available.
  - question: Can you click an element at opacity zero?
    answer: Yes. It is invisible but still there and still receives pointer events, which is why an invisible overlay can block the page.
  - question: Can display none be animated?
    answer: Not on its own. Pair it with an opacity transition and transition-behavior allow-discrete, or the element vanishes instantly.
---

Three declarations make an element disappear. They are not interchangeable.

## What each one leaves behind

```html index.html
<style>
  div { width: 120px; height: 40px; background-color: rgb(0, 90, 200); }
  .gone { display: none; }
  .invisible { visibility: hidden; }
  .clear { opacity: 0; }
</style>
<div data-label="visible" data-measure="offset.width,offset.height"></div>
<div class="gone" data-label="display: none" data-measure="offset.width,offset.height"></div>
<div class="invisible" data-label="visibility: hidden" data-measure="offset.width,offset.height"></div>
<div class="clear" data-label="opacity: 0" data-measure="offset.width,offset.height"></div>
```

```output
element            | property      | value
-------------------+---------------+------
visible            | offset.width  | 120px
visible            | offset.height | 40px
display: none      | offset.width  | 0px
display: none      | offset.height | 0px
visibility: hidden | offset.width  | 120px
visibility: hidden | offset.height | 40px
opacity: 0         | offset.width  | 120px
opacity: 0         | offset.height | 40px
```

One of them is genuinely gone. `display: none` reports **0 by 0** — no box at
all, and the elements after it close the gap.

The other two still measure **120 by 40**. They are invisible and they are still
taking up exactly as much room as before.

| | Takes space | Clickable | Announced |
| --- | --- | --- | --- |
| `display: none` | no | no | no |
| `visibility: hidden` | yes | no | no |
| `opacity: 0` | yes | **yes** | **yes** |

## Why it works

`display: none` removes the element from the layout altogether. It generates no
box, so there is nothing to size, nothing to paint, and nothing for assistive
technology to read.

`visibility: hidden` generates the box and then declines to paint it. Layout has
already happened, which is why the space stays. The element is also taken out of
the accessibility tree and stops receiving clicks.

`opacity: 0` is the odd one. It is a **paint** effect, so the element is fully
present in every other sense — it lays out, it is announced, and it still
receives pointer events. An invisible element at `opacity: 0` sitting over your
page will swallow every click, and nothing on screen explains why.

That also makes it the only one of the three that animates smoothly, because
opacity is a continuous value where the other two are switches.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `opacity: 0` to hide a menu | It is invisible but still clickable and still announced | `visibility: hidden` alongside, or `display: none` |
| `visibility: hidden` expecting the gap to close | The space stays exactly as it was | `display: none` |
| Transitioning `display: none` alone | The element vanishes with no fade | Add `transition-behavior: allow-discrete` |
| `display: none` for something temporarily hidden | Assistive tech cannot reach it at all | `visibility: hidden` if it should still hold its place |
| Hiding text with `display: none` for screen readers | It is hidden from them too | Use a visually-hidden clip technique |

:::keypoints
- `display: none` removes the box: 0 by 0, no space, not announced.
- `visibility: hidden` keeps the space, drops the paint, and is not announced.
- `opacity: 0` keeps the space **and** stays clickable and announced.
- Only `opacity` animates; the other two are switches.
- An invisible overlay at `opacity: 0` will block every click on the page.
:::
