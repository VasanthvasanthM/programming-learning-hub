---
title: "React has detected a change in the order of Hooks"
description: The hook count changed between renders. How to read the table React prints, and the early return that causes this more often than anything else.
kind: error
track: react
slug: hooks-order-changed
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Your component called a different number of hooks than last time. React matches hooks by position, so the list must be identical on every render. The usual cause is an early return above a hook, or a hook inside a condition.
related:
  - invalid-hook-call
faq:
  - question: How do I read the table React prints?
    answer: Two columns, previous render against the next one, numbered by position. The marked row is the first call that differs, and that is the hook that moved.
  - question: Why does React care about order?
    answer: It stores hook values in a list and matches them by position, not by name. A different order means a hook reads another hook's stored value.
  - question: What causes it most often?
    answer: An early return placed above a hook. The first render returns early and runs fewer hooks; a later render gets past it and runs more.
  - question: Can I put a condition inside a hook?
    answer: Yes. The condition may go inside the effect body or the reducer. What may not be conditional is the hook call itself.
  - question: How do I return early then?
    answer: Call every hook first, then return. The early return goes below the last hook, never between two of them.
---

Your component ran a different set of hooks than it did last time.

React matches hooks **by position**, so the list has to be identical on every
render.

:::keypoints
- Read the table React prints: it names the hook that moved.
- An early return above a hook is the usual cause.
- Conditions go inside hooks, never around them.
- The lint rule catches all of this before it runs.
:::

## The early return

This is the commonest version by a wide margin, and it looks reasonable.

```react-dom early-return.tsx
import { useEffect, useState } from 'react';

function Panel({ ready }: { ready: boolean }) {
  const [count, setCount] = useState(0);

  // Returns before the effect's hook call.
  if (!ready) return <span>not ready</span>;

  useEffect(() => {
    console.log('effect ran');
  }, []);

  return (
    <button id="inc" onClick={() => setCount((n) => n + 1)}>
      count {count}
    </button>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  return (
    <div>
      <Panel ready={ready} />
      <button id="go" onClick={() => setReady(true)}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go'];
```

```output
mount: not readygo
click #go:
--- console ---
error: React has detected a change in the order of Hooks called by Panel. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks

   Previous render            Next render
   ------------------------------------------------------
1. useState                   useState
2. undefined                  useEffect
   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

warn: An error occurred in the <Panel> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Read the table. Slot 1 was `useState` both times. Slot 2 was `undefined`
before and is `useEffect` now, because the first render returned before
reaching it.

Move the return below every hook, and put the condition inside the effect:

```react-dom early-return-fixed.tsx
import { useEffect, useState } from 'react';

function Panel({ ready }: { ready: boolean }) {
  // Every hook first, unconditionally.
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!ready) return;
    console.log('effect ran, ready');
  }, [ready]);

  // Then the early return.
  if (!ready) return <span>not ready</span>;

  return (
    <button id="inc" onClick={() => setCount((n) => n + 1)}>
      count {count}
    </button>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  return (
    <div>
      <Panel ready={ready} />
      <button id="go" onClick={() => setReady(true)}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go'];
```

```output
mount: not readygo
click #go: count 0go
--- console ---
effect ran, ready
```

## A hook in a loop

The same fault, arriving from the data rather than from a condition.

```react-dom loop.tsx
import { useState } from 'react';

export default function List() {
  const [items, setItems] = useState(['a']);

  // One hook per item. The count follows the data.
  const labels = items.map((item) => {
    const [label] = useState(item.toUpperCase());
    return label;
  });

  return (
    <div>
      <span>{labels.join(',')} </span>
      <button id="add" onClick={() => setItems((current) => [...current, 'b'])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: A add
click #add:
--- console ---
error: React has detected a change in the order of Hooks called by List. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks

   Previous render            Next render
   ------------------------------------------------------
1. useState                   useState
2. useState                   useState
3. undefined                  useState
   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

warn: An error occurred in the <List> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Give each item its own component, so each has a hook list of exactly one:

```react-dom loop-fixed.tsx
import { useState } from 'react';

// One component per item. One hook each, every render, forever.
function Label({ item }: { item: string }) {
  const [label] = useState(item.toUpperCase());
  return <span>{label},</span>;
}

export default function List() {
  const [items, setItems] = useState(['a']);

  return (
    <div>
      {items.map((item) => (
        <Label key={item} item={item} />
      ))}
      <button id="add" onClick={() => setItems((current) => [...current, 'b'])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: A,add
click #add: A,B,add
```

The number of **components** may change freely. It is the number of hooks
inside one component that must not.

## Where a condition is allowed

| Position | Allowed |
| --- | --- |
| Around the hook call | **No** |
| Inside the effect body | Yes |
| Inside a reducer | Yes |
| In the dependency array's values | Yes |
| An early return before a hook | **No** |
| An early return after every hook | Yes |

## How to fix it

1. Read the table and note the position it marks.
2. Count the hook calls in that component, in order.
3. Find anything that can skip one: an `if`, a `&&`, a loop, an early return.
4. Move the hook above it, and the condition inside.

:::tip
Ask "does the number and order of hook calls change", not "is this
conditional". A condition inside a hook changes neither.
:::
