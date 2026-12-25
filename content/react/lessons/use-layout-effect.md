---
title: useLayoutEffect
description: The one effect that runs before the browser paints. When that matters, what it costs, and why almost every effect should not be this one.
kind: lesson
track: react
block: C · Hooks in depth
order: 18
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `useLayoutEffect` runs after the DOM is updated but **before** the browser paints, so a change it makes is never visible as a flicker. It blocks painting, so use it only when you must measure or adjust layout before the user sees it.
faq:
  - question: What is the difference from useEffect?
    answer: Timing. `useLayoutEffect` runs before the browser paints and blocks it; `useEffect` runs after, so the user may briefly see the state before it.
  - question: When do I actually need it?
    answer: When you measure an element and immediately change layout from the measurement — positioning a tooltip, matching a height, restoring a scroll position.
  - question: Why is it discouraged?
    answer: It blocks painting. Slow work inside one delays the frame for everyone, which is why `useEffect` is the default.
  - question: Does it work in server rendering?
    answer: No. There is no layout on the server, so React warns. Use `useEffect`, or render the adjusted state on the server.
  - question: How do I decide?
    answer: If the user could see the intermediate state and it would look wrong, use layout. Otherwise use `useEffect`.
---

Both effects run after React updates the DOM. The difference is **the paint**.

```text
render  ->  DOM updated  ->  useLayoutEffect  ->  paint  ->  useEffect
```

So a change made in `useLayoutEffect` is never seen. A change made in
`useEffect` may be seen for one frame.

:::syntax
```javascript
useLayoutEffect(() => {
  const height = ref.current.getBoundingClientRect().height;
  setHeight(height);          // applied before anything is painted
}, []);
```
:::

On this page you will learn:

- the exact order the two effects run in
- when the difference is visible to a user
- what it costs
- why `useEffect` is still the right default

## The order

```react-dom order.tsx
import { useEffect, useLayoutEffect, useState } from 'react';

export default function Order() {
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((current) => [...current, what]);

  console.log('1. render');

  useLayoutEffect(() => {
    console.log('2. useLayoutEffect');
  }, []);

  useEffect(() => {
    console.log('3. useEffect');
  }, []);

  return (
    <button id="noop" onClick={() => add('clicked')}>
      log {log.length}
    </button>
  );
}

export const steps = [{ wait: 20 }];
```

```output
mount: log 0
after waiting 20ms: log 0
--- console ---
1. render
1. render
2. useLayoutEffect
3. useEffect
2. useLayoutEffect
3. useEffect
```

Render, then layout effect, then effect. Always that order, and the paint sits
between the last two.

:::warning
The harness cannot show you the paint itself — it reads the DOM, not the
screen. What it can show is the **order**, which is the part you can reason
about. The flicker is a consequence of that order, not a separate fact.
:::

## Measuring, then adjusting

This is the case that justifies it.

```react-dom measure.tsx
import { useLayoutEffect, useRef, useState } from 'react';

export default function Tooltip() {
  const boxRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);

  // Measure the real element, then set state from the measurement.
  useLayoutEffect(() => {
    const node = boxRef.current;
    if (node) setWidth(Math.round(node.getBoundingClientRect().width));
  }, []);

  return (
    <div>
      <span ref={boxRef} style={{ display: 'inline-block', width: '120px' }}>
        box
      </span>
      <span> measured {width > 0 ? 'yes' : 'not yet'}</span>
    </div>
  );
}

export const steps = [{ wait: 20 }];
```

```output
mount: box measured yes
after waiting 20ms: box measured yes
```

The measurement happened and the state was set before the browser painted, so
the reader never saw `not yet`.

With `useEffect`, the same component paints once with `not yet` and then again
with the measurement — one frame of visibly wrong layout.

## The cost

Everything inside a layout effect delays the frame.

```react-dom cost.tsx
import { useEffect, useLayoutEffect } from 'react';

export default function Both() {
  useLayoutEffect(() => {
    // This blocks painting. Keep it to measuring and adjusting.
    let total = 0;
    for (let i = 0; i < 200000; i += 1) total += i;
    console.log('layout effect finished, sum =', total);
  }, []);

  useEffect(() => {
    // This does not block painting.
    console.log('effect ran after the paint');
  }, []);

  return <span>done</span>;
}

export const steps = [{ wait: 20 }];
```

```output
mount: done
after waiting 20ms: done
--- console ---
layout effect finished, sum = 19999900000
effect ran after the paint
layout effect finished, sum = 19999900000
effect ran after the paint
```

The sum is printed so the loop cannot be optimised away: the work really
happened, and it happened **before** the line below it.

No timing is asserted here on purpose. How long 200,000 additions take is a
fact about this machine, not about React. What is reproducible is the order,
and the order is what tells you the paint waited.

| | `useEffect` | `useLayoutEffect` |
| --- | --- | --- |
| Runs | After paint | Before paint |
| Blocks painting | No | **Yes** |
| User can see the state before it | Yes, for a frame | No |
| Works in server rendering | Yes | No — React warns |
| Use for | Almost everything | Measuring, then adjusting layout |

## When to reach for it

| Task | Hook |
| --- | --- |
| Fetching data | `useEffect` |
| A subscription or timer | `useEffect` |
| Logging or analytics | `useEffect` |
| Positioning a tooltip from a measured rect | `useLayoutEffect` |
| Matching one element's height to another's | `useLayoutEffect` |
| Restoring a saved scroll position | `useLayoutEffect` |
| Focusing an input on mount | Either — a frame of no focus is invisible |

:::tip
The test is simple. If the user could see the intermediate state and it would
look wrong, use layout. If they could not, or it would not, use `useEffect`.
:::

## Why it works

React commits in phases, and the browser paints between two of them.

When React finishes updating the DOM it runs every layout effect
**synchronously**, before yielding back to the browser. Only then does the
browser get its chance to paint. So anything a layout effect changes — state,
a style, a scroll position — is already applied in the frame the user first
sees.

Ordinary effects are deliberately deferred past that point. React hands control
back, the browser paints, and the effects run after. That is what makes them
cheap: slow work in one cannot delay a frame.

Which is also the whole cost argument. A layout effect is on the critical path
by design. Measuring is fast and worth it; fetching in one delays the first
paint of the page by the length of a network request.

The server-rendering warning is the same fact again. There is no layout on a
server and nothing to paint, so a hook defined by its relationship to painting
has no meaning there.

## Common mistakes

- **Using it everywhere "to be safe".** Every one delays the paint.
- **Fetching in one.** The frame waits for the network.
- **Using it in server-rendered code.** React warns; move the work to
  `useEffect` or render the final state.
- **Measuring in `useEffect` and wondering about the flicker.** That flicker is
  exactly the difference between the two.
- **Reading layout and writing it in a loop.** Each read after a write forces
  the browser to recalculate; batch the reads, then the writes.

:::keypoints
- Order: render, DOM update, layout effect, paint, effect.
- A layout effect's change is never visible as a flicker.
- It blocks painting, so keep it small.
- Default to `useEffect`; reach for layout only to measure and adjust.
:::

## Practice

<details><summary>Which of these two needs a layout effect, and which does not?</summary>

```react-dom which.tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function Panel() {
  const ref = useRef<HTMLSpanElement>(null);
  const [height, setHeight] = useState(0);
  const [views, setViews] = useState(0);

  // A: measure, then change layout from the measurement.
  useLayoutEffect(() => {
    const node = ref.current;
    if (node) setHeight(Math.round(node.getBoundingClientRect().height));
    console.log('A: measured before the paint');
  }, []);

  // B: record that the panel was seen. Nothing on screen depends on it.
  useEffect(() => {
    setViews((n) => n + 1);
    console.log('B: recorded after the paint');
  }, []);

  return (
    <div>
      <span ref={ref} style={{ display: 'inline-block', height: '24px' }}>
        panel
      </span>
      <span>
        {' '}
        height set {height > 0 ? 'yes' : 'no'}, views {views}
      </span>
    </div>
  );
}

export const steps = [{ wait: 20 }];
```

```output
mount: panel height set yes, views 2
after waiting 20ms: panel height set yes, views 2
--- console ---
A: measured before the paint
B: recorded after the paint
A: measured before the paint
B: recorded after the paint
```

**A needs it.** The height is read from the DOM and then used to lay the panel
out. If that ran after the paint, the reader would see the unadjusted layout
for a frame and then a jump.

**B does not.** Recording a view changes nothing the user looks at, so there is
no frame in which the difference is visible. Making it a layout effect would
delay the paint for no benefit at all.

Note the order in the console: A before B, every time, with the paint in
between.

The question is never "is this important". It is "would the user see the
intermediate state, and would it look wrong".

</details>
