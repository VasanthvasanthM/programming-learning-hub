---
title: useMemo vs useCallback
description: One caches what a function returned, the other caches the function. Why useCallback is useMemo with a different shape, and when either changes anything at all.
kind: concept
track: react
slug: usememo-vs-usecallback
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: `useMemo(fn, deps)` keeps the value `fn` returned. `useCallback(fn, deps)` keeps `fn` itself. They are the same mechanism — `useCallback(fn, deps)` is `useMemo(() => fn, deps)` — and neither does anything unless something downstream compares identities.
related:
  - usememo-and-usecallback
  - why-components-re-render
  - ref-vs-state
faq:
  - question: What is the actual difference?
    answer: What gets cached. useMemo stores the return value; useCallback stores the function. useCallback(fn, deps) is exactly useMemo(() => fn, deps).
  - question: Should I wrap every function in useCallback?
    answer: No. It only matters when the function is a dependency of an effect or a prop of a memo component. Otherwise it adds a comparison and saves nothing.
  - question: Does useMemo guarantee the value is kept?
    answer: No. React may discard a memoised value, so it is a performance hint and never a correctness guarantee. Never put a side effect in one.
  - question: Why does my memo component still re-render?
    answer: Almost always because one prop is a new object, array or function on every render. memo does a shallow compare, and those are never equal.
  - question: Does the React Compiler replace these?
    answer: Largely, yes. It inserts the memoisation for you, which is why hand-written useMemo is becoming rarer rather than more common.
---

They cache different things.

```react-dom what-each-caches.tsx
import { useCallback, useMemo } from 'react';

export default function App() {
  // The function runs, and what it RETURNED is kept.
  const value = useMemo(() => ({ total: 42 }), []);

  // The function does not run. The FUNCTION is kept.
  const fn = useCallback(() => ({ total: 42 }), []);

  console.log('useMemo gave    ', typeof value, JSON.stringify(value));
  console.log('useCallback gave', typeof fn, JSON.stringify(fn()));

  return <span>see the console</span>;
}

export const clicks: string[] = [];
export const strictMode = false;
```

```output
mount: see the console
--- console ---
useMemo gave     object {"total":42}
useCallback gave function {"total":42}
```

`useMemo` called the function for you. `useCallback` handed it back so you can
call it yourself.

**The short version**

| | `useMemo` | `useCallback` |
| --- | --- | --- |
| Caches | The **return value** | The **function** |
| Calls your function | Yes, during render | No |
| Typical use | An expensive calculation | A prop for a `memo` child |
| Equivalent to | — | `useMemo(() => fn, deps)` |

:::tip
`useCallback(fn, deps)` is `useMemo(() => fn, deps)`. There is one feature
here, not two.
:::

## They really are the same thing

```react-dom equivalent.tsx
import { useCallback, useMemo, useRef, useState } from 'react';

export default function App() {
  const [renders, force] = useState(0);

  function handler() {
    return 'hello';
  }

  const viaCallback = useCallback(handler, []);
  const viaMemo = useMemo(() => handler, []);

  // A control: the function as written, new on every render.
  const first = useRef({ handler });

  console.log('render', renders);
  console.log('  useCallback === useMemo:', viaCallback === viaMemo);
  console.log('  still the first handler:', viaCallback === first.current.handler);
  console.log('  the raw function is new:', handler !== first.current.handler);

  return (
    <button id="go" onClick={() => force((n) => n + 1)}>
      re-render
    </button>
  );
}

export const clicks = ['#go'];
export const strictMode = false;
```

```output
mount: re-render
click #go: re-render
--- console ---
render 0
  useCallback === useMemo: true
  still the first handler: true
  the raw function is new: false
render 1
  useCallback === useMemo: true
  still the first handler: true
  the raw function is new: true
```

Both hooks returned the same thing: the `handler` from the first render.

The third line is the control. On render 0 it says `false`, because that is
the render the comparison was captured in — the function really is the same
one. On render 1 it says `true`, which is the proof that this check can tell
the difference, and therefore that the two `true`s above it mean something.

## When useCallback changes anything

Only when something compares the function. The usual something is `memo`.

```react-dom memo-child.tsx
import { memo, useCallback, useState } from 'react';

const Child = memo(function Child({ label }: { label: string; onDo: () => void }) {
  console.log('rendered:', label);
  return <span> {label} </span>;
});

export default function App() {
  const [, force] = useState(0);

  // New on every render.
  const inline = () => {};

  // The same function on every render.
  const stable = useCallback(() => {}, []);

  return (
    <div>
      <button id="go" onClick={() => force((n) => n + 1)}>
        re-render
      </button>
      <Child label="inline" onDo={inline} />
      <Child label="useCallback" onDo={stable} />
    </div>
  );
}

export const clicks = ['#go', '#go'];
export const strictMode = false;
```

```output
mount: re-render inline  useCallback
click #go: re-render inline  useCallback
click #go: re-render inline  useCallback
--- console ---
rendered: inline
rendered: useCallback
rendered: inline
rendered: inline
```

Two children, two clicks, and only one of them kept re-rendering. `memo`
compares props shallowly, and a function written in the body is never equal to
the one before it.

## When it changes nothing

Take `memo` away and the same `useCallback` buys you nothing at all.

```react-dom no-memo.tsx
import { useCallback, useState } from 'react';

function Child({ label }: { label: string; onDo: () => void }) {
  console.log('rendered:', label);
  return <span> {label} </span>;
}

export default function App() {
  const [, force] = useState(0);
  const inline = () => {};
  const stable = useCallback(() => {}, []);

  return (
    <div>
      <button id="go" onClick={() => force((n) => n + 1)}>
        re-render
      </button>
      <Child label="inline" onDo={inline} />
      <Child label="useCallback" onDo={stable} />
    </div>
  );
}

export const clicks = ['#go'];
export const strictMode = false;
```

```output
mount: re-render inline  useCallback
click #go: re-render inline  useCallback
--- console ---
rendered: inline
rendered: useCallback
rendered: inline
rendered: useCallback
```

Both re-rendered. A parent re-rendering re-renders its children regardless of
whether their props changed — props are not what triggers a render. Without
`memo` on the child, `useCallback` is pure cost.

:::warning
This is the most common wasted optimisation in React code: `useCallback` on a
handler passed to a plain `<button>` or an unmemoised child. It adds a
dependency array to maintain and changes nothing.
:::

## The other half: a dependency array

The second real use is an effect that depends on a function.

```react-dom effect-dependency.tsx
import { useCallback, useEffect, useState } from 'react';

export default function App() {
  const [runs, setRuns] = useState(0);
  const [, force] = useState(0);

  // Stable, so the effect below does not re-run on every render.
  const load = useCallback(() => 'data', []);

  useEffect(() => {
    load();
    setRuns((n) => n + 1);
  }, [load]);

  return (
    <div>
      <button id="go" onClick={() => force((n) => n + 1)}>
        re-render
      </button>
      <span> effect ran {runs} times</span>
    </div>
  );
}

export const clicks = ['#go', '#go'];
export const strictMode = false;
```

```output
mount: re-render effect ran 0 times
click #go: re-render effect ran 1 times
click #go: re-render effect ran 1 times
```

Three renders, one effect run. Had `load` been written inline, the array would
have held a new function each time and the effect would have run on every
render — which is the most common cause of an effect that will not settle.

## What each one costs

Neither is free. Both store a value, store the dependency array, and compare
the arrays on every render.

| | Cost | Pays off when |
| --- | --- | --- |
| `useMemo` | A comparison plus memory | The calculation is genuinely slow |
| `useCallback` | A comparison plus memory | A `memo` child or a dependency array reads it |

A `useMemo` around `items.length` or a sum over ten rows costs more than it
saves. The calculation has to be expensive — parsing, sorting thousands of
rows, building a large index — before the comparison is the cheaper half.

:::note
`useMemo` is a hint, not a promise. React is allowed to throw a memoised value
away and recompute it, so code that depends on it running exactly once is
already broken. Side effects belong in effects.
:::

## Choosing

| You have | Use |
| --- | --- |
| A slow calculation whose inputs rarely change | `useMemo` |
| An object or array passed to a `memo` child | `useMemo` |
| A function passed to a `memo` child | `useCallback` |
| A function in an effect's dependency array | `useCallback` |
| A handler on a plain DOM element | Neither |
| A cheap calculation | Neither |

:::keypoints
- `useMemo` keeps a return value; `useCallback` keeps a function.
- `useCallback(fn, deps)` is `useMemo(() => fn, deps)`.
- Neither matters unless something compares identity — `memo`, or a dependency array.
- Without `memo` on the child, `useCallback` on its prop changes nothing.
- A memoised value can be discarded, so never rely on one for correctness.
:::
