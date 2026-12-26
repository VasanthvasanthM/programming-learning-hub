---
title: useEffect vs useLayoutEffect
description: Both run after React updates the DOM. One runs before the browser paints and blocks it; the other runs after. Which to use, and the one case that needs the blocking one.
kind: concept
track: react
slug: useeffect-vs-uselayouteffect
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Both run after React has changed the DOM. `useLayoutEffect` runs first and the browser waits for it, so a state change inside it is painted in the same frame. `useEffect` runs after the paint. Use `useEffect` unless the user would see a wrong position first.
related:
  - use-layout-effect
  - use-effect
  - you-might-not-need-an-effect
faq:
  - question: Which should I use by default?
    answer: useEffect. It does not block painting, so it cannot make the page feel slow. Reach for the layout one only when a measurement must happen before the user sees anything.
  - question: What does "blocks the paint" mean?
    answer: The browser has the new DOM but has not drawn it yet. A layout effect runs in that gap, so anything it changes is drawn in the same frame, with no flicker.
  - question: Can both read the DOM?
    answer: Yes. Both run after React has committed the changes, so refs point at real nodes and measurements work in either.
  - question: Does useLayoutEffect run on the server?
    answer: No, and React 19 skips it silently rather than warning. Anything it was going to position is unpositioned in the server HTML.
  - question: Does useLayoutEffect make things slower?
    answer: It can. The browser cannot paint until it returns, so slow work inside one delays the frame — which is exactly the jank it is meant to prevent.
---

Both run after React has updated the DOM. The difference is what the browser
is allowed to do in between.

```text
React changes the DOM
  -> useLayoutEffect runs   (the browser is still waiting)
  -> the browser paints
  -> useEffect runs
```

The order is observable:

```react-dom order.tsx
import { useEffect, useLayoutEffect } from 'react';

export default function App() {
  useEffect(() => {
    console.log('3 - useEffect');
  }, []);

  useLayoutEffect(() => {
    console.log('2 - useLayoutEffect');
  }, []);

  console.log('1 - render');

  return <span>see the console</span>;
}

export const clicks: string[] = [];
export const strictMode = false;
```

```output
mount: see the console
--- console ---
1 - render
2 - useLayoutEffect
3 - useEffect
```

Note that `useLayoutEffect` was written second and ran first. The order in
your file does not matter; the phase does.

**The short version**

| | `useEffect` | `useLayoutEffect` |
| --- | --- | --- |
| Runs | **After** the paint | **Before** the paint |
| Blocks painting | No | **Yes** |
| Can read the DOM | Yes | Yes |
| Runs on the server | No | No |
| Default choice | **Yes** | Only for measurements |

:::tip
Use `useEffect`. If the user sees a flash of the wrong layout, change that one
to `useLayoutEffect`. That is the entire decision procedure.
:::

## Both can measure

A common misreading is that only the layout one can read the DOM. Both run
after React commits, so both see real nodes.

```react-dom both-measure.tsx
import { useEffect, useLayoutEffect, useRef } from 'react';

export default function App() {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    console.log('layout effect sees a node:', box.current !== null);
    console.log('  tag:', box.current?.tagName);
  }, []);

  useEffect(() => {
    console.log('effect sees a node:      ', box.current !== null);
    console.log('  tag:', box.current?.tagName);
  }, []);

  return <div ref={box}>measured</div>;
}

export const clicks: string[] = [];
export const strictMode = false;
```

```output
mount: measured
--- console ---
layout effect sees a node: true
  tag: DIV
effect sees a node:       true
  tag: DIV
```

Identical access. The difference is not *whether* you can measure, it is
whether the user has already seen the unmeasured version.

## The case that needs the blocking one

Measure, then immediately position. With `useEffect`, the sequence is: paint
at the wrong place, measure, re-render, paint again. The user can see the first
one.

```react-dom measure-then-place.tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function Tooltip() {
  const box = useRef<HTMLSpanElement>(null);
  const [measured, setMeasured] = useState(false);

  console.log('render, measured =', measured);

  // Measures and sets state. The browser is still waiting.
  useLayoutEffect(() => {
    const width = box.current?.getBoundingClientRect().width ?? 0;
    console.log('layout effect, width > 0:', width > 0);
    setMeasured(true);
  }, []);

  useEffect(() => {
    console.log('effect');
  }, []);

  return (
    <div>
      <span ref={box}>some text</span>
      <span> measured: {measured ? 'yes' : 'not yet'}</span>
    </div>
  );
}

export const clicks: string[] = [];
export const strictMode = false;
```

```output
mount: some text measured: yes
--- console ---
render, measured = false
layout effect, width > 0: true
effect
render, measured = true
```

The layout effect measured a real node and asked for a second render, which is
the pattern: measure, then render using the measurement.

:::note
**What this page cannot show you.** Look at where `effect` appears in that
output — before the second render, not after it. The ordering of a passive
effect against a re-render queued from the commit phase is not the guarantee
this page is about, and this harness is not the place to read it from.

What `useLayoutEffect` actually guarantees is about **painting**: the browser
does not draw a frame between the layout effect and the render it causes. A
paint does not appear in a DOM dump at all, so that guarantee is not asserted
anywhere on this page. It comes from React's documented semantics, and you can
see it for yourself by putting a slow loop in a layout effect in a real
browser.

The two claims this output does support are the ones above: both hooks can
measure, and `useLayoutEffect` runs before `useEffect`.
:::

## Neither runs on the server

```react on-the-server.tsx
import { useEffect, useLayoutEffect } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function Measured() {
  useLayoutEffect(() => {
    console.log('layout effect ran');
  }, []);

  useEffect(() => {
    console.log('effect ran');
  }, []);

  return <span>rendered</span>;
}

console.log('markup:', renderToStaticMarkup(<Measured />));
console.log('neither log above appeared, because neither effect ran');
```

```output
markup: <span>rendered</span>
neither log above appeared, because neither effect ran
```

The markup is produced and no effect runs, which matters for a layout effect
specifically: if it is the thing that positions an element, the server sends
HTML with the element unpositioned.

## Which to use

| You are doing | Use |
| --- | --- |
| Fetching data | `useEffect` |
| Subscribing to something | `useEffect` |
| Setting up a timer | `useEffect` |
| Logging or analytics | `useEffect` |
| Measuring an element and positioning from it | `useLayoutEffect` |
| Reading scroll position before the user sees a jump | `useLayoutEffect` |
| Synchronously setting state from a measurement | `useLayoutEffect` |

:::warning
Heavy work in a `useLayoutEffect` delays the frame for everyone, including the
part of the screen that was fine. If a layout effect has grown past a
measurement and a `setState`, it is in the wrong hook.
:::

:::keypoints
- Both run after React changes the DOM; only the layout one runs before the paint.
- `useLayoutEffect` always runs before `useEffect`, whatever the order in your file.
- Both can read refs and measure nodes.
- Neither runs during server rendering.
- Default to `useEffect`; switch only to stop a visible flash.
:::
