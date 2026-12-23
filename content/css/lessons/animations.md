---
title: Keyframe animations, measured mid-flight
description: An animation paused at an exact millisecond, so the interpolated value can be checked rather than described. Fill modes, timing curves and reduced motion.
kind: lesson
track: css
block: G · Visual
order: 33
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A keyframe animation interpolates between the values at each keyframe over its duration, independently of any change in state. Unlike a transition it runs on its own, which is why it needs a fill mode to say what happens before it starts and after it ends.
faq:
  - question: What is the difference between a transition and an animation?
    answer: A transition reacts to a change and needs two states. An animation runs by itself from its keyframes, can repeat, and can have as many steps as you like.
  - question: What does animation-fill-mode forwards do?
    answer: It keeps the final keyframe's values after the animation ends. Without it the element snaps back to its underlying style the moment the animation finishes.
  - question: How do I respect reduced motion?
    answer: Wrap the animation in a prefers-reduced-motion query, or disable animations globally in that query. Readers who set it can be made unwell by motion, so it is not a preference to ignore.
  - question: Why does my animation flicker at the start?
    answer: Usually a missing backwards fill. Before the animation begins the element shows its underlying style, which is often not the first keyframe, so it jumps when the animation starts.
---

An animation is the one thing on this track that happens over *time*, which
normally makes it unmeasurable. It is measurable here because the runner can
pause every animation at an exact millisecond and then read the interpolated
values.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  @keyframes slide {
    from { transform: translateX(0px); opacity: 0; }
    to { transform: translateX(200px); opacity: 1; }
  }
  .anim { animation: slide 1000ms linear forwards; }
</style>
<div class="b anim" data-at="0" data-label="at 0ms" data-measure="transform,opacity"></div>
<div class="b anim" data-at="250" data-label="at 250ms" data-measure="transform,opacity"></div>
<div class="b anim" data-at="500" data-label="at 500ms" data-measure="transform,opacity"></div>
<div class="b anim" data-at="750" data-label="at 750ms" data-measure="transform,opacity"></div>
<div class="b anim" data-at="1000" data-label="at 1000ms" data-measure="transform,opacity"></div>
```

```output
element   | property  | value
----------+-----------+---------------------------
at 0ms    | transform | matrix(1, 0, 0, 1, 0, 0)
at 0ms    | opacity   | 0
at 250ms  | transform | matrix(1, 0, 0, 1, 50, 0)
at 250ms  | opacity   | 0.25
at 500ms  | transform | matrix(1, 0, 0, 1, 100, 0)
at 500ms  | opacity   | 0.5
at 750ms  | transform | matrix(1, 0, 0, 1, 150, 0)
at 750ms  | opacity   | 0.75
at 1000ms | transform | matrix(1, 0, 0, 1, 200, 0)
at 1000ms | opacity   | 1
```

Five elements, one animation, five points along it. The translation goes 0,
50, 100, 150, 200 and the opacity goes 0, 0.25, 0.5, 0.75, 1 — a straight line,
because the timing function is `linear`.

This is what makes the "code tested" badge mean something on an animation page.
A claim that an element is halfway across at 500ms is not a description of
intent here; it is a reading.

## The timing function is the shape of the line

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  @keyframes move { from { transform: translateX(0px); } to { transform: translateX(400px); } }
  .linear { animation: move 1000ms linear forwards; }
  .ease-in { animation: move 1000ms ease-in forwards; }
  .ease-out { animation: move 1000ms ease-out forwards; }
  .steps { animation: move 1000ms steps(4) forwards; }
</style>
<div class="b linear" data-at="500" data-label="linear at halfway" data-measure="transform"></div>
<div class="b ease-in" data-at="500" data-label="ease-in at halfway" data-measure="transform"></div>
<div class="b ease-out" data-at="500" data-label="ease-out at halfway" data-measure="transform"></div>
<div class="b steps" data-at="500" data-label="steps(4) at halfway" data-measure="transform"></div>
```

```output
element             | property  | value
--------------------+-----------+-------------------------------
linear at halfway   | transform | matrix(1, 0, 0, 1, 200, 0)
ease-in at halfway  | transform | matrix(1, 0, 0, 1, 126.143, 0)
ease-out at halfway | transform | matrix(1, 0, 0, 1, 273.857, 0)
steps(4) at halfway | transform | matrix(1, 0, 0, 1, 200, 0)
```

All four are halfway through a 400px journey and none of them is at 200px
except the linear one. `ease-in` has covered less than a third, because it
starts slowly; `ease-out` has covered more than two thirds, because it starts
fast. `steps(4)` has jumped to exactly 200px and will sit there until the next
step.

Those numbers are the curve, sampled. An easing function is a mapping from
elapsed time to progress, and the progress is what gets interpolated.

## Fill modes decide what happens outside the duration

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; opacity: 0.1; }
  @keyframes fade { from { opacity: 0.4; } to { opacity: 1; } }
  .none { animation: fade 1000ms linear; }
  .forwards { animation: fade 1000ms linear forwards; }
  .both { animation: fade 1000ms linear both; }
</style>
<div class="b none" data-at="2000" data-label="fill none, after the end" data-measure="opacity,animation-fill-mode"></div>
<div class="b forwards" data-at="2000" data-label="fill forwards, after the end" data-measure="opacity,animation-fill-mode"></div>
<div class="b both" data-at="2000" data-label="fill both, after the end" data-measure="opacity,animation-fill-mode"></div>
```

```output
element                      | property            | value
-----------------------------+---------------------+---------
fill none, after the end     | opacity             | 0.1
fill none, after the end     | animation-fill-mode | none
fill forwards, after the end | opacity             | 1
fill forwards, after the end | animation-fill-mode | forwards
fill both, after the end     | opacity             | 1
fill both, after the end     | animation-fill-mode | both
```

The underlying style says `opacity: 0.1` and the animation runs from 0.4 to 1.
All three are sampled at 2000ms, a second after the animation ended.

With **no fill** the element is back at 0.1: the animation has stopped applying
and the underlying style returns, which is the snap-back everybody has seen.
**forwards** and **both** hold the final keyframe at 1.

## And what happens before it starts

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; opacity: 0.1; }
  @keyframes fade { from { opacity: 0.4; } to { opacity: 1; } }
  .plain { animation: fade 1000ms linear 500ms; }
  .backwards { animation: fade 1000ms linear 500ms backwards; }
</style>
<div class="b plain" data-label="500ms delay, no fill" data-at="250" data-measure="opacity,animation-fill-mode"></div>
<div class="b backwards" data-label="500ms delay, fill backwards" data-at="250" data-measure="opacity,animation-fill-mode"></div>
```

```output
element                     | property            | value
----------------------------+---------------------+----------
500ms delay, no fill        | opacity             | 0.1
500ms delay, no fill        | animation-fill-mode | none
500ms delay, fill backwards | opacity             | 0.4
500ms delay, fill backwards | animation-fill-mode | backwards
```

Both animations have a 500ms delay and both are sampled at 250ms, so both are
still waiting to start.

With no fill mode the waiting element shows the underlying `0.1` and will jump
to `0.4` the instant the animation begins — that jump is the flicker at the
start of a delayed animation. With `backwards` it shows the first keyframe’s
`0.4` throughout the delay and starts without a jump.

`animation-fill-mode: both` is the two together, and is usually what you want.

Note that these two examples are separate pages on purpose. The runner pauses
**every** animation in a document at one time, so a single page cannot honestly
show a sample before the start and a sample after the end at once — and a
measurement that mixed them would be reporting the runner rather than the CSS.

## Reduced motion is a stated preference

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  @keyframes move { from { transform: translateX(0px); } to { transform: translateX(200px); } }
  .guarded { animation: move 1000ms linear forwards; }
  @media (prefers-reduced-motion: reduce) {
    .guarded { animation: none; }
  }
</style>
<div class="b guarded" data-at="500" data-label="guarded animation, motion allowed" data-measure="transform,animation-name"></div>
```

```output
element                           | property       | value
----------------------------------+----------------+---------------------------
guarded animation, motion allowed | transform      | matrix(1, 0, 0, 1, 100, 0)
guarded animation, motion allowed | animation-name | move
```

Headless Chrome reports no reduced-motion preference, so the animation is
running and the measurement catches it halfway at 100px. On a machine where
the reader has asked for reduced motion the `animation-name` would be `none`
and the transform would be the identity matrix.

The runner cannot show you that second case, and the page should not pretend
otherwise — see [testing responsive layouts without a
device](/css/testing-without-a-device/) for the four checks that need a human.
What matters is the shape of the rule: the animation is declared normally and
switched **off** inside the query, so forgetting the query leaves motion on,
which is the failure mode to design against.

## Why it works

An animation is a function from time to computed values, and the browser
evaluates it on every frame. Three things combine to produce a value: the
keyframes supply the values, the timing function maps elapsed time to progress
between them, and the fill mode decides whether the function applies at all
outside the duration.

Separating the fill mode out is what makes the snap-back explicable. During
the animation the animated value **overrides** the underlying style — it sits
in a higher part of the cascade than normal declarations. When the animation
finishes, that override is withdrawn unless a fill mode keeps it, and the
element reverts to what the stylesheet always said. The element was never
"set" to the final value; it was being overridden.

The reduced-motion query is an accessibility requirement rather than a
nicety. Vestibular disorders are common, and large parallax or sliding motion
can cause genuine nausea. The operating system setting exists so that readers
can state it once, and a page that ignores it is unusable for them in a way
that has nothing to do with taste.

One practical note on what to animate. `transform` and `opacity` can be
handled by the compositor; animating `width`, `top` or `margin` forces layout
on every frame, which is the difference between a smooth animation and a janky
one on a cheap phone. That is covered in
[what triggers layout, paint and composite](/css/layout-paint-composite/).

## Common mistakes

**No fill mode.** The element snaps back to its underlying style the instant
the animation ends.

**Animating `width`, `height` or `top`.** Every frame costs a layout. Animate
`transform` instead.

**No `prefers-reduced-motion` guard.** Readers who set it can be made unwell,
and the setting exists precisely so they do not have to ask.

**Assuming the element is "set" to the final keyframe.** It is being
overridden, and the override ends with the animation.

## Practice

**Where is an element at 1500ms through a 1000ms animation that runs twice?**
Predict whether it is at the end, or halfway through the second run.

```html index.html
<style>
  body { margin: 0; }
  .b { width: 100px; height: 40px; }
  @keyframes move { from { transform: translateX(0px); } to { transform: translateX(400px); } }
  .twice { animation: move 1000ms linear 2 forwards; }
  .alternating { animation: move 1000ms linear 2 alternate forwards; }
</style>
<div class="b twice" data-at="1500" data-label="iteration-count 2, at 1500ms" data-measure="transform"></div>
<div class="b alternating" data-at="1500" data-label="the same, alternating" data-measure="transform"></div>
```

```output
element                      | property  | value
-----------------------------+-----------+---------------------------
iteration-count 2, at 1500ms | transform | matrix(1, 0, 0, 1, 200, 0)
the same, alternating        | transform | matrix(1, 0, 0, 1, 200, 0)
```

Halfway through the second run, so 200px — the animation restarted from zero
at 1000ms and is 500ms into the repeat. That is the jump back to the start that
makes a repeating slide look wrong.

The `alternate` version is at 200px too, and it got there travelling the other
way: the second iteration runs backwards from 400px, so at 1500ms it has come
back exactly as far as the first one had gone out. The two values agreeing here
is a coincidence of sampling at the midpoint — at 1250ms they would differ —
and `alternate` is what makes a repeating animation return smoothly instead of
snapping.
