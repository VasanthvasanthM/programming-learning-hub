---
title: Animation properties — delay, count, direction
description: The seven parts of the animation shorthand, measured at four moments of a running animation, including the one that ends where it began.
kind: lesson
track: css
block: I · Visual
order: 57
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: The animation shorthand packs a name, duration, delay, iteration count, direction, timing function and fill mode into one declaration. alternate reverses every second run, so an even iteration count finishes back at the starting value, and fill mode both is what holds the first and last frames outside the duration.
faq:
  - question: What order do the animation shorthand values go in?
    answer: Any order, with one rule — the first time value is the duration and the second is the delay. Everything else is recognised by its own keywords.
  - question: Why does my animation snap back at the end?
    answer: No fill mode. Outside its duration an animation applies nothing, so the element returns to its normal styles. animation-fill-mode forwards holds the last frame.
  - question: What does alternate actually reverse?
    answer: The progress of every second run. With an even iteration count the last run plays backwards, so the element ends on the from value rather than the to value.
  - question: How do I pause an animation?
    answer: animation-play-state paused. It freezes at the current frame and running resumes from there, which is useful on hover.
---

One shorthand carries seven separate properties.

:::syntax
```css
.box {
  animation: fade 1000ms 300ms 2 alternate linear both;
  /*         name  dur    delay count dir  timing  fill */
}
```

The first time value is the duration, the second is the delay. The rest are
recognised by their keywords, in any order.
:::

## The same animation at four moments

```html index.html
<style>
  @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
  .b { width: 40px; height: 20px; background-color: rgb(0, 90, 200); }
  .x { animation: fade 1000ms 300ms 2 alternate linear both; }
</style>
<div class="b x" data-at="0" data-label="0ms, still in the delay" data-measure="opacity"></div>
<div class="b x" data-at="550" data-label="550ms, a quarter through run 1" data-measure="opacity"></div>
<div class="b x" data-at="1550" data-label="1550ms, a quarter through run 2" data-measure="opacity"></div>
<div class="b x" data-at="3000" data-label="3000ms, after both runs" data-measure="opacity"></div>
```

```output
element                         | property | value
--------------------------------+----------+------
0ms, still in the delay         | opacity  | 0
550ms, a quarter through run 1  | opacity  | 0.25
1550ms, a quarter through run 2 | opacity  | 0.75
3000ms, after both runs         | opacity  | 0
```

Four readings from one declaration.

At 0ms the delay has not expired, and `both` is already holding the first frame
at 0. A quarter of the way into run one, opacity is 0.25 — exactly a quarter,
because the timing is `linear`.

A quarter of the way into **run two** it is 0.75, not 0.25. `alternate` played
that run backwards.

And at 3000ms, with both runs finished, it is back at **0**. An even iteration
count under `alternate` ends where it started.

## The timing function changes the value, not the duration

```html index.html
<style>
  @keyframes slide { from { transform: translateX(0); } to { transform: translateX(200px); } }
  .b { width: 40px; height: 20px; background-color: rgb(0, 90, 200); }
  .lin  { animation: slide 1000ms linear both; }
  .ease { animation: slide 1000ms ease both; }
</style>
<div class="b lin" data-at="500" data-label="linear at 500ms" data-measure="transform"></div>
<div class="b ease" data-at="500" data-label="ease at 500ms" data-measure="transform"></div>
```

```output
element         | property  | value
----------------+-----------+-------------------------------
linear at 500ms | transform | matrix(1, 0, 0, 1, 100, 0)
ease at 500ms   | transform | matrix(1, 0, 0, 1, 160.481, 0)
```

Halfway through the same 1000ms, `linear` is at 100px and `ease` is at
**160.481px**.

Both finish at 200px at the same moment. The timing function decides where the
element is in between, and `ease` — the starting value — front-loads most of the
distance.

## Why it works

An animation has two clocks. The **duration** maps wall-clock time to a progress
value from 0 to 1, and the **timing function** maps that progress to the value
the property takes.

`alternate` sits between them: on an odd run it passes progress through, on an
even run it passes `1 − progress`. That is why the midpoint of a reversed run
looks identical to the midpoint of a forward one, and why a quarter-point does
not.

Outside the duration an animation normally applies nothing at all, which is why
an element snaps back the instant it finishes. `fill-mode` is what extends the
first frame backwards (`backwards`), the last frame forwards (`forwards`), or
both (`both`).

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Two time values in the wrong order | The delay becomes the duration | Duration first, always |
| No `fill-mode` | The element snaps back when the animation ends | `forwards`, or `both` |
| `alternate` with an even count | It ends on the starting value | Use an odd count, or `normal` |
| `infinite` on a decorative animation | It never stops, on every device | Respect `prefers-reduced-motion` |
| Animating `left` or `top` | Layout runs on every frame | Animate `transform` instead |

:::keypoints
- One shorthand, seven properties. The first time value is the duration, the second the delay.
- `alternate` reverses every second run, so an even count ends where it began.
- Without a fill mode an element snaps back the moment the animation ends.
- The timing function decides the value between the ends, not the duration.
- `ease` front-loads the distance: 160px of 200px at the halfway point.
:::
