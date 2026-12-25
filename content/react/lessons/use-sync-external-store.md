---
title: useSyncExternalStore
description: How to subscribe to something outside React without tearing. The three arguments, why a new snapshot object loops forever, and when you need it.
kind: lesson
track: react
block: E · Performance
order: 27
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: It subscribes a component to a value that lives outside React — a store, a browser API, a global. You give it a subscribe function, a getSnapshot function and, for server rendering, a server snapshot. The snapshot must return the same reference when nothing has changed.
faq:
  - question: When do I need this instead of an effect?
    answer: When the value lives outside React and can change without React knowing. An effect plus state works but can show a stale value during a concurrent render.
  - question: What is tearing?
    answer: Two parts of one render seeing different values of the same external store, because it changed part way through. This hook prevents it.
  - question: Why does my component loop forever?
    answer: `getSnapshot` is returning a new object each call. React compares snapshots with `===`, sees a change every time, and re-renders forever.
  - question: What is the third argument for?
    answer: The server snapshot. Server rendering cannot subscribe to anything, so it needs a value to render. Omit it and server rendering throws.
  - question: Do I need it for Redux or Zustand?
    answer: No — they use it internally. You need it when wiring up something that does not already integrate with React.
---

Some values live outside React: a store, `navigator.onLine`, `localStorage`,
a global that other code writes to.

This hook subscribes a component to one of those, correctly.

:::syntax
```javascript
const value = useSyncExternalStore(
  subscribe,        // (callback) => unsubscribe
  getSnapshot,      // () => the current value
  getServerSnapshot // () => a value for server rendering
);
```

Three functions. The middle one is where the bugs are.
:::

On this page you will learn:

- the three arguments and what each must do
- why a fresh object in `getSnapshot` loops forever
- what tearing is
- when an effect is enough

## A store and a subscription

```react-dom store.tsx
import { useSyncExternalStore } from 'react';

// An ordinary store. Nothing React-specific about it.
let count = 0;
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  // The return value is the unsubscribe function.
  return () => listeners.delete(callback);
}

function getSnapshot() {
  // A number, so === works and the same value compares equal.
  return count;
}

function increment() {
  count += 1;
  for (const listener of listeners) listener();
}

export default function Counter() {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return (
    <button id="inc" onClick={increment}>
      store says {value}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: store says 0
click #inc: store says 1
click #inc: store says 2
```

The store is plain JavaScript. React re-rendered because `subscribe` told it
to, and read the new value with `getSnapshot`.

## The snapshot must be stable

This is the mistake everybody makes once.

```react-dom unstable.tsx
import { useSyncExternalStore } from 'react';

let items = ['a', 'b'];
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

// WRONG: a new array on every call, so it never compares equal.
function getSnapshot() {
  return items.map((item) => item.toUpperCase());
}

export default function List() {
  const upper = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return <span>{upper.join(',')}</span>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
error: The result of getSnapshot should be cached to avoid an infinite loop
warn: An error occurred in the <List> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Nothing rendered, and React named the fault exactly:
*The result of getSnapshot should be cached to avoid an infinite loop.*

React compares the new snapshot with the previous one using `===`. A fresh
array is never equal to the last one, so every check says "the store changed".
Rather than spin forever, React detects the repetition and throws — which is a
kindness, because the symptom would otherwise be a locked tab.

The fix is to return something stable and do the transforming elsewhere:

```react-dom stable.tsx
import { useMemo, useSyncExternalStore } from 'react';

const items = ['a', 'b'];
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

// The stored reference itself. Same array, same identity.
function getSnapshot() {
  return items;
}

export default function List() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  // Transform AFTER reading, where memoising is possible.
  const upper = useMemo(() => raw.map((item) => item.toUpperCase()), [raw]);
  return <span>{upper.join(',')}</span>;
}

export const clicks: string[] = [];
```

```output
mount: A,B
```

| `getSnapshot` returns | Safe |
| --- | --- |
| A number, string or boolean | Yes |
| The stored object itself | Yes |
| A new object or array each call | **No — infinite loop** |
| `JSON.parse(...)` of something | **No — new object each call** |
| A derived value built with `.map` | **No** — derive after reading |

:::warning
If a component using this hook renders forever, `getSnapshot` is building
something new. That is almost always the cause, and the stack trace does not
say so.
:::

## The server snapshot

Server rendering cannot subscribe to anything, so it needs a value.

```react server-snapshot.tsx
import { useSyncExternalStore } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let online = true;
function subscribe() {
  return () => undefined;
}
function getSnapshot() {
  return online;
}
// A fixed answer for the server, where there is no browser to ask.
function getServerSnapshot() {
  return true;
}

function Status() {
  const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return <span>{isOnline ? 'online' : 'offline'}</span>;
}

console.log('with a server snapshot:', renderToStaticMarkup(<Status />));

// Without one, server rendering has nothing to read.
function Broken() {
  const isOnline = useSyncExternalStore(subscribe, getSnapshot);
  return <span>{isOnline ? 'online' : 'offline'}</span>;
}

try {
  console.log('without one:', renderToStaticMarkup(<Broken />));
} catch (error) {
  console.log('without one it threw:', error instanceof Error ? error.message : '?');
}
```

```output
with a server snapshot: <span>online</span>
without one it threw: Missing getServerSnapshot, which is required for server-rendered content. Will revert to client rendering.
```

## When an effect is enough

| Situation | Use |
| --- | --- |
| A value only React changes | `useState` |
| A one-off subscription whose value you copy into state | An effect is usually fine |
| A store several components read | `useSyncExternalStore` |
| A browser API that changes on its own | `useSyncExternalStore` |
| Redux, Zustand, Jotai | Nothing — they already use it |

:::tip
The practical signal is **tearing**. If two components could read the same
external value in one render and disagree, you want this hook. If only one
component reads it and a frame of staleness is harmless, an effect is simpler.
:::

## Why it works

React can pause part way through rendering and come back to it. That is what
makes transitions possible, and it is what makes external values dangerous.

With an effect plus state, the value is copied into React's own state after the
render. If the external value changes during a long render, one component can
read the old copy and another the new one — two parts of one screen disagreeing
about the same number. That is tearing.

`useSyncExternalStore` avoids it by reading the value **synchronously during
the render** through `getSnapshot`, and by checking it again before committing.
If the store changed mid-render, React throws the work away and starts again
rather than commit something inconsistent.

That is also why the snapshot must be stable. React's only way to ask "has this
changed" is `===` on what `getSnapshot` returns. A function that builds a new
object every call answers "yes, it changed" every single time — so React
re-renders, asks again, gets another new object, and loops.

The server argument exists because there is nothing to subscribe to on a
server, and nothing to read. It has to be told what to say.

## Common mistakes

- **A new object from `getSnapshot`.** Infinite loop, with no helpful error.
- **Deriving inside the snapshot.** Read the stored value, transform after.
- **Forgetting the server snapshot.** Server rendering throws.
- **A `subscribe` that is recreated every render.** React resubscribes every
  time; define it at module scope or memoise it.
- **Reaching for it when `useState` would do.** It is for values React does not
  own.

:::keypoints
- Three functions: subscribe, getSnapshot, getServerSnapshot.
- `getSnapshot` must return the same reference when nothing changed.
- A fresh object there is an infinite render loop.
- It exists to prevent tearing during concurrent rendering.
:::

## Practice

<details><summary>Why does this <code>subscribe</code> cause a resubscribe on every render, and does it matter?</summary>

```react-dom resubscribe.tsx
import { useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set<() => void>();
const stats = { subscribes: 0, unsubscribes: 0 };

function getSnapshot() {
  return count;
}

function increment() {
  count += 1;
  for (const listener of listeners) listener();
}

export default function Counter() {
  // Defined INSIDE the component, so it is a new function every render.
  const subscribe = (callback: () => void) => {
    stats.subscribes += 1;
    listeners.add(callback);
    return () => {
      stats.unsubscribes += 1;
      listeners.delete(callback);
    };
  };

  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  console.log('subscribes', stats.subscribes, 'unsubscribes', stats.unsubscribes);

  return (
    <button id="inc" onClick={increment}>
      store says {value}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: store says 0
click #inc: store says 1
click #inc: store says 2
--- console ---
subscribes 0 unsubscribes 0
subscribes 0 unsubscribes 0
subscribes 2 unsubscribes 1
subscribes 2 unsubscribes 1
subscribes 3 unsubscribes 2
subscribes 3 unsubscribes 2
```

Compare the last lines of the two outputs. The broken version reaches
**3 subscribes and 2 unsubscribes**; the fixed one stops at **2 and 1**.

Each time React sees a different `subscribe` function it drops the old
subscription and makes a new one. The function is rebuilt on every render, so
the count follows the renders rather than settling.

It still **works** — the value is correct throughout. That is why this one
survives code review: nothing is visibly broken.

What it costs is a subscribe and an unsubscribe on every single render. On a
store with a cheap `Set` that is waste; on one that opens a socket or registers
a listener with the operating system, it is a real problem.

Move it out:

```react-dom resubscribe-fixed.tsx
import { useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set<() => void>();
const stats = { subscribes: 0, unsubscribes: 0 };

// Module scope: one function, for the life of the program.
function subscribe(callback: () => void) {
  stats.subscribes += 1;
  listeners.add(callback);
  return () => {
    stats.unsubscribes += 1;
    listeners.delete(callback);
  };
}

function getSnapshot() {
  return count;
}

function increment() {
  count += 1;
  for (const listener of listeners) listener();
}

export default function Counter() {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  console.log('subscribes', stats.subscribes, 'unsubscribes', stats.unsubscribes);

  return (
    <button id="inc" onClick={increment}>
      store says {value}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: store says 0
click #inc: store says 1
click #inc: store says 2
--- console ---
subscribes 0 unsubscribes 0
subscribes 0 unsubscribes 0
subscribes 2 unsubscribes 1
subscribes 2 unsubscribes 1
subscribes 2 unsubscribes 1
subscribes 2 unsubscribes 1
```

The counts stop moving. The subscription is made once and left alone, however
many times the component renders.

The rule generalises past this hook: **a function passed to React as an
identity — a dependency, a memo input, a subscribe — belongs outside the
render, or inside `useCallback`.**

</details>
