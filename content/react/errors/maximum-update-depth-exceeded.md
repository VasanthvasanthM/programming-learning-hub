---
title: "Maximum update depth exceeded"
description: An effect is setting state it also depends on, so each run triggers the next. How to spot the loop, and the four shapes it usually takes.
kind: error
track: react
slug: maximum-update-depth-exceeded
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: An update is triggering another update, forever. Almost always an effect that sets state listed in its own dependency array, or a dependency that is a new object on every render. Remove the dependency, or stop setting it.
related:
  - too-many-re-renders
  - stale-closure
faq:
  - question: How is this different from "Too many re-renders"?
    answer: That one is set during the render itself. This one is a loop through an effect — the component renders, the effect runs, it sets state, and round again.
  - question: What causes it most often?
    answer: `useEffect(() => setX(...), [x])`. The effect changes the thing it is watching, so it is guaranteed to run again.
  - question: Why does an object dependency cause it?
    answer: A new object each render is never equal to the last, so the effect runs every render. If that effect sets state, the loop never ends.
  - question: Can a handler cause it?
    answer: Yes, if it sets state in a way that re-triggers itself — a scroll or resize handler that changes layout, for example.
  - question: Is removing the dependency array a fix?
    answer: No. With no array the effect runs after every render, which makes the loop worse rather than better.
---

Something keeps triggering another update. React counts the consecutive
updates and stops once it is clearly a loop.

:::keypoints
- Look for an effect that sets state named in its own dependencies.
- Or a dependency that is a new object or array each render.
- Removing the dependency array makes it worse, not better.
- If the value can be computed during render, it should not be state.
:::

## Shape 1: the effect sets its own dependency

```react-dom self-feeding.tsx
import { useEffect, useState } from 'react';

// A hard cap, so the loop stops once React has already complained. Without
// one, how far the count gets depends on how fast the machine is, which is
// not a fact about React and not reproducible.
const LIMIT = 60;
let updates = 0;

export default function Counter() {
  const [count, setCount] = useState(0);

  // Watches `count`, and changes `count`. Guaranteed to run again.
  useEffect(() => {
    if (updates >= LIMIT) return;
    updates += 1;
    setCount((current) => current + 1);
  }, [count]);

  // The number it reached is deliberately not shown: it is not the point.
  return <span>the effect fed itself until React stopped it</span>;
}

export const steps = [{ wait: 80 }];
```

```output
mount: the effect fed itself until React stopped it
after waiting 80ms: the effect fed itself until React stopped it
--- console ---
error: Maximum update depth exceeded. This can happen when a component calls setState inside useEffect, but useEffect either doesn't have a dependency array, or one of the dependencies changes on every render.
```

The fix depends on what you meant. If the value follows from something else,
compute it during render and keep no state at all:

```react-dom derived-instead.tsx
import { useState } from 'react';

export default function Counter() {
  const [items] = useState(['a', 'b', 'c']);

  // No state, no effect, no loop.
  const count = items.length;

  return <span>count {count}</span>;
}

export const steps = [{ wait: 60 }];
```

```output
mount: count 3
after waiting 60ms: count 3
```

## Shape 2: an object in the dependencies

```react-dom object-dep.tsx
import { useEffect, useState } from 'react';

const LIMIT = 60;
let updates = 0;

export default function Report() {
  const [, setTotal] = useState(0);

  // A new object on every render.
  const options = { includeTax: true };

  // So this effect runs on every render, and sets state each time.
  useEffect(() => {
    if (updates >= LIMIT) return;
    updates += 1;
    setTotal((current) => current + 1);
  }, [options]);

  return <span>a new object each render re-runs the effect every render</span>;
}

export const steps = [{ wait: 80 }];
```

```output
mount: a new object each render re-runs the effect every render
after waiting 80ms: a new object each render re-runs the effect every render
--- console ---
error: Maximum update depth exceeded. This can happen when a component calls setState inside useEffect, but useEffect either doesn't have a dependency array, or one of the dependencies changes on every render.
```

Depend on the value, not the container:

```react-dom object-dep-fixed.tsx
import { useEffect, useState } from 'react';

export default function Report() {
  const [total, setTotal] = useState(0);
  const includeTax = true;

  // A boolean, so === can succeed and the effect settles after one run.
  useEffect(() => {
    setTotal((current) => current + 1);
  }, [includeTax]);

  return <span>total {total}</span>;
}

export const steps = [{ wait: 80 }];
```

```output
mount: total 0
after waiting 80ms: total 2
```

| Shape | Looks like | Fix |
| --- | --- | --- |
| Effect sets its own dependency | `useEffect(() => setX(y), [x])` | Derive it, or drop the dependency |
| Object or array dependency | `}, [options])` | Depend on primitives |
| Function dependency | `}, [handler])` | `useCallback`, or move it inside |
| No dependency array at all | `useEffect(() => setX(...))` | Add one |

:::warning
Deleting the dependency array is the commonest wrong fix. With no array the
effect runs after **every** render, so an effect that sets state loops
immediately.
:::

## How to find it

1. Find every effect in the component named in the error.
2. For each, list what it sets and what it depends on. An overlap is the loop.
3. Check the dependency array for objects, arrays and functions. Those re-run
   the effect every render whether or not anything changed.
4. Ask whether the state is needed at all. A value computed from other state
   should be a variable.

:::tip
The lint rule for dependency arrays will not catch this. It checks that your
dependencies are *complete*, not that the effect does not feed itself.
:::
