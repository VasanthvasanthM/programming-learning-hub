---
title: "Too many re-renders"
description: React caught an infinite render loop. The three ways to cause one, how to tell which you have, and why the fix is almost always a missing arrow function.
kind: error
track: react
slug: too-many-re-renders
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Something set state during the render itself, so each render asked for another. Almost always a handler that was called instead of passed — `onClick={save()}` rather than `onClick={save}` — or a `setState` written directly in the component body.
related:
  - maximum-update-depth-exceeded
faq:
  - question: What does the message mean?
    answer: React detected that rendering caused another render, repeatedly, and stopped rather than locking the page up.
  - question: What causes it most often?
    answer: Calling a handler instead of passing it. `onClick={setOpen(true)}` runs during render; `onClick={() => setOpen(true)}` does not.
  - question: Can an effect cause it?
    answer: An effect that sets state it also depends on loops too, but that usually reports "Maximum update depth exceeded" instead, because the loop goes through the effect rather than the render.
  - question: Is setting state during render ever allowed?
    answer: There is one narrow case — adjusting state when a prop changes, guarded by a comparison so it happens once. Everything else belongs in a handler or an effect.
  - question: Why did my component not appear at all?
    answer: The error happens on the first render, so nothing is committed. An empty area with an error in the console is the usual symptom.
---

React stopped a render loop. Something set state **while rendering**, which
asked for another render, which did it again.

:::keypoints
- Look for a setter being **called** where a function was wanted.
- `onClick={save()}` is the cause nine times out of ten.
- The fix is an arrow function: `onClick={() => save()}`.
:::

## Cause 1: a handler that was called

```react-dom called.tsx
import { useState } from 'react';

export default function Panel() {
  const [open, setOpen] = useState(false);

  // setOpen runs NOW, during the render.
  return (
    <button id="open" onClick={setOpen(true) as unknown as () => void}>
      open is {String(open)}
    </button>
  );
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <Panel> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Nothing rendered. The component threw on its first pass.

The fix is one arrow:

```react-dom called-fixed.tsx
import { useState } from 'react';

export default function Panel() {
  const [open, setOpen] = useState(false);

  // Passed, not called.
  return (
    <button id="open" onClick={() => setOpen(true)}>
      open is {String(open)}
    </button>
  );
}

export const clicks = ['#open'];
```

```output
mount: open is false
click #open: open is true
```

## Cause 2: setState in the component body

```react-dom in-body.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  // Not in a handler, not in an effect, and not guarded. Every render sets
  // state, which schedules another render, which sets it again.
  setCount(count + 1);

  return <span>count {count}</span>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <Counter> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Nothing rendered. There is no value of `count` at which this stops asking for
another render.

Compare it with the **guarded** version, which is the one case React permits:

```react-dom guarded.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  // Guarded, so it stops. React allows this narrow case.
  if (count < 5) setCount(count + 1);

  return <span>count {count}</span>;
}

export const clicks: string[] = [];
```

```output
mount: count 5
```

That one renders `count 5` and settles, because the condition eventually fails.
The guard is the entire difference between a legal adjustment and a loop.

Better still, if the value follows from what you already have, do not store it:

```react-dom derived.tsx
export default function Counter() {
  // No state at all. Nothing to set, nothing to loop.
  const count = 5;
  return <span>count {count}</span>;
}

export const clicks: string[] = [];
```

```output
mount: count 5
```

## Cause 3: a new object in a dependency

A setter inside a render-time callback has the same effect.

```react-dom render-callback.tsx
import { useState } from 'react';

export default function List() {
  const [items, setItems] = useState<string[]>([]);

  return (
    <div>
      {/* map runs during render, so this sets state during render. */}
      {['a', 'b'].map((item) => {
        setItems((current) => [...current, item]);
        return <span key={item}>{item}</span>;
      })}
      <span>{items.length} items</span>
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <List> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

## How to tell which one you have

| Symptom | Likely cause |
| --- | --- |
| Nothing renders at all, error on first paint | A setter called in JSX or the body |
| The component renders, then freezes | An effect loop — see *Maximum update depth exceeded* |
| It happens only after a click | A handler that returns a call rather than a function |
| It happens only when a prop changes | State being adjusted during render without a guard |

:::tip
Search the component for `={` followed immediately by `set`. Every genuine
handler is either a bare function name or starts with `() =>`.
:::

## Why it happens

Rendering must be a calculation. React calls your function, compares the
result, and updates the DOM.

Setting state asks for another render. If the ask happens *during* the
calculation, the next render makes the same ask, and so on with no exit. There
is no sequence of renders that settles, because every render is identical in
the respect that matters.

React could let that spin forever and lock the tab. Instead it counts the
consecutive renders a component triggers on itself and throws once the number
is clearly a loop rather than a sequence of legitimate updates.

That is also why the one legal case is legal. Adjusting state during render is
permitted when it is guarded — `if (prop !== lastProp) setLastProp(prop)` runs
once, because the second render no longer satisfies the condition. The guard is
what makes the sequence terminate.

## How to fix it

1. Find every prop that takes a function: `onClick`, `onChange`, `onSubmit`.
2. Check each one is a name or an arrow. If it has `(` after the function name,
   it is being called.
3. Look in the component body for any `set...` call that is not inside a
   handler, an effect, or a guard.
4. If a value is derived from other state, delete the state and compute it.

:::warning
Do not fix this by removing the dependency array from an effect or by wrapping
things in `setTimeout`. Both hide the loop rather than removing it, and turn a
loud error into a slow page.
:::
