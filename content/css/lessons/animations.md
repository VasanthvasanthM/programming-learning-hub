---
title: Keyframe animations, measured mid-flight
description: An animation paused at an exact millisecond, so the interpolated value can be checked rather than described. Fill modes, timing curves and reduced motion.
kind: lesson
track: css
block: I · Visual
order: 56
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

An animation happens over *time*, which normally makes it unmeasurable. It is
measurable here. The runner pauses every animation at an exact millisecond and
reads the interpolated value.

On this page you will learn:

- what the eight animation longhands do, measured mid-flight
- how a timing function changes where an element is at the halfway point
- what fill modes decide, before the start and after the end
- why `prefers-reduced-motion` is a requirement rather than a nicety

:::syntax
```css
@keyframes slide {
  from { transform: translateX(0); opacity: 0; }
  to   { transform: translateX(200px); opacity: 1; }
}

.thing { animation: slide 1000ms linear 500ms 2 alternate both; }
/*                  name  duration curve delay count direction fill */
```

Unlike a transition, this runs on its own. That is why it needs a fill mode.
:::

| | Transition | Animation |
| --- | --- | --- |
| Starts | when a property changes | by itself |
| Needs two states | yes | no — the keyframes carry the values |
| Can repeat | no | yes, `animation-iteration-count` |
| Steps | two | as many keyframes as you like |
| Can run backwards | only by changing back | yes, `animation-direction: alternate` |
| Needs a fill mode | no | **yes**, or it snaps back the instant it ends |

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

Five elements, one animation, five points along it. The translation goes 0, 50,
100, 150, 200. The opacity goes 0, 0.25, 0.5, 0.75, 1.

That is a straight line, because the timing function is `linear`.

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

All four are halfway through a 400px journey. Only the linear one is at 200px.

`ease-in` has covered less than a third, because it starts slowly. `ease-out`
has covered more than two thirds, because it starts fast. `steps(4)` jumped
straight to 200px and sits there until the next step.

An easing function maps elapsed time to progress. The progress is what gets
interpolated.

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

The underlying style says `opacity: 0.1`. The animation runs from 0.4 to 1, and
all three are sampled a second after it ended.

With **no fill** the element is back at 0.1. The animation stopped applying and
the underlying style returned — the snap-back everybody has seen. **forwards**
and **both** hold the final keyframe at 1.

**And what happens before it starts.**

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

Both have a 500ms delay and are sampled at 250ms. Both are still waiting to
start.

With no fill mode the waiting element shows the underlying `0.1`. It jumps to
`0.4` the instant the animation begins, and that jump is the flicker.
`backwards` shows the first keyframe’s `0.4` throughout the delay instead.

`animation-fill-mode: both` is the two together, and usually what you want.

**The fill modes and the directions.**

| `animation-fill-mode` | Before it starts (during the delay) | After it ends |
| --- | --- | --- |
| `none` (default) | the underlying style — the flicker | the underlying style — the snap-back |
| `backwards` | the **first** keyframe | the underlying style |
| `forwards` | the underlying style | the **last** keyframe |
| `both` | the first keyframe | the last keyframe — usually what you want |

| `animation-direction` | Each iteration runs |
| --- | --- |
| `normal` (default) | forwards, restarting from the beginning — the jump back |
| `reverse` | backwards, every time |
| `alternate` | forwards, then backwards, then forwards | 
| `alternate-reverse` | backwards, then forwards |

## Reduced motion is a stated preference

```css
.slide { animation: move 1000ms linear forwards; }

@media (prefers-reduced-motion: reduce) {
  .slide { animation: none; }
}
```

Headless Chrome reports no preference, so there is nothing honest to measure
here. A guarded animation and an unguarded one read the same.

What matters is the shape. The animation is declared normally and switched
**off** inside the query. A forgotten query then leaves motion on, which is the
failure mode to design against.

The four checks that still need a human are in [testing responsive layouts
without a device](/css/testing-without-a-device/).

## Why it works

An animation is a function from time to computed values, evaluated on every
frame. Three things combine to produce a value:

- the **keyframes** supply the values
- the **timing function** maps elapsed time to progress between them
- the **fill mode** decides whether the function applies outside the duration

The fill mode is what makes the snap-back explicable. During the animation the
animated value **overrides** the underlying style. It sits in a higher part of
the cascade than any normal declaration.

When the animation ends that override is withdrawn, unless a fill mode keeps
it. The element was never *set* to the final value; it was being overridden.

Reduced motion is an accessibility requirement, not a nicety. Vestibular
disorders are common, and large sliding or parallax motion can cause genuine
nausea. The system setting exists so a reader states it once.

What you animate matters too. `transform` and `opacity` can be handled by the
compositor. `width`, `top` and `margin` force layout on every frame. That is
smooth against janky on a cheap phone. See [what triggers layout, paint and
composite](/css/layout-paint-composite/).

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No fill mode | The element snaps back to its underlying style the instant the animation ends, and flickers at the start of a delayed one | `animation-fill-mode: both` |
| Animating `width`, `height`, `top` or `margin` | Every frame costs a layout, which is the difference between smooth and janky on a cheap phone | `transform` and `opacity` are handled by the compositor |
| No `prefers-reduced-motion` guard | Readers with vestibular disorders can be made genuinely unwell, and the system setting exists so they do not have to ask | Declare the animation normally and switch it **off** inside the query, so forgetting the query leaves motion on rather than off |
| Assuming the element is "set" to the final keyframe | It is being overridden, and the override ends with the animation | A fill mode keeps the override; nothing else does |
| A repeating slide that jumps back to the start | `animation-direction: normal` restarts every iteration from the beginning | `alternate` returns smoothly instead of snapping |
| Reaching for an animation where a transition would do | An animation runs whether or not anything changed, so it needs fill modes and a trigger of its own | A transition reacts to the change you already have |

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

Halfway through the second run, so 200px. The animation restarted from zero at
1000ms and is 500ms into the repeat. That jump back is what makes a repeating
slide look wrong.

The `alternate` version reached 200px travelling the other way, because its
second iteration runs backwards from 400px. The two agreeing here is a
coincidence of sampling at the midpoint; at 1250ms they would differ.

:::keypoints
- An animation is a function from time to computed values: the keyframes supply the values, the timing function maps time to progress, the fill mode decides whether it applies outside the duration.
- An animated value **overrides** the underlying style, and the override is withdrawn when the animation ends.
- `animation-fill-mode: both` holds the first keyframe during the delay and the last one afterwards.
- Halfway through a 400px journey: `linear` is at 200px, `ease-in` at 126px, `ease-out` at 274px.
- `animation-direction: alternate` makes a repeating animation return smoothly instead of jumping back.
- Guard motion with `prefers-reduced-motion`, turning the animation off inside the query so a forgotten query fails safe.
- `transform` and `opacity` animate on the compositor. Everything else costs paint or layout every frame.
:::
