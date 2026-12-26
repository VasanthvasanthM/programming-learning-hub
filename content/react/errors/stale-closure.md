---
title: "A stale closure: my state is always the old value"
description: An effect or a callback keeps seeing the value from an earlier render. Why it happens, the three places it hides, and the two correct fixes.
kind: error
track: react
slug: stale-closure
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A function created in one render captured the state as it was then, and something is still calling that old function. Use the function form of the setter, or add the value to the effect's dependencies so a fresh function replaces the old one.
related:
  - maximum-update-depth-exceeded
faq:
  - question: Why does my interval always see 0?
    answer: It was created once, in the first render, and captured that render's state. Nothing has replaced it, so it still reads the first value.
  - question: What is the fix?
    answer: Either `setCount(c => c + 1)`, which reads the latest value instead of a captured one, or add the value to the dependency array so the effect re-runs.
  - question: Which fix should I pick?
    answer: The function form, when you only need the previous value. The dependency, when the effect genuinely must be rebuilt with the new value.
  - question: Does this produce an error?
    answer: No, and that is the problem. There is no warning. The symptom is a number that will not move, or a handler acting on old data.
  - question: Is this a React bug?
    answer: No. It is ordinary JavaScript closures. React just creates a lot of functions, so it comes up often.
---

A function captured your state as it was when the function was created, and
something is still calling that old function.

There is no error. The symptom is a value that will not change.

:::keypoints
- No warning is printed. Look for a number stuck at its initial value.
- An empty dependency array plus a captured value is the classic shape.
- `setX(prev => ...)` reads the latest value and captures nothing.
- Adding the value to the dependencies rebuilds the function instead.
:::

## The classic shape

Something registered once, holding the first render's value.

```react-dom stale.tsx
import { useEffect, useState } from 'react';

// Stands in for a subscription, an event bus, or a timer.
let registered: (() => void) | null = null;

export default function Counter() {
  const [n, setN] = useState(0);

  useEffect(() => {
    // Registered once. It captured `n` as 0 and keeps it forever.
    registered = () => setN(n + 1);
  }, []);

  return (
    <div>
      <span>n is {n} </span>
      <button id="go" onClick={() => registered?.()}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go', '#go', '#go'];
```

```output
mount: n is 0 go
click #go: n is 1 go
click #go: n is 1 go
click #go: n is 1 go
```

Three clicks, stuck at 1. Every one of them computed `0 + 1`.

## Fix 1: the function form

```react-dom updater.tsx
import { useEffect, useState } from 'react';

let registered: (() => void) | null = null;

export default function Counter() {
  const [n, setN] = useState(0);

  useEffect(() => {
    // Nothing captured, so nothing can go stale.
    registered = () => setN((current) => current + 1);
  }, []);

  return (
    <div>
      <span>n is {n} </span>
      <button id="go" onClick={() => registered?.()}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go', '#go', '#go'];
```

```output
mount: n is 0 go
click #go: n is 1 go
click #go: n is 2 go
click #go: n is 3 go
```

Same three clicks, counting properly.

## Fix 2: the dependency

Re-register whenever the value changes, so the captured copy is always fresh.

```react-dom dependency.tsx
import { useEffect, useState } from 'react';

let registered: (() => void) | null = null;

export default function Counter() {
  const [n, setN] = useState(0);

  useEffect(() => {
    // Re-registered on every change, so `n` is never stale.
    registered = () => setN(n + 1);
  }, [n]);

  return (
    <div>
      <span>n is {n} </span>
      <button id="go" onClick={() => registered?.()}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go', '#go', '#go'];
```

```output
mount: n is 0 go
click #go: n is 1 go
click #go: n is 2 go
click #go: n is 3 go
```

Also correct. It costs a re-registration per change, which matters if the
thing being registered is expensive.

| Fix | Use when | Cost |
| --- | --- | --- |
| `setX(prev => ...)` | The update only needs the previous value | None |
| Add to the dependencies | The effect must be rebuilt with the new value | Re-runs the effect |
| A ref holding the latest value | Neither fits, and you need to read it | Manual, and easy to get wrong |

## Where it hides

| Place | Why |
| --- | --- |
| `setInterval` or `setTimeout` in an effect | Created once, runs many times |
| An event listener added in an effect | Same |
| A subscription callback | Same |
| A promise `.then` from an old render | Captured the state at request time |
| A `useCallback` with missing dependencies | Frozen with the rest of that render |

:::warning
The lint rule for dependency arrays exists for exactly this. It is the only
automated protection, because React prints nothing — a stale closure is a
correct program doing what you literally wrote.
:::

## How to fix it

1. Find the function that is seeing the old value, and ask which render created
   it.
2. If it only needs the previous value, use the function form of the setter.
3. If it needs other state or props too, add them to the dependencies and let
   the effect rebuild.
4. Turn the dependency lint rule on and obey it.

:::tip
"Why is my count always 0 inside setInterval" is this page. The interval is
fine; the function inside it belongs to the first render.
:::
